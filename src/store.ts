import { create } from 'zustand'
import type { Line } from './data/types'
import { advance, createFlow, noShipments } from './sim/flow'

/** 매 프레임 바뀌는 시뮬레이션 상태. React 렌더링과 분리해 직접 갱신한다. */
export const flow = createFlow()
// 첫 화면부터 라인에 제품이 차 있도록 미리 돌린 뒤 집계만 초기화한다.
advance(flow, 200)
flow.shipped = noShipments()
flow.time = 0

interface Snapshot extends Record<Line, number> {
  time: number
  wip: number
  busy: string
  /** 추적 중인 제품이 마친 설비 수. 추적하지 않거나 이미 출하됐으면 -1 */
  stage: number
  /** 추적 중인 제품이 설비 안에서 처리되고 있는지 */
  working: boolean
}

/** 카메라가 따라가는 제품 */
export interface TrackedProduct { id: number; line: Line }

export const productById = (id: number) => flow.products.find((p) => p.id === id)

export const takeSnapshot = (product: TrackedProduct | null): Snapshot => ({
  time: Math.floor(flow.time),
  ...flow.shipped,
  stage: (product && productById(product.id)?.stage) ?? -1,
  working: !!product && (productById(product.id)?.dwell ?? 0) > 0,
  wip: flow.products.length,
  busy: [...flow.active.keys()].sort().join(','),
})

interface AppState {
  /** 설비와 제품은 한 번에 하나만 선택된다. */
  selectedId: string | null
  product: TrackedProduct | null
  paused: boolean
  speed: number
  /** 전체 보기 요청 횟수. 이미 전체 보기여도 카메라를 되돌리기 위해 센다. */
  homeRequests: number
  snapshot: Snapshot
  select: (id: string | null) => void
  track: (product: TrackedProduct) => void
  goHome: () => void
  togglePaused: () => void
  setSpeed: (n: number) => void
}

export const useApp = create<AppState>((set) => ({
  selectedId: null,
  product: null,
  paused: false,
  speed: 1,
  homeRequests: 0,
  snapshot: takeSnapshot(null),
  select: (selectedId) => set({ selectedId, product: null }),
  track: (product) => set({ product, selectedId: null, snapshot: takeSnapshot(product) }),
  goHome: () => set((s) => ({ selectedId: null, product: null, homeRequests: s.homeRequests + 1 })),
  togglePaused: () => set((s) => ({ paused: !s.paused })),
  setSpeed: (speed) => set({ speed }),
}))
