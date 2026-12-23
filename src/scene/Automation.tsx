import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import type { Group } from 'three'
import { pointAt, SECTION_Z } from '../data/layout'
import type { Section } from '../data/types'
import { solveArm } from '../sim/arm'
import { flow } from '../store'
import { Model, useModel } from './Model'

// ── 로봇 팔: 벨트 위로 지나가는 제품을 따라 움직인다 ──

const beside = (section: Section, side: number, xs: number[]) =>
  xs.map((x) => ({ x, z: SECTION_Z[section] + side * 2.4, beltZ: SECTION_Z[section] }))

/** 설비 사이 이송 구간마다 배치한다. 공통 라인은 뒤쪽에 둔다. */
const ROBOTS = [
  ...beside('bumper', 1, [-4]),
  ...beside('interior', 1, [-4, 4, 12.5]),
  ...beside('lamp', 1, [-4, 4, 12.5, 21.5]),
  ...beside('connector', 1, [-4, 4]),
  ...beside('shared', -1, [18.5, -5]),
]
/** 로봇이 따라가는 좌우 범위 */
const TRACK = 1.15
const HOVER_Y = 2.95
const REST_Y = 3.5

function Robot({ x, z, beltZ }: (typeof ROBOTS)[number]) {
  const model = useModel('robot')
  const joints = useMemo(() => ['robot_j1', 'robot_j2', 'robot_j3', 'robot_j4'].map((n) => model.getObjectByName(n)!), [model])
  const hand = useRef({ x: 0, y: REST_Y })

  useFrame((_, dt) => {
    let offset = Infinity
    for (const p of flow.products) {
      const at = pointAt(p.line, p.s)
      if (Math.abs(at.z - beltZ) < 0.1 && Math.abs(at.x - x) < Math.abs(offset)) offset = at.x - x
    }
    const tracking = Math.abs(offset) <= TRACK
    const k = 1 - Math.exp(-dt * 5)
    const h = hand.current
    h.x += ((tracking ? offset : -TRACK) - h.x) * k
    h.y += ((tracking ? HOVER_Y : REST_Y) - h.y) * k

    const dz = beltZ - z
    const a = solveArm(Math.hypot(h.x, dz), h.y)
    joints[0].rotation.y = Math.atan2(-dz, h.x)
    joints[1].rotation.z = a.shoulder
    joints[2].rotation.z = a.elbow
    joints[3].rotation.z = a.wrist
  })
  return <primitive object={model} position={[x, 0, z]} />
}

// ── AGV: 앞쪽 통로를 순환한다 ──

const LOOP = { halfX: 36, z: 22.5, r: 1.8 }
const STRAIGHT = 2 * (LOOP.halfX - LOOP.r)
const ARC = Math.PI * LOOP.r
const LOOP_LEN = 2 * (STRAIGHT + ARC)

function loopAt(distance: number) {
  const { halfX, z, r } = LOOP
  let d = distance % LOOP_LEN
  const cx = halfX - r
  if (d < STRAIGHT) return { x: -cx + d, z: z + r, yaw: 0 }
  d -= STRAIGHT
  if (d < ARC) { const a = d / r; return { x: cx + Math.sin(a) * r, z: z + Math.cos(a) * r, yaw: a } }
  d -= ARC
  if (d < STRAIGHT) return { x: cx - d, z: z - r, yaw: Math.PI }
  const a = (d - STRAIGHT) / r
  return { x: -cx - Math.sin(a) * r, z: z - Math.cos(a) * r, yaw: Math.PI + a }
}

function Agv({ start }: { start: number }) {
  const ref = useRef<Group>(null)
  useFrame(() => {
    // 시뮬레이션 시간을 쓰므로 일시정지와 배속이 그대로 적용된다.
    const p = loopAt(start * LOOP_LEN + flow.time * 1.8)
    ref.current?.position.set(p.x, 0, p.z)
    if (ref.current) ref.current.rotation.y = p.yaw
  })
  return <group ref={ref}><Model name="agv" /></group>
}

/** 바닥에 표시된 AGV 유도선 */
function GuideLine() {
  const { halfX, z, r } = LOOP
  const mat = <meshStandardMaterial color="#1fa9dc" emissive="#1296d0" emissiveIntensity={0.35} />
  return (
    <group position={[0, 0.012, z]} rotation-x={-Math.PI / 2}>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position-y={s * r}><planeGeometry args={[STRAIGHT, 0.1]} />{mat}</mesh>
          <mesh position-x={s * (halfX - r)}>
            <ringGeometry args={[r - 0.05, r + 0.05, 40, 1, s > 0 ? -Math.PI / 2 : Math.PI / 2, Math.PI]} />{mat}
          </mesh>
        </group>
      ))}
    </group>
  )
}

export function Automation() {
  return (
    <>
      {ROBOTS.map((r) => <Robot key={`${r.x},${r.z}`} {...r} />)}
      <GuideLine />
      {[0.12, 0.45, 0.8].map((s) => <Agv key={s} start={s} />)}
    </>
  )
}
