import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import type { Group, MeshStandardMaterial } from 'three'
import type { EquipmentKind } from '../data/types'
import { flow } from '../store'
import { Model } from './Model'

export const MACHINE_HEIGHT: Record<EquipmentKind, number> = {
  patternShop: 2.9, moldingMachine: 5.2, pouring: 4.4, coolingTunnel: 3.8, degasser: 4.6,
  saw: 3, preformPress: 5.6, shotBlast: 4.6, grinder: 3.4, cmm: 4.2,
  meltFurnace: 4.7, dieCasting: 3.9, shakeout: 4.7, billetFurnace: 4.2, forgePress: 6.6,
  trimPress: 5.1, heatTreat: 4.2, cnc: 3.9, inspection: 3.3, shipping: 4,
}

type Vec3 = [number, number, number]

/** 설비가 제품을 처리하는 동안 밝아지는 면 */
function Glow({ id, at, size, color = '#ff6a1a', idle = 0.25, max = 3, opacity = 1 }: {
  id: string; at: Vec3; size: Vec3; color?: string; idle?: number; max?: number; opacity?: number
}) {
  const mat = useRef<MeshStandardMaterial>(null)
  useFrame((_, dt) => {
    if (!mat.current) return
    const target = flow.active.has(id) ? max : idle
    mat.current.emissiveIntensity += (target - mat.current.emissiveIntensity) * Math.min(1, dt * 4)
  })
  return (
    <mesh position={at}>
      <boxGeometry args={size} />
      <meshStandardMaterial ref={mat} color="#1a0d06" emissive={color} emissiveIntensity={idle}
        transparent={opacity < 1} opacity={opacity} depthWrite={opacity === 1} />
    </mesh>
  )
}

/** 경광등: 처리 중 녹색, 대기 중 어둡게 */
function Beacon({ id, at }: { id: string; at: Vec3 }) {
  return (
    <group position={at}>
      <mesh position-y={0.25}>
        <cylinderGeometry args={[0.04, 0.04, 0.5, 10]} />
        <meshStandardMaterial color="#39444c" />
      </mesh>
      <Glow id={id} at={[0, 0.62, 0]} size={[0.2, 0.28, 0.2]} color="#25d06c" idle={0.15} max={2} />
    </group>
  )
}

const PRESS_LOW = 2.2

function Press({ id, name, top }: { id: string; name: string; top: number }) {
  const ram = useRef<Group>(null)
  useFrame(() => {
    if (!ram.current) return
    const t = flow.active.get(id)
    // 천천히 내려와 짧게 누르고 다시 올라간다.
    const down = t === undefined ? 0 : t < 0.45 ? (t / 0.45) ** 3 : t < 0.6 ? 1 : Math.max(0, 1 - (t - 0.6) / 0.35)
    ram.current.position.y = top - down * (top - PRESS_LOW)
  })
  return (
    <>
      <Model name={name} />
      <group ref={ram} position-y={top}><Model name={`${name}_ram`} /></group>
    </>
  )
}

/** CNC 주축: 가공 중에만 회전하며 소재 위를 오간다. */
function Spindle({ id }: { id: string }) {
  const tool = useRef<Group>(null)
  useFrame((_, dt) => {
    if (!tool.current) return
    const t = flow.active.get(id)
    const cutting = t !== undefined
    tool.current.position.x = -0.3 + (cutting ? Math.sin(t * Math.PI * 6) * 0.35 : 0)
    tool.current.position.y += ((cutting ? 2.2 : 2.5) - tool.current.position.y) * Math.min(1, dt * 6)
    if (cutting) tool.current.rotation.y = t * 160
  })
  return (
    <group ref={tool} position={[-0.3, 2.5, 0]}>
      <mesh><boxGeometry args={[0.26, 0.3, 0.26]} /><meshStandardMaterial color="#f07c1c" roughness={0.4} /></mesh>
      <mesh position-y={-0.26}><cylinderGeometry args={[0.07, 0.05, 0.3, 8]} /><meshStandardMaterial color="#cfd7dc" metalness={0.9} roughness={0.25} /></mesh>
    </group>
  )
}

/** 주입 중에만 보이는 쇳물 줄기 */
function PourStream({ id }: { id: string }) {
  const stream = useRef<Group>(null)
  useFrame(() => {
    const t = flow.active.get(id)
    if (stream.current) stream.current.visible = t !== undefined && t > 0.15 && t < 0.85
  })
  return (
    <group ref={stream} visible={false}>
      <mesh position={[-0.35, 2.25, 0]}>
        <cylinderGeometry args={[0.06, 0.04, 0.65, 10]} />
        <meshStandardMaterial color="#1a0d06" emissive="#ff8a2a" emissiveIntensity={3} />
      </mesh>
    </group>
  )
}

export function Machine({ id, kind }: { id: string; kind: EquipmentKind }) {
  switch (kind) {
    case 'meltFurnace':
      return (
        <>
          <Model name={kind} />
          <Glow id={id} at={[0, 1.8, 1.81]} size={[2.2, 0.35, 0.04]} idle={0.8} />
          <Glow id={id} at={[0, 1.6, -1.08]} size={[2.8, 0.9, 0.04]} />
          <mesh position-y={4.63} rotation-x={-Math.PI / 2}>
            <circleGeometry args={[1, 40]} />
            <meshStandardMaterial color="#1a0d06" emissive="#ff7420" emissiveIntensity={2.4} />
          </mesh>
          <Beacon id={id} at={[1.45, 3, 1.5]} />
        </>
      )
    case 'dieCasting':
      return (
        <>
          <Model name={kind} />
          <Glow id={id} at={[0, 1.7, -1.19]} size={[1.5, 0.9, 0.03]} />
          <Beacon id={id} at={[1.2, 3.4, 1.7]} />
        </>
      )
    case 'shakeout':
      return <><Model name={kind} /><Beacon id={id} at={[1.5, 2.9, 1.5]} /></>
    case 'billetFurnace':
      return (
        <>
          <Model name={kind} />
          <Glow id={id} at={[0, 1.5, -1.08]} size={[4.8, 1, 0.04]} idle={0.9} />
          {[-1.6, 0, 1.6].map((x) => <Glow key={x} id={id} at={[x, 1.9, 1.81]} size={[1.1, 0.35, 0.04]} idle={0.9} />)}
          <Beacon id={id} at={[2.3, 3.1, 1.5]} />
        </>
      )
    case 'forgePress':
      return (
        <>
          <Press id={id} name={kind} top={4.05} />
          {/* 램이 내려갔을 때 피스톤과 상부 프레임을 이어 준다. */}
          <mesh position-y={4.1} castShadow>
            <cylinderGeometry args={[0.44, 0.44, 0.9, 28]} />
            <meshStandardMaterial color="#aab6be" metalness={0.35} roughness={0.45} />
          </mesh>
          <Beacon id={id} at={[2, 5.7, 1.6]} />
        </>
      )
    case 'trimPress':
      return <><Press id={id} name={kind} top={2.6} /><Beacon id={id} at={[1.6, 4.2, 1.6]} /></>
    case 'heatTreat':
      return (
        <>
          <Model name={kind} />
          <Glow id={id} at={[0, 1.6, -1.08]} size={[5.2, 1, 0.04]} idle={0.6} max={2.2} />
          {[-1.8, -0.6, 0.6, 1.8].map((x) => <Glow key={x} id={id} at={[x, 1.8, 1.81]} size={[0.8, 0.4, 0.04]} idle={0.6} max={2.4} />)}
          <Beacon id={id} at={[2.5, 3, 1.5]} />
        </>
      )
    case 'cnc':
      return (
        <>
          <Model name={kind} />
          <Spindle id={id} />
          <Glow id={id} at={[-0.6, 2.68, 1.2]} size={[2.4, 0.06, 0.1]} color="#bfe6ff" idle={0.8} max={2.5} />
          <Beacon id={id} at={[1.9, 3.2, 1.5]} />
        </>
      )
    case 'inspection':
      return (
        <>
          <Model name={kind} />
          <Glow id={id} at={[0, 1.7, 0]} size={[0.03, 1.4, 2.2]} color="#1fa8ff" idle={0.1} max={2.5} opacity={0.35} />
          <Beacon id={id} at={[0, 3.25, 1.4]} />
        </>
      )
    case 'shipping':
      // 공통 라인은 왼쪽으로 흐르므로 입구가 오른쪽을 향하게 뒤집는다.
      return <group scale-x={-1}><Model name={kind} /></group>
    case 'preformPress':
      return <><Press id={id} name={kind} top={3.05} /><Beacon id={id} at={[1.8, 4.7, 1.6]} /></>
    case 'pouring':
      return (
        <>
          <Model name={kind} />
          <mesh position={[0, 3.36, -3.2]} rotation-x={-Math.PI / 2}>
            <circleGeometry args={[0.85, 36]} />
            <meshStandardMaterial color="#1a0d06" emissive="#ff7420" emissiveIntensity={2.4} />
          </mesh>
          <PourStream id={id} />
          <Beacon id={id} at={[1.6, 3.95, 1.6]} />
        </>
      )
    case 'coolingTunnel':
      return (
        <>
          <Model name={kind} />
          {[-1.8, 0, 1.8].map((x) => <Glow key={x} id={id} at={[x, 1.8, 1.81]} size={[1.2, 0.3, 0.04]} color="#2fb4ff" idle={0.4} max={2} />)}
          <Beacon id={id} at={[2.5, 3, 1.5]} />
        </>
      )
    case 'patternShop': return <><Model name={kind} /><Beacon id={id} at={[1.5, 2.8, 1.5]} /></>
    case 'moldingMachine': return <><Model name={kind} /><Beacon id={id} at={[1.4, 3.4, 1.6]} /></>
    case 'degasser': return <><Model name={kind} /><Beacon id={id} at={[0.9, 3.4, 1.5]} /></>
    case 'saw': return <><Model name={kind} /><Beacon id={id} at={[1.4, 2.9, 1.5]} /></>
    case 'shotBlast': return <><Model name={kind} /><Beacon id={id} at={[1.6, 3.4, 1.5]} /></>
    case 'grinder': return <><Model name={kind} /><Beacon id={id} at={[1.4, 3, 1.5]} /></>
    case 'cmm': return <><Model name={kind} /><Beacon id={id} at={[0.4, 3.3, 1.5]} /></>
  }
}
