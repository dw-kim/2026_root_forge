/** 로봇 팔 치수. blender/build_assets.py의 robot() 관절 위치와 같아야 한다. */
export const SHOULDER_Y = 1.35
export const UPPER_ARM = 1.7
export const FOREARM = { x: 1.5, y: 0.1 }

const LOWER = Math.hypot(FOREARM.x, FOREARM.y)
const TILT = Math.atan2(FOREARM.y, FOREARM.x)

/** 수평 거리 r, 높이 y에 손목이 닿는 관절각(rad). 집게는 항상 아래를 향한다. */
export function solveArm(r: number, y: number) {
  const dy = y - SHOULDER_Y
  const reach = Math.min(Math.max(Math.hypot(r, dy), 0.3), UPPER_ARM + LOWER - 0.01)
  const bend = Math.acos((UPPER_ARM ** 2 + reach ** 2 - LOWER ** 2) / (2 * UPPER_ARM * reach))
  const aim = Math.atan2(dy, r)
  const upper = aim + bend
  const lower = Math.atan2(
    reach * Math.sin(aim) - UPPER_ARM * Math.sin(upper),
    reach * Math.cos(aim) - UPPER_ARM * Math.cos(upper),
  ) - TILT
  const shoulder = upper - Math.PI / 2
  return { shoulder, elbow: lower - shoulder, wrist: -lower }
}
