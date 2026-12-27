import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../store'
import { T } from '../texts'
import { usePlayback } from '../hooks/usePlayback'
import { outputSize, projectDuration, videoClipAt } from '../utils/timelinePlan'
import { cssFilter, pictureBox } from '../utils/previewGeometry'
import { togglePlay } from '../utils/transport'

export function Preview() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const [frameWidth, setFrameWidth] = useState(0)
  usePlayback(canvasRef)

  const clips = useStore((s) => s.clips)
  const { width, height } = useMemo(() => outputSize(clips), [clips])
  const visibleId = useStore(
    (s) => videoClipAt(s.clips, Math.min(s.ui.playheadTime, projectDuration(s.clips) - 0.04))?.id,
  )
  const clip = visibleId ? clips[visibleId] : undefined
  const settings = useStore((s) => (visibleId ? s.clipSettings[visibleId] : undefined))

  useEffect(() => {
    const frame = frameRef.current
    if (!frame) return
    const observer = new ResizeObserver(() => setFrameWidth(frame.clientWidth))
    observer.observe(frame)
    return () => observer.disconnect()
  }, [])

  // The clip sits in the film as in the export: whole, centred, black around it
  const crop = clip ? pictureBox(clip, settings).crop : { width, height }
  const fit = Math.min(width / crop.width, height / crop.height)

  return (
    <section aria-label={T.preview} className="h-full bg-well p-2.5 md:p-4">
      <div className="flex h-full items-center justify-center" style={{ containerType: 'size' }}>
        <div
          ref={frameRef}
          onClick={togglePlay}
          className="relative flex items-center justify-center overflow-hidden rounded-md bg-black ring-1 ring-white/8"
          style={{ aspectRatio: `${width} / ${height}`, width: `min(100cqw, ${(100 * width) / height}cqh)` }}
        >
          <canvas
            ref={canvasRef}
            style={{
              width: `${((crop.width * fit) / width) * 100}%`,
              height: `${((crop.height * fit) / height) * 100}%`,
              filter: cssFilter(settings, (frameWidth / width) * fit),
            }}
          />
        </div>
      </div>
    </section>
  )
}
