import { type BufferGeometry, type Group, type Material, Matrix4, Mesh, type MeshStandardMaterial } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const lookOf = (m: MeshStandardMaterial) =>
  [m.color.getHex(), m.metalness, m.roughness, m.emissive.getHex(), m.emissiveIntensity, m.opacity, m.side].join()

/** 합친 형상과 재질. 모양이 같은 제품끼리 함께 쓴다. */
const cache = new Map<string, { geometry: BufferGeometry; material: Material | null }[]>()

/**
 * 작은 도형 여러 개로 된 그룹을 재질별로 하나씩 합쳐 그리기 횟수를 줄인다.
 * skin은 제품마다 색이 바뀌는 재질이라 공유하지 않는다.
 */
export function mergeParts(group: Group, name: string, skin: Material) {
  const parts: Mesh[] = []
  group.updateWorldMatrix(true, true)
  group.traverse((o) => { if ((o as Mesh).isMesh) parts.push(o as Mesh) })

  let merged = cache.get(name)
  if (!merged) {
    const toGroup = new Matrix4().copy(group.matrixWorld).invert()
    const byLook = new Map<string, { list: BufferGeometry[]; material: Material | null }>()
    for (const m of parts) {
      const own = m.material === skin
      const key = own ? 'skin' : lookOf(m.material as MeshStandardMaterial)
      const entry = byLook.get(key) ?? { list: [], material: own ? null : (m.material as Material).clone() }
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()
      entry.list.push(g.applyMatrix4(new Matrix4().multiplyMatrices(toGroup, m.matrixWorld)))
      byLook.set(key, entry)
    }
    merged = [...byLook.values()].map(({ list, material }) => ({ geometry: mergeGeometries(list), material }))
    cache.set(name, merged)
  }

  const added = merged.map(({ geometry, material }) => {
    const mesh = new Mesh(geometry, material ?? skin)
    mesh.castShadow = !mesh.material.transparent
    return mesh
  })
  for (const p of parts) p.visible = false
  group.add(...added)
  return () => {
    group.remove(...added)
    for (const p of parts) p.visible = true
  }
}
