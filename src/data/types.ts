export type Line = 'bumper' | 'interior' | 'lamp' | 'connector'
export type Section = Line | 'shared' | 'support'

export type EquipmentKind =
  | 'dryer' | 'doser' | 'terminalFeeder' | 'injection' | 'degate'
  | 'plasma' | 'paintBooth' | 'oven' | 'assembly'
  | 'vacuum' | 'laserMark' | 'welder' | 'coating' | 'leakTest' | 'pinTest'
  | 'inspection' | 'cmm' | 'chamber' | 'racking' | 'shipping'
  | 'silo' | 'crusher' | 'moldRack'

export interface Equipment {
  id: string
  kind: EquipmentKind
  section: Section
  name: string
  process: string
  /** 공장 바닥 위 좌표. z를 생략하면 소속 라인의 z를 쓴다. */
  x: number
  z?: number
  /** 시뮬레이션에서 제품 한 개를 처리하는 시간(초). 0이면 제품이 멈추지 않는 설비 */
  dwell: number
  summary: string
  points: string[]
  /** 실제 공정 조건 */
  specs?: [label: string, value: string][]
  /** 설비 모델 배율 (사출기 톤수 차이 표현) */
  scale?: number
}
