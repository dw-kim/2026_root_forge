import { Environment, Html, Lightformer } from '@react-three/drei'
import { Canvas, useFrame } from '@react-three/fiber'
import { Suspense, useRef } from 'react'
import { EQUIPMENT } from '../data/equipment'
import { sectionZ } from '../data/layout'
import { advance } from '../sim/flow'
import { flow, takeSnapshot, useApp } from '../store'
import { Automation } from './Automation'
import { CameraRig } from './CameraRig'
import { Building } from './Building'
import { Conveyors } from './Conveyors'
import { Machine, MACHINE_HEIGHT } from './Machines'
import { Products } from './Products'

function Simulation() {
  const sinceSync = useRef(0)
  useFrame((_, dt) => {
    const { paused, speed } = useApp.getState()
    // 탭을 벗어났다 돌아왔을 때 한꺼번에 계산하지 않도록 제한한다.
    if (!paused) advance(flow, Math.min(dt, 0.1) * speed)
    sinceSync.current += dt
    if (sinceSync.current < 0.2) return
    sinceSync.current = 0
    const next = takeSnapshot()
    const prev = useApp.getState().snapshot
    if ((Object.keys(next) as (keyof typeof next)[]).some((k) => next[k] !== prev[k]))
      useApp.setState({ snapshot: next })
  })
  return null
}

function MachineNodes() {
  const selectedId = useApp((s) => s.selectedId)
  const select = useApp((s) => s.select)
  return EQUIPMENT.map((e) => (
    <group key={e.id} position={[e.x, 0, sectionZ(e.section)]}>
      <group
        onClick={(ev) => { ev.stopPropagation(); if (ev.delta < 5) select(e.id) }}
        onPointerOver={(ev) => { ev.stopPropagation(); document.body.style.cursor = 'pointer' }}
        onPointerOut={() => { document.body.style.cursor = '' }}
      >
        <Machine id={e.id} kind={e.kind} />
      </group>
      <Html center position={[0, MACHINE_HEIGHT[e.kind] + 1, 0]} zIndexRange={[5, 0]}>
        <button className="tag" tabIndex={-1} aria-pressed={selectedId === e.id} onClick={() => select(e.id)}>
          {e.name}
        </button>
      </Html>
    </group>
  ))
}

export function FactoryScene() {
  return (
    <div className="viewport">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ fov: 38, near: 0.5, far: 400, position: [-10, 34, 52] }}
        fallback={<p className="fallback">이 브라우저에서는 3D 화면(WebGL)을 표시할 수 없습니다. 하드웨어 가속을 켜거나 다른 브라우저를 사용해 주세요.</p>}
      >
        <color attach="background" args={['#a9b8c2']} />
        <fog attach="fog" args={['#a9b8c2', 110, 260]} />
        <hemisphereLight args={['#eaf4fb', '#8a949b', 0.9]} />
        <directionalLight
          castShadow position={[-24, 60, 34]} intensity={2} color="#fff8ef"
          shadow-mapSize={[4096, 4096]} shadow-bias={-0.0004} shadow-normalBias={0.04}
          shadow-camera-left={-56} shadow-camera-right={56} shadow-camera-top={46} shadow-camera-bottom={-46} shadow-camera-far={160}
        />
        <Environment resolution={128} frames={1}>
          <Lightformer form="rect" intensity={2.2} position={[0, 8, 0]} rotation-x={Math.PI / 2} scale={[14, 5, 1]} />
          <Lightformer form="rect" intensity={1.1} color="#bcd8ee" position={[0, 3, -9]} scale={[16, 3, 1]} />
          <Lightformer form="rect" intensity={0.9} color="#ffc9a0" position={[-9, 2, 3]} rotation-y={Math.PI / 2} scale={[8, 3, 1]} />
        </Environment>
        <Simulation />
        <Suspense fallback={<Html center><p className="loading">공장 모델을 불러오는 중</p></Html>}>
          <Building />
          <Conveyors />
          <MachineNodes />
          <Automation />
          <Products />
        </Suspense>
        <CameraRig />
      </Canvas>
    </div>
  )
}
