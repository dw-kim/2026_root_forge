import { EQUIPMENT, LINES } from './equipment'
import type { Equipment, Line, Section } from './types'

export const SECTION_Z: Record<Section, number> = { bumper: -42, interior: -28, lamp: -14, connector: 0, shared: 14, support: 0 }
/** 네 라인의 제품을 모아 앞쪽 공통 라인으로 보내는 세로 컨베이어 */
export const COLLECT_X = 34
export const END_X = -28
export const BELT_Y = 1

export const equipmentZ = (e: Equipment) => e.z ?? SECTION_Z[e.section]

/** 벨트는 제품이 처음 멈추는 설비 바로 앞에서 시작한다. 그 전의 원료는 배관으로 옮긴다. */
export const START_X = Object.fromEntries(LINES.map((l) =>
  [l, Math.min(...EQUIPMENT.filter((e) => e.section === l && e.dwell > 0).map((e) => e.x)) - 2.5])) as Record<Line, number>

type Point = [x: number, z: number]
const dist = (a: Point, b: Point) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1])
const ROUTES = Object.fromEntries(LINES.map((l) => [l, [
  [START_X[l], SECTION_Z[l]], [COLLECT_X, SECTION_Z[l]], [COLLECT_X, SECTION_Z.shared], [END_X, SECTION_Z.shared],
]])) as Record<Line, Point[]>

const routeLen = (l: Line) => ROUTES[l].slice(1).reduce((sum, p, i) => sum + dist(ROUTES[l][i], p), 0)

/**
 * 이동 거리 s는 모든 라인이 끝점(TOTAL_LEN)을 공유하도록 맞춘다.
 * 따라서 합류한 뒤에는 라인이 달라도 s가 같으면 위치도 같다.
 */
export const TOTAL_LEN = Math.max(...LINES.map(routeLen))
export const START_S = Object.fromEntries(LINES.map((l) => [l, TOTAL_LEN - routeLen(l)])) as Record<Line, number>
/** 각 라인이 세로 컨베이어에 들어서는 지점의 s */
export const JOIN_S = Object.fromEntries(LINES.map((l) => [l, START_S[l] + COLLECT_X - START_X[l]])) as Record<Line, number>

/** 이동 거리 s를 바닥 좌표와 진행 방향(yaw)으로 바꾼다. */
export function pointAt(line: Line, s: number): { x: number; z: number; yaw: number } {
  const route = ROUTES[line]
  let d = Math.max(0, s - START_S[line])
  for (let i = 1; ; i++) {
    const [a, b] = [route[i - 1], route[i]]
    const len = dist(a, b)
    if (d <= len || i === route.length - 1) {
      const t = Math.min(1, d / len)
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]]
      // 되돌아오는 방향을 -π로 두어 모서리에서 제품이 반대로 돌지 않게 한다.
      const yaw = dx < 0 ? -Math.PI : dz === 0 ? 0 : -Math.PI / 2
      return { x: a[0] + dx * t, z: a[1] + dz * t, yaw }
    }
    d -= len
  }
}

export interface Station { id: string; s: number; dwell: number }

const stationsFor = (line: Line): Station[] =>
  EQUIPMENT.filter((e) => e.dwell > 0 && (e.section === line || e.section === 'shared'))
    .map((e) => ({ id: e.id, dwell: e.dwell, s: e.section === 'shared' ? TOTAL_LEN - (e.x - END_X) : START_S[line] + e.x - START_X[line] }))
    .sort((a, b) => a.s - b.s)

export const STATIONS = Object.fromEntries(LINES.map((l) => [l, stationsFor(l)])) as Record<Line, Station[]>
