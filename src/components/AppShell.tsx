import { useCallback, useEffect, useState } from 'react'
import { LockKeyhole, X } from 'lucide-react'
import { TopBar } from './TopBar'
import { TimelinePanel } from './TimelinePanel'
import { DropOverlay } from './DropOverlay'
import { EmptyState } from './EmptyState'
import { Preview } from './Preview'
import { ClipSettingsPanel } from './ClipSettingsPanel'
import { ExportProgressBar } from './ExportProgressBar'
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts'
import { useFileImport } from '../hooks/useFileImport'
import { useThumbnailExtractor } from '../hooks/useThumbnailExtractor'
import { useWaveformExtractor } from '../hooks/useWaveformExtractor'
import { useExport } from '../hooks/useExport'
import { useStore } from '../store'
import { T } from '../texts'
import { fetchExampleFiles } from '../utils/example'
import { projectDuration } from '../utils/timelinePlan'
import type { ExportFormat } from '../utils/buildFilterGraph'
import { ICON } from './buttons'

const opensWithExample = () => new URLSearchParams(window.location.search).has('exemplu')

/** A finished file belongs to the film it was made from: after any change, "Descarcă" becomes "Exportă" again. */
function forgetOldExport() {
  const { export: state, setExportStatus, setExportProgress } = useStore.getState()
  if (state.status !== 'done' && state.status !== 'error') return
  setExportStatus('idle')
  setExportProgress(0)
}

let exampleRequested = false

export function AppShell() {
  useKeyboardShortcuts()
  const { showOverlay, fileInputRef, openFilePicker, handleFileInputChange, importFiles, notice, setNotice } =
    useFileImport()
  useThumbnailExtractor()
  useWaveformExtractor()
  const hasClips = useStore((s) => Object.keys(s.clips).length > 0)
  const { runExport, cancelExport, performDownload } = useExport()
  const [exportFormat, setExportFormat] = useState<ExportFormat>('mp4')
  const [isLoadingExample, setIsLoadingExample] = useState(opensWithExample)
  const isExporting = useStore((s) => s.export.status === 'rendering')

  const loadExample = useCallback(async () => {
    setIsLoadingExample(true)
    try {
      await importFiles(await fetchExampleFiles())
      const { tracks, clips, selectClip, setPlayhead, updateClipSettings } = useStore.getState()
      const [first] = tracks.video.clipIds
      const [music] = tracks.audio.clipIds
      if (first) updateClipSettings(first, { contrast: 1.1, saturation: 1.1 })
      if (music) updateClipSettings(music, { volume: 0.8 })
      selectClip(first ?? null)
      setPlayhead(projectDuration(clips) / 2)
      // The example is where the person starts from, not something they did
      useStore.temporal.getState().clear()
    } catch (err) {
      console.error('Example failed to load:', err)
      setNotice(T.exampleFailed)
    } finally {
      setIsLoadingExample(false)
    }
  }, [importFiles, setNotice])

  useEffect(() => {
    if (!opensWithExample() || exampleRequested) return
    exampleRequested = true
    void Promise.resolve().then(loadExample)
  }, [loadExample])

  useEffect(
    () =>
      useStore.subscribe((state, prev) => {
        const isSame =
          state.clipSettings === prev.clipSettings &&
          (state.clips === prev.clips ||
            Object.keys(state.clips).every((id) => {
              const [a, b] = [state.clips[id], prev.clips[id]]
              return b && a.startTime === b.startTime && a.endTime === b.endTime && a.trimStart === b.trimStart
            }))
        if (!isSame || Object.keys(state.clips).length !== Object.keys(prev.clips).length) forgetOldExport()
      }),
    [],
  )

  const locked = isExporting ? 'pointer-events-none opacity-50' : ''

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <TopBar
        onImportClick={openFilePicker}
        fileInputRef={fileInputRef}
        onFileInputChange={handleFileInputChange}
        exportFormat={exportFormat}
        onExportFormatChange={(format) => {
          setExportFormat(format)
          forgetOldExport()
        }}
        onExport={() => void runExport(exportFormat)}
        onCancel={cancelExport}
        onDownload={performDownload}
      />
      <ExportProgressBar />
      {notice && (
        <div role="alert" className="flex flex-none items-center justify-between gap-3 border-b border-line bg-raised py-1 pr-2 pl-4 text-sm">
          {notice}
          <button onClick={() => setNotice(null)} className={ICON} aria-label={T.close}>
            <X size={17} />
          </button>
        </div>
      )}
      <div
        inert={isExporting}
        className={`grid min-h-0 flex-1 md:grid-cols-[minmax(0,1fr)_280px] md:grid-rows-[minmax(0,1fr)_auto] ${
          hasClips ? 'max-md:grid-rows-[calc(56.25vw+10px)_auto_minmax(0,1fr)]' : 'max-md:grid-rows-[minmax(0,1fr)_auto]'
        } grid-cols-[minmax(0,1fr)] transition-opacity ${locked}`}
      >
        <main className="min-h-0 min-w-0">
          {hasClips ? (
            <Preview />
          ) : (
            <EmptyState onPick={openFilePicker} onExample={() => void loadExample()} isLoading={isLoadingExample} />
          )}
        </main>
        <div className={`min-h-0 max-md:order-3 ${hasClips ? '' : 'max-md:hidden'}`}>
          <ClipSettingsPanel />
        </div>
        <div className="min-w-0 max-md:order-2 md:col-span-2">
          <TimelinePanel />
        </div>
      </div>
      {hasClips && (
        <p className="flex flex-none items-center justify-center gap-2 border-t border-line bg-panel px-3 py-2 text-[13px] text-mute lg:hidden">
          <LockKeyhole size={14} className="flex-none text-accent" />
          {T.privacy}
        </p>
      )}
      <DropOverlay visible={showOverlay} />
    </div>
  )
}
