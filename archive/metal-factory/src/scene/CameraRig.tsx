import { CameraControls } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { PerspectiveCamera } from 'three'
import { equipmentById } from '../data/equipment'
import { sectionZ } from '../data/layout'
import { useApp } from '../store'

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

export function CameraRig() {
  const controls = useRef<CameraControls>(null)
  const { camera, size } = useThree()
  const selectedId = useApp((s) => s.selectedId)
  const homeRequests = useApp((s) => s.homeRequests)
  const first = useRef(true)
  const aspect = size.width / size.height

  useEffect(() => {
    const c = controls.current
    if (!c) return
    const animate = !first.current && !reducedMotion.matches
    first.current = false
    const e = selectedId ? equipmentById(selectedId) : undefined
    if (e) {
      const z = sectionZ(e.section)
      // 오른쪽 설명 패널에 가리지 않도록 설비를 화면 왼쪽에 둔다.
      const shift = aspect > 1.1 ? 1.8 : 0
      // 앞 라인 위의 배관보다 높은 곳에서 내려다본다.
      c.setLookAt(e.x - 4 + shift, 10, z + 10.5, e.x + shift, 1.8, z, animate)
      return
    }
    // 라인 전체 폭이 화면에 들어오도록 화면비에 맞춰 거리를 정한다.
    const halfV = (((camera as PerspectiveCamera).fov / 2) * Math.PI) / 180
    const dist = Math.min(140, Math.max(44, 36 / (Math.tan(halfV) * aspect)))
    c.setLookAt(-0.3 * dist, 0.52 * dist, 0.8 * dist - 5, 0, 0, -5, animate)
  }, [selectedId, homeRequests, aspect, camera])

  return (
    <CameraControls
      ref={controls} makeDefault smoothTime={0.45}
      minDistance={6} maxDistance={150} maxPolarAngle={Math.PI / 2 - 0.06}
    />
  )
}
