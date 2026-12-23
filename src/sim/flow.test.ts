import { describe, expect, it } from 'vitest'
import { EQUIPMENT, LINES, MOLDING_PHASES, moldingPhase } from '../data/equipment'
import { END_X, equipmentZ, JOIN_S, pointAt, SECTION_Z, START_S, STATIONS, TOTAL_LEN } from '../data/layout'
import { advance, createFlow, GAP } from './flow'

describe('제품 흐름', () => {
  it('30분 동안 겹침이나 막힘 없이 네 라인이 고르게 출하한다', () => {
    const f = createFlow()
    let before = 0
    let closest = Infinity
    let most = 0
    for (let min = 0; min < 30; min++) {
      for (let i = 0; i < 600; i++) {
        advance(f, 0.1)
        most = Math.max(most, f.products.length)
        const pts = f.products.map((p) => pointAt(p.line, p.s))
        for (let a = 0; a < pts.length; a++)
          for (let b = a + 1; b < pts.length; b++)
            closest = Math.min(closest, Math.hypot(pts[a].x - pts[b].x, pts[a].z - pts[b].z))
      }
      const total = Object.values(f.shipped).reduce((x, y) => x + y)
      if (min > 3) expect(total).toBeGreaterThan(before)
      before = total
    }
    // 직각 모서리에서는 직선 거리가 GAP / √2 까지 줄어든다.
    expect(closest).toBeGreaterThan(GAP / Math.SQRT2 - 1e-6)
    const counts = Object.values(f.shipped)
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(2)
    expect(most).toBeLessThan(48)
  }, 20000)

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
        expect(at.z).toBeCloseTo(equipmentZ(e))
      }
  })

  it('합류한 뒤에는 라인이 달라도 s가 같으면 같은 위치다', () => {
    const from = Math.max(...LINES.map((l) => JOIN_S[l]))
    for (let s = from; s <= TOTAL_LEN; s += 3) {
      const [first, ...rest] = LINES.map((l) => pointAt(l, s))
      for (const p of rest) { expect(p.x).toBeCloseTo(first.x); expect(p.z).toBeCloseTo(first.z) }
    }
    expect(pointAt(LINES[0], TOTAL_LEN)).toMatchObject({ x: END_X, z: SECTION_Z.shared })
    expect(Math.min(...Object.values(START_S))).toBe(0)
  })
})

describe('사출 6단계', () => {
  it('순서대로 이어지고 냉각이 사이클의 50~70%를 차지한다', () => {
    const ends = MOLDING_PHASES.map((p) => p.until)
    expect(ends).toEqual([...ends].sort((a, b) => a - b))
    expect(MOLDING_PHASES[moldingPhase(0)].name).toBe('형폐')
    expect(MOLDING_PHASES[moldingPhase(1)].name).toBe('형개·취출')
    const cooling = ends[4] - ends[3]
    expect(cooling).toBeGreaterThanOrEqual(0.5)
    expect(cooling).toBeLessThanOrEqual(0.7)
  })
})
