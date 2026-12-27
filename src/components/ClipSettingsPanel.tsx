import { useState } from 'react'
import { AudioLines, Lock, RotateCcw, SlidersHorizontal, Unlock } from 'lucide-react'
import { useStore, withoutHistory } from '../store'
import type { ClipSettings } from '../store/types'
import { T } from '../texts'
import { formatClock } from '../utils/formatTime'
import { pictureBox } from '../utils/previewGeometry'
import { ICON } from './buttons'
import { NumberField, SliderField } from './fields'

type SliderKey = 'blur' | 'brightness' | 'contrast' | 'saturation' | 'volume'

const percent = (v: number) => `${Math.round(v * 100)}%`
const signed = (v: number) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`

const SLIDERS: Record<
  SliderKey,
  { label: string; min: number; max: number; step: number; start: number; format: (v: number) => string }
> = {
  brightness: { label: T.brightness, min: -1, max: 1, step: 0.05, start: 0, format: signed },
  contrast: { label: T.contrast, min: 0, max: 2, step: 0.05, start: 1, format: percent },
  saturation: { label: T.saturation, min: 0, max: 3, step: 0.05, start: 1, format: percent },
  blur: { label: T.blur, min: 0, max: 10, step: 1, start: 0, format: String },
  volume: { label: T.volume, min: 0, max: 2, step: 0.05, start: 1, format: percent },
}

const ORIGINAL: Partial<ClipSettings> = {
  blur: 0,
  brightness: 0,
  contrast: 1,
  saturation: 1,
  volume: 1,
  crop: null,
  resize: null,
}

const PANEL = 'h-full border-line bg-panel max-md:border-t md:border-l'

function Heading({ children }: { children: string }) {
  return <h3 className="px-4 pt-3.5 pb-0.5 text-sm font-semibold">{children}</h3>
}

export function ClipSettingsPanel() {
  const selectedClipId = useStore((s) => s.ui.selectedClipId)
  const clip = useStore((s) => (selectedClipId ? s.clips[selectedClipId] : undefined))
  const settings = useStore((s) => (selectedClipId ? s.clipSettings[selectedClipId] : undefined))
  const updateClipSettings = useStore((s) => s.updateClipSettings)

  // Aspect ratio lock state (on by default)
  const [aspectLocked, setAspectLocked] = useState<boolean>(true)

  if (!clip) {
    return (
      <aside aria-label={T.inspector} className={`${PANEL} flex flex-col items-center justify-center gap-3 p-6`}>
        <SlidersHorizontal size={24} className="text-faint" />
        <p className="max-w-44 text-center text-sm text-balance text-mute">{T.inspectorEmpty}</p>
      </aside>
    )
  }

  const { id: clipId, sourceWidth, sourceHeight } = clip
  const isVideo = clip.trackId === 'video'
  const { fullWidth, fullHeight, crop } = pictureBox(clip, settings)
  const isChanged =
    !!settings && (Object.keys(ORIGINAL) as (keyof ClipSettings)[]).some((k) => settings[k] !== ORIGINAL[k])

  function slider(key: SliderKey) {
    const props = SLIDERS[key]
    const set = (value: number) => updateClipSettings(clipId, { [key]: value })
    return (
      <SliderField
        key={key + clipId}
        {...props}
        value={settings?.[key] ?? props.start}
        onPreview={(value) => withoutHistory(() => set(value))}
        // One undo step for the whole move: back to where it started, then to where it ended
        onCommit={(from, to) => {
          withoutHistory(() => set(from))
          set(to)
        }}
      />
    )
  }

  function setCrop(patch: Partial<typeof crop>) {
    const next = { ...crop, ...patch }
    // Never outside the picture: ffmpeg refuses such a crop
    next.width = Math.min(next.width, fullWidth - next.x)
    next.height = Math.min(next.height, fullHeight - next.y)
    updateClipSettings(clipId, { crop: next })
  }

  function setSize(field: 'width' | 'height', value: number) {
    const ratio = sourceHeight > 0 ? sourceWidth / sourceHeight : null
    let width = field === 'width' ? value : fullWidth
    let height = field === 'height' ? value : fullHeight
    if (aspectLocked && ratio) {
      if (field === 'width') height = Math.max(2, Math.round(value / ratio))
      else width = Math.max(2, Math.round(value * ratio))
    }
    // The crop is measured on the resized picture: when it no longer fits, it starts over
    const fits = crop.x + crop.width <= width && crop.y + crop.height <= height
    updateClipSettings(clipId, { resize: { width, height }, crop: fits ? (settings?.crop ?? null) : null })
  }

  return (
    <aside aria-label={T.inspector} className={`${PANEL} overflow-y-auto pb-4`}>
      <div className="flex items-center gap-3 border-b border-line px-4 py-3">
        <div className="flex h-10 w-14 flex-none items-center justify-center overflow-hidden rounded-md bg-sound">
          {isVideo && clip.thumbnailUrls[0] ? (
            <img src={clip.thumbnailUrls[0]} alt="" className="size-full object-cover" />
          ) : (
            <AudioLines size={20} className="text-sound-wave" />
          )}
        </div>
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold">{clip.sourceFile.name}</h2>
          <p className="text-[13px] text-mute tabular-nums">
            {isVideo && `${sourceWidth}×${sourceHeight}, `}
            {formatClock(clip.endTime - clip.startTime)}
          </p>
        </div>
        {isChanged && (
          <button
            onClick={() => updateClipSettings(clipId, ORIGINAL)}
            className={`${ICON} -mr-2 ml-auto`}
            aria-label={T.reset}
            title={T.reset}
          >
            <RotateCcw size={16} />
          </button>
        )}
      </div>

      {isVideo && (
        <>
          <Heading>{T.picture}</Heading>
          {(['brightness', 'contrast', 'saturation', 'blur'] as const).map(slider)}
        </>
      )}

      <Heading>{T.sound}</Heading>
      {slider('volume')}

      {isVideo && (
        <>
          <Heading>{T.crop}</Heading>
          <div className="grid grid-cols-2 gap-2 px-4 pt-1.5">
            <NumberField label={T.x} min={0} max={fullWidth - 2} value={crop.x} onCommit={(x) => setCrop({ x })} />
            <NumberField label={T.y} min={0} max={fullHeight - 2} value={crop.y} onCommit={(y) => setCrop({ y })} />
            <NumberField label={T.width} min={2} max={fullWidth - crop.x} value={crop.width} onCommit={(width) => setCrop({ width })} />
            <NumberField label={T.height} min={2} max={fullHeight - crop.y} value={crop.height} onCommit={(height) => setCrop({ height })} />
          </div>

          <Heading>{T.resize}</Heading>
          <div className="grid grid-cols-2 gap-2 px-4 pt-1.5">
            <NumberField label={T.width} min={2} value={fullWidth} onCommit={(v) => setSize('width', v)} />
            <NumberField label={T.height} min={2} value={fullHeight} onCommit={(v) => setSize('height', v)} />
          </div>
          <button
            onClick={() => setAspectLocked(!aspectLocked)}
            aria-label={T.lockRatio}
            aria-pressed={aspectLocked}
            className="mx-2 mt-1.5 flex items-center gap-2 rounded-md px-2 py-1.5 text-[13px] text-mute hover:text-text"
          >
            {aspectLocked ? <Lock size={14} className="text-accent" /> : <Unlock size={14} />}
            {aspectLocked ? T.ratioLocked : T.ratioFree}
          </button>
        </>
      )}

    </aside>
  )
}
