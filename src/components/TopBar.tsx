import { ChevronDown, Download, LockKeyhole, Plus } from 'lucide-react'
import type { ExportFormat } from '../utils/buildFilterGraph'
import { useStore } from '../store'
import { T } from '../texts'
import { Logo } from './Logo'
import { PRIMARY, SECONDARY } from './buttons'

interface TopBarProps {
  onImportClick?: () => void
  fileInputRef?: React.RefObject<HTMLInputElement | null>
  onFileInputChange?: (e: React.ChangeEvent<HTMLInputElement>) => void
  exportFormat?: ExportFormat
  onExportFormatChange?: (format: ExportFormat) => void
  onExport?: () => void
  onCancel?: () => void
  onDownload?: () => void
}

export function TopBar({
  onImportClick,
  fileInputRef,
  onFileInputChange,
  exportFormat,
  onExportFormatChange,
  onExport,
  onCancel,
  onDownload,
}: TopBarProps) {
  const exportStatus = useStore((s) => s.export.status)
  const hasVideo = useStore((s) => s.tracks.video.clipIds.length > 0)
  const isRendering = exportStatus === 'rendering'

  return (
    <header className="flex h-14 flex-none items-center justify-between gap-3 border-b border-line bg-panel px-3 md:px-4">
      <div className="flex min-w-0 items-center gap-5">
        <div className="flex items-center gap-2.5">
          <Logo />
          <span className="hidden text-[17px] tracking-[-0.01em] sm:block">
            <span className="text-mute">micro-</span>
            <span className="font-bold">ffmpeg</span>
          </span>
        </div>
        <p className="hidden items-center gap-2 text-sm text-mute lg:flex" title={T.privacyLong}>
          <LockKeyhole size={15} className="flex-none text-accent" />
          {T.privacy}
        </p>
      </div>

      <div className="flex items-center gap-2">
        {onImportClick && (
          <>
            <button
              onClick={onImportClick}
              disabled={isRendering}
              className={`${SECONDARY} h-9 px-2.5 sm:px-3.5`}
              aria-label={T.import}
            >
              <Plus size={17} />
              <span className="hidden sm:inline">{T.import}</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="video/*,audio/*,.mkv"
              multiple
              className="hidden"
              onChange={onFileInputChange}
            />
          </>
        )}

        <div className="relative">
          <select
            value={exportFormat ?? 'mp4'}
            onChange={(e) => onExportFormatChange?.(e.target.value as ExportFormat)}
            disabled={isRendering}
            aria-label={T.format}
            className="h-9 appearance-none rounded-lg bg-raised pr-8 pl-3 text-sm font-medium hover:bg-raised-hover disabled:opacity-45"
          >
            <option value="mp4">MP4 / H.264</option>
            <option value="webm">WebM / VP8</option>
            <option value="mov">MOV / H.264</option>
            <option value="gif">GIF</option>
          </select>
          <ChevronDown size={15} className="pointer-events-none absolute top-2.5 right-2.5 text-mute" />
        </div>

        {isRendering ? (
          <button onClick={onCancel} className={`${SECONDARY} h-9 px-4`}>
            {T.cancel}
          </button>
        ) : exportStatus === 'done' ? (
          <button onClick={onDownload} className={`${PRIMARY} h-9 px-4`}>
            <Download size={17} />
            {T.download}
          </button>
        ) : (
          <button
            onClick={onExport}
            disabled={!hasVideo}
            title={hasVideo ? undefined : T.exportNeedsVideo}
            className={`${PRIMARY} h-9 px-4`}
          >
            {T.export}
          </button>
        )}
      </div>
    </header>
  )
}
