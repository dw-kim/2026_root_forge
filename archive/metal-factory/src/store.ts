import { create } from 'zustand'
import { advance, createFlow } from './sim/flow'

/** 매 프레임 바뀌는 시뮬레이션 상태. React 렌더링과 분리해 직접 갱신한다. */
export const flow = createFlow()
// 첫 화면부터 라인에 제품이 차 있도록 미리 돌린 뒤 집계만 초기화한다.
advance(flow, 200)
flow.shipped = { sand: 0, cast: 0, forge: 0 }
flow.time = 0

interface Snapshot { time: number; sand: number; cast: number; forge: number; wip: number; busy: string }

export const takeSnapshot = (): Snapshot => ({
  time: Math.floor(flow.time),
  sand: flow.shipped.sand,
  cast: flow.shipped.cast,
  forge: flow.shipped.forge,
  wip: flow.products.length,
  busy: [...flow.active.keys()].sort().join(','),
})

interface AppState {
  selectedId: string | null
  paused: boolean
  speed: number
  /** 전체 보기 요청 횟수. 이미 전체 보기여도 카메라를 되돌리기 위해 센다. */
  homeRequests: number
  snapshot: Snapshot
  select: (id: string | null) => void
  goHome: () => void
  togglePaused: () => void
  setSpeed: (n: number) => void
}

export const useApp = create<AppState>((set) => ({
  selectedId: null,
  paused: false,
  speed: 1,
  homeRequests: 0,
  snapshot: takeSnapshot(),
  select: (selectedId) => set({ selectedId }),
  goHome: () => set((s) => ({ selectedId: null, homeRequests: s.homeRequests + 1 })),
  togglePaused: () => set((s) => ({ paused: !s.paused })),
  setSpeed: (speed) => set({ speed }),
}))
