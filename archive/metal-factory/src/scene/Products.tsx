import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { Color, type Group, MeshStandardMaterial } from 'three'
import { BELT_Y, pointAt, START_S } from '../data/layout'
import { hasDone, type Product } from '../sim/flow'
import { flow } from '../store'

const POOL = 40
const COLD = new Color('#000000')
const WARM = new Color('#a81a00')
const HOT = new Color('#ff7a1c')
const RAW = new Color('#7d868c')
const FINISHED = new Color('#dfe6ea')

const FORMS = ['pattern', 'flask', 'sprue', 'housing', 'riser', 'housingBore', 'preform', 'ingot', 'ladle', 'block', 'gate', 'bores', 'billet', 'crank', 'flash'] as const
type Form = (typeof FORMS)[number]

/** 진행 단계에 따라 보여줄 형상 조합 */
function formsOf(p: Product): Form[] {
  const done = (id: string) => hasDone(p, id)
  if (p.line === 'sand') {
    if (!done('mold')) return ['pattern']
    if (!done('pour')) return ['flask']
    if (!done('shakeout')) return ['flask', 'sprue']
    if (!done('fettle')) return ['housing', 'riser']
    return done('finish') ? ['housing', 'housingBore'] : ['housing']
  }
  if (p.line === 'cast') {
    if (!done('melt')) return ['ingot']
    if (!done('cast')) return ['ladle']
    if (!done('gatetrim')) return ['block', 'gate']
    return done('finish') ? ['block', 'bores'] : ['block']
  }
  if (!done('preform')) return ['billet']
  if (!done('press')) return ['preform']
  return done('trim') ? ['crank'] : ['crank', 'flash']
}

const WOOD = <meshStandardMaterial color="#c39a63" roughness={0.85} />
const THROWS = [-0.45, -0.15, 0.15, 0.45]

function ProductSlot({ index }: { index: number }) {
  const root = useRef<Group>(null)
  const parts = useRef<Partial<Record<Form, Group | null>>>({})
  const lastId = useRef(0)
  const metal = useMemo(() => new MeshStandardMaterial({ metalness: 0.75, roughness: 0.45 }), [])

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
    g.scale.setScalar(Math.min(1, 0.05 + p.s - START_S[p.line]))

    const shown = formsOf(p)
    for (const f of FORMS) {
      const part = parts.current[f]
      if (part) part.visible = shown.includes(f)
    }

    const done = hasDone(p, 'finish')
    metal.color.copy(done ? FINISHED : RAW)
    metal.roughness = done ? 0.2 : 0.5
    if (p.heat < 0.5) metal.emissive.lerpColors(COLD, WARM, p.heat * 2)
    else metal.emissive.lerpColors(WARM, HOT, (p.heat - 0.5) * 2)
    metal.emissiveIntensity = p.heat * 2.2
  })

  const part = (f: Form) => (el: Group | null) => { parts.current[f] = el }

  return (
    <group ref={root} visible={false}>
      <group ref={part('pattern')}>
        <mesh position-y={0.1} castShadow><boxGeometry args={[1.3, 0.2, 1]} />{WOOD}</mesh>
        <mesh position-y={0.45} castShadow><cylinderGeometry args={[0.36, 0.42, 0.5, 24]} />{WOOD}</mesh>
      </group>
      <group ref={part('flask')}>
        {[0.24, 0.72].map((y) => (
          <mesh key={y} position-y={y} castShadow><boxGeometry args={[1.5, 0.46, 1.2]} /><meshStandardMaterial color="#6d7c87" metalness={0.4} roughness={0.5} /></mesh>
        ))}
        <mesh position-y={0.96}><boxGeometry args={[1.36, 0.03, 1.06]} /><meshStandardMaterial color="#b58f62" roughness={1} /></mesh>
      </group>
      <group ref={part('sprue')}>
        {[-0.35, 0.35].map((x) => <mesh key={x} position={[x, 0.985, 0]} material={metal}><cylinderGeometry args={[0.14, 0.14, 0.03, 20]} /></mesh>)}
      </group>
      <group ref={part('housing')}>
        <mesh position-y={0.08} material={metal} castShadow><boxGeometry args={[1.2, 0.16, 0.9]} /></mesh>
        <mesh position-y={0.5} rotation-x={Math.PI / 2} material={metal} castShadow><cylinderGeometry args={[0.42, 0.42, 0.55, 28]} /></mesh>
        <mesh position={[0.45, 0.72, 0]} rotation-z={Math.PI / 2} material={metal} castShadow><cylinderGeometry args={[0.18, 0.18, 0.6, 20]} /></mesh>
        <mesh position={[0.74, 0.72, 0]} rotation-z={Math.PI / 2} material={metal} castShadow><cylinderGeometry args={[0.27, 0.27, 0.08, 20]} /></mesh>
      </group>
      <group ref={part('riser')}>
        <mesh position={[-0.1, 0.98, 0]} material={metal} castShadow><cylinderGeometry args={[0.14, 0.1, 0.24, 14]} /></mesh>
      </group>
      <group ref={part('housingBore')}>
        <mesh position={[0, 0.5, 0]} rotation-x={Math.PI / 2}><cylinderGeometry args={[0.24, 0.24, 0.57, 24]} /><meshStandardMaterial color="#14181b" roughness={0.6} /></mesh>
      </group>
      <group ref={part('preform')} position-y={0.28}>
        {[[0, 0.17, 1.4], [-0.45, 0.27, 0.32], [0, 0.27, 0.32], [0.45, 0.27, 0.32]].map(([x, r, h]) => (
          <mesh key={`${x}${r}`} position-x={x} rotation-z={Math.PI / 2} material={metal} castShadow><cylinderGeometry args={[r, r, h, 18]} /></mesh>
        ))}
      </group>
      <group ref={part('ingot')}>
        {[[0, 0.14, -0.25], [0, 0.14, 0.25], [0, 0.4, 0]].map(([x, y, z], i) => (
          <mesh key={i} position={[x, y, z]} material={metal} castShadow><boxGeometry args={[1, 0.24, 0.4]} /></mesh>
        ))}
      </group>
      <group ref={part('ladle')}>
        <mesh position-y={0.45} castShadow>
          <cylinderGeometry args={[0.6, 0.45, 0.9, 24, 1, true]} />
          <meshStandardMaterial color="#4b4340" roughness={0.9} side={2} />
        </mesh>
        <mesh position-y={0.78} material={metal}><cylinderGeometry args={[0.56, 0.56, 0.05, 24]} /></mesh>
      </group>
      <group ref={part('block')}>
        <mesh position-y={0.4} material={metal} castShadow><boxGeometry args={[1.3, 0.8, 0.8]} /></mesh>
        <mesh position={[0, 0.12, 0]} material={metal} castShadow><boxGeometry args={[1.4, 0.24, 1]} /></mesh>
        {[-0.45, 0, 0.45].map((x) => (
          <mesh key={x} position={[x, 0.45, 0]} material={metal} castShadow><boxGeometry args={[0.1, 0.6, 0.92]} /></mesh>
        ))}
      </group>
      <group ref={part('gate')}>
        <mesh position={[0, 0.95, 0]} material={metal} castShadow><cylinderGeometry args={[0.12, 0.18, 0.35, 12]} /></mesh>
        <mesh position={[0, 0.03, 0]} material={metal}><boxGeometry args={[1.6, 0.05, 1.2]} /></mesh>
      </group>
      <group ref={part('bores')}>
        {THROWS.map((x) => (
          <mesh key={x} position={[x, 0.805, 0]}>
            <cylinderGeometry args={[0.12, 0.12, 0.02, 20]} />
            <meshStandardMaterial color="#14181b" roughness={0.6} />
          </mesh>
        ))}
      </group>
      <group ref={part('billet')}>
        <mesh position-y={0.26} rotation-z={Math.PI / 2} material={metal} castShadow><cylinderGeometry args={[0.26, 0.26, 1.3, 20]} /></mesh>
      </group>
      <group ref={part('crank')} position-y={0.38}>
        {[-0.68, -0.3, 0, 0.3, 0.68].map((x) => (
          <mesh key={x} position-x={x} rotation-z={Math.PI / 2} material={metal} castShadow><cylinderGeometry args={[0.13, 0.13, 0.2, 16]} /></mesh>
        ))}
        {THROWS.map((x, i) => {
          const side = i === 0 || i === 3 ? 1 : -1
          return (
            <group key={x} position-x={x}>
              <mesh position-z={side * 0.22} rotation-z={Math.PI / 2} material={metal} castShadow><cylinderGeometry args={[0.1, 0.1, 0.18, 14]} /></mesh>
              {[-0.1, 0.1].map((o) => (
                <mesh key={o} position={[o, 0, side * 0.04]} material={metal} castShadow><boxGeometry args={[0.07, 0.36, 0.66]} /></mesh>
              ))}
            </group>
          )
        })}
      </group>
      <group ref={part('flash')}>
        <mesh position-y={0.36} material={metal}><boxGeometry args={[1.7, 0.04, 1.1]} /></mesh>
      </group>
    </group>
  )
}

export function Products() {
  return Array.from({ length: POOL }, (_, i) => <ProductSlot key={i} index={i} />)
}
