import { describe, expect, it } from 'vitest'
import { EQUIPMENT } from '../data/equipment'
import { CYCLE_SECONDS, metricsOf } from '../data/metrics'
import { cyclePressure, efficiency, statusOf, valueAt } from './telemetry'

describe('공정 데이터', () => {
  it('모든 설비에 관리 항목이 4개씩 있고, 대부분 관리 범위 안에 있다', () => {
    let out = 0
    let all = 0
    for (const e of EQUIPMENT) {
      const metrics = metricsOf(e)
      expect(metrics).toHaveLength(4)
      expect(new Set(metrics.map((m) => m.name)).size).toBe(4)
      for (const m of metrics)
        for (let t = -60; t < 600; t += 5) {
          const v = valueAt(e.id, m, t)
          expect(Number.isFinite(v)).toBe(true)
          all++
          if (statusOf(m, v) === 'warning') out++
        }
    }
    expect(out).toBeGreaterThan(0)
    expect(out / all).toBeLessThan(0.05)
  })
  it('같은 시각의 값은 언제 계산해도 같다', () => {
    const [m] = metricsOf(EQUIPMENT[0])
    expect(valueAt('a', m, 12.5)).toBe(valueAt('a', m, 12.5))
  })
  it('사출 압력은 충전 끝에서 최고가 되고 보압을 거쳐 떨어진다', () => {
    expect(cyclePressure(0.1, 900, 450)).toBe(0)
    expect(cyclePressure(0.24, 900, 450)).toBeCloseTo(900)
    expect(cyclePressure(0.3, 900, 450)).toBe(450)
    expect(cyclePressure(0.9, 900, 450)).toBeLessThan(5)
  })
  it('모든 사출기에 사이클 시간이 있고 효율은 0~100% 사이다', () => {
    for (const e of EQUIPMENT) {
      if (e.kind === 'injection') expect(CYCLE_SECONDS[e.id]).toBeGreaterThan(0)
      for (const v of Object.values(efficiency(e.id, 100))) { expect(v).toBeGreaterThan(0); expect(v).toBeLessThanOrEqual(100) }
    }
  })
})
