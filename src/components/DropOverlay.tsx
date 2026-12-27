import { Upload } from 'lucide-react'
import { T } from '../texts'

interface DropOverlayProps {
  visible: boolean
}

export function DropOverlay({ visible }: DropOverlayProps) {
  return (
    <div
      aria-hidden={!visible}
      className={`fixed inset-0 z-50 transition-opacity duration-150 ${
        visible ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
      }`}
    >
      <div className="absolute inset-0 bg-base/90" />
      <div className="absolute inset-4 flex flex-col items-center justify-center gap-4 rounded-xl border-2 border-dashed border-accent md:inset-6">
        <Upload size={44} className="text-accent" />
        <p className="text-xl font-semibold">{T.dropHere}</p>
      </div>
    </div>
  )
}
