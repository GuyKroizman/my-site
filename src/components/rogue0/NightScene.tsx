// Night-scene background for the intro: pixel moon, pixel low-res clouds,
// a few stars. Pure inline SVG + CSS drift; no asset loading. Decorative only.
import type { ReactNode } from 'react'

function PixelArt({
  art,
  colors,
  pixel = 1,
  className,
}: {
  art: string[]
  colors: Record<string, string>
  pixel?: number
  className?: string
}) {
  const cells: ReactNode[] = []
  art.forEach((row, y) => {
    Array.from(row).forEach((ch, x) => {
      const fill = colors[ch]
      if (!fill) return
      cells.push(
        <rect
          key={`${x}-${y}`}
          x={x * pixel}
          y={y * pixel}
          width={pixel}
          height={pixel}
          fill={fill}
        />,
      )
    })
  })
  return <g className={className}>{cells}</g>
}

const MOON = [
  '..XXXXXX..',
  '.XXXXXXXX.',
  'XXXXXXXXXX',
  'XXXXxXXXXX',
  'XXXXXXXXXX',
  'XXXXXXxXXX',
  'XXXXXXXXXX',
  'XXXXXXXXXX',
  'XXXxXXXXXX',
  '.XXXXXXXX.',
  '..XXXXXX..',
  '...XXXX...',
]

const CLOUD = [
  '..XXXX....',
  '.XXXXXX...',
  'XXXXXXXX..',
  'XXXXXXXXXX',
  '.XXXXXXXX.',
  '..XXXXXX..',
]

const MOON_COLORS = { X: '#ece4d4', x: '#c4b69e' }
const CLOUD_COLORS = { X: '#8a8496' }
const STAR = '#e8e1d5'

export default function NightScene() {
  return (
    <div className="rogue0-night" aria-hidden="true">
      <svg
        className="rogue0-night-svg"
        viewBox="0 0 320 180"
        preserveAspectRatio="xMidYMid slice"
        shapeRendering="crispEdges"
        focusable="false"
      >
        {/* stars */}
        {[
          [24, 22], [52, 44], [88, 16], [140, 30], [176, 12], [204, 46],
          [270, 58], [300, 30], [112, 62], [44, 78], [236, 84], [96, 96],
        ].map(([x, y], i) => (
          <rect key={i} x={x} y={y} width={1} height={1} fill={STAR} opacity={0.7} />
        ))}
        {/* moon */}
        <g className="rogue0-moon" transform="translate(238 16) scale(3)">
          <PixelArt art={MOON} colors={MOON_COLORS} />
        </g>
        {/* pixel low-res clouds, slow drift */}
        <g transform="translate(-6 24) scale(2)">
          <g className="rogue0-cloud rogue0-cloud-a">
            <PixelArt art={CLOUD} colors={CLOUD_COLORS} />
          </g>
        </g>
        <g transform="translate(196 44) scale(3)">
          <g className="rogue0-cloud rogue0-cloud-b">
            <PixelArt art={CLOUD} colors={CLOUD_COLORS} />
          </g>
        </g>
        <g transform="translate(46 52) scale(1.5)">
          <g className="rogue0-cloud rogue0-cloud-c">
            <PixelArt art={CLOUD} colors={CLOUD_COLORS} />
          </g>
        </g>
        <g transform="translate(120 12) scale(1.5)">
          <g className="rogue0-cloud rogue0-cloud-d">
            <PixelArt art={CLOUD} colors={CLOUD_COLORS} />
          </g>
        </g>
      </svg>
    </div>
  )
}
