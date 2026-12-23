import { useMemo } from 'react'
import { MeshStandardMaterial, type Texture, Vector2 } from 'three'
import { Model } from './Model'
import { Surface, useSurfaces } from './surfaces'

const SIZE: [number, number] = [102, 82]
/** 바닥 텍스처 한 장이 덮는 길이(m) */
const TILE = 16

function Floor() {
  const lib = useSurfaces()
  const material = useMemo(() => {
    const tile = (t: Texture) => { const c = t.clone(); c.repeat.set(SIZE[0] / TILE, SIZE[1] / TILE); return c }
    const mat = new MeshStandardMaterial({
      map: tile(lib.floor.map), roughnessMap: tile(lib.floor.roughnessMap), normalMap: tile(lib.floor.normalMap),
      color: '#b4bab9', roughness: 0.9, normalScale: new Vector2(0.35, 0.35),
    })
    // 같은 텍스처를 훨씬 크게 한 번 더 겹쳐, 넓은 바닥에서 무늬 반복이 드러나지 않게 한다.
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        float wide = texture2D(map, vMapUv * 0.173 + 0.31).g;
        diffuseColor.rgb *= 0.62 + 1.2 * wide;`)
    }
    return mat
  }, [lib])
  return <mesh rotation-x={-Math.PI / 2} position={[-5, 0, -12]} material={material} receiveShadow><planeGeometry args={SIZE} /></mesh>
}

/** 바닥, 안전 통로 표시, 뒤쪽 벽과 배관 */
export function Building() {
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.03} receiveShadow>
        <planeGeometry args={[500, 500]} />
        <meshStandardMaterial color="#5a6164" roughness={1} />
      </mesh>
      <Floor />
      {[-36, -22, -8, 6.5].map((z) => (
        <mesh key={z} rotation-x={-Math.PI / 2} position={[-3, 0.01, z]} receiveShadow>
          <planeGeometry args={[70, 0.12]} />
          <Surface kind="paint" color="#a87c14" repeat={[35, 0.06]} roughness={0.95} />
        </mesh>
      ))}
      <Model name="building" />
      <Model name="utility" />
      <group position={[-41, 0, 15]}><Model name="warehouse" /></group>
    </group>
  )
}
