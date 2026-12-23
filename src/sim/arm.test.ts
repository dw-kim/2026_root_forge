import { describe, expect, it } from 'vitest'
import { FOREARM, SHOULDER_Y, solveArm, UPPER_ARM } from './arm'

/** 관절각으로 손목 위치를 되계산한다. */
function wrist({ shoulder, elbow }: { shoulder: number; elbow: number }) {
  const a = shoulder + Math.PI / 2
  const b = shoulder + elbow
  return {
    r: UPPER_ARM * Math.cos(a) + FOREARM.x * Math.cos(b) - FOREARM.y * Math.sin(b),
    y: SHOULDER_Y + UPPER_ARM * Math.sin(a) + FOREARM.x * Math.sin(b) + FOREARM.y * Math.cos(b),
  }
}

describe('solveArm', () => {
  it.each([[2.4, 2.9], [2.6, 2.9], [1.6, 3.2]])('손목이 목표 (%f, %f)에 닿고 손목은 수직을 유지한다', (r, y) => {
    const s = solveArm(r, y)
    expect(wrist(s).r).toBeCloseTo(r, 4)
    expect(wrist(s).y).toBeCloseTo(y, 4)
    expect(s.shoulder + s.elbow + s.wrist).toBeCloseTo(0, 6)
  })
  it('닿지 않는 거리에서도 유한한 각도를 돌려준다', () => {
    expect(Object.values(solveArm(20, 5)).every(Number.isFinite)).toBe(true)
  })
})
