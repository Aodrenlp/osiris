// Iris: the little props of the mascot's mimes, drawn around it (same 20x21 grid; styles/mascot.css moves them).
export type Fx = null | 'think' | 'zzz' | 'balloon' | 'juggle' | 'rope' | 'wall' | 'sparks' | 'question' | 'page' | 'glass' | 'pen' | 'screen' | 'globe'

export function Props({ fx }: { fx: Fx }) {
  if (!fx) return null
  return (
    <svg viewBox="0 0 20 21" shapeRendering="crispEdges" overflow="visible" aria-hidden className={`mx-fx mx-fx-${fx} absolute inset-0 size-full`}>
      {fx === 'think' && [16, 19, 22].map((x, i) => <rect key={x} x={x} y={9 - i} width={2} height={2} style={{ animationDelay: `${i * 0.25}s` }} />)}
      {fx === 'zzz' && [0, 1, 2].map((i) => <path key={i} d="M16 8h4v1h-1v1h-1v1h2v1h-4v-1h1v-1h1v-1h-2z" style={{ animationDelay: `${i * 0.8}s` }} />)}
      {fx === 'balloon' && (
        <g>
          <path className="mx-fx-line" d="M17 16h1v-8h-1z" />
          <path fill="#f57c1f" d="M15 0h5v1h1v5h-1v1h-1v1h-3v-1h-1v-1h-1v-5h1z" />
          <path fill="#ffb938" d="M16 1h2v1h-1v2h-1z" />
        </g>
      )}
      {fx === 'juggle' && [0, 1, 2].map((i) => <rect key={i} x={9} y={3} width={2} height={2} style={{ animationDelay: `${-i * 0.4}s` }} />)}
      {fx === 'rope' && <path className="mx-fx-line" d="M-14 15h3v1h-3zM-9 15h3v1h-3zM-4 15h3v1h-3zM1 15h3v1h-3z" />}
      {fx === 'wall' && <path className="mx-fx-line" d="M-1 8h1v2h-1zM-1 12h1v2h-1zM-1 16h1v2h-1zM20 8h1v2h-1zM20 12h1v2h-1zM20 16h1v2h-1z" />}
      {fx === 'sparks' && ['M1 6h1v-1h1v1h1v1h-1v1h-1v-1h-1z', 'M17 3h1v-1h1v1h1v1h-1v1h-1v-1h-1z', 'M19 12h1v-1h1v1h1v1h-1v1h-1v-1h-1z'].map((d, i) => <path key={d} d={d} fill="#ffb938" style={{ animationDelay: `${i * 0.18}s` }} />)}
      {fx === 'page' && (
        <g>
          <path fill="#fdfdf8" d="M15 11h7v9h-7z" />
          <path className="mx-fx-line" d="M16 13h5v1h-5zM16 15h4v1h-4zM16 17h5v1h-5z" />
        </g>
      )}
      {fx === 'glass' && (
        <g>
          <path fill="#9fd3ee" d="M18 8h3v3h-3z" />
          <path d="M18 7h3v1h-3zM17 8h1v3h-1zM21 8h1v3h-1zM18 11h3v1h-3zM17 12h1v1h-1zM16 13h1v2h-1z" />
        </g>
      )}
      {fx === 'pen' && (
        <g>
          <path fill="#ffb938" d="M19 10h2v2h-1v2h-1v2h-1v2h-2v-2h1v-2h1v-2h1z" />
          <path className="mx-fx-line" d="M14 20h8v1h-8z" />
        </g>
      )}
      {fx === 'screen' && (
        <g>
          <path fill="#131b3a" d="M15 11h9v8h-9z" />
          <path fill="#72bd7f" d="M16 13h1v1h1v1h-1v1h-1v-1h1v-1h-1zM19 16h3v1h-3z" />
        </g>
      )}
      {fx === 'globe' && (
        <g>
          <path fill="#4aa3df" d="M17 4h4v1h1v1h1v4h-1v1h-1v1h-4v-1h-1v-1h-1v-4h1v-1h1z" />
          <path fill="#72bd7f" d="M17 6h2v1h1v2h-2v-1h-1zM21 8h1v2h-1z" />
        </g>
      )}
      {fx === 'question' && <path d="M17 3h4v1h1v3h-1v1h-1v2h-2v-3h2v-2h-2v1h-2v-2h1zM18 11h2v2h-2z" />}
    </svg>
  )
}
