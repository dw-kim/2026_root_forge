import { describe, expect, it } from 'vitest'
import { EQUIPMENT, LINES } from '../data/equipment'
import { BRANCH_LEN, END_X, pointAt, SECTION_Z, STATIONS, TOTAL_LEN } from '../data/layout'
import { advance, createFlow, GAP } from './flow'

describe('제품 흐름', () => {
  it('30분 동안 겹침이나 막힘 없이 세 라인이 고르게 출하한다', () => {
    const f = createFlow()
    let before = 0
    for (let min = 0; min < 30; min++) {
      for (let i = 0; i < 600; i++) {
        advance(f, 0.1)
        const pts = f.products.map((p) => pointAt(p.line, p.s))
        for (let a = 0; a < pts.length; a++)
          for (let b = a + 1; b < pts.length; b++) {
            const d = Math.hypot(pts[a].x - pts[b].x, pts[a].z - pts[b].z)
            // 직각 모서리에서는 직선 거리가 GAP / √2 까지 줄어든다.
            expect(d).toBeGreaterThan(GAP / Math.SQRT2 - 1e-6)
          }
      }
      const total = f.shipped.sand + f.shipped.cast + f.shipped.forge
      if (min > 3) expect(total).toBeGreaterThan(before)
      before = total
    }
    const counts = Object.values(f.shipped)
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(2)
    expect(f.products.length).toBeLessThan(40)
  })

  it('한 설비에는 동시에 한 제품만 들어간다', () => {
    const f = createFlow()
    for (let i = 0; i < 3000; i++) {
      advance(f, 0.1)
      const busy = f.products.filter((p) => p.dwell > 0).map((p) => STATIONS[p.line][p.stage].id)
      expect(new Set(busy).size).toBe(busy.length)
    }
  })

  it('제품이 멈추는 위치가 설비 위치와 일치한다', () => {
    for (const line of LINES)
      for (const st of STATIONS[line]) {
        const e = EQUIPMENT.find((q) => q.id === st.id)!
        const at = pointAt(line, st.s)
        expect(at.x).toBeCloseTo(e.x)
        expect(at.z).toBeCloseTo(SECTION_Z[e.section])
      }
  })

  it('경로가 합류 지점과 끝점에서 이어진다', () => {
    for (const line of LINES) {
      const a = pointAt(line, BRANCH_LEN)
      const b = pointAt(line, BRANCH_LEN + 1e-6)
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(1e-3)
      expect(pointAt(line, TOTAL_LEN)).toMatchObject({ x: END_X, z: SECTION_Z.shared })
    }
  })
})
