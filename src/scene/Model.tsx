import { useGLTF } from '@react-three/drei'
import { useMemo } from 'react'
import { type Material, type Mesh, type Object3D } from 'three'
import { dress, useSurfaces } from './surfaces'

/** blender/build_assets.py가 내보내는 모델 파일 */
const URL = '/models/factory.glb'

/** GLB 안의 모델 하나를 복제한다. 형상과 재질은 복제본끼리 공유한다. */
export function useModel(name: string): Object3D {
  const { nodes } = useGLTF(URL, false, false)
  const surfaces = useSurfaces()
  return useMemo(() => {
    const source = nodes[name]
    if (!source) throw new Error(`factory.glb에 '${name}' 모델이 없습니다.`)
    const copy = source.clone()
    copy.traverse((o) => {
      const mesh = o as Mesh
      if (!mesh.isMesh) return
      // 건물처럼 음영을 bake하지 않은 모델에는 두 번째 UV가 없다.
      mesh.material = dress(mesh.material as Material, !!mesh.geometry.attributes.uv1, surfaces)
      mesh.castShadow = !mesh.material.transparent
      mesh.receiveShadow = true
    })
    return copy
  }, [nodes, name, surfaces])
}

export function Model({ name }: { name: string }) {
  return <primitive object={useModel(name)} />
}

useGLTF.preload(URL, false, false)
