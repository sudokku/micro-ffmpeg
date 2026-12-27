import { useEffect } from 'react'
import type { RefObject } from 'react'
import { useStore } from '../store'
import type { Clip } from '../store/types'
import { projectDuration, sourceTimeAt, videoClipAt } from '../utils/timelinePlan'
import { drawPicture } from '../utils/previewGeometry'

/** Media further than this from the clock is put back in place. */
const DRIFT = 0.2
/** Media that starts within this many seconds is loaded ahead. */
const AHEAD = 3
const LAST_FRAME = 1 / 30

/**
 * Plays the timeline: one media element for each clip near the playhead, a clock that follows real time,
 * and the visible video drawn on the canvas. Everything it needs to know is in the store.
 */
export function usePlayback(canvasRef: RefObject<HTMLCanvasElement | null>) {
  useEffect(() => {
    const media = new Map<string, HTMLVideoElement | HTMLAudioElement>()
    let raf = 0
    let last = 0

    function open(clip: Clip) {
      let el = media.get(clip.id)
      if (!el) {
        el = document.createElement(clip.trackId === 'video' ? 'video' : 'audio')
        el.preload = 'auto'
        if (el instanceof HTMLVideoElement) el.playsInline = true
        el.src = URL.createObjectURL(clip.sourceFile)
        el.addEventListener('loadeddata', sync)
        el.addEventListener('seeked', sync)
        media.set(clip.id, el)
      }
      return el
    }

    function close(id: string, el: HTMLMediaElement) {
      el.pause()
      el.removeEventListener('loadeddata', sync)
      el.removeEventListener('seeked', sync)
      URL.revokeObjectURL(el.src)
      el.removeAttribute('src')
      el.load()
      media.delete(id)
    }

    function start(el: HTMLMediaElement) {
      el.play().catch((err: DOMException) => {
        // Phones may refuse sound that no touch has started: keep the picture going without it
        if (err.name === 'NotAllowedError' && !el.muted) {
          el.muted = true
          start(el)
        }
      })
    }

    /** Brings every media element and the canvas in line with the store. */
    function sync() {
      const { clips, clipSettings, ui } = useStore.getState()
      const time = Math.min(ui.playheadTime, Math.max(0, projectDuration(clips) - LAST_FRAME))
      const visible = videoClipAt(clips, time)

      for (const [id, el] of media) {
        const clip = clips[id]
        if (!clip || time > clip.endTime + AHEAD || time < clip.startTime - AHEAD) close(id, el)
      }

      for (const clip of Object.values(clips)) {
        if (time > clip.endTime + AHEAD || time < clip.startTime - AHEAD) continue
        const el = open(clip)
        const settings = clipSettings[clip.id]
        const speed = settings?.speed ?? 1
        const isHeard = time >= clip.startTime && time < clip.endTime
        const isOn = clip.trackId === 'video' ? clip.id === visible?.id : isHeard
        const target = sourceTimeAt(clip, Math.max(time, clip.startTime), speed)
        el.volume = Math.min(1, settings?.volume ?? 1)
        el.playbackRate = speed
        if (isOn && ui.isPlaying) {
          if (Math.abs(el.currentTime - target) > DRIFT && !el.seeking) el.currentTime = target
          if (el.paused && !el.ended) start(el)
        } else {
          if (!el.paused) el.pause()
          if (Math.abs(el.currentTime - target) > 0.005 && !el.seeking) el.currentTime = target
        }
      }

      const canvas = canvasRef.current
      if (!canvas) return
      canvas.style.visibility = visible ? 'visible' : 'hidden'
      const el = visible && media.get(visible.id)
      // While a frame is on its way the last one stays
      if (visible && el instanceof HTMLVideoElement && el.readyState >= 2) {
        drawPicture(canvas, el, visible, clipSettings[visible.id])
      }
    }

    function tick(now: number) {
      const { clips, ui, setPlayhead, setPlaying } = useStore.getState()
      if (!ui.isPlaying) return
      const visible = videoClipAt(clips, ui.playheadTime)
      const el = visible && media.get(visible.id)
      // The clock waits for the picture, not the other way round
      const isWaiting = el && !el.ended && !el.error && el.readyState < 3
      const next = ui.playheadTime + (isWaiting ? 0 : Math.min(0.25, (now - last) / 1000))
      last = now
      const end = projectDuration(clips)
      setPlayhead(Math.min(next, end))
      if (next >= end) setPlaying(false)
      else raf = requestAnimationFrame(tick)
    }

    const unsubscribe = useStore.subscribe((state, prev) => {
      if (state.ui.isPlaying && !prev.ui.isPlaying) {
        last = performance.now()
        raf = requestAnimationFrame(tick)
      }
      if (
        state.clips !== prev.clips ||
        state.clipSettings !== prev.clipSettings ||
        state.ui.playheadTime !== prev.ui.playheadTime ||
        state.ui.isPlaying !== prev.ui.isPlaying
      ) {
        sync()
      }
    })
    sync()

    return () => {
      unsubscribe()
      cancelAnimationFrame(raf)
      useStore.getState().setPlaying(false)
      for (const [id, el] of [...media]) close(id, el)
    }
  }, [canvasRef])
}
