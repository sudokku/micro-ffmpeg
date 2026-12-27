import { useRef, useState } from 'react'

interface SliderFieldProps {
  label: string
  min: number
  max: number
  step: number
  /** The untouched value, where the filled part of the track begins. */
  start: number
  value: number
  format: (value: number) => string
  /** While the slider moves: show it, without an undo step. */
  onPreview: (value: number) => void
  /** Let go: `from` is the value before the move. */
  onCommit: (from: number, to: number) => void
}

export function SliderField({ label, min, max, step, start, value, format, onPreview, onCommit }: SliderFieldProps) {
  const fromRef = useRef<number | null>(null)

  const at = (v: number) => `${((v - min) / (max - min)) * 100}%`

  function commit() {
    if (fromRef.current !== null && fromRef.current !== value) onCommit(fromRef.current, value)
    fromRef.current = null
  }

  return (
    <label className="block px-4 pt-1.5 pb-0.5">
      <span className="flex justify-between text-[13px]">
        <span className="text-mute">{label}</span>
        <span className="tabular-nums">{format(value)}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => {
          fromRef.current ??= value
          onPreview(parseFloat(e.target.value))
        }}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
        className="slider"
        style={{ '--from': at(Math.min(start, value)), '--to': at(Math.max(start, value)) } as React.CSSProperties}
      />
    </label>
  )
}

interface NumberFieldProps {
  label: string
  min: number
  max?: number
  value: number
  onCommit: (value: number) => void
}

/** Takes effect on Enter or when left, so half-typed numbers never reach the clip. */
export function NumberField({ label, min, max = 7680, value, onCommit }: NumberFieldProps) {
  const [draft, setDraft] = useState<string | null>(null)

  function commit() {
    const parsed = parseInt(draft ?? '', 10)
    if (!isNaN(parsed)) {
      const next = Math.min(max, Math.max(min, parsed))
      if (next !== value) onCommit(next)
    }
    setDraft(null)
  }

  return (
    <label className="flex h-9 min-w-0 items-center gap-2 rounded-lg bg-raised px-2.5 text-[13px] focus-within:ring-2 focus-within:ring-accent">
      <span className="text-mute">{label}</span>
      <input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={draft ?? value}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
        className="plain w-full min-w-0 bg-transparent text-right tabular-nums outline-none"
      />
    </label>
  )
}
