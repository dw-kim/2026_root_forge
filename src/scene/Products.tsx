import { type ThreeEvent, useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { type Group, type Intersection, Mesh, MeshPhysicalMaterial, type Raycaster } from 'three'
import { BELT_Y, pointAt } from '../data/layout'
import type { Line } from '../data/types'
import { hasDone, type Product } from '../sim/flow'
import { flow, useApp } from '../store'
import { mergeParts } from './mergeParts'

const POOL = 48

const FORMS = [
  'bumper', 'bumperGate', 'bumperParts',
  'trim', 'trimGate', 'trimIcons', 'duct',
  'lamp', 'lampGate', 'reflector', 'lens',
  'terminals', 'connectors', 'runner', 'locks',
] as const
type Form = (typeof FORMS)[number]

/** 제품 겉면의 마감: 색상, 금속성, 거칠기 */
type Finish = [color: string, metalness: number, roughness: number]
const RAW: Record<Line, Finish> = {
  bumper: ['#24282a', 0, 0.7], interior: ['#6f6253', 0, 0.8], lamp: ['#2b3237', 0, 0.6], connector: ['#d5d6d0', 0, 0.55],
}

/** 진행 단계에 따라 보여줄 형상과 마감. 성형 전에는 제품이 아직 없다. */
function lookOf(p: Product): { forms: Form[]; finish: Finish } {
  const done = (id: string) => hasDone(p, id)
  const raw = RAW[p.line]
  switch (p.line) {
    case 'bumper': {
      if (!done('b-inj')) return { forms: [], finish: raw }
      const finish: Finish = done('b-oven') ? ['#173f73', 0.6, 0.32] : done('b-paint') ? ['#1b467c', 0.3, 0.55] : raw
      return { forms: done('b-asm') ? ['bumper', 'bumperParts'] : done('b-gate') ? ['bumper'] : ['bumper', 'bumperGate'], finish }
    }
    case 'interior': {
      if (!done('i-inj')) return { forms: [], finish: raw }
      const forms: Form[] = ['trim']
      if (!done('i-gate')) forms.push('trimGate')
      if (done('i-mark')) forms.push('trimIcons')
      if (done('i-weld')) forms.push('duct')
      return { forms, finish: done('i-vac') ? ['#cfd4d6', 1, 0.14] : raw }
    }
    case 'lamp': {
      if (!done('l-inj')) return { forms: [], finish: raw }
      const forms: Form[] = ['lamp']
      if (!done('l-gate')) forms.push('lampGate')
      if (done('l-vac')) forms.push('reflector')
      if (done('l-weld')) forms.push('lens')
      return { forms, finish: raw }
    }
    case 'connector': {
      if (!done('c-term')) return { forms: [], finish: raw }
      if (!done('c-inj')) return { forms: ['terminals'], finish: raw }
      const forms: Form[] = ['terminals', 'connectors']
      if (!done('c-gate')) forms.push('runner')
      if (done('c-asm')) forms.push('locks')
      return { forms, finish: raw }
    }
  }
}

const Mat = ({ c, m = 0, r = 0.6 }: { c: string; m?: number; r?: number }) => <meshStandardMaterial color={c} metalness={m} roughness={r} />
/** 게이트와 런너: 잘려 나갈 부분이라 눈에 띄는 색으로 구분한다. */
const Scrap = () => <Mat c="#c77a35" />
const CONNECTOR_AT = [-0.54, 0, 0.54].flatMap((x) => [-0.32, 0.32].map((z) => [x, z] as const))

/** 완만하게 휘어진 범퍼를 짧은 조각으로 이어 만든다. */
const BUMPER = Array.from({ length: 9 }, (_, i) => {
  const a = ((i - 4) / 4) * 0.95
  return { x: Math.sin(a) * 1.12, z: (Math.cos(a) - 1) * 1.25 + 0.4, yaw: a }
})

/** 화면에 보이는 제품만 클릭 대상이 된다. */
function raycastVisible(this: Mesh, raycaster: Raycaster, hits: Intersection[]) {
  if (this.parent?.visible) Mesh.prototype.raycast.call(this, raycaster, hits)
}

function ProductSlot({ index }: { index: number }) {
  const root = useRef<Group>(null)
  const parts = useRef<Partial<Record<Form, Group | null>>>({})
  const ring = useRef<Mesh>(null)
  const lastId = useRef(0)
  const skin = useMemo(() => new MeshPhysicalMaterial({ clearcoatRoughness: 0.06 }), [])

  useLayoutEffect(() => {
    const undo = FORMS.map((f) => parts.current[f] && mergeParts(parts.current[f], f, skin))
    return () => undo.forEach((u) => u?.())
  }, [skin])

  useFrame((_, dt) => {
    const g = root.current
    if (!g) return
    // id 기준으로 자리를 고정해 배열 정렬 순서가 바뀌어도 형상이 튀지 않게 한다.
    const p = flow.products.find((q) => q.id % POOL === index)
    g.visible = !!p
    if (!p) return

    const at = pointAt(p.line, p.s)
    g.position.set(at.x, BELT_Y, at.z)
    if (lastId.current !== p.id) g.rotation.y = at.yaw
    else g.rotation.y += (at.yaw - g.rotation.y) * Math.min(1, dt * 6)
    lastId.current = p.id

    const { forms, finish } = lookOf(p)
    g.visible = forms.length > 0
    if (ring.current) ring.current.visible = useApp.getState().product?.id === p.id
    for (const f of FORMS) {
      const part = parts.current[f]
      if (part) part.visible = forms.includes(f)
    }
    skin.color.set(finish[0])
    skin.metalness = finish[1]
    skin.roughness = finish[2]
    // 클리어 도장을 마친 범퍼만 투명 코팅층이 있다.
    skin.clearcoat = p.line === 'bumper' && hasDone(p, 'b-oven') ? 1 : 0
  })

  const part = (f: Form) => (el: Group | null) => { parts.current[f] = el }

  const onClick = (ev: ThreeEvent<MouseEvent>) => {
    const p = flow.products.find((q) => q.id === lastId.current)
    ev.stopPropagation()
    if (p && ev.delta < 5) useApp.getState().track({ id: p.id, line: p.line })
  }

  return (
    <group ref={root} visible={false}>
      {/* 움직이는 제품을 누르기 쉽도록 실제보다 조금 큰 클릭 영역을 둔다. */}
      <mesh
        visible={false} position-y={0.45} raycast={raycastVisible} onClick={onClick}
        onPointerOver={(ev) => { ev.stopPropagation(); document.body.style.cursor = 'pointer' }}
        onPointerOut={() => { document.body.style.cursor = '' }}
      >
        <boxGeometry args={[2.1, 1.2, 1.7]} />
      </mesh>
      <mesh ref={ring} visible={false} position-y={0.03} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[1.22, 1.32, 56]} />
        <meshBasicMaterial color="#ff8a45" />
      </mesh>
      {/* 범퍼 */}
      <group ref={part('bumper')}>
        {BUMPER.map((b, i) => (
          <group key={i} position={[b.x, 0, b.z]} rotation-y={b.yaw}>
            <mesh position-y={0.52} material={skin} castShadow><boxGeometry args={[0.33, 0.3, 0.12]} /></mesh>
            <mesh position={[0, 0.2, 0.05]} material={skin} castShadow><boxGeometry args={[0.33, 0.3, 0.14]} /></mesh>
            <mesh position={[0, 0.68, -0.08]} material={skin} castShadow><boxGeometry args={[0.33, 0.06, 0.28]} /></mesh>
          </group>
        ))}
      </group>
      <group ref={part('bumperGate')}>
        {[-0.5, 0, 0.5].map((x) => <mesh key={x} position={[x, 0.8, 0.1]}><cylinderGeometry args={[0.05, 0.08, 0.26, 10]} /><Scrap /></mesh>)}
        <mesh position={[0, 0.93, 0.1]}><boxGeometry args={[1.15, 0.07, 0.07]} /><Scrap /></mesh>
      </group>
      <group ref={part('bumperParts')}>
        <mesh position={[0, 0.24, 0.53]}><boxGeometry args={[0.8, 0.2, 0.06]} /><Mat c="#14191d" r={0.4} /></mesh>
        {[-0.62, 0.62].map((x) => <mesh key={x} position={[x, 0.42, 0.36]} rotation-x={Math.PI / 2}><cylinderGeometry args={[0.055, 0.055, 0.12, 16]} /><Mat c="#cfd7dc" m={0.8} r={0.3} /></mesh>)}
      </group>

      {/* 실내 트림: 송풍구가 있는 대시보드 조각 */}
      <group ref={part('trim')}>
        <mesh position={[0, 0.3, 0.1]} rotation-x={-0.5} material={skin} castShadow><boxGeometry args={[1.8, 0.1, 0.75]} /></mesh>
        <mesh position={[0, 0.16, 0.42]} material={skin} castShadow><boxGeometry args={[1.8, 0.3, 0.1]} /></mesh>
        {[-0.58, 0.58].map((x) => (
          <group key={x} position={[x, 0.38, 0.1]} rotation-x={-0.5}>
            <mesh><boxGeometry args={[0.42, 0.06, 0.3]} /><Mat c="#14191d" /></mesh>
            {[-0.08, 0, 0.08].map((z) => <mesh key={z} position={[0, 0.035, z]} material={skin}><boxGeometry args={[0.4, 0.02, 0.025]} /></mesh>)}
          </group>
        ))}
      </group>
      <group ref={part('trimGate')}>
        <mesh position={[0, 0.62, 0]}><cylinderGeometry args={[0.05, 0.09, 0.4, 10]} /><Scrap /></mesh>
        <mesh position={[0, 0.44, 0]}><boxGeometry args={[0.8, 0.06, 0.06]} /><Scrap /></mesh>
      </group>
      <group ref={part('trimIcons')} position={[0, 0.36, 0.1]} rotation-x={-0.5}>
        {[-0.2, 0, 0.2].map((x) => <mesh key={x} position={[x, 0, 0.08]}><boxGeometry args={[0.1, 0.02, 0.1]} /><meshStandardMaterial color="#0b3a55" emissive="#1db4ee" emissiveIntensity={0.8} /></mesh>)}
      </group>
      <group ref={part('duct')}>
        <mesh position={[0, 0.2, -0.28]} rotation-z={Math.PI / 2} castShadow><cylinderGeometry args={[0.15, 0.15, 1.5, 18]} /><Mat c="#252c31" /></mesh>
        {[-0.58, 0.58].map((x) => <mesh key={x} position={[x, 0.24, -0.1]} castShadow><boxGeometry args={[0.28, 0.2, 0.36]} /><Mat c="#252c31" /></mesh>)}
      </group>

      {/* 램프 */}
      <group ref={part('lamp')}>
        <mesh position={[0, 0.36, -0.12]} material={skin} castShadow><boxGeometry args={[1.5, 0.64, 0.4]} /></mesh>
        <mesh position={[0, 0.68, 0.2]} material={skin} castShadow><boxGeometry args={[1.5, 0.06, 0.4]} /></mesh>
        <mesh position={[0, 0.06, 0.2]} material={skin} castShadow><boxGeometry args={[1.5, 0.06, 0.4]} /></mesh>
        {[-0.73, 0.73].map((x) => <mesh key={x} position={[x, 0.36, 0.2]} material={skin} castShadow><boxGeometry args={[0.05, 0.64, 0.4]} /></mesh>)}
      </group>
      <group ref={part('lampGate')}>
        <mesh position={[0, 0.88, -0.1]}><cylinderGeometry args={[0.05, 0.09, 0.4, 10]} /><Scrap /></mesh>
      </group>
      <group ref={part('reflector')}>
        {[-0.36, 0.36].map((x) => (
          <group key={x} position={[x, 0.37, 0.22]} rotation-x={Math.PI / 2}>
            <mesh><cylinderGeometry args={[0.28, 0.1, 0.26, 28, 1, true]} /><meshStandardMaterial color="#eef3f5" metalness={1} roughness={0.12} side={2} /></mesh>
            <mesh position-y={-0.08}><sphereGeometry args={[0.08, 14, 10]} /><meshStandardMaterial color="#ffffff" emissive="#fff2cf" emissiveIntensity={0.9} /></mesh>
          </group>
        ))}
      </group>
      <group ref={part('lens')}>
        <mesh position={[0, 0.37, 0.42]}><boxGeometry args={[1.5, 0.66, 0.06]} /><meshStandardMaterial color="#c8ecff" transparent opacity={0.4} roughness={0.05} depthWrite={false} /></mesh>
      </group>

      {/* 커넥터: 트레이 하나에 여섯 개 */}
      <group ref={part('terminals')}>
        <mesh position-y={0.04}><boxGeometry args={[1.7, 0.08, 1.2]} /><Mat c="#2c3c48" /></mesh>
        {CONNECTOR_AT.flatMap(([x, z]) => [-0.1, 0, 0.1].map((dx) => (
          <mesh key={`${x}${z}${dx}`} position={[x + dx, 0.32, z]}><boxGeometry args={[0.035, 0.5, 0.035]} /><Mat c="#e0ab3c" m={0.9} r={0.25} /></mesh>
        )))}
      </group>
      <group ref={part('connectors')}>
        {CONNECTOR_AT.map(([x, z]) => (
          <group key={`${x}${z}`} position={[x, 0, z]}>
            <mesh position-y={0.25} material={skin} castShadow><boxGeometry args={[0.42, 0.34, 0.36]} /></mesh>
            <mesh position={[0, 0.3, 0.2]} material={skin}><boxGeometry args={[0.14, 0.2, 0.06]} /></mesh>
          </group>
        ))}
      </group>
      <group ref={part('runner')}>
        <mesh position-y={0.46}><boxGeometry args={[1.2, 0.06, 0.06]} /><Scrap /></mesh>
        {[-0.54, 0, 0.54].map((x) => <mesh key={x} position={[x, 0.46, 0]}><boxGeometry args={[0.06, 0.06, 0.7]} /><Scrap /></mesh>)}
        <mesh position-y={0.66}><cylinderGeometry args={[0.04, 0.07, 0.4, 10]} /><Scrap /></mesh>
      </group>
      <group ref={part('locks')}>
        {CONNECTOR_AT.map(([x, z]) => <mesh key={`${x}${z}`} position={[x, 0.44, z + 0.08]}><boxGeometry args={[0.3, 0.07, 0.16]} /><Mat c="#b03226" /></mesh>)}
      </group>
    </group>
  )
}

export function Products() {
  return Array.from({ length: POOL }, (_, i) => <ProductSlot key={i} index={i} />)
}
