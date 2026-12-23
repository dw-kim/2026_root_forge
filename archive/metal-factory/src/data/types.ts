export type Line = 'sand' | 'cast' | 'forge'
export type Section = Line | 'shared'

export type EquipmentKind =
  | 'patternShop' | 'moldingMachine' | 'pouring' | 'coolingTunnel' | 'shakeout'
  | 'meltFurnace' | 'degasser' | 'dieCasting' | 'trimPress'
  | 'saw' | 'billetFurnace' | 'preformPress' | 'forgePress'
  | 'heatTreat' | 'shotBlast' | 'cnc' | 'grinder' | 'inspection' | 'cmm' | 'shipping'

export interface Equipment {
  id: string
  kind: EquipmentKind
  section: Section
  name: string
  process: string
  /** 공장 바닥 위 x 좌표 */
  x: number
  /** 제품 한 개를 처리하는 시간(초). 0이면 멈추지 않고 통과 */
  dwell: number
  summary: string
  points: string[]
}
