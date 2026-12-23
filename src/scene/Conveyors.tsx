import { useLayoutEffect, useRef } from 'react'
import { type InstancedMesh, Object3D } from 'three'
import { LINES } from '../data/equipment'
import { BELT_Y, COLLECT_X, END_X, SECTION_Z, START_X } from '../data/layout'
import { Surface } from './surfaces'

const WIDTH = 1.7

interface Run { x: number; z: number; length: number; vertical: boolean }

const across = (x0: number, x1: number, z: number): Run => ({ x: (x0 + x1) / 2, z, length: x1 - x0, vertical: false })
const TOP_Z = Math.min(...LINES.map((l) => SECTION_Z[l]))
const HALF = WIDTH / 2

const RUNS: Run[] = [
  // 맨 뒤 라인은 모서리까지 채우고, 나머지는 세로 컨베이어 옆면에서 끝난다.
  ...LINES.map((l) => across(START_X[l] - HALF, COLLECT_X + (SECTION_Z[l] === TOP_Z ? HALF : -HALF), SECTION_Z[l])),
  { x: COLLECT_X, z: (TOP_Z + SECTION_Z.shared) / 2, length: SECTION_Z.shared - TOP_Z - WIDTH, vertical: true },
  across(END_X - HALF, COLLECT_X + HALF, SECTION_Z.shared),
]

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
                <Surface kind="steel" color="#aeb4b6" repeat={[r.length / 2, 0.15]} roughness={0.55} metalness={0.9} />
              </mesh>
              <mesh position={[0, -0.18, side * (WIDTH / 2 + 0.055)]}>
                <boxGeometry args={[r.length, 0.06, 0.02]} />
                <meshStandardMaterial color="#1fa9dc" emissive="#1296d0" emissiveIntensity={0.35} />
              </mesh>
            </group>
          ))}
          <mesh position={[0, -0.2, 0]} receiveShadow>
            <boxGeometry args={[r.length, 0.06, WIDTH - 0.1]} />
            <Surface kind="powder" color="#22282b" repeat={[r.length / 2, 0.8]} roughness={0.95} />
          </mesh>
        </group>
      ))}
      <instancedMesh ref={rollers} args={[undefined, undefined, ROLLERS.length]} receiveShadow>
        <cylinderGeometry args={[0.09, 0.09, WIDTH - 0.12, 10]} />
        <Surface kind="steel" color="#a9afb1" repeat={[0.3, 0.8]} roughness={0.5} metalness={1} />
      </instancedMesh>
      <instancedMesh ref={legs} args={[undefined, undefined, LEGS.length]} castShadow>
        <boxGeometry args={[0.12, BELT_Y - 0.2, 0.12]} />
        <Surface kind="powder" color="#4a5256" repeat={[0.1, 0.5]} roughness={0.8} />
      </instancedMesh>
    </group>
  )
}
