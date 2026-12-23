import { LINES } from '../data/equipment'
import { BRANCH_LEN, START_S, STATIONS, TOTAL_LEN } from '../data/layout'
import type { Line } from '../data/types'

/** 제품 사이 최소 간격 */
export const GAP = 2.4
const SPEED = 2.2
const SPAWN_INTERVAL = 6.5
const MAX_STEP = 1 / 30
/** 합류 직전 대기 지점. 합류 구간이 비어야 통과한다. */
const GATE = BRANCH_LEN - GAP

export interface Product {
  id: number
  line: Line
  s: number
  /** 완료한 설비 수 = 다음에 들어갈 설비의 순번 */
  stage: number
  /** 현재 설비에서 남은 처리 시간. 0이면 이동 중 */
  dwell: number
  /** 0(상온) ~ 1(용융) 사이의 시각화용 온도 */
  heat: number
}

export interface FlowState {
  products: Product[]
  time: number
  nextId: number
  spawnIn: number
  nextLine: Line
  shipped: Record<Line, number>
  /** 처리 중인 설비와 진행률(0~1) */
  active: Map<string, number>
}

export const createFlow = (): FlowState => ({
  products: [], time: 0, nextId: 1, spawnIn: 0, nextLine: 'sand',
  shipped: { sand: 0, cast: 0, forge: 0 }, active: new Map(),
})

export function advance(state: FlowState, dt: number) {
  for (let left = dt; left > 1e-9; left -= MAX_STEP) step(state, Math.min(left, MAX_STEP))
}

function step(state: FlowState, dt: number) {
  state.time += dt
  spawn(state, dt)
  // 앞선 제품부터 갱신해야 뒤 제품이 최신 위치를 기준으로 멈춘다.
  state.products.sort((a, b) => b.s - a.s || a.id - b.id)
  state.active.clear()

  for (const p of state.products) {
    const stations = STATIONS[p.line]
    const next = stations[p.stage]
    updateHeat(p, dt)
    if (p.dwell > 0) {
      p.dwell = Math.max(0, p.dwell - dt)
      if (p.dwell === 0) p.stage++
      else state.active.set(next.id, 1 - p.dwell / next.dwell)
      continue
    }
    const limit = Math.min(next ? next.s : TOTAL_LEN, trafficLimit(state, p))
    p.s = Math.max(p.s, Math.min(p.s + SPEED * dt, limit))
    if (next && p.s >= next.s) {
      p.dwell = next.dwell
      state.active.set(next.id, 0)
    }
  }

  state.products = state.products.filter((p) => {
    if (p.s < TOTAL_LEN) return true
    state.shipped[p.line]++
    return false
  })
}

function spawn(state: FlowState, dt: number) {
  state.spawnIn -= dt
  if (state.spawnIn > 0) return
  const line = state.nextLine
  if (state.products.some((p) => p.line === line && p.s < START_S[line] + GAP)) return
  state.products.push({ id: state.nextId++, line, s: START_S[line], stage: 0, dwell: 0, heat: 0 })
  state.nextLine = LINES[(LINES.indexOf(line) + 1) % LINES.length]
  state.spawnIn = SPAWN_INTERVAL
}

function trafficLimit(state: FlowState, p: Product) {
  let limit = Infinity
  for (const o of state.products) {
    if (o === p) continue
    const samePath = o.line === p.line || (p.s >= BRANCH_LEN && o.s >= BRANCH_LEN)
    if (samePath && o.s > p.s) limit = Math.min(limit, o.s - GAP)
    if (p.s <= GATE && o.s > GATE && o.s < BRANCH_LEN + GAP) limit = Math.min(limit, GATE)
  }
  return limit
}

/** 제품이 해당 설비의 처리를 마쳤는지 */
export function hasDone(p: Product, id: string) {
  const i = STATIONS[p.line].findIndex((s) => s.id === id)
  return i >= 0 && i < p.stage
}

/** 라인별로 달궈지는 설비와, 그 온도를 유지하는 마지막 설비 */
const HOT: Record<Line, [from: string, until: string]> = {
  sand: ['pour', 'pour'], cast: ['melt', 'cast'], forge: ['billet', 'press'],
}

function updateHeat(p: Product, dt: number) {
  const working = p.dwell > 0 ? STATIONS[p.line][p.stage].id : null
  let target = 0
  let rate = 0.16
  const [from, until] = HOT[p.line]
  if (working === from) [target, rate] = [1, 1.2]
  else if (working === 'heat') [target, rate] = [0.65, 1]
  // 용탕과 달군 소재는 성형이 끝날 때까지 온도를 유지한다.
  else if (hasDone(p, from) && !hasDone(p, until)) [target, rate] = [0.95, 1]
  p.heat += (target - p.heat) * (1 - Math.exp(-rate * dt))
}
