import { useEffect, useRef } from 'react'
import { useStore, withoutHistory } from '../store'
import { getFilmstrip } from '../utils/filmstrip'

export function useThumbnailExtractor() {
  const seenRef = useRef<Set<string>>(new Set())

  useEffect(() => {
    const seen = seenRef.current

    async function extract(clipId: string, file: File, duration: number) {
      try {
        const urls = await getFilmstrip(file, duration)
        withoutHistory(() =>
          useStore.setState((prev) => {
            const clip = prev.clips[clipId]
            if (!clip) return prev
            return { clips: { ...prev.clips, [clipId]: { ...clip, thumbnailUrls: urls } } }
          }),
        )
        // Undo can bring back a clip from before its thumbnails: let it ask again (the strip is kept)
        seen.delete(clipId)
      } catch (err) {
        console.error(`Thumbnail extraction failed for clip ${clipId}:`, err)
      }
    }

    return useStore.subscribe((state) => {
      for (const id of state.tracks.video.clipIds) {
        const clip = state.clips[id]
        if (!clip || clip.thumbnailUrls.length > 0 || seen.has(id)) continue
        seen.add(id)
        void extract(id, clip.sourceFile, clip.sourceDuration)
      }
    })
  }, [])
}
