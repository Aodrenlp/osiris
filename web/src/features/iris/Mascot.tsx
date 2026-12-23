// Iris: the mascot as a component. One drawing (sprite.ts), two looks: blue with the star in light, green with its
// sprout in dark (styles/mascot.css follows html.dark).
import { cn } from '@/lib/utils'
import { SPRITE } from './sprite'

export type Eyes = 'open' | 'blink' | 'happy' | 'wide' | 'sleep'

export type MascotPose = {
  eyes?: Eyes
  /** where the eyes look, in cells */
  look?: [number, number]
  /** arms: offset in cells */
  armL?: [number, number]
  armR?: [number, number]
  walking?: boolean
}

const EYE_X = [7, 12]

function eyePath(eyes: Eyes, x: number) {
  if (eyes === 'happy') return `M${x} 14h1v1h-1zM${x - 1} 15h1v1h-1zM${x + 1} 15h1v1h-1z`
  if (eyes === 'blink' || eyes === 'sleep') return `M${x - 1} 15h3v1h-3z`
  if (eyes === 'wide') return `M${x - 0.5} 13h2v3h-2z`
  return `M${x} 14h1v2h-1z`
}

const move = (d?: [number, number]) => (d ? { transform: `translate(${d[0]}px, ${d[1]}px)` } : undefined)

export function Mascot({ eyes = 'open', look, armL, armR, walking, className }: MascotPose & { className?: string }) {
  return (
    <svg viewBox="0 0 20 21" shapeRendering="crispEdges" overflow="visible" aria-hidden className={cn('mx-mascot', walking && 'mx-mascot-walk', className)}>
      <g className="mx-mascot-top">
        <g className="mx-mascot-light">
          <path d={SPRITE.star.y} fill="#ffb938" />
          <path d={SPRITE.star.o} fill="#f57c1f" />
        </g>
        <g className="mx-mascot-dark">
          <path d={SPRITE.sprout.g} fill="#72bd7f" />
          <path d={SPRITE.sprout.G} fill="#2f8a57" />
          <path d={SPRITE.sprout.d} fill="#1f5f40" />
        </g>
      </g>
      <g className="mx-mascot-body">
        <path d={SPRITE.armL} className="mx-mascot-arm" style={move(armL)} />
        <path d={SPRITE.armR} className="mx-mascot-arm" style={move(armR)} />
        <path d={SPRITE.torso} />
        <path d={SPRITE.legsA} className="mx-mascot-leg-a" />
        <path d={SPRITE.legsB} className="mx-mascot-leg-b" />
        <g style={move(look)}>
          <g className={eyes === 'open' ? 'mx-mascot-eyes' : undefined}>
            {EYE_X.map((x) => (
              <path key={x} d={eyePath(eyes, x)} fill="#131b3a" />
            ))}
          </g>
        </g>
      </g>
    </svg>
  )
}
