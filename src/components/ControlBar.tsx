import {
  Maximize2,
  MousePointer2,
  Pause,
  Play,
  Redo2,
  Scissors,
  SkipBack,
  SquareSplitHorizontal,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { useStore } from '../store'
import { useTemporalStore } from '../hooks/useTemporalStore'
import { T } from '../texts'
import { formatTimecode } from '../utils/formatTime'
import { projectDuration } from '../utils/timelinePlan'
import { seek, splitAtPlayhead, togglePlay } from '../utils/transport'
import { ICON } from './buttons'

function Timecode() {
  const time = useStore((s) => s.ui.playheadTime)
  const duration = useStore((s) => projectDuration(s.clips))
  return (
    <span className="text-sm whitespace-nowrap tabular-nums">
      <span className="font-semibold">{formatTimecode(time)}</span>
      <span className="text-faint"> / {formatTimecode(duration)}</span>
    </span>
  )
}

interface ControlBarProps {
  onZoomIn: () => void
  onZoomOut: () => void
  onFit: () => void
}

export function ControlBar({ onZoomIn, onZoomOut, onFit }: ControlBarProps) {
  const hasClips = useStore((s) => Object.keys(s.clips).length > 0)
  const isPlaying = useStore((s) => s.ui.isPlaying)
  const activeTool = useStore((s) => s.ui.activeTool)
  const setActiveTool = useStore((s) => s.setActiveTool)
  const selectedClipId = useStore((s) => s.ui.selectedClipId)
  const deleteClip = useStore((s) => s.deleteClip)
  const canUndo = useTemporalStore((s) => s.pastStates.length > 0)
  const canRedo = useTemporalStore((s) => s.futureStates.length > 0)

  const tool = (id: 'select' | 'blade', label: string, key: string, Icon: typeof Scissors) => (
    <button
      onClick={() => setActiveTool(id)}
      aria-pressed={activeTool === id}
      aria-label={label}
      title={`${label} (${key})`}
      className={`inline-flex h-8 items-center gap-2 rounded-md px-2.5 text-sm font-medium transition-colors ${
        activeTool === id ? 'bg-raised-hover text-text' : 'text-mute hover:text-text'
      }`}
    >
      <Icon size={16} className={activeTool === id ? 'text-accent' : ''} />
      <span className="hidden lg:inline">{label}</span>
    </button>
  )

  return (
    <div className="grid flex-none grid-cols-[1fr_auto] items-center gap-x-2 gap-y-1.5 border-b border-line px-2 py-1.5 md:grid-cols-[1fr_auto_1fr] md:px-3">
      <div className="order-3 col-span-2 flex items-center gap-1 md:order-1 md:col-span-1">
        <div className="mr-1 flex rounded-lg bg-raised p-0.5">
          {tool('select', T.toolSelect, 'V', MousePointer2)}
          {tool('blade', T.toolBlade, 'B', Scissors)}
        </div>
        <button onClick={splitAtPlayhead} disabled={!hasClips} className={ICON} aria-label={T.splitHere} title={`${T.splitHere} (S)`}>
          <SquareSplitHorizontal size={18} />
        </button>
        <button
          onClick={() => selectedClipId && deleteClip(selectedClipId)}
          disabled={!selectedClipId}
          className={ICON}
          aria-label={T.delete}
          title={T.delete}
        >
          <Trash2 size={18} />
        </button>
        <span className="mx-1 h-5 w-px bg-line" />
        <button onClick={() => useStore.temporal.getState().undo()} disabled={!canUndo} className={ICON} aria-label={T.undo} title={T.undo}>
          <Undo2 size={18} />
        </button>
        <button onClick={() => useStore.temporal.getState().redo()} disabled={!canRedo} className={ICON} aria-label={T.redo} title={T.redo}>
          <Redo2 size={18} />
        </button>
      </div>

      <div className="order-1 flex items-center gap-1 md:order-2">
        <button onClick={() => seek(0)} disabled={!hasClips} className={ICON} aria-label={T.toStart} title={T.toStart}>
          <SkipBack size={18} />
        </button>
        <button
          onClick={togglePlay}
          disabled={!hasClips}
          aria-label={isPlaying ? T.pause : T.play}
          title={isPlaying ? T.pause : T.play}
          className="mr-2 inline-flex size-10 flex-none items-center justify-center rounded-full bg-text text-base transition-opacity enabled:hover:opacity-85 disabled:opacity-35"
        >
          {isPlaying ? (
            <Pause size={18} className="fill-base stroke-base" />
          ) : (
            <Play size={18} className="translate-x-px fill-base stroke-base" />
          )}
        </button>
        <Timecode />
      </div>

      <div className="order-2 flex items-center justify-end gap-0.5 md:order-3">
        <button onClick={onZoomOut} className={ICON} aria-label={T.zoomOut} title={T.zoomOut}>
          <ZoomOut size={18} />
        </button>
        <button onClick={onZoomIn} className={ICON} aria-label={T.zoomIn} title={T.zoomIn}>
          <ZoomIn size={18} />
        </button>
        <button onClick={onFit} className={ICON} aria-label={T.zoomFit} title={T.zoomFit}>
          <Maximize2 size={17} />
        </button>
      </div>
    </div>
  )
}
