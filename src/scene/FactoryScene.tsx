import { Environment, Html, useProgress } from '@react-three/drei'
import { Canvas, useFrame } from '@react-three/fiber'
import { Suspense, useRef } from 'react'
import { EQUIPMENT } from '../data/equipment'
import { equipmentZ } from '../data/layout'
import { ACESFilmicToneMapping } from 'three'
import { advance } from '../sim/flow'
import { flow, takeSnapshot, useApp } from '../store'
import { Automation } from './Automation'
import { CameraRig } from './CameraRig'
import { Building } from './Building'
import { Conveyors } from './Conveyors'
import { Machine, MACHINE_HEIGHT, MaterialPipes } from './Machines'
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
    const { product, goHome } = useApp.getState()
    const next = takeSnapshot(product)
    // 따라가던 제품이 출하되면 전체 보기로 돌아간다.
    if (product && next.stage < 0) goHome()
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
    <group key={e.id} position={[e.x, 0, equipmentZ(e)]}>
      <group
        onClick={(ev) => { ev.stopPropagation(); if (ev.delta < 5) select(e.id) }}
        onPointerOver={(ev) => { ev.stopPropagation(); document.body.style.cursor = 'pointer' }}
        onPointerOut={() => { document.body.style.cursor = '' }}
      >
        <Machine equipment={e} />
      </group>
      <Html center position={[0, MACHINE_HEIGHT[e.kind] * (e.scale ?? 1) + 1, 0]} zIndexRange={[5, 0]}>
        <button className="tag" tabIndex={-1} aria-pressed={selectedId === e.id} onClick={() => select(e.id)}>
          {e.name}
        </button>
      </Html>
    </group>
  ))
}

function Loading() {
  const { active, progress } = useProgress()
  return active ? <p className="loading" role="status">공장 모델을 불러오는 중 {Math.round(progress)}%</p> : null
}

export function FactoryScene() {
  return (
    <div className="viewport">
      <Loading />
      <Canvas
        shadows="percentage"
        dpr={[1, 2]}
        gl={{ toneMapping: ACESFilmicToneMapping, toneMappingExposure: 0.92 }}
        camera={{ fov: 38, near: 0.5, far: 600, position: [-10, 34, 52] }}
        fallback={<p className="fallback">이 브라우저에서는 3D 화면(WebGL)을 표시할 수 없습니다. 하드웨어 가속을 켜거나 다른 브라우저를 사용해 주세요.</p>}
      >
        <color attach="background" args={['#7f8a90']} />
        <fog attach="fog" args={['#7f8a90', 130, 420]} />
        <hemisphereLight args={['#dfe8ee', '#55585a', 0.2]} />
        <directionalLight
          castShadow position={[-24, 60, 34]} intensity={2.9} color="#fff1de"
          shadow-mapSize={[4096, 4096]} shadow-bias={-0.0004} shadow-normalBias={0.04}
          shadow-camera-left={-68} shadow-camera-right={62} shadow-camera-top={56} shadow-camera-bottom={-50} shadow-camera-far={160}
        />
        <Simulation />
        <Suspense fallback={null}>
          {/* Blender에서 렌더링한 공장 내부. 금속과 유리에 비친다. */}
          <Environment files="/textures/factory_env.hdr" environmentIntensity={0.7} />
          <Building />
          <Conveyors />
          <MachineNodes />
          <MaterialPipes zOf={equipmentZ} />
          <Automation />
          <Products />
        </Suspense>
        <CameraRig />
      </Canvas>
    </div>
  )
}
