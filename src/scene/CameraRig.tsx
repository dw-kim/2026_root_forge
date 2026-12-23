import { CameraControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { PerspectiveCamera, Vector3 } from 'three'
import { equipmentById } from '../data/equipment'
import { BELT_Y, equipmentZ, pointAt } from '../data/layout'
import { productById, useApp } from '../store'
import { MACHINE_HEIGHT } from './Machines'

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

/** 현황판의 폭과 여백(px). styles.css의 .side와 맞춘다. */
const PANEL = 332

export function CameraRig() {
  const controls = useRef<CameraControls>(null)
  const { camera, size } = useThree()
  const selectedId = useApp((s) => s.selectedId)
  const homeRequests = useApp((s) => s.homeRequests)
  const productId = useApp((s) => s.product?.id)
  /** 추적을 시작할 때 카메라가 보던 곳과 제품 사이의 거리. 0으로 줄어들며 제품에 붙는다. */
  const offset = useRef<Vector3 | null>(null)
  const first = useRef(true)
  /** 떠 있는 현황판에 가리지 않는 영역의 화면비 */
  const aspect = (size.width - PANEL) / size.height

  // 현황판이 가리는 폭의 절반만큼 화면 중심을 왼쪽으로 옮긴다.
  useEffect(() => {
    const cam = camera as PerspectiveCamera
    cam.setViewOffset(size.width, size.height, PANEL / 2, 0, size.width, size.height)
    return () => cam.clearViewOffset()
  }, [camera, size])

  useEffect(() => {
    const c = controls.current
    if (!c) return
    const animate = !first.current && !reducedMotion.matches
    first.current = false
    if (productId !== undefined) {
      // 각도와 거리만 정하고, 위치는 매 프레임 제품을 따라간다. 이후 회전과 확대는 사용자가 조절한다.
      offset.current = null
      c.normalizeRotations()
      c.rotateTo(-0.45, 1.0, animate)
      c.dollyTo(9, animate)
      return
    }
    const e = selectedId ? equipmentById(selectedId) : undefined
    if (e) {
      const z = equipmentZ(e)
      // 설비가 클수록, 화면이 좁을수록 멀리서 본다.
      const height = MACHINE_HEIGHT[e.kind] * (e.scale ?? 1)
      const k = Math.max(1, height / 4.8) * Math.max(1, 1.15 / aspect)
      const depth = e.kind === 'injection' ? -1.5 : 0
      // 사출기 앞에는 천장 크레인이, 커넥터 건조기 왼쪽 앞에는 출하장이 있어 가리지 않는 쪽에서 본다.
      const side = e.kind === 'injection' ? -2.2 : e.kind === 'dryer' && e.section === 'connector' ? 6 : -4.5
      c.setLookAt(e.x + side * k, 1 + 6.6 * k, z + depth + 12.5 * k, e.x, height * 0.42, z + depth, animate)
      return
    }
    // 라인 전체 폭이 화면에 들어오도록 화면비에 맞춰 거리를 정한다.
    const halfV = (((camera as PerspectiveCamera).fov / 2) * Math.PI) / 180
    const dist = Math.min(230, Math.max(60, 54 / (Math.tan(halfV) * aspect)))
    c.setLookAt(-6 - 0.16 * dist, 0.6 * dist, 0.78 * dist - 13, -6, 0, -13, animate)
  }, [selectedId, productId, homeRequests, aspect, camera])

  useFrame((_, dt) => {
    const c = controls.current
    const p = productId === undefined ? undefined : productById(productId)
    if (!c || !p) return
    const at = pointAt(p.line, p.s)
    if (!offset.current) offset.current = c.getTarget(new Vector3()).sub(new Vector3(at.x, BELT_Y + 0.4, at.z))
    offset.current.multiplyScalar(reducedMotion.matches ? 0 : Math.exp(-dt * 4))
    const o = offset.current
    c.moveTo(at.x + o.x, BELT_Y + 0.4 + o.y, at.z + o.z, false)
  })

  return (
    <CameraControls
      ref={controls} makeDefault smoothTime={0.45}
      minDistance={6} maxDistance={240} maxPolarAngle={Math.PI / 2 - 0.06}
    />
  )
}
