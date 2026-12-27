import type { TimelineRow } from '@xzdarcy/timeline-engine'
import type { StoreState } from '../store/types'

export const ROW_HEIGHT = { video: 88, audio: 68 } as const

/**
 * `resizingId`: the clip being trimmed. Only then it gets limits, those of its source file;
 * the library applies the same limits to moving, where they would pin the clip in place.
 */
export function deriveEditorData(
  tracks: StoreState['tracks'],
  clips: StoreState['clips'],
  selectedClipId: string | null,
  resizingId: string | null = null,
): TimelineRow[] {
  return (['video', 'audio'] as const).map((trackId) => ({
    id: trackId,
    rowHeight: ROW_HEIGHT[trackId],
    actions: tracks[trackId].clipIds
      .filter((id) => clips[id])
      .map((id) => {
        const clip = clips[id]
        const limits =
          id === resizingId
            ? {
                minStart: Math.max(0, clip.startTime - clip.trimStart),
                maxEnd: clip.endTime + (clip.sourceDuration - clip.trimEnd),
              }
            : {}
        return {
          id: clip.id,
          start: clip.startTime,
          end: clip.endTime,
          ...limits,
          effectId: 'default',
          flexible: true,
          movable: true,
          selected: clip.id === selectedClipId,
        }
      }),
  }))
}
