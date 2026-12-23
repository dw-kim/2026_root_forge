import type { Metric } from '../data/metrics'

/** 문자열과 숫자로 정해지는 0~1 난수. 같은 입력이면 항상 같은 값이다. */
export function hash(key: string, n = 0) {
  let h = 2166136261 ^ Math.imul(n + 1, 374761393)
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619)
  h = Math.imul(h ^ (h >>> 15), 2246822507)
  h = Math.imul(h ^ (h >>> 13), 3266489909)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** 이 간격마다 낮은 확률로 관리 범위를 벗어나는 이상이 생긴다. */
const EPISODE = 40

/**
 * 시각 t(초)의 가상 측정값. 시간만으로 정해지므로 과거 추이를 저장하지 않아도 되고,
 * 일시정지와 배속도 그대로 따른다.
 */
export function valueAt(equipmentId: string, metric: Metric, t: number) {
  const key = `${equipmentId}/${metric.name}`
  const phase = (n: number) => hash(key, n) * Math.PI * 2
  let x = 0.30 * Math.sin(t / 9.5 + phase(1)) + 0.20 * Math.sin(t / 3.7 + phase(2)) + 0.12 * Math.sin(t / 1.3 + phase(3))
  const k = Math.floor(t / EPISODE)
  if (hash(key, 100 + k) < 0.07) x += (hash(key, 500 + k) < 0.5 ? -1 : 1) * 1.1 * Math.sin((t / EPISODE - k) * Math.PI) ** 2
  return Math.max(metric.target >= 0 ? 0 : -Infinity, metric.target + metric.tol * x)
}

export type Status = 'good' | 'warning'
export const statusOf = (metric: Metric, value: number): Status =>
  Math.abs(value - metric.target) > metric.tol ? 'warning' : 'good'

/** 사출 한 사이클의 압력(bar). x는 사이클 진행률(0~1)이며 6단계 구분과 맞춘다. */
export function cyclePressure(x: number, peak: number, hold: number) {
  if (x < 0.17) return 0
  if (x < 0.24) return peak * ((x - 0.17) / 0.07) ** 0.7
  if (x < 0.27) return peak + (hold - peak) * ((x - 0.24) / 0.03)
  if (x < 0.36) return hold
  return hold * Math.exp(-(x - 0.36) * 14)
}

/** 설비 종합 효율(OEE)의 세 요소(%) */
export function efficiency(equipmentId: string, t: number) {
  const wave = (n: number, base: number, span: number) =>
    base + hash(equipmentId, n) * span + Math.sin(t / 60 + n) * 0.4
  const availability = wave(11, 88, 9)
  const performance = wave(12, 86, 10)
  const quality = Math.min(99.95, wave(13, 98.4, 1.2))
  return { availability, performance, quality, oee: (availability * performance * quality) / 10000 }
}
