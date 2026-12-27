import { create } from 'zustand'
import { temporal } from 'zundo'
import type { StoreState, TrackedState } from './types'
import { CLIP_COLORS } from '../constants/clipColors'

let colorIndex = 0

/** Reset the color rotation counter — use only in tests via beforeEach. */
export function resetColorIndex() {
  colorIndex = 0
}

export const useStore = create<StoreState>()(
  temporal(
    (set, get) => ({
      tracks: {
        video: { id: 'video', clipIds: [] },
        audio: { id: 'audio', clipIds: [] },
      },
      clips: {},
      clipSettings: {},
      ui: {
        selectedClipId: null,
        activeTool: 'select',
        playheadTime: 0,
        isPlaying: false,
        pixelsPerSecond: 100,
        selectedClipIds: [],
      },
      export: { status: 'idle', progress: 0 },

      addClip: (file, trackId, duration, sourceWidth = 0, sourceHeight = 0) => {
        set((state) => {
          const id = crypto.randomUUID()
          const track = state.tracks[trackId]
          // After the last clip in time, which is not always the last one imported
          const startTime = track.clipIds.reduce((max, c) => Math.max(max, state.clips[c]?.endTime ?? 0), 0)
          const endTime = startTime + duration
          const color = CLIP_COLORS[colorIndex % CLIP_COLORS.length]
          colorIndex++
          const clip = {
            id,
            trackId,
            sourceFile: file,
            sourceDuration: duration,
            sourceWidth,
            sourceHeight,
            startTime,
            endTime,
            trimStart: 0,
            trimEnd: duration,
            color,
            thumbnailUrls: [],
            waveformPeaks: null,
          }
          return {
            clips: { ...state.clips, [id]: clip },
            tracks: {
              ...state.tracks,
              [trackId]: {
                ...track,
                clipIds: [...track.clipIds, id],
              },
            },
          }
        })
      },

      moveClip: (clipId, newStart, newEnd) => {
        set((state) => ({
          clips: {
            ...state.clips,
            [clipId]: { ...state.clips[clipId], startTime: newStart, endTime: newEnd },
          },
        }))
      },

      trimClip: (clipId, newStart, newEnd) => {
        set((state) => {
          const clip = state.clips[clipId]
          if (!clip) return state
          // Timeline seconds become source seconds through the clip's speed; never past the ends of the file
          const speed = state.clipSettings[clipId]?.speed ?? 1
          const trimStart = Math.max(0, clip.trimStart + (newStart - clip.startTime) * speed)
          const trimEnd = Math.min(clip.sourceDuration, clip.trimEnd + (newEnd - clip.endTime) * speed)
          return {
            clips: {
              ...state.clips,
              [clipId]: {
                ...clip,
                startTime: clip.startTime + (trimStart - clip.trimStart) / speed,
                endTime: clip.endTime + (trimEnd - clip.trimEnd) / speed,
                trimStart,
                trimEnd,
              },
            },
          }
        })
      },

      splitClip: (clipId, splitTime) => {
        set((state) => {
          const clip = state.clips[clipId]
          if (!clip) return state
          if (splitTime <= clip.startTime + 0.01 || splitTime >= clip.endTime - 0.01) {
            return state
          }
          const leftId = crypto.randomUUID()
          const rightId = crypto.randomUUID()
          const settings = state.clipSettings[clipId]
          const cut = clip.trimStart + (splitTime - clip.startTime) * (settings?.speed ?? 1)
          const leftClip = { ...clip, id: leftId, endTime: splitTime, trimEnd: cut }
          const rightClip = { ...clip, id: rightId, startTime: splitTime, trimStart: cut }
          // Remove original, add left and right
          const newClips = { ...state.clips, [leftId]: leftClip, [rightId]: rightClip }
          delete newClips[clipId]
          // Both halves keep the look of the original
          const newSettings = settings
            ? {
                ...state.clipSettings,
                [leftId]: { ...settings, clipId: leftId },
                [rightId]: { ...settings, clipId: rightId },
              }
            : state.clipSettings
          // Replace original id in track with [leftId, rightId]
          const track = state.tracks[clip.trackId]
          const origIdx = track.clipIds.indexOf(clipId)
          const newClipIds = [
            ...track.clipIds.slice(0, origIdx),
            leftId,
            rightId,
            ...track.clipIds.slice(origIdx + 1),
          ]
          return {
            clips: newClips,
            clipSettings: newSettings,
            tracks: {
              ...state.tracks,
              [clip.trackId]: { ...track, clipIds: newClipIds },
            },
            ui:
              state.ui.selectedClipId === clipId ? { ...state.ui, selectedClipId: rightId } : state.ui,
          }
        })
      },

      deleteClip: (clipId) => {
        set((state) => {
          const clip = state.clips[clipId]
          if (!clip) return state
          const remainingClips = { ...state.clips }
          delete remainingClips[clipId]
          const track = state.tracks[clip.trackId]
          return {
            clips: remainingClips,
            tracks: {
              ...state.tracks,
              [clip.trackId]: {
                ...track,
                clipIds: track.clipIds.filter((id) => id !== clipId),
              },
            },
            // Deselect in the same set() call to avoid a separate Zundo history entry
            ui: { ...state.ui, selectedClipId: null },
          }
        })
      },

      selectClip: (clipId) => {
        const state = get()
        set({ ui: { ...state.ui, selectedClipId: clipId } })
      },

      setActiveTool: (tool) => {
        const state = get()
        set({ ui: { ...state.ui, activeTool: tool } })
      },

      updateClipSettings: (clipId, patch) => {
        set((state) => {
          const existing = state.clipSettings[clipId] ?? {
            clipId,
            blur: 0,
            brightness: 0,
            contrast: 1,
            saturation: 1,
            crop: null,
            resize: null,
            speed: 1 as const,
            rotation: 0 as const,
            volume: 1.0,
            hue: 0,
            flipH: false,
            flipV: false,
          }
          return {
            clipSettings: {
              ...state.clipSettings,
              [clipId]: { ...existing, ...patch },
            },
          }
        })
      },

      setExportStatus: (status) => {
        set((state) => ({ export: { ...state.export, status } }))
      },

      setExportProgress: (progress) => {
        set((state) => ({ export: { ...state.export, progress } }))
      },

      setWaveformPeaks: (clipId, peaks) => {
        set((state) => {
          const existing = state.clips[clipId]
          if (!existing) return state
          return {
            clips: { ...state.clips, [clipId]: { ...existing, waveformPeaks: peaks } },
          }
        })
      },

      setPixelsPerSecond: (pps) => {
        const state = get()
        const clamped = Math.min(400, Math.max(5, pps))
        set({ ui: { ...state.ui, pixelsPerSecond: clamped } })
      },

      setPlayhead: (time) => {
        set((state) => ({ ui: { ...state.ui, playheadTime: Math.max(0, time) } }))
      },

      setPlaying: (isPlaying) => {
        set((state) => ({ ui: { ...state.ui, isPlaying } }))
      },
    }),
    {
      partialize: (state): TrackedState => {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { ui, export: _export, addClip, moveClip, trimClip, splitClip, deleteClip, selectClip, setActiveTool, updateClipSettings, setExportStatus, setExportProgress, setWaveformPeaks, setPixelsPerSecond, setPlayhead, setPlaying, ...tracked } = state
        return tracked
      },
      // Selecting, zooming, playing or exporting must not add an undo step
      equality: (past, current) =>
        past.tracks === current.tracks &&
        past.clips === current.clips &&
        past.clipSettings === current.clipSettings,
    },
  ),
)

/** Changes that are not the person's own edits (thumbnails, a slider still moving) stay out of undo. */
export function withoutHistory(change: () => void) {
  const { pause, resume } = useStore.temporal.getState()
  pause()
  try {
    change()
  } finally {
    resume()
  }
}
