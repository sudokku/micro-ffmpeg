import { fetchFile } from '@ffmpeg/util'
import { getFFmpeg, enqueueFFmpegJob } from './ffmpegSingleton'

const THUMB_WIDTH = 200
const STEP_TIMEOUT = 10_000

function once(el: HTMLVideoElement, event: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => finish(() => reject(new Error(`${event} took too long`))), STEP_TIMEOUT)
    const onEvent = () => finish(resolve)
    const onError = () => finish(() => reject(new Error('The browser cannot decode this video')))
    function finish(then: () => void) {
      clearTimeout(timer)
      el.removeEventListener(event, onEvent)
      el.removeEventListener('error', onError)
      then()
    }
    el.addEventListener(event, onEvent)
    el.addEventListener('error', onError)
  })
}

/** Frames spread evenly over the file, each from the middle of its stretch. */
async function fromBrowser(file: File, duration: number): Promise<string[]> {
  const count = Math.min(16, Math.max(4, Math.ceil(duration * 1.5)))
  const src = URL.createObjectURL(file)
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  const urls: string[] = []
  try {
    const loaded = once(video, 'loadeddata')
    video.src = src
    await loaded
    const canvas = document.createElement('canvas')
    canvas.width = THUMB_WIDTH
    canvas.height = Math.max(1, Math.round((THUMB_WIDTH * video.videoHeight) / video.videoWidth))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('No canvas')
    for (let i = 0; i < count; i++) {
      const seeked = once(video, 'seeked')
      video.currentTime = ((i + 0.5) * duration) / count
      await seeked
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.8))
      if (!blob) throw new Error('Empty thumbnail')
      urls.push(URL.createObjectURL(blob))
    }
    return urls
  } catch (err) {
    urls.forEach((u) => URL.revokeObjectURL(u))
    throw err
  } finally {
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(src)
  }
}

/** One frame through ffmpeg, for files whose frames the browser cannot hand over. */
async function fromFFmpeg(file: File): Promise<string[]> {
  return enqueueFFmpegJob(async () => {
    const ff = await getFFmpeg()
    const id = crypto.randomUUID()
    const input = `strip_${id}`
    const output = `strip_${id}.jpg`
    await ff.writeFile(input, await fetchFile(file))
    try {
      await ff.exec(['-ss', '0', '-i', input, '-frames:v', '1', '-vf', `scale=${THUMB_WIDTH}:-2`, '-q:v', '3', output])
      const data = (await ff.readFile(output)) as Uint8Array<ArrayBuffer>
      await ff.deleteFile(output)
      return [URL.createObjectURL(new Blob([data], { type: 'image/jpeg' }))]
    } finally {
      await ff.deleteFile(input)
    }
  })
}

const strips = new WeakMap<File, Promise<string[]>>()

/** Thumbnails of a file, made once however many clips are cut from it. */
export function getFilmstrip(file: File, duration: number): Promise<string[]> {
  let strip = strips.get(file)
  if (!strip) {
    strip = fromBrowser(file, duration).catch(() => fromFFmpeg(file))
    strips.set(file, strip)
  }
  return strip
}
