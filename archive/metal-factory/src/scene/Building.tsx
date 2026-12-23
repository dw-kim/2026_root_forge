import { Model } from './Model'

/** 바닥, 안전 통로 표시, 뒤쪽 벽과 배관 */
export function Building() {
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.03} receiveShadow>
        <planeGeometry args={[500, 500]} />
        <meshStandardMaterial color="#8fa0ab" roughness={0.9} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-z={-5} receiveShadow>
        <planeGeometry args={[96, 68]} />
        <meshStandardMaterial color="#b4c0c7" roughness={0.38} metalness={0.15} />
      </mesh>
      {[-22, -8, 6.5].map((z) => (
        <mesh key={z} rotation-x={-Math.PI / 2} position={[-4, 0.01, z]}>
          <planeGeometry args={[58, 0.12]} />
          <meshStandardMaterial color="#efb21f" roughness={0.8} />
        </mesh>
      ))}
      <Model name="building" />
      <Model name="utility" />
      <group position={[-41, 0, 13]}><Model name="warehouse" /></group>
    </group>
  )
}
