import { useStore } from '../store'
import { projectDuration, videoClipAt } from './timelinePlan'

const FRAME = 1 / 30

export function togglePlay() {
  const { clips, ui, setPlayhead, setPlaying } = useStore.getState()
  const duration = projectDuration(clips)
  if (duration === 0) return
  if (!ui.isPlaying && ui.playheadTime >= duration - FRAME) setPlayhead(0)
  setPlaying(!ui.isPlaying)
}

export function seek(time: number) {
  const { setPlaying, setPlayhead, ui } = useStore.getState()
  if (ui.isPlaying) setPlaying(false)
  setPlayhead(time)
}

export function stepPlayhead(frames: number) {
  const { clips, ui } = useStore.getState()
  seek(Math.min(projectDuration(clips), ui.playheadTime + frames * FRAME))
}

/** Cuts the selected clip if the playhead is over it, otherwise the visible video, otherwise the sound. */
export function splitAtPlayhead() {
  const { clips, ui, splitClip } = useStore.getState()
  const time = ui.playheadTime
  const isUnder = (c?: { startTime: number; endTime: number }) => c && time > c.startTime && time < c.endTime
  const selected = ui.selectedClipId ? clips[ui.selectedClipId] : undefined
  const target = isUnder(selected) ? selected : (videoClipAt(clips, time) ?? Object.values(clips).find(isUnder))
  if (target) splitClip(target.id, time)
}
