import { FolderOpen, LoaderCircle, LockKeyhole, Play } from 'lucide-react'
import { T } from '../texts'
import { Logo } from './Logo'
import { PRIMARY, SECONDARY } from './buttons'

interface EmptyStateProps {
  onPick: () => void
  onExample: () => void
  isLoading: boolean
}

export function EmptyState({ onPick, onExample, isLoading }: EmptyStateProps) {
  return (
    <div className="h-full bg-well p-2.5 md:p-4">
      <div className="flex h-full flex-col items-center justify-center gap-6 rounded-xl border-2 border-dashed border-[#3a3a40] px-5 text-center">
        <Logo size={56} />
        <div className="space-y-2">
          <h1 className="text-xl font-semibold text-balance md:text-2xl">{T.emptyTitle}</h1>
          <p className="text-[15px] text-pretty text-mute">{T.emptyText}</p>
        </div>
        <div className="flex flex-wrap justify-center gap-2.5">
          <button onClick={onPick} className={`${PRIMARY} h-11 px-5`}>
            <FolderOpen size={18} />
            {T.emptyPick}
          </button>
          <button onClick={onExample} disabled={isLoading} className={`${SECONDARY} h-11 px-5`}>
            {isLoading ? <LoaderCircle size={18} className="animate-spin" /> : <Play size={18} />}
            {isLoading ? T.exampleLoading : T.emptyExample}
          </button>
        </div>
        <p className="flex items-start gap-2 text-sm text-pretty text-mute">
          <LockKeyhole size={16} className="mt-0.5 flex-none text-accent" />
          <span>
            {T.privacy}. {T.privacyLong}
          </span>
        </p>
      </div>
    </div>
  )
}
