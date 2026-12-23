import { useLayoutEffect, useRef } from 'react'
import { type InstancedMesh, Object3D } from 'three'
import { LINES } from '../data/equipment'
import { BELT_Y, ROUTES } from '../data/layout'

const WIDTH = 1.7

interface Run { x: number; z: number; length: number; vertical: boolean }

/** 제품 경로의 각 직선 구간을 컨베이어로 만든다. 여러 라인이 함께 쓰는 구간은 한 번만 만든다. */
const RUNS: Run[] = (() => {
  const runs = new Map<string, Run>()
  for (const line of LINES) {
    const route = ROUTES[line]
    for (let i = 1; i < route.length; i++) {
      const [ax, az] = route[i - 1]
      const [bx, bz] = route[i]
      const vertical = ax === bx
      const span = Math.abs(ax - bx) + Math.abs(az - bz)
      // 모서리는 가로 구간이 채우고, 세로 구간은 그만큼 짧게 만든다.
      runs.set([ax, az, bx, bz].join(), { x: (ax + bx) / 2, z: (az + bz) / 2, length: span + (vertical ? -WIDTH : WIDTH), vertical })
    }
  }
  return [...runs.values()]
})()

function steps(run: Run, spacing: number) {
  const n = Math.max(1, Math.floor(run.length / spacing))
  return Array.from({ length: n }, (_, i) => {
    const t = (i + 0.5) * (run.length / n) - run.length / 2
    return run.vertical ? { x: run.x, z: run.z + t } : { x: run.x + t, z: run.z }
  })
}

const ROLLERS = RUNS.flatMap((r) => steps(r, 0.42).map((p) => ({ ...p, vertical: r.vertical })))
const LEGS = RUNS.flatMap((r) => steps(r, 2.6).flatMap((p) => [-0.75, 0.75].map((o) =>
  r.vertical ? { x: p.x + o, z: p.z } : { x: p.x, z: p.z + o })))

export function Conveyors() {
  const rollers = useRef<InstancedMesh>(null)
  const legs = useRef<InstancedMesh>(null)

  useLayoutEffect(() => {
    const o = new Object3D()
    ROLLERS.forEach((p, i) => {
      o.position.set(p.x, BELT_Y - 0.09, p.z)
      o.rotation.set(p.vertical ? 0 : Math.PI / 2, 0, p.vertical ? Math.PI / 2 : 0)
      o.updateMatrix()
      rollers.current?.setMatrixAt(i, o.matrix)
    })
    o.rotation.set(0, 0, 0)
    LEGS.forEach((p, i) => {
      o.position.set(p.x, (BELT_Y - 0.2) / 2, p.z)
      o.updateMatrix()
      legs.current?.setMatrixAt(i, o.matrix)
    })
    for (const m of [rollers.current, legs.current]) {
      if (!m) continue
      m.instanceMatrix.needsUpdate = true
      m.computeBoundingSphere()
    }
  }, [])

  return (
    <group>
      {RUNS.map((r, i) => (
        <group key={i} position={[r.x, BELT_Y, r.z]} rotation-y={r.vertical ? Math.PI / 2 : 0}>
          {[-1, 1].map((side) => (
            <group key={side}>
              <mesh position={[0, -0.12, side * (WIDTH / 2)]} castShadow receiveShadow>
                <boxGeometry args={[r.length, 0.24, 0.1]} />
                <meshStandardMaterial color="#dfe6ea" roughness={0.4} metalness={0.15} />
              </mesh>
              <mesh position={[0, -0.18, side * (WIDTH / 2 + 0.055)]}>
                <boxGeometry args={[r.length, 0.06, 0.02]} />
                <meshStandardMaterial color="#35c8f5" emissive="#1db4ee" emissiveIntensity={1.4} />
              </mesh>
            </group>
          ))}
          <mesh position={[0, -0.2, 0]} receiveShadow>
            <boxGeometry args={[r.length, 0.06, WIDTH - 0.1]} />
            <meshStandardMaterial color="#2a3238" roughness={0.9} />
          </mesh>
        </group>
      ))}
      <instancedMesh ref={rollers} args={[undefined, undefined, ROLLERS.length]} receiveShadow>
        <cylinderGeometry args={[0.09, 0.09, WIDTH - 0.12, 10]} />
        <meshStandardMaterial color="#8d9aa3" roughness={0.35} metalness={0.8} />
      </instancedMesh>
      <instancedMesh ref={legs} args={[undefined, undefined, LEGS.length]} castShadow>
        <boxGeometry args={[0.12, BELT_Y - 0.2, 0.12]} />
        <meshStandardMaterial color="#7d8b95" roughness={0.6} metalness={0.4} />
      </instancedMesh>
    </group>
  )
}
