import { useTexture } from '@react-three/drei'
import { useMemo } from 'react'
import {
  CanvasTexture, type Material, type MeshStandardMaterial, NoColorSpace, RepeatWrapping, SRGBColorSpace, type Texture, Vector2,
} from 'three'

/** blender/surfaces.py가 만든 표면 텍스처 */
const KINDS = ['paint', 'powder', 'steel', 'wood', 'floor'] as const
export type SurfaceKind = (typeof KINDS)[number]
interface Maps { map: Texture; roughnessMap: Texture; normalMap: Texture }

const FILES = [
  ...KINDS.flatMap((k) => ['c', 'r', 'n'].map((c) => `/textures/${k}_${c}.jpg`)),
  '/textures/shading.jpg',
]

function setup(t: Texture, srgb: boolean) {
  t.wrapS = t.wrapT = RepeatWrapping
  t.flipY = false
  t.anisotropy = 8
  t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace
  t.needsUpdate = true
  return t
}

let library: (Record<SurfaceKind, Maps> & { shading: Texture }) | undefined

export function useSurfaces() {
  const textures = useTexture(FILES)
  if (!library) {
    const maps = Object.fromEntries(KINDS.map((k, i) => [k, {
      map: setup(textures[i * 3], true),
      roughnessMap: setup(textures[i * 3 + 1], false),
      normalMap: setup(textures[i * 3 + 2], false),
    }])) as Record<SurfaceKind, Maps>
    const shading = setup(textures[FILES.length - 1], false)
    shading.channel = 1
    library = { ...maps, shading }
  }
  return library
}
useTexture.preload(FILES)

/** 장비 조작 화면(HMI) 그림. 모든 화면이 함께 쓴다. */
let hmi: CanvasTexture | undefined
function hmiTexture() {
  if (hmi) return hmi
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 384
  const g = c.getContext('2d')!
  const box = (x: number, y: number, w: number, h: number, fill: string) => { g.fillStyle = fill; g.fillRect(x, y, w, h) }
  const text = (s: string, x: number, y: number, size: number, fill: string) => {
    g.fillStyle = fill
    g.font = `600 ${size}px "Pretendard Variable", "Malgun Gothic", sans-serif`
    g.fillText(s, x, y)
  }
  box(0, 0, 512, 384, '#0d1a22')
  box(0, 0, 512, 52, '#1c3a4c')
  text('자동 운전', 18, 37, 28, '#dcebf2')
  box(404, 14, 90, 26, '#2f9e5b')
  text('RUN', 424, 35, 21, '#f2fff7')
  box(18, 70, 306, 190, '#12252f')
  g.strokeStyle = '#27414f'
  for (let y = 108; y < 260; y += 38) { g.beginPath(); g.moveTo(18, y); g.lineTo(324, y); g.stroke() }
  for (const [color, base, amp] of [['#e08a3c', 150, 34], ['#58b4d6', 205, 20]] as const) {
    g.strokeStyle = color
    g.lineWidth = 4
    g.beginPath()
    for (let x = 0; x <= 306; x += 6) g.lineTo(18 + x, base - amp * Math.tanh(Math.sin(x / 26) * 2.2))
    g.stroke()
  }
  for (let i = 0; i < 4; i++) {
    box(342, 70 + i * 49, 152, 41, '#17303d')
    box(352, 95 + i * 49, 132, 7, '#0b161c')
    box(352, 95 + i * 49, [104, 78, 118, 60][i], 7, i === 2 ? '#e08a3c' : '#58b4d6')
    box(352, 80 + i * 49, 56, 6, '#7f98a5')
  }
  for (let i = 0; i < 5; i++) box(18 + i * 97, 284, 87, 78, i === 0 ? '#2f7f50' : i === 4 ? '#94352b' : '#294655')
  hmi = new CanvasTexture(c)
  hmi.flipY = false
  hmi.colorSpace = SRGBColorSpace
  hmi.anisotropy = 8
  return hmi
}

/** Blender 재질 이름(RF_ 제외) → 표면 종류와 요철 세기 */
const BY_MATERIAL: Record<string, [SurfaceKind, number]> = {
  white: ['paint', 0.6], grey: ['paint', 0.6], blue: ['paint', 0.6], orange: ['paint', 0.7], yellow: ['paint', 0.8],
  dark: ['powder', 0.6], black: ['powder', 0.5], brick: ['powder', 1], silver: ['steel', 0.5], wood: ['wood', 0.8],
}

/** 틈새에 낀 먼지와 때: 음영 bake 값이 어두운 곳일수록 표면색도 탁해진다. */
function addGrime(mat: MeshStandardMaterial) {
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float grime = smoothstep(0.05, 0.7, texture2D(aoMap, vAoMapUv).r);
      diffuseColor.rgb *= mix(vec3(0.40, 0.37, 0.33), vec3(1.0), grime);`)
  }
  mat.customProgramCacheKey = () => 'grime'
}

const dressed = new Map<string, Material>()

/** GLB에서 읽은 단색 재질에 표면 텍스처를 입힌다. 같은 재질은 한 번만 만든다. */
export function dress(source: Material, shaded: boolean, lib: NonNullable<typeof library>): Material {
  const key = `${source.name}${shaded ? '' : '-far'}`
  const cached = dressed.get(key)
  if (cached) return cached
  const mat = source.clone() as MeshStandardMaterial
  const name = source.name.replace(/^RF_/, '')
  const surface = BY_MATERIAL[name]
  if (surface) {
    Object.assign(mat, lib[surface[0]])
    mat.normalScale = new Vector2(surface[1], surface[1])
  }
  if (name === 'screen') {
    mat.emissive.set('#ffffff')
    mat.emissiveMap = hmiTexture()
    mat.emissiveIntensity = 0.85
  }
  if (name === 'glass') mat.envMapIntensity = 1.6
  if (shaded && name !== 'glass' && name !== 'screen') {
    mat.aoMap = lib.shading
    mat.aoMapIntensity = 1
    addGrime(mat)
  }
  dressed.set(key, mat)
  return mat
}

/** 코드로 만든 도형에 같은 표면을 입히는 재질. repeat는 텍스처 반복 횟수다. */
export function Surface({ kind, color, repeat = [1, 1], roughness = 0.65, metalness = 0, bump = 0.6 }: {
  kind: SurfaceKind; color: string; repeat?: [number, number]; roughness?: number; metalness?: number; bump?: number
}) {
  const lib = useSurfaces()
  const [u, v] = repeat
  const maps = useMemo(() => {
    const copy = (t: Texture) => { const c = t.clone(); c.repeat.set(u, v); return c }
    const m = lib[kind]
    return { map: copy(m.map), roughnessMap: copy(m.roughnessMap), normalMap: copy(m.normalMap) }
  }, [lib, kind, u, v])
  return <meshStandardMaterial {...maps} color={color} roughness={roughness} metalness={metalness} normalScale={[bump, bump]} />
}
