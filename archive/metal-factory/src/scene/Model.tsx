import { useGLTF } from '@react-three/drei'
import { useMemo } from 'react'
import { type Material, type Mesh, type Object3D } from 'three'

/** blender/build_assets.py가 내보내는 모델 파일 */
const URL = '/models/factory.glb'

/** GLB 안의 모델 하나를 복제한다. 형상과 재질은 복제본끼리 공유한다. */
export function useModel(name: string): Object3D {
  const { nodes } = useGLTF(URL, false, false)
  return useMemo(() => {
    const source = nodes[name]
    if (!source) throw new Error(`factory.glb에 '${name}' 모델이 없습니다.`)
    const copy = source.clone()
    copy.traverse((o) => {
      const mesh = o as Mesh
      if (!mesh.isMesh) return
      mesh.castShadow = !(mesh.material as Material).transparent
      mesh.receiveShadow = true
    })
    return copy
  }, [nodes, name])
}

export function Model({ name }: { name: string }) {
  return <primitive object={useModel(name)} />
}

useGLTF.preload(URL, false, false)
