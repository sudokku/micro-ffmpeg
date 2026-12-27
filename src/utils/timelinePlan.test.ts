import { describe, it, expect } from 'vitest'
import type { Clip } from '../store/types'
import { outputSize, planVideo, projectDuration, sourceTimeAt, videoClipAt } from './timelinePlan'

function clip(id: string, startTime: number, endTime: number, more: Partial<Clip> = {}): Clip {
  return {
    id,
    trackId: 'video',
    sourceFile: new File([], `${id}.mp4`),
    sourceDuration: endTime - startTime,
    sourceWidth: 1280,
    sourceHeight: 720,
    startTime,
    endTime,
    trimStart: 0,
    trimEnd: endTime - startTime,
    color: '#fff',
    thumbnailUrls: [],
    waveformPeaks: null,
    ...more,
  }
}
const byId = (...list: Clip[]) => Object.fromEntries(list.map((c) => [c.id, c]))

describe('planVideo', () => {
  it('follows the position on the timeline, not the order of import', () => {
    const plan = planVideo(byId(clip('late', 4, 8), clip('early', 0, 4)))
    expect(plan.map((s) => s.clipId)).toEqual(['early', 'late'])
  })

  it('keeps gaps, including the one at the start', () => {
    const plan = planVideo(byId(clip('a', 1, 3), clip('b', 5, 6)))
    expect(plan).toEqual([
      { clipId: null, start: 0, end: 1 },
      { clipId: 'a', start: 1, end: 3 },
      { clipId: null, start: 3, end: 5 },
      { clipId: 'b', start: 5, end: 6 },
    ])
  })

  it('puts the clip that starts later on top when two overlap', () => {
    const plan = planVideo(byId(clip('a', 0, 10), clip('b', 3, 5)))
    expect(plan).toEqual([
      { clipId: 'a', start: 0, end: 3 },
      { clipId: 'b', start: 3, end: 5 },
      { clipId: 'a', start: 5, end: 10 },
    ])
  })

  it('goes black when the sound is longer than the picture', () => {
    const plan = planVideo(byId(clip('a', 0, 4), clip('m', 0, 6, { trackId: 'audio' })))
    expect(plan[1]).toEqual({ clipId: null, start: 4, end: 6 })
  })

  it('is empty without a video clip', () => {
    expect(planVideo(byId(clip('m', 0, 6, { trackId: 'audio' })))).toEqual([])
  })
})

describe('timeline helpers', () => {
  it('finds the visible clip and its moment in the source', () => {
    const clips = byId(clip('a', 0, 4), clip('b', 4, 8, { trimStart: 2 }))
    const seen = videoClipAt(clips, 5)
    expect(seen?.id).toBe('b')
    expect(sourceTimeAt(seen!, 5)).toBe(3)
    expect(sourceTimeAt(seen!, 5, 2)).toBe(4)
    expect(videoClipAt(clips, 8)).toBeNull()
  })

  it('measures the film and rounds its size to even numbers', () => {
    const clips = byId(clip('b', 4, 9), clip('a', 0, 4, { sourceWidth: 641, sourceHeight: 361 }))
    expect(projectDuration(clips)).toBe(9)
    expect(outputSize(clips)).toEqual({ width: 642, height: 362 })
  })
})
