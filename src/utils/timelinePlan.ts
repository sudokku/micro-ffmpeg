import type { Clip, ClipSettings } from '../store/types'

/** A stretch of the final film. `clipId: null` is a gap: black picture. */
export interface VideoSegment {
  clipId: string | null
  start: number
  end: number
}

type Clips = Record<string, Clip>

const EPS = 0.001

/** Where the last clip of any track ends. */
export function projectDuration(clips: Clips): number {
  return Object.values(clips).reduce((max, c) => Math.max(max, c.endTime), 0)
}

/** The video clip seen at `time`. When two overlap, the one that starts later is on top. */
export function videoClipAt(clips: Clips, time: number): Clip | null {
  let top: Clip | null = null
  for (const c of Object.values(clips)) {
    if (c.trackId !== 'video' || time < c.startTime || time >= c.endTime) continue
    if (!top || c.startTime >= top.startTime) top = c
  }
  return top
}

/** The moment in the source file that is shown at `time` on the timeline. */
export function sourceTimeAt(clip: Clip, time: number, speed: ClipSettings['speed'] = 1): number {
  return clip.trimStart + (time - clip.startTime) * speed
}

/** Splits the whole film into stretches with one clip each, in the order they are seen. */
export function planVideo(clips: Clips): VideoSegment[] {
  const total = projectDuration(clips)
  const video = Object.values(clips).filter((c) => c.trackId === 'video')
  if (video.length === 0) return []

  const edges = [0, total, ...video.flatMap((c) => [c.startTime, c.endTime])].sort((a, b) => a - b)
  const plan: VideoSegment[] = []
  for (let i = 1; i < edges.length; i++) {
    const start = edges[i - 1]
    const end = edges[i]
    if (end - start < EPS) continue
    const clipId = videoClipAt(clips, (start + end) / 2)?.id ?? null
    const last = plan[plan.length - 1]
    if (last && last.clipId === clipId) last.end = end
    else plan.push({ clipId, start, end })
  }
  return plan
}

/** Size of the film: that of the first clip seen, rounded up to even numbers for the encoder. */
export function outputSize(clips: Clips): { width: number; height: number } {
  const firstId = planVideo(clips).find((s) => s.clipId)?.clipId
  const first = firstId ? clips[firstId] : undefined
  const even = (n: number) => n + (n % 2)
  return { width: even(first?.sourceWidth || 1280), height: even(first?.sourceHeight || 720) }
}
