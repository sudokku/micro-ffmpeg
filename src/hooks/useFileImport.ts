import { useState, useCallback, useRef, useEffect } from 'react'
import { useStore } from '../store'
import { T } from '../texts'

const VIDEO_EXT = /\.(mp4|m4v|mov|webm|mkv|avi|ogv|3gp|ts)$/i
const AUDIO_EXT = /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac)$/i

/** Some systems hand over files without a type (often .mkv): then the extension decides. */
function getTrackId(file: File): 'video' | 'audio' | null {
  if (file.type.startsWith('video/') || (!file.type && VIDEO_EXT.test(file.name))) return 'video'
  if (file.type.startsWith('audio/') || (!file.type && AUDIO_EXT.test(file.name))) return 'audio'
  return null
}

function getFileMetadata(
  file: File,
  isVideo: boolean,
): Promise<{ duration: number; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const el = document.createElement(isVideo ? 'video' : 'audio')
    el.preload = 'metadata'
    const finish = () => {
      const { duration } = el
      const { videoWidth: width = 0, videoHeight: height = 0 } = el as HTMLVideoElement
      URL.revokeObjectURL(url)
      if (Number.isFinite(duration) && duration > 0) resolve({ duration, width, height })
      else reject(new Error(`No duration in ${file.name}`))
    }
    el.onloadedmetadata = () => {
      if (Number.isFinite(el.duration)) return finish()
      // Recordings made in a browser carry no duration; jumping to the end makes it known
      el.ondurationchange = () => Number.isFinite(el.duration) && finish()
      el.currentTime = Number.MAX_SAFE_INTEGER
    }
    el.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error(`Failed to read metadata for ${file.name}`))
    }
    el.src = url
  })
}

export function useFileImport() {
  const [showOverlay, setShowOverlay] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [notice, setNotice] = useState<string | null>(null)

  // One after another, so the clips land on the timeline in the order they were chosen
  const importFiles = useCallback(async (files: FileList | File[]) => {
    setNotice(null)
    for (const file of Array.from(files)) {
      const trackId = getTrackId(file)
      try {
        if (!trackId) throw new Error(`Unsupported type: ${file.type || file.name}`)
        const { duration, width, height } = await getFileMetadata(file, trackId === 'video')
        useStore.getState().addClip(file, trackId, duration, width, height)
      } catch (err) {
        console.error('Import failed:', err)
        setNotice(T.unsupportedFile(file.name))
      }
    }
  }, [])

  useEffect(() => {
    const handleDragOver = (e: DragEvent) => {
      e.preventDefault()
      if (e.dataTransfer?.types.includes('Files')) {
        setShowOverlay(true)
      }
    }
    const handleDragLeave = (e: DragEvent) => {
      // Only hide overlay when leaving the window entirely
      if (e.relatedTarget === null) {
        setShowOverlay(false)
      }
    }
    const handleDrop = (e: DragEvent) => {
      e.preventDefault()
      setShowOverlay(false)
      if (e.dataTransfer?.files) {
        void importFiles(Array.from(e.dataTransfer.files))
      }
    }

    window.addEventListener('dragover', handleDragOver)
    window.addEventListener('dragleave', handleDragLeave)
    window.addEventListener('drop', handleDrop)
    return () => {
      window.removeEventListener('dragover', handleDragOver)
      window.removeEventListener('dragleave', handleDragLeave)
      window.removeEventListener('drop', handleDrop)
    }
  }, [importFiles])

  const openFilePicker = useCallback(() => {
    fileInputRef.current?.click()
  }, [])

  const handleFileInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files) {
        void importFiles(Array.from(e.target.files))
        e.target.value = '' // reset so same file can be re-imported
      }
    },
    [importFiles],
  )

  return { showOverlay, fileInputRef, openFilePicker, handleFileInputChange, importFiles, notice, setNotice }
}
