import { useStore } from '../store'
import { T } from '../texts'

export function ExportProgressBar() {
  const status = useStore((s) => s.export.status)
  const progress = useStore((s) => s.export.progress)

  if (status === 'idle') return null

  const text = {
    rendering: progress === 0 ? T.exportPreparing : `${T.exportRunning}: ${progress}%`,
    done: T.exportDone,
    error: T.exportFailed,
  }[status]

  return (
    <div className="flex-none border-b border-line bg-panel" role="status">
      <p className={`px-4 py-2 text-sm tabular-nums ${status === 'error' ? 'text-danger' : 'text-text'}`}>{text}</p>
      {status === 'rendering' && (
        <div className="h-[3px] bg-raised">
          <div
            className={`h-full bg-accent transition-all duration-300 ease-out ${progress === 0 ? 'animate-pulse' : ''}`}
            style={{ width: `${Math.max(3, progress)}%` }}
          />
        </div>
      )}
    </div>
  )
}
