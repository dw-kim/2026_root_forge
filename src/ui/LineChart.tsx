import { type PointerEvent, useEffect, useRef, useState } from 'react'

interface Point { x: number; y: number }
interface Props {
  label: string
  points: Point[]
  xDomain: [number, number]
  yDomain: [number, number]
  xTicks: number[]
  formatX: (x: number) => string
  formatY: (y: number) => string
  unit: string
  /** 점선 기준선 */
  limits?: { y: number; name: string }[]
  /** 아직 지나지 않은 구간의 흐린 예상선 */
  ghost?: Point[]
}

const PAD = { left: 50, right: 14, top: 12, bottom: 22 }

/** 축 눈금을 보기 좋은 수로 나눈다. */
function niceTicks([lo, hi]: [number, number]) {
  const raw = (hi - lo) / 4
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= raw)!
  const ticks = []
  for (let k = Math.ceil(lo / step); k * step <= hi + 1e-9; k++) ticks.push(k * step)
  return ticks
}

export function LineChart({ label, points, xDomain, yDomain, xTicks, formatX, formatY, unit, limits = [], ghost }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [hoverX, setHoverX] = useState<number | null>(null)

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(box.current!)
    return () => ro.disconnect()
  }, [])

  const { w, h } = size
  const sx = (x: number) => PAD.left + ((x - xDomain[0]) / (xDomain[1] - xDomain[0])) * (w - PAD.left - PAD.right)
  const sy = (y: number) => h - PAD.bottom - ((y - yDomain[0]) / (yDomain[1] - yDomain[0])) * (h - PAD.top - PAD.bottom)
  const path = (ps: Point[]) => ps.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join('')
  const last = points[points.length - 1]

  const onMove = (e: PointerEvent) => {
    const px = e.clientX - box.current!.getBoundingClientRect().left
    setHoverX(xDomain[0] + ((px - PAD.left) / (w - PAD.left - PAD.right)) * (xDomain[1] - xDomain[0]))
  }
  const hover = hoverX === null || !points.length ? null
    : points.reduce((a, b) => (Math.abs(b.x - hoverX) < Math.abs(a.x - hoverX) ? b : a))

  return (
    <div className="plot" ref={box} onPointerMove={onMove} onPointerLeave={() => setHoverX(null)}>
      {w > 0 && (
        <svg width={w} height={h} role="img" aria-label={label}>
          {niceTicks(yDomain).map((y) => (
            <g key={y}>
              <line className="grid" x1={PAD.left} x2={w - PAD.right} y1={sy(y)} y2={sy(y)} />
              <text x={PAD.left - 8} y={sy(y) + 4} textAnchor="end">{formatY(y)}</text>
            </g>
          ))}
          {xTicks.map((x, i) => (
            <text key={x} x={sx(x)} y={h - 5} textAnchor={i === xTicks.length - 1 ? 'end' : i ? 'middle' : 'start'}>{formatX(x)}</text>
          ))}
          {ghost && <path className="ghost" d={path(ghost)} />}
          {limits.map((l) => (
            <g key={l.name}>
              <line className="limit" x1={PAD.left} x2={w - PAD.right} y1={sy(l.y)} y2={sy(l.y)} />
              <text className="limit-name" x={PAD.left + 6} y={sy(l.y) + (l.name === '하한' ? 14 : -4)}>{l.name} {formatY(l.y)}</text>
            </g>
          ))}
          <path className="series" d={path(points)} />
          {hover && <line className="crosshair" x1={sx(hover.x)} x2={sx(hover.x)} y1={PAD.top} y2={h - PAD.bottom} />}
          {last && <circle className="dot" cx={sx((hover ?? last).x)} cy={sy((hover ?? last).y)} r={5} />}
        </svg>
      )}
      {hover && (
        <div className="tip" style={{ top: 4, ...(sx(hover.x) > w / 2 ? { right: w - sx(hover.x) + 10 } : { left: sx(hover.x) + 10 }) }}>
          <b>{formatY(hover.y)} {unit}</b><span>{formatX(hover.x)}</span>
        </div>
      )}
    </div>
  )
}
