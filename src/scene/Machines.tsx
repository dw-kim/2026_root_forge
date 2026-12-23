import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { CatmullRomCurve3, type Group, type InstancedMesh, MathUtils, type MeshStandardMaterial, Object3D, Vector3 } from 'three'
import { EQUIPMENT } from '../data/equipment'
import type { Equipment, EquipmentKind } from '../data/types'
import { flow } from '../store'
import { Model } from './Model'

export const MACHINE_HEIGHT: Record<EquipmentKind, number> = {
  dryer: 5.1, doser: 4.7, terminalFeeder: 3.4, injection: 4.8, degate: 3, plasma: 3.7, paintBooth: 4.6, oven: 4.2,
  assembly: 3.6, vacuum: 3.8, laserMark: 3.3, welder: 4.9, coating: 3.9, leakTest: 3.8, pinTest: 3.3,
  inspection: 3.3, cmm: 4.2, chamber: 3.7, racking: 4.1, shipping: 4, silo: 13, crusher: 3.4, moldRack: 4.4,
}

type Vec3 = [number, number, number]

/** 설비가 제품을 처리하는 동안 밝아지는 면 */
function Glow({ id, at, size, color = '#ff6a1a', idle = 0.25, max = 3, opacity = 1, round = false }: {
  id: string; at: Vec3; size: Vec3; color?: string; idle?: number; max?: number; opacity?: number
  /** 원통형. size는 [반지름, 높이, 0] */
  round?: boolean
}) {
  const mat = useRef<MeshStandardMaterial>(null)
  useFrame((_, dt) => {
    if (!mat.current) return
    const target = flow.active.has(id) ? max : idle
    mat.current.emissiveIntensity += (target - mat.current.emissiveIntensity) * Math.min(1, dt * 4)
  })
  return (
    <mesh position={at}>
      {round ? <cylinderGeometry args={[size[0], size[0], size[1], 18]} /> : <boxGeometry args={size} />}
      <meshStandardMaterial ref={mat} color="#10161a" emissive={color} emissiveIntensity={idle}
        transparent={opacity < 1} opacity={opacity} depthWrite={opacity === 1} />
    </mesh>
  )
}

/** 3색 경광등: 처리 중이면 아래쪽 녹색이 켜진다. */
function Beacon({ id, at }: { id: string; at: Vec3 }) {
  return (
    <group position={at}>
      <mesh position-y={0.2} castShadow>
        <cylinderGeometry args={[0.025, 0.025, 0.4, 10]} />
        <meshStandardMaterial color="#b9bdbe" metalness={1} roughness={0.35} />
      </mesh>
      <Glow id={id} at={[0, 0.47, 0]} size={[0.07, 0.13, 0]} color="#18b85a" idle={0.06} max={2} round />
      {[['#a87a1c', 0.605], ['#8a221a', 0.74]].map(([c, y]) => (
        <mesh key={c} position-y={y as number}><cylinderGeometry args={[0.07, 0.07, 0.13, 18]} /><meshStandardMaterial color={c as string} roughness={0.25} /></mesh>
      ))}
    </group>
  )
}

/** 처리 중에만 보이는 분사 효과 (화염, 도료, 레이저) */
function Spray({ id, at, color, height, radius, opacity = 0.45, from = 0, to = 1 }: {
  id: string; at: Vec3; color: string; height: number; radius: number; opacity?: number; from?: number; to?: number
}) {
  const ref = useRef<Group>(null)
  useFrame(() => {
    const t = flow.active.get(id)
    if (!ref.current) return
    ref.current.visible = t !== undefined && t >= from && t < to
    ref.current.scale.y = 0.94 + Math.sin(flow.time * 40) * 0.06
  })
  return (
    <group ref={ref} position={at} visible={false}>
      <mesh position-y={-height / 2}>
        <coneGeometry args={[radius, height, 20, 1, true]} />
        <meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} side={2} />
      </mesh>
    </group>
  )
}

const smooth = (t: number, a: number, b: number) => MathUtils.smoothstep(t, a, b)

/** 사출기: 6단계 사이클에 맞춰 금형이 닫히고 열리며, 취출 로봇이 제품을 벨트로 옮긴다. */
function Injection({ id, scale }: { id: string; scale: number }) {
  const platen = useRef<Group>(null)
  const carriage = useRef<Group>(null)
  const arm = useRef<Group>(null)
  const part = useRef<Group>(null)
  const melt = useRef<MeshStandardMaterial>(null)
  // 벨트 뒤쪽에 본체를 두고, 취출 로봇만 벨트 위까지 뻗는다.
  const back = 1.35 + 1.4 * scale

  useFrame(() => {
    const t = flow.active.get(id)
    const cycle = t ?? 0
    const open = t === undefined ? 1 : Math.max(1 - smooth(cycle, 0, 0.07), smooth(cycle, 0.86, 0.89))
    if (platen.current) platen.current.position.x = -open * 1.7
    // 사출부터 보압까지 가장 뜨겁고, 냉각하면서 식는다.
    if (melt.current) melt.current.emissiveIntensity = t === undefined ? 0 : 3 * smooth(cycle, 0.17, 0.24) * (1 - smooth(cycle, 0.36, 0.8))
    // 취출: 금형 사이로 내려가 잡고(0.90), 올라와 벨트로 이동한 뒤(0.96) 내려놓는다.
    const out = smooth(cycle, 0.93, 0.97)
    const down = cycle < 0.95 ? smooth(cycle, 0.88, 0.905) * (1 - smooth(cycle, 0.915, 0.935)) : smooth(cycle, 0.97, 0.995)
    if (carriage.current) carriage.current.position.z = (back / scale) * out
    if (arm.current) arm.current.position.y = -down * 1.7
    if (part.current) part.current.visible = cycle > 0.905
  })

  return (
    <group position={[0, 0, -back]} scale={scale}>
      <Model name="injection" />
      <group ref={platen} position={[0, 2.15, 0]}><Model name="injection_platen" /></group>
      <mesh position={[0.02, 2.15, 0]}>
        <boxGeometry args={[0.07, 0.9, 1.44]} />
        <meshStandardMaterial ref={melt} color="#30373c" emissive="#ff6a1a" emissiveIntensity={0} />
      </mesh>
      <mesh position={[0.75, 4.4, back / scale / 2]} castShadow>
        <boxGeometry args={[0.26, 0.26, back / scale + 1.4]} />
        <meshStandardMaterial color="#a35a22" roughness={0.45} />
      </mesh>
      <group ref={carriage} position={[0, 4.4, 0]}>
        <mesh position-x={0.1} castShadow><boxGeometry args={[1.6, 0.22, 0.4]} /><meshStandardMaterial color="#39444c" /></mesh>
        <group ref={arm} position-x={-0.6}>
          <mesh position-y={0.2} castShadow><boxGeometry args={[0.14, 1.7, 0.14]} /><meshStandardMaterial color="#b7bcba" roughness={0.4} /></mesh>
          <mesh position-y={-0.65}><boxGeometry args={[0.2, 0.12, 0.8]} /><meshStandardMaterial color="#a35a22" roughness={0.5} /></mesh>
          <group ref={part} visible={false}>
            <mesh position-y={-0.95} castShadow><boxGeometry args={[0.25, 0.5, 0.9]} /><meshStandardMaterial color="#2f363b" roughness={0.6} /></mesh>
          </group>
        </group>
      </group>
      <Beacon id={id} at={[-4, 3.25, 0.8]} />
    </group>
  )
}

/** 융착기: 상부 지그가 내려와 두 부품을 눌러 붙인다. */
function Welder({ id }: { id: string }) {
  const ram = useRef<Group>(null)
  useFrame(() => {
    const t = flow.active.get(id)
    const down = t === undefined ? 0 : smooth(t, 0.05, 0.25) * (1 - smooth(t, 0.8, 0.95))
    // 누르는 동안 미세하게 진동한다.
    const buzz = t !== undefined && t > 0.25 && t < 0.8 ? Math.sin(flow.time * 90) * 0.012 : 0
    if (ram.current) ram.current.position.set(buzz, 2.75 - down * 0.35, 0)
  })
  return (
    <>
      <Model name="welder" />
      <group ref={ram} position-y={2.75}><Model name="welder_ram" /></group>
      <Beacon id={id} at={[1.6, 4.1, 1.6]} />
    </>
  )
}

/** 절단 헤드가 제품 위를 가로지른다. */
function Cutter({ id }: { id: string }) {
  const head = useRef<Group>(null)
  useFrame(() => {
    const t = flow.active.get(id)
    head.current?.position.set(t === undefined ? 0 : Math.sin(t * Math.PI * 4) * 0.7, t === undefined ? 2.4 : 2.15, 0)
  })
  return (
    <group ref={head} position={[0, 2.4, 0]}>
      <mesh castShadow><boxGeometry args={[0.3, 0.5, 0.4]} /><meshStandardMaterial color="#a35a22" roughness={0.45} /></mesh>
      <mesh position-y={-0.32}><coneGeometry args={[0.09, 0.26, 12]} /><meshStandardMaterial color="#cfd7dc" metalness={0.9} roughness={0.25} /></mesh>
    </group>
  )
}

/** 리크 테스트 수조: 시험 중 물이 차오르고 기포가 올라온다. */
function WaterTank({ id }: { id: string }) {
  const water = useRef<Group>(null)
  useFrame(() => {
    const t = flow.active.get(id)
    const level = t === undefined ? 0.02 : Math.max(0.02, smooth(t, 0, 0.2) * (1 - smooth(t, 0.8, 1)))
    if (water.current) water.current.scale.y = level
  })
  return (
    <group ref={water} position-y={0.95}>
      <mesh position-y={0.65}><boxGeometry args={[2.7, 1.3, 2.24]} /><meshStandardMaterial color="#3fa9e0" transparent opacity={0.45} roughness={0.1} depthWrite={false} /></mesh>
    </group>
  )
}

export function Machine({ equipment: { id, kind, scale = 1 } }: { equipment: Equipment }) {
  switch (kind) {
    case 'injection': return <Injection id={id} scale={scale} />
    case 'welder': return <Welder id={id} />
    case 'degate': return <><Model name={kind} /><Cutter id={id} /><Beacon id={id} at={[1.1, 2.9, 1.6]} /></>
    case 'plasma':
      return (
        <>
          <Model name={kind} />
          {[-0.7, 0, 0.7].map((z) => <Spray key={z} id={id} at={[0, 2.3, z]} color="#5aa8ff" height={0.6} radius={0.22} opacity={0.7} />)}
          <Beacon id={id} at={[0, 3.3, 1.5]} />
        </>
      )
    case 'paintBooth':
      return (
        <>
          <Model name={kind} />
          {/* 프라이머 → 베이스 → 클리어 순서로 분사 */}
          <Spray id={id} at={[-1.9, 2.1, -0.35]} color="#c9d1d6" height={1.1} radius={0.7} from={0} to={0.33} />
          <Spray id={id} at={[0, 2.1, -0.35]} color="#1674d8" height={1.1} radius={0.7} from={0.33} to={0.67} />
          <Spray id={id} at={[1.9, 2.1, -0.35]} color="#ffffff" height={1.1} radius={0.7} from={0.67} to={1} />
          <Glow id={id} at={[0, 3.8, 1.2]} size={[5, 0.06, 0.3]} color="#e8f6ff" idle={1} max={2} />
          <Beacon id={id} at={[3, 4.2, 2.8]} />
        </>
      )
    case 'oven':
      return (
        <>
          <Model name={kind} />
          <Glow id={id} at={[0, 1.6, -1.08]} size={[5.2, 1, 0.04]} idle={0.6} max={2} />
          {[-1.8, -0.6, 0.6, 1.8].map((x) => <Glow key={x} id={id} at={[x, 1.8, 1.81]} size={[0.8, 0.4, 0.04]} idle={0.6} max={2.2} />)}
          <Beacon id={id} at={[2.5, 3, 1.5]} />
        </>
      )
    case 'laserMark':
      return (
        <>
          <Model name={kind} />
          <Spray id={id} at={[0, 2, 0]} color="#ff3030" height={0.55} radius={0.05} opacity={0.9} />
          <Beacon id={id} at={[1.3, 3.1, 1.5]} />
        </>
      )
    case 'coating':
      return (
        <>
          <Model name={kind} />
          {[-1, 0, 1].map((x) => <Spray key={x} id={id} at={[x, 2.1, 0]} color="#8fdcff" height={0.9} radius={0.45} />)}
          <Beacon id={id} at={[1.8, 2.9, 1.5]} />
        </>
      )
    case 'leakTest': return <><Model name={kind} /><WaterTank id={id} /><Beacon id={id} at={[1.4, 3.6, 1.1]} /></>
    case 'inspection':
    case 'pinTest':
      return (
        <>
          <Model name="inspection" />
          <Glow id={id} at={[0, 1.7, 0]} size={[0.03, 1.4, 2.2]} color="#1fa8ff" idle={0.1} max={2.5} opacity={0.35} />
          <Beacon id={id} at={[0, 3.25, 1.4]} />
        </>
      )
    case 'vacuum': return <><Model name={kind} /><Beacon id={id} at={[1.6, 3.4, 0.6]} /></>
    case 'assembly': return <><Model name={kind} /><Beacon id={id} at={[1.9, 3.3, -1.9]} /></>
    case 'terminalFeeder': return <><Model name={kind} /><Beacon id={id} at={[-1.2, 1, -1.4]} /></>
    case 'racking': return <><Model name={kind} /><Beacon id={id} at={[1.6, 3.8, -1.4]} /></>
    // 공통 라인은 왼쪽으로 흐르므로 입구가 오른쪽을 향하게 뒤집는다.
    case 'shipping': return <group scale-x={-1}><Model name={kind} /></group>
    default: return <Model name={kind} />
  }
}

// ── 원료 이송 배관: 투명 관 속으로 펠릿이 흐른다 ──

const PELLETS = 26

function FeedPipe({ from, to, color }: { from: Vec3; to: Vec3; color: string }) {
  const pellets = useRef<InstancedMesh>(null)
  const curve = useRef<CatmullRomCurve3>(null)
  if (!curve.current) {
    const top = Math.max(from[1], to[1]) + 0.9
    const v = (x: number, y: number, z: number) => new Vector3(x, y, z)
    curve.current = new CatmullRomCurve3([
      v(...from), v(from[0], top - 0.3, from[2]), v(from[0] + 0.7, top, from[2] + (to[2] - from[2]) * 0.15),
      v(to[0] - 0.7, top, to[2]), v(to[0], top - 0.3, to[2]), v(...to),
    ], false, 'catmullrom', 0.2)
  }
  const helper = useRef(new Object3D())
  useFrame(() => {
    const mesh = pellets.current
    if (!mesh) return
    for (let i = 0; i < PELLETS; i++) {
      curve.current!.getPointAt((i / PELLETS + flow.time * 0.12) % 1, helper.current.position)
      helper.current.updateMatrix()
      mesh.setMatrixAt(i, helper.current.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  })
  return (
    <>
      <mesh>
        <tubeGeometry args={[curve.current, 70, 0.16, 12]} />
        <meshStandardMaterial color="#d9f0fb" transparent opacity={0.35} roughness={0.1} depthWrite={false} />
      </mesh>
      <instancedMesh ref={pellets} args={[undefined, undefined, PELLETS]} frustumCulled={false}>
        <icosahedronGeometry args={[0.1, 0]} />
        <meshStandardMaterial color={color} roughness={0.5} />
      </instancedMesh>
    </>
  )
}

const RESIN = { bumper: '#30383d', interior: '#b98f5e', lamp: '#e9f3f8', connector: '#c96a2a' }

/** 건조기 → 배합기 → 사출기 호퍼 순서로 배관을 잇는다. 배합기가 없으면 바로 잇는다. */
export function MaterialPipes({ zOf }: { zOf: (e: Equipment) => number }) {
  return EQUIPMENT.filter((e) => e.kind === 'injection').flatMap((inj) => {
    const scale = inj.scale ?? 1
    const z = zOf(inj)
    const color = RESIN[inj.section as keyof typeof RESIN]
    const inlet: Vec3 = [inj.x + 3.45 * scale, 4.5 * scale, z - 1.35 - 1.4 * scale]
    const dryer = EQUIPMENT.find((e) => e.section === inj.section && e.kind === 'dryer')!
    const doser = EQUIPMENT.find((e) => e.section === inj.section && e.kind === 'doser')
    const outlet: Vec3 = [dryer.x + 0.9, 4.9, z]
    if (!doser) return [<FeedPipe key={inj.id} from={outlet} to={inlet} color={color} />]
    return [
      <FeedPipe key={`${inj.id}-1`} from={outlet} to={[doser.x - 0.75, 4.5, z - 0.6]} color={color} />,
      <FeedPipe key={inj.id} from={[doser.x + 0.75, 4.5, z - 0.6]} to={inlet} color={color} />,
    ]
  })
}
