import { LINES } from '../data/equipment'
import { JOIN_S, START_S, STATIONS, TOTAL_LEN } from '../data/layout'
import type { Line } from '../data/types'

/** 제품 사이 최소 간격 */
export const GAP = 2.4
const SPEED = 2.2
const SPAWN_INTERVAL = 3.6
const MAX_STEP = 1 / 30

/** 옆 라인이 끼어드는 합류점들. 맨 처음 라인은 세로 컨베이어의 시작이므로 제외한다. */
const FIRST_JOIN = Math.min(...LINES.map((l) => JOIN_S[l]))
const JUNCTIONS = LINES.map((l) => JOIN_S[l]).filter((s) => s > FIRST_JOIN)

export interface Product {
  id: number
  line: Line
  s: number
  /** 완료한 설비 수 = 다음에 들어갈 설비의 순번 */
  stage: number
  /** 현재 설비에서 남은 처리 시간. 0이면 이동 중 */
  dwell: number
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

export const noShipments = (): Record<Line, number> => ({ bumper: 0, interior: 0, lamp: 0, connector: 0 })

export const createFlow = (): FlowState => ({
  products: [], time: 0, nextId: 1, spawnIn: 0, nextLine: LINES[0], shipped: noShipments(), active: new Map(),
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
    const next = STATIONS[p.line][p.stage]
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
  state.products.push({ id: state.nextId++, line, s: START_S[line], stage: 0, dwell: 0 })
  state.nextLine = LINES[(LINES.indexOf(line) + 1) % LINES.length]
  state.spawnIn = SPAWN_INTERVAL
}

function trafficLimit(state: FlowState, p: Product) {
  let limit = Infinity
  for (const o of state.products) {
    if (o === p) continue
    const samePath = o.line === p.line || o.s >= Math.max(JOIN_S[p.line], JOIN_S[o.line])
    if (samePath && o.s > p.s) limit = Math.min(limit, o.s - GAP)
    // 합류점 앞에서는 다른 제품이 합류 구간을 비울 때까지 기다린다.
    for (const j of JUNCTIONS) {
      if (JOIN_S[p.line] > j || JOIN_S[o.line] > j) continue
      if (p.s <= j - GAP && o.s > j - GAP && o.s < j + GAP) limit = Math.min(limit, j - GAP)
    }
  }
  return limit
}

/** 제품이 해당 설비의 처리를 마쳤는지 */
export function hasDone(p: Product, id: string) {
  const i = STATIONS[p.line].findIndex((s) => s.id === id)
  return i >= 0 && i < p.stage
}
