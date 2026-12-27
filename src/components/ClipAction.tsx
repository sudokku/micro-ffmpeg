import { useRef, useEffect } from 'react'
import type { Clip, WaveformBar } from '../store/types'
import { useStore } from '../store'
import { formatClock } from '../utils/formatTime'
import { ROW_HEIGHT } from '../utils/deriveEditorData'

const NAME_HEIGHT = 20
const ROW_GAP = 5
const FILM_HEIGHT = ROW_HEIGHT.video - 2 * ROW_GAP - NAME_HEIGHT

// Quiet passages stay visible, loud ones keep their shape
const ampToHeight = (amp: number) => Math.min(1, amp ** 0.7)

const BAR = 2
const BAR_GAP = 1

function WaveformCanvas({
  bars,
  trimStart,
  trimEnd,
  sourceDuration,
}: {
  bars: WaveformBar[]
  trimStart: number
  trimEnd: number
  sourceDuration: number
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    function draw() {
      const ctx = canvas?.getContext('2d')
      if (!canvas || !ctx) return
      const dpr = window.devicePixelRatio || 1
      const w = canvas.offsetWidth
      const h = canvas.offsetHeight
      if (!w || !h) return

      canvas.width = w * dpr
      canvas.height = h * dpr
      ctx.scale(dpr, dpr)
      ctx.clearRect(0, 0, w, h)

      // Slice to the visible trim window, then share it between bars of fixed width
      const from = (trimStart / sourceDuration) * bars.length
      const to = (trimEnd / sourceDuration) * bars.length
      const count = Math.floor(w / (BAR + BAR_GAP))
      const cy = h / 2
      const color = getComputedStyle(canvas).color

      for (let i = 0; i < count; i++) {
        const a = Math.floor(from + ((to - from) * i) / count)
        const b = Math.max(a + 1, Math.floor(from + ((to - from) * (i + 1)) / count))
        let peak = 0
        let rms = 0
        for (let j = a; j < b && j < bars.length; j++) {
          peak = Math.max(peak, bars[j].max, -bars[j].min)
          rms = Math.max(rms, bars[j].rms)
        }
        const x = i * (BAR + BAR_GAP)
        ctx.fillStyle = color
        // Outer: peaks, faint. Inner: loudness, full
        ctx.globalAlpha = 0.4
        const peakH = Math.max(0.5, ampToHeight(peak) * cy)
        ctx.fillRect(x, cy - peakH, BAR, peakH * 2)
        ctx.globalAlpha = 1
        const rmsH = Math.max(0.5, ampToHeight(rms) * cy)
        ctx.fillRect(x, cy - rmsH, BAR, rmsH * 2)
      }
    }

    draw()
    const ro = new ResizeObserver(draw)
    ro.observe(canvas)
    return () => ro.disconnect()
  }, [bars, trimStart, trimEnd, sourceDuration])

  return <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full text-sound-wave" />
}

/** Frames side by side in their own proportions, each the closest one to its moment in the file. */
function Filmstrip({ clip, trimStart, trimEnd, width }: { clip: Clip; trimStart: number; trimEnd: number; width: number }) {
  const { thumbnailUrls: urls, sourceDuration, sourceWidth, sourceHeight } = clip
  const tile = Math.max(24, Math.round((FILM_HEIGHT * (sourceWidth || 16)) / (sourceHeight || 9)))
  const count = Math.min(200, Math.max(1, Math.ceil(width / tile)))
  return (
    <div className="flex h-full">
      {Array.from({ length: count }, (_, i) => {
        const moment = trimStart + Math.min(1, ((i + 0.5) * tile) / width) * (trimEnd - trimStart)
        const nearest = Math.min(urls.length - 1, Math.max(0, Math.floor((moment / sourceDuration) * urls.length)))
        return (
          <img
            key={i}
            src={urls[nearest]}
            alt=""
            draggable={false}
            className="h-full flex-none border-r border-black/25 object-cover"
            style={{ width: tile }}
          />
        )
      })}
    </div>
  )
}

interface ClipActionProps {
  clip: Clip
  isSelected: boolean
  cursorClass: string
  /** Where the clip is right now, while it is being dragged or trimmed. */
  view?: { start: number; end: number }
}

export function ClipAction({ clip, isSelected, cursorClass, view }: ClipActionProps) {
  const isVideoClip = clip.trackId === 'video'
  const pixelsPerSecond = useStore((s) => s.ui.pixelsPerSecond)
  const speed = useStore((s) => s.clipSettings[clip.id]?.speed ?? 1)

  const start = view?.start ?? clip.startTime
  const end = view?.end ?? clip.endTime
  // A new length means trimming; the same length means the clip only changed place
  const isTrimming = Math.abs(end - start - (clip.endTime - clip.startTime)) > 0.001
  const trimStart = isTrimming ? Math.max(0, clip.trimStart + (start - clip.startTime) * speed) : clip.trimStart
  const trimEnd = isTrimming ? Math.min(clip.sourceDuration, clip.trimEnd + (end - clip.endTime) * speed) : clip.trimEnd

  return (
    <div
      className={`absolute inset-x-px overflow-hidden rounded-lg ${cursorClass} ${
        isVideoClip ? 'bg-[#34343a]' : 'bg-sound'
      }`}
      style={{ top: ROW_GAP, bottom: ROW_GAP }}
    >
      <div
        className="flex items-center gap-1.5 overflow-hidden px-4 text-xs whitespace-nowrap select-none"
        style={{ height: NAME_HEIGHT }}
      >
        <span className="size-2 flex-none rounded-full" style={{ backgroundColor: clip.color }} />
        <span className="truncate font-semibold">{clip.sourceFile.name}</span>
        <span className="text-white/75 tabular-nums">{formatClock(end - start)}</span>
      </div>

      <div className="absolute inset-x-0 bottom-0 overflow-hidden" style={{ top: NAME_HEIGHT }}>
        {isVideoClip &&
          (clip.thumbnailUrls.length > 0 ? (
            <Filmstrip clip={clip} trimStart={trimStart} trimEnd={trimEnd} width={(end - start) * pixelsPerSecond} />
          ) : (
            <div className="h-full w-full animate-pulse bg-white/8" />
          ))}
        {!isVideoClip && clip.waveformPeaks && (
          <div className="absolute inset-x-0 top-0 bottom-1">
            <WaveformCanvas
              bars={clip.waveformPeaks}
              trimStart={trimStart}
              trimEnd={trimEnd}
              sourceDuration={clip.sourceDuration}
            />
          </div>
        )}
      </div>

      {/* Drawn over the picture, with the two handles for trimming */}
      {isSelected && (
        <div className="pointer-events-none absolute inset-0 rounded-lg border-2 border-white">
          {['left-0 rounded-l-md', 'right-0 rounded-r-md'].map((side) => (
            <span key={side} className={`absolute inset-y-0 flex w-2.5 items-center justify-center bg-white ${side}`}>
              <span className="h-4 w-0.5 rounded-full bg-black/60" />
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
