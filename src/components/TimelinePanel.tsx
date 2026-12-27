import { useMemo, useCallback, useEffect, useRef, useState } from 'react'
import { AudioLines, Film } from 'lucide-react'
import { Timeline } from '@xzdarcy/react-timeline-editor'
import type { TimelineRow, TimelineAction, TimelineEffect } from '@xzdarcy/timeline-engine'
import type { TimelineState } from '@xzdarcy/react-timeline-editor'
import '@xzdarcy/react-timeline-editor/dist/react-timeline-editor.css'
import { useStore } from '../store'
import { T } from '../texts'
import { ROW_HEIGHT, deriveEditorData } from '../utils/deriveEditorData'
import { formatClock } from '../utils/formatTime'
import { projectDuration } from '../utils/timelinePlan'
import { seek } from '../utils/transport'
import { ClipAction } from './ClipAction'
import { ControlBar } from './ControlBar'

const effects: Record<string, TimelineEffect> = { default: { id: 'default' } }

const START_LEFT = 14
const RULER_HEIGHT = 32
const ZOOM_FACTOR = 1.25
const MIN_PPS = 5
const MAX_PPS = 400
const DEFAULT_PPS = 100
const MIN_LABEL_PX = 80

const TIME_INTERVALS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600]

function niceTimeInterval(pps: number): number {
  const minSeconds = MIN_LABEL_PX / pps
  return TIME_INTERVALS.find((n) => n >= minSeconds) ?? 600
}

const TRACKS = [
  { id: 'video', label: T.trackVideo, Icon: Film },
  { id: 'audio', label: T.trackAudio, Icon: AudioLines },
] as const

export function TimelinePanel() {
  const tracks = useStore((s) => s.tracks)
  const clips = useStore((s) => s.clips)
  const selectedClipId = useStore((s) => s.ui.selectedClipId)
  const activeTool = useStore((s) => s.ui.activeTool)
  const pixelsPerSecond = useStore((s) => s.ui.pixelsPerSecond)
  const moveClip = useStore((s) => s.moveClip)
  const trimClip = useStore((s) => s.trimClip)
  const splitClip = useStore((s) => s.splitClip)
  const selectClip = useStore((s) => s.selectClip)
  const setPixelsPerSecond = useStore((s) => s.setPixelsPerSecond)

  const areaRef = useRef<HTMLDivElement>(null)
  const timelineRef = useRef<TimelineState>(null)
  const scrollLeftRef = useRef(0)
  const pressedOnClipRef = useRef(false)
  const [resizingId, setResizingId] = useState<string | null>(null)
  // Until somebody zooms by hand, every new clip brings the whole film back in sight
  const autoFitRef = useRef(true)

  const editorData = useMemo(
    () => deriveEditorData(tracks, clips, selectedClipId, resizingId),
    [tracks, clips, selectedClipId, resizingId],
  )

  const handleActionMoveEnd = useCallback(
    (params: { action: TimelineAction; row: TimelineRow; start: number; end: number }) => {
      moveClip(params.action.id, params.start, params.end)
    },
    [moveClip],
  )

  const handleActionResizeStart = useCallback(
    (params: { action: TimelineAction }) => setResizingId(params.action.id),
    [],
  )

  const handleActionResizeEnd = useCallback(
    (params: { action: TimelineAction; row: TimelineRow; start: number; end: number; dir: 'right' | 'left' }) => {
      setResizingId(null)
      trimClip(params.action.id, params.start, params.end)
    },
    [trimClip],
  )

  const handleClickAction = useCallback(
    (_e: React.MouseEvent, param: { action: TimelineAction; row: TimelineRow; time: number }) => {
      if (activeTool === 'blade') {
        splitClip(param.action.id, param.time)
      } else {
        selectClip(param.action.id)
      }
    },
    [activeTool, splitClip, selectClip],
  )

  const handleClickRow = useCallback(
    (_e: React.MouseEvent, param: { time: number }) => {
      // The library reports clicks on a clip, and drags that end outside it, as clicks on the row too
      if (pressedOnClipRef.current) return
      selectClip(null)
      seek(param.time)
    },
    [selectClip],
  )

  const cursorClass = activeTool === 'blade' ? 'cursor-crosshair' : 'cursor-pointer'

  const getActionRender = useCallback(
    (action: TimelineAction) => {
      const clip = clips[action.id]
      if (!clip) return null
      return (
        <ClipAction clip={clip} isSelected={selectedClipId === clip.id} cursorClass={cursorClass} view={action} />
      )
    },
    [clips, selectedClipId, cursorClass],
  )

  const fit = useCallback(() => {
    const width = areaRef.current?.offsetWidth ?? 0
    if (width <= 0) return
    const duration = projectDuration(useStore.getState().clips)
    setPixelsPerSecond(duration > 0 ? (width - START_LEFT - 20) / duration : DEFAULT_PPS)
    timelineRef.current?.setScrollLeft(0)
  }, [setPixelsPerSecond])

  const zoom = useCallback(
    (factor: number) => {
      autoFitRef.current = false
      setPixelsPerSecond(useStore.getState().ui.pixelsPerSecond * factor)
    },
    [setPixelsPerSecond],
  )

  // The playhead lives in the store; the library only shows it
  useEffect(
    () =>
      useStore.subscribe((state, prev) => {
        if (Object.keys(state.clips).length > Object.keys(prev.clips).length && autoFitRef.current) fit()

        const time = state.ui.playheadTime
        if (time === prev.ui.playheadTime) return
        timelineRef.current?.setTime(time)
        const area = areaRef.current
        if (!state.ui.isPlaying || !area) return
        const x = START_LEFT + time * state.ui.pixelsPerSecond - scrollLeftRef.current
        if (x > area.offsetWidth - 40 || x < 0) {
          timelineRef.current?.setScrollLeft(START_LEFT + time * state.ui.pixelsPerSecond - 40)
        }
      }),
    [fit],
  )

  // Ctrl or Cmd + wheel zooms around the pointer. React's own wheel listener cannot stop the page from zooming too
  useEffect(() => {
    const area = areaRef.current
    if (!area) return
    const handleWheel = (e: WheelEvent) => {
      if (!e.metaKey && !e.ctrlKey) return
      e.preventDefault()
      const x = e.clientX - area.getBoundingClientRect().left
      const oldPps = useStore.getState().ui.pixelsPerSecond
      const time = (x + scrollLeftRef.current - START_LEFT) / oldPps
      const newPps = Math.min(MAX_PPS, Math.max(MIN_PPS, oldPps * (e.deltaY < 0 ? ZOOM_FACTOR : 1 / ZOOM_FACTOR)))
      zoom(newPps / oldPps)
      timelineRef.current?.setScrollLeft(Math.max(0, time * newPps + START_LEFT - x))
    }
    area.addEventListener('wheel', handleWheel, { passive: false })
    return () => area.removeEventListener('wheel', handleWheel)
  }, [zoom])

  const interval = niceTimeInterval(pixelsPerSecond)

  return (
    <section aria-label={T.timeline} className="border-t border-line bg-panel">
      <ControlBar
        onZoomIn={() => zoom(ZOOM_FACTOR)}
        onZoomOut={() => zoom(1 / ZOOM_FACTOR)}
        onFit={() => {
          autoFitRef.current = true
          fit()
        }}
      />
      <div className="flex" style={{ height: RULER_HEIGHT + ROW_HEIGHT.video + ROW_HEIGHT.audio + 6 }}>
        <div className="w-10 flex-none border-r border-line md:w-28" style={{ paddingTop: RULER_HEIGHT }}>
          {TRACKS.map(({ id, label, Icon }) => (
            <div
              key={id}
              className="flex items-center justify-center gap-2.5 border-t border-line text-sm font-medium md:justify-start md:px-4"
              style={{ height: ROW_HEIGHT[id] }}
              title={label}
            >
              <Icon size={17} className={id === 'audio' ? 'text-sound-wave' : 'text-mute'} />
              <span className="max-md:sr-only">{label}</span>
            </div>
          ))}
        </div>
        <div
          ref={areaRef}
          className="relative min-w-0 flex-1"
          onPointerDownCapture={(e) => {
            pressedOnClipRef.current = !!(e.target as HTMLElement).closest('.timeline-editor-action, .timeline-editor-cursor')
          }}
        >
          <Timeline
            ref={timelineRef}
            editorData={editorData}
            effects={effects}
            autoScroll={true}
            dragLine={true}
            startLeft={START_LEFT}
            scale={interval}
            scaleWidth={interval * pixelsPerSecond}
            getScaleRender={(scale) => formatClock(scale)}
            onScroll={({ scrollLeft }) => {
              scrollLeftRef.current = scrollLeft
            }}
            onActionMoveEnd={handleActionMoveEnd}
            onActionResizeStart={handleActionResizeStart}
            onActionResizeEnd={handleActionResizeEnd}
            onClickActionOnly={handleClickAction}
            onClickRow={handleClickRow}
            onClickTimeArea={(time) => {
              seek(time)
              return false
            }}
            onCursorDrag={seek}
            getActionRender={getActionRender}
            style={{ height: '100%', width: '100%' }}
          />
          {Object.keys(clips).length === 0 && (
            <p
              className="pointer-events-none absolute left-8 flex items-center text-sm text-faint"
              style={{ top: RULER_HEIGHT, height: ROW_HEIGHT.video }}
            >
              {T.timelineEmpty}
            </p>
          )}
        </div>
      </div>
    </section>
  )
}
