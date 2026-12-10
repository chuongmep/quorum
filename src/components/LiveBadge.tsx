import { EyeCute } from '../icons'

export function LiveBadge({ viewers, connected }: { viewers: number; connected: boolean }) {
  return (
    <div className="glass flex items-center gap-2.5 rounded-full px-3.5 py-1.5 text-sm">
      <span className="relative flex h-2.5 w-2.5">
        {connected && (
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-lime opacity-70" />
        )}
        <span
          className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
            connected ? 'bg-lime' : 'bg-amber'
          }`}
        />
      </span>
      <span className="text-white/60">{connected ? 'Live' : 'Connecting'}</span>
      <span className="h-3.5 w-px bg-white/15" />
      <EyeCute size={15} className="text-white/55" />
      <span className="tabular-nums font-semibold">{viewers}</span>
    </div>
  )
}
