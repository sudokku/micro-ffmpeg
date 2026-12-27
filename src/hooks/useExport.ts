import { useRef } from 'react'
import type { FFmpeg } from '@ffmpeg/ffmpeg'
import { fetchFile } from '@ffmpeg/util'
import { useStore } from '../store'
import { getFFmpeg, enqueueFFmpegJob, terminateFFmpeg } from '../utils/ffmpegSingleton'
import {
  AUDIO_CODEC,
  FORMAT_MAP,
  buildAfFilter,
  buildMixFilter,
  buildOutputFilename,
  buildVfFilter,
} from '../utils/buildFilterGraph'
import type { AudioPart, ExportFormat } from '../utils/buildFilterGraph'
import { outputSize, planVideo, projectDuration, sourceTimeAt } from '../utils/timelinePlan'
import type { Clip } from '../store/types'

// Module-level state for the last successful export's download URL and filename
let downloadUrl: string | null = null
let downloadFilename: string = ''

/**
 * Prepares a blob URL for download from raw Uint8Array data.
 * Exported for unit testing.
 * Returns the created object URL.
 */
export function triggerDownload(data: Uint8Array<ArrayBuffer>, filename: string, mimeType: string): string {
  if (downloadUrl) URL.revokeObjectURL(downloadUrl)
  const blob = new Blob([data], { type: mimeType })
  downloadUrl = URL.createObjectURL(blob)
  downloadFilename = filename
  return downloadUrl
}

/**
 * Triggers the browser's file save dialog using the last prepared download URL.
 */
function performDownload() {
  if (!downloadUrl) return
  const a = document.createElement('a')
  a.href = downloadUrl
  a.download = downloadFilename
  a.click()
}

/** Runs ffmpeg, collects its log, and fails with that log if it exits non-zero. */
async function execAndCheck(ff: FFmpeg, args: string[], label: string): Promise<void> {
  const { exitCode, log } = await execWithLog(ff, args)
  if (exitCode !== 0) {
    console.error(`[ffmpeg] ${label} failed (exit ${exitCode}):\n${log}`)
    throw new Error(`FFmpeg ${label} failed (exit ${exitCode})`)
  }
}

async function execWithLog(ff: FFmpeg, args: string[]): Promise<{ exitCode: number; log: string }> {
  const lines: string[] = []
  const onLog = ({ message }: { message: string }) => lines.push(message)
  ff.on('log', onLog)
  try {
    return { exitCode: await ff.exec(args), log: lines.join('\n') }
  } finally {
    ff.off('log', onLog)
  }
}

/** Reading a file without an output always "fails", but the log lists its streams. */
async function hasSound(ff: FFmpeg, input: string): Promise<boolean> {
  const { log } = await execWithLog(ff, ['-hide_banner', '-i', input])
  return /Stream #.*: Audio:/.test(log)
}

const GIF_WIDTH = 480

/** Encodes the film described by the store and returns its bytes. `isCancelled` is asked between steps. */
async function render(ff: FFmpeg, format: ExportFormat, isCancelled: () => boolean): Promise<Uint8Array<ArrayBuffer>> {
  const { clips, clipSettings, setExportProgress } = useStore.getState()
  const plan = planVideo(clips)
  if (plan.length === 0) throw new Error('No video clips to export')

  const isGif = format === 'gif'
  // GIF goes through an mp4 first: its colours are chosen from the whole film at the end
  const { ext, codec, args: codecArgs } = FORMAT_MAP[isGif ? 'mp4' : format]
  const total = projectDuration(clips)
  const fps = isGif ? 15 : 30
  const size = outputSize(clips)
  const scale = isGif ? Math.min(1, GIF_WIDTH / size.width) : 1
  const width = 2 * Math.round((size.width * scale) / 2)
  const height = 2 * Math.round((size.height * scale) / 2)

  const written = new Set<string>()
  const write = async (name: string, data: Uint8Array | string) => {
    await ff.writeFile(name, data)
    written.add(name)
  }
  const remove = async (name: string) => {
    if (written.delete(name)) await ff.deleteFile(name).catch(() => undefined)
  }

  // Pieces cut from the same file read it once
  let source: { file: File; name: string; sound: boolean } | null = null
  const open = async (file: File) => {
    if (source?.file !== file) {
      if (source) await remove(source.name)
      const name = `source_${crypto.randomUUID()}`
      await write(name, await fetchFile(file))
      source = { file, name, sound: await hasSound(ff, name) }
    }
    return source
  }

  const sounds: AudioPart[] = []
  const addSound = async (clip: Clip, input: string, start: number, end: number) => {
    const settings = clipSettings[clip.id]
    const speed = settings?.speed ?? 1
    const volume = settings?.volume ?? 1
    if (volume === 0) return
    const file = `sound_${sounds.length}.flac`
    const filters = [buildAfFilter(speed, volume), 'aresample=48000', 'aformat=sample_fmts=s16:channel_layouts=stereo']
    await execAndCheck(
      ff,
      [
        '-ss', String(sourceTimeAt(clip, start, speed)), '-t', String((end - start) * speed), '-i', input,
        '-vn', '-af', filters.filter(Boolean).join(','), '-c:a', 'flac', file,
      ],
      `sound of ${clip.id}`,
    )
    written.add(file)
    sounds.push({ file, start })
  }

  try {
    // 1. Every stretch of picture becomes a file of the same size, rate and colours
    const pieces: string[] = []
    for (const [i, segment] of plan.entries()) {
      if (isCancelled()) throw new Error('Cancelled')
      const seconds = segment.end - segment.start
      const piece = `piece_${i}.${ext}`
      const clip = segment.clipId ? clips[segment.clipId] : null
      const input: string[] = []
      const filters: string[] = []
      if (clip) {
        const settings = clipSettings[clip.id]
        const speed = settings?.speed ?? 1
        const { name, sound } = await open(clip.sourceFile)
        input.push('-ss', String(sourceTimeAt(clip, segment.start, speed)), '-t', String(seconds * speed), '-i', name)
        const look = buildVfFilter(settings)
        if (look) filters.push(look)
        filters.push(
          `scale=${width}:${height}:force_original_aspect_ratio=decrease`,
          `pad=${width}:${height}:trunc((ow-iw)/2):trunc((oh-ih)/2)`,
          'setsar=1',
          // Holds the last frame if the file ends a moment before the timeline says so
          `fps=${fps}`,
          'tpad=stop_mode=clone:stop_duration=1',
        )
        if (sound && !isGif) await addSound(clip, name, segment.start, segment.end)
      } else {
        input.push('-f', 'lavfi', '-i', `color=c=black:s=${width}x${height}:r=${fps}`)
        filters.push('setsar=1')
      }

      const onProgress = ({ progress }: { progress: number }) => {
        if (isCancelled() || !Number.isFinite(progress)) return
        const done = segment.start + Math.max(0, Math.min(1, progress)) * seconds
        setExportProgress(Math.round((done / total) * 90))
      }
      ff.on('progress', onProgress)
      try {
        await execAndCheck(
          ff,
          [
            ...input, '-an', '-vf', filters.join(','), '-t', String(seconds),
            '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_trc', 'bt709', '-color_primaries', 'bt709',
            '-c:v', codec!, ...codecArgs, piece,
          ],
          `piece ${i + 1}/${plan.length}`,
        )
        written.add(piece)
        pieces.push(piece)
      } finally {
        ff.off('progress', onProgress)
      }
    }

    // 2. The clips from the audio track
    if (!isGif) {
      for (const clip of Object.values(clips)) {
        if (isCancelled()) throw new Error('Cancelled')
        if (clip.trackId !== 'audio') continue
        const { name } = await open(clip.sourceFile)
        await addSound(clip, name, clip.startTime, clip.endTime)
      }
    }
    setExportProgress(93)

    // 3. Everything together
    await write('pieces.txt', pieces.map((p) => `file '${p}'`).join('\n'))
    const output = `film.${FORMAT_MAP[format].ext}`
    const args = ['-f', 'concat', '-safe', '0', '-i', 'pieces.txt']
    if (isGif) {
      args.push('-vf', 'split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4', '-loop', '0')
    } else if (sounds.length > 0) {
      for (const { file } of sounds) args.push('-i', file)
      args.push('-filter_complex', buildMixFilter(sounds), '-map', '0:v', '-map', '[mix]', '-t', String(total))
      args.push('-c:v', 'copy', ...AUDIO_CODEC[format])
    } else {
      args.push('-c', 'copy')
    }
    if (format === 'mp4' || format === 'mov') args.push('-movflags', '+faststart')
    await execAndCheck(ff, [...args, output], 'final file')
    written.add(output)
    return (await ff.readFile(output)) as Uint8Array<ArrayBuffer>
  } finally {
    if (!isCancelled()) for (const name of [...written]) await remove(name)
  }
}

export function useExport() {
  // The export under way; a stopped one keeps its own number, so it cannot touch the next
  const runRef = useRef(0)

  async function runExport(format: ExportFormat) {
    const run = ++runRef.current
    const isCancelled = () => run !== runRef.current
    const { setExportStatus, setExportProgress, setPlaying } = useStore.getState()
    setPlaying(false)
    setExportProgress(0)
    setExportStatus('rendering')
    try {
      const data = await enqueueFFmpegJob(async () => render(await getFFmpeg(), format, isCancelled))
      if (isCancelled()) return
      triggerDownload(data, buildOutputFilename(format), FORMAT_MAP[format].mime)
      setExportProgress(100)
      setExportStatus('done')
    } catch (err) {
      if (isCancelled()) return
      console.error('Export failed:', err)
      // After a crash the engine stays broken: the next try starts a fresh one
      terminateFFmpeg()
      setExportStatus('error')
    }
  }

  function cancelExport() {
    runRef.current++
    terminateFFmpeg()
    useStore.getState().setExportStatus('idle')
    useStore.getState().setExportProgress(0)
  }

  return { runExport, cancelExport, performDownload }
}
