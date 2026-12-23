import { EQUIPMENT, LINES } from './equipment'
import type { Equipment, Line, Section } from './types'

export const SECTION_Z: Record<Section, number> = { sand: -28, cast: -14, forge: 0, shared: 14 }
export const START_X = -34
export const MERGE_X = 27
/** 합류한 제품이 앞쪽 공통 라인으로 내려오는 통로 */
export const TURN_X = 36
export const END_X = -30
export const BELT_Y = 1

export const sectionZ = (s: Section) => SECTION_Z[s]

type Point = [x: number, z: number]
const MERGE: Point = [MERGE_X, SECTION_Z.cast]
const COMMON: Point[] = [MERGE, [TURN_X, SECTION_Z.cast], [TURN_X, SECTION_Z.shared], [END_X, SECTION_Z.shared]]
const dist = (a: Point, b: Point) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1])

export const ROUTES: Record<Line, Point[]> = Object.fromEntries(LINES.map((line) => {
  const z = SECTION_Z[line]
  const corner: Point[] = z === MERGE[1] ? [] : [[MERGE_X, z]]
  return [line, [[START_X, z], ...corner, ...COMMON]]
})) as Record<Line, Point[]>

const branchLen = (line: Line) => MERGE_X - START_X + Math.abs(SECTION_Z[line] - MERGE[1])

/** 모든 라인에서 합류점의 s가 같도록, 짧은 라인은 시작값(START_S)을 늦춘다. */
export const BRANCH_LEN = Math.max(...LINES.map(branchLen))
export const START_S = Object.fromEntries(LINES.map((l) => [l, BRANCH_LEN - branchLen(l)])) as Record<Line, number>
const COMMON_LEN = COMMON.slice(1).reduce((sum, p, i) => sum + dist(COMMON[i], p), 0)
export const TOTAL_LEN = BRANCH_LEN + COMMON_LEN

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
      const yaw = dx < 0 ? -Math.PI : dz === 0 ? 0 : dz > 0 ? -Math.PI / 2 : Math.PI / 2
      return { x: a[0] + dx * t, z: a[1] + dz * t, yaw }
    }
    d -= len
  }
}

const distanceOf = (e: Equipment, line: Line) =>
  e.section === 'shared' ? TOTAL_LEN - (e.x - END_X) : START_S[line] + e.x - START_X

export interface Station { id: string; s: number; dwell: number }

const stationsFor = (line: Line): Station[] =>
  EQUIPMENT.filter((e) => e.dwell > 0 && (e.section === line || e.section === 'shared'))
    .map((e) => ({ id: e.id, s: distanceOf(e, line), dwell: e.dwell }))
    .sort((a, b) => a.s - b.s)

export const STATIONS = Object.fromEntries(LINES.map((l) => [l, stationsFor(l)])) as Record<Line, Station[]>
