import { Link } from 'react-router-dom'
import { Quo } from '../icons'

export function Logo({ size = 36, to = '/' }: { size?: number; to?: string | null }) {
  const mark = (
    <span className="inline-flex items-center gap-2.5">
      <Quo size={size} className="animate-[float_7s_ease-in-out_infinite]" />
      <span className="display text-[1.35rem] font-extrabold tracking-tight">
        Quo<span className="text-violet-soft">rum</span>
      </span>
    </span>
  )
  return to ? <Link to={to} className="no-underline text-white">{mark}</Link> : mark
}
