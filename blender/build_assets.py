"""RootForge 3D 에셋 생성 스크립트 (Blender 5.x)

별도 Scene 'RootForge_Assets'에 모델을 만들고 public/models/factory.glb로 내보낸다.
좌표는 웹(three.js)과 같은 Y-up 기준으로 적고, 메시를 만들 때 Blender의 Z-up으로 바꾼다.
표면 텍스처(blender/surfaces.py)를 먼저 만든 뒤 실행한다.
실행: blender -b -P blender/build_assets.py -- <프로젝트 경로>
"""
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = sys.argv[sys.argv.index('--') + 1]
SCENE = 'RootForge_Assets'
PREFIX = 'RF_'

# 이름: (색상 sRGB, metallic, roughness, alpha, 발광 세기)
PALETTE = {
    'white': ('b7bcba', 0.0, 0.56, 1, 0),   # 라이트 그레이 도장 철판
    'grey': ('6f777b', 0.0, 0.62, 1, 0),
    'dark': ('24292c', 0.0, 0.72, 1, 0),    # 분체 도장
    'black': ('15181a', 0.0, 0.6, 1, 0),
    'blue': ('163a5a', 0.0, 0.5, 1, 0),
    'orange': ('a35a22', 0.0, 0.52, 1, 0),
    'yellow': ('b98612', 0.0, 0.66, 1, 0),
    'silver': ('b4b8b9', 1.0, 0.4, 1, 0),  # 스테인리스
    'brick': ('8f6a58', 0.0, 0.9, 1, 0),
    'wood': ('b08a5c', 0.0, 0.95, 1, 0),
    'glass': ('9db4ba', 0.0, 0.05, 0.16, 0),
    'cyan': ('1fa9dc', 0.0, 0.4, 1, 0.9),
    'screen': ('10181d', 0.0, 0.25, 1, 0),  # 조작 화면. 그림은 웹에서 입힌다.
}
# 재질 → 표면 텍스처 (public/textures, blender/surfaces.py에서 생성)
SURFACE = {'white': 'paint', 'grey': 'paint', 'blue': 'paint', 'orange': 'paint', 'yellow': 'paint',
           'dark': 'powder', 'black': 'powder', 'brick': 'powder', 'silver': 'steel', 'wood': 'wood'}
UV_METERS = 2.0  # 텍스처 한 장이 덮는 길이
ORDER = list(PALETTE)


def linear(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c]


def material(name):
    key = PREFIX + name
    mat = bpy.data.materials.get(key) or bpy.data.materials.new(key)
    mat.use_nodes = True
    color, metal, rough, alpha, glow = PALETTE[name]
    node = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    rgb = (*linear(color), 1)
    node.inputs['Base Color'].default_value = rgb
    node.inputs['Metallic'].default_value = metal
    node.inputs['Roughness'].default_value = rough
    node.inputs['Alpha'].default_value = alpha
    if glow:
        node.inputs['Emission Color'].default_value = rgb
        node.inputs['Emission Strength'].default_value = glow
    if alpha < 1:
        mat.surface_render_method = 'BLENDED'
    mat.diffuse_color = (*rgb[:3], alpha)
    return mat


def conv(p):
    return Vector((p[0], -p[2], p[1]))


class Part:
    """여러 도형을 하나의 오브젝트로 합치는 빌더"""

    def __init__(self, name, parent=None, at=(0, 0, 0)):
        self.name, self.parent, self.at = name, parent, at
        self.bm = bmesh.new()

    def _merge(self, tmp, mat):
        for f in tmp.faces:
            f.material_index = ORDER.index(mat)
            f.smooth = True
        me = bpy.data.meshes.new('tmp')
        tmp.to_mesh(me)
        tmp.free()
        self.bm.from_mesh(me)
        bpy.data.meshes.remove(me)

    def box(self, at, size, mat='white', bevel=0.04, yaw=0, pitch=0):
        if mat == 'cyan' and size[2] <= 0.1 and size[0] > 0.25 and size[1] > 0.2:
            mat, bevel = 'screen', 0
        bevel *= 0.45  # 판금 설비처럼 모서리를 날카롭게
        tmp = bmesh.new()
        bmesh.ops.create_cube(tmp, size=1)
        bmesh.ops.scale(tmp, vec=(size[0], size[2], size[1]), verts=tmp.verts)
        b = min(bevel, min(size) * 0.3)
        if b > 0.004:
            bmesh.ops.bevel(tmp, geom=list(tmp.edges), offset=b, segments=2, profile=0.6, affect='EDGES')
        # yaw: Y축(위) 회전, pitch: Z축 회전 (three.js 기준)
        rot = Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Rotation(-pitch, 4, 'Y')
        bmesh.ops.transform(tmp, matrix=Matrix.Translation(conv(at)) @ rot, verts=tmp.verts)
        self._merge(tmp, mat)
        return self

    def rod(self, a, b, r, mat='silver', r2=None, seg=24, bevel=0.025):
        a, b = conv(a), conv(b)
        d = b - a
        tmp = bmesh.new()
        bmesh.ops.create_cone(tmp, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=d.length)
        w = min(bevel * 0.6, r * 0.3, d.length * 0.3)
        if w > 0.006:
            rims = [e for e in tmp.edges if any(len(f.verts) > 4 for f in e.link_faces)]
            bmesh.ops.bevel(tmp, geom=rims, offset=w, segments=2, profile=0.6, affect='EDGES')
        m = Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
        bmesh.ops.transform(tmp, matrix=m, verts=tmp.verts)
        self._merge(tmp, mat)
        return self

    def ball(self, at, r, mat='silver'):
        tmp = bmesh.new()
        bmesh.ops.create_uvsphere(tmp, u_segments=20, v_segments=12, radius=r)
        bmesh.ops.translate(tmp, vec=conv(at), verts=tmp.verts)
        self._merge(tmp, mat)
        return self

    def pipe(self, pts, r, mat='silver', flange=True):
        """꺾인 배관. 모서리는 구로 메우고 양 끝에 플랜지를 단다."""
        for a, b in zip(pts, pts[1:]):
            self.rod(a, b, r, mat, seg=18, bevel=0)
        for p in pts[1:-1]:
            self.ball(p, r * 1.02, mat)
        if flange:
            for p, q in ((pts[0], pts[1]), (pts[-1], pts[-2])):
                d = (Vector(q) - Vector(p)).normalized() * 0.1
                self.rod(p, tuple(Vector(p) + d), r * 1.35, 'grey', seg=18)
        return self

    def _unwrap(self):
        """실제 크기 기준의 상자 투영 UV. 부품마다 위치를 어긋나게 해 무늬가 반복돼 보이지 않게 한다."""
        uv = self.bm.loops.layers.uv.new('UVMap')
        screen = ORDER.index('screen')
        for f in self.bm.faces:
            n = f.normal
            axis = max(range(3), key=lambda i: abs(n[i]))
            u, v = ((1, 2), (0, 2), (0, 1))[axis]
            if f.material_index == screen:
                us, vs = [l.vert.co[u] for l in f.loops], [l.vert.co[v] for l in f.loops]
                for l in f.loops:
                    l[uv].uv = ((l.vert.co[u] - min(us)) / max(1e-6, max(us) - min(us)),
                                (l.vert.co[v] - min(vs)) / max(1e-6, max(vs) - min(vs)))
                continue
            shift = f.material_index * 0.37
            for l in f.loops:
                l[uv].uv = (l.vert.co[u] / UV_METERS + shift, l.vert.co[v] / UV_METERS + shift)

    def finish(self):
        self._unwrap()
        me = bpy.data.meshes.new(PREFIX + self.name)
        self.bm.to_mesh(me)
        self.bm.free()
        for n in ORDER:
            me.materials.append(material(n))
        ob = bpy.data.objects.new(self.name, me)
        me.name = PREFIX + self.name
        scene.collection.objects.link(ob)
        ob.location = conv(self.at)
        ob.parent = self.parent
        mod = ob.modifiers.new('normals', 'WEIGHTED_NORMAL')
        mod.keep_sharp = False
        return ob


# ── 공통 부품 ──────────────────────────────────────────

def cabinet(p, length, height, body='white', band='blue', panels=3):
    """컨베이어가 가운데를 지나는 터널형 설비 외장"""
    for z in (-1.45, 1.45):
        p.box((0, height / 2 + 0.08, z), (length, height - 0.16, 0.7), body, 0.07)
        p.box((0, 0.08, z), (length + 0.06, 0.16, 0.78), 'dark')
        s = math.copysign(1, z)
        w = (length - 0.3) / panels
        for i in range(panels):
            x = -length / 2 + 0.15 + w * (i + 0.5)
            p.box((x, height * 0.24, z + s * 0.35), (w - 0.1, height * 0.3, 0.05), 'grey', 0.02)
            for k in range(4):
                p.box((x, height * 0.18 + k * 0.1, z + s * 0.385), (w * 0.55, 0.035, 0.02), 'dark', 0)
    p.box((0, height - 0.4, 0), (length - 0.02, 0.8, 2.4), body, 0.05)
    p.box((0, height - 0.16, 0), (length + 0.08, 0.2, 3.68), band, 0.04)
    for x in (-length / 2, length / 2):
        p.box((x, height * 0.42, -1.14), (0.12, height * 0.8, 0.1), 'dark', 0.02)
        p.box((x, height * 0.42, 1.14), (0.12, height * 0.8, 0.1), 'dark', 0.02)


def console(p, x, z):
    """작업자용 조작반"""
    p.rod((x, 0, z), (x, 1.05, z), 0.06, 'grey')
    p.rod((x, 0, z), (x, 0.05, z), 0.26, 'dark')
    p.box((x, 1.35, z), (0.72, 0.6, 0.12), 'dark', 0.03)
    p.box((x, 1.37, z + 0.065), (0.6, 0.42, 0.02), 'cyan', 0)


def rail(p, a, b, y):
    """난간"""
    p.rod((*a[:1], y + 0.9, a[1]), (*b[:1], y + 0.9, b[1]), 0.035, 'yellow', seg=10, bevel=0)
    p.rod((a[0], y + 0.48, a[1]), (b[0], y + 0.48, b[1]), 0.025, 'yellow', seg=10, bevel=0)
    n = max(1, round(math.dist(a, b) / 1.1))
    for i in range(n + 1):
        x, z = (a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n)
        p.rod((x, y, z), (x, y + 0.9, z), 0.035, 'yellow', seg=10, bevel=0)


def press(name, height, span, accent):
    p = Part(name)
    p.box((0, 0.33, 0), (span * 2 + 1.3, 0.66, 3.9), 'dark', 0.06)
    p.box((0, 0.7, 0), (span * 2 + 1.1, 0.1, 3.6), accent, 0.03)
    for x in (-span, span):
        for z in (-1.4, 1.4):
            p.box((x, height / 2 + 0.2, z), (0.5, height - 0.6, 0.55), 'white', 0.07)
            p.box((x, height * 0.42, z + math.copysign(0.29, z)), (0.3, height * 0.45, 0.04), accent, 0.015)
            p.rod((x * 0.72, 0.7, z * 0.78), (x * 0.72, height - 0.7, z * 0.78), 0.11)
    p.box((0, height - 0.35, 0), (span * 2 + 0.9, 1.1, 3.7), 'white', 0.1)
    p.box((0, height - 0.35, 1.87), (span * 2 + 0.3, 0.5, 0.05), accent, 0.02)
    p.box((0, height + 0.24, 0), (span * 2 + 1, 0.12, 3.8), accent, 0.03)
    p.rod((0, height + 0.3, 0), (0, height + 1.0, 0), 0.62, 'grey', seg=32)
    p.rod((0, height + 1.0, 0), (0, height + 1.14, 0), 0.7, 'dark', seg=32)
    for x in (-span * 0.75, span * 0.75):
        p.rod((x, height + 0.3, -0.9), (x, height + 1.15, -0.9), 0.24, 'silver')
        p.ball((x, height + 1.15, -0.9), 0.24, 'silver')
        p.pipe([(x, height + 0.7, -0.9), (0, height + 0.7, -0.4)], 0.07, 'silver', False)
    p.box((0, 0.98, 0), (span * 1.1, 0.03, 1.4), 'silver', 0)
    console(p, span + 1.2, 2.5)
    p.finish()

    ram = Part(name + '_ram')
    w = span * 2 - 0.6
    ram.box((0, 0, 0), (w, 0.8, 2), 'grey', 0.07)
    ram.box((0, 0.1, 1.01), (w * 0.8, 0.16, 0.04), 'yellow', 0.01)
    ram.box((0, -0.46, 0), (w * 0.8, 0.2, 1.5), 'silver', 0.03)
    ram.rod((0, 0.3, 0), (0, 1.5, 0), 0.34, 'silver')
    ram.finish()


def oven():
    p = Part('oven')
    cabinet(p, 5.4, 3, panels=4)
    for x in (-1.6, 0, 1.6):
        p.rod((x, 3, 0), (x, 3.28, 0), 0.52, 'dark', seg=28)
        p.rod((x, 3.28, 0), (x, 3.6, 0), 0.34, 'grey', seg=28)
        p.pipe([(x, 3.5, 0), (x, 4.1, 0), (x, 4.1, -1.2)], 0.16)
    p.pipe([(-2.3, 4.1, -1.2), (2.4, 4.1, -1.2), (2.4, 4.1, -2.6), (2.4, 0.1, -2.6)], 0.24)
    p.rod((-1.2, 0.7, -2.9), (1.2, 0.7, -2.9), 0.55, 'silver', seg=30, bevel=0.1)
    for x in (-0.8, 0.8):
        p.box((x, 0.2, -2.9), (0.2, 0.4, 0.9), 'dark')
    console(p, 3.3, 2.4)
    return p.finish()


def inspection():
    p = Part('inspection')
    for z in (-1.45, 1.45):
        p.box((0, 1.45, z), (1.3, 2.9, 0.55), 'white', 0.12)
        p.box((0, 1.6, z - math.copysign(0.29, z)), (0.12, 2, 0.04), 'cyan', 0)
        p.box((0, 0.09, z), (1.6, 0.18, 0.8), 'dark')
    p.box((0, 2.95, 0), (1.3, 0.55, 3.45), 'white', 0.14)
    p.box((0, 3.24, 0), (1.0, 0.08, 3.0), 'blue', 0.03)
    for x, z in ((0, 0), (-0.35, -0.5), (0.35, 0.5)):
        p.box((x, 2.55, z), (0.24, 0.32, 0.24), 'dark', 0.03)
        p.rod((x, 2.28, z), (x, 2.42, z), 0.08, 'black', seg=16)
    # 검사 담당자용 책상과 모니터
    p.box((0.2, 0.92, 3.1), (2.2, 0.08, 0.9), 'white', 0.02)
    for x in (-0.8, 1.2):
        p.box((x, 0.45, 3.1), (0.08, 0.9, 0.8), 'dark', 0.01)
    for x in (-0.3, 0.6):
        p.box((x, 1.42, 2.95), (0.8, 0.5, 0.06), 'dark', 0.02)
        p.box((x, 1.42, 2.985), (0.72, 0.42, 0.02), 'cyan', 0)
        p.rod((x, 0.96, 2.92), (x, 1.2, 2.92), 0.04, 'dark', seg=10)
    return p.finish()


def cmm():
    p = Part('cmm')
    for z in (-1.5, 1.5):
        p.box((0, 0.45, z), (2.8, 0.9, 0.7), 'black', 0.05)
        p.box((0, 0.95, z), (2.6, 0.1, 0.4), 'silver', 0.02)
        p.box((0, 1.95, z), (0.55, 2, 0.42), 'white', 0.08)
    p.box((0, 3.05, 0), (0.6, 0.45, 3.5), 'white', 0.08)
    p.box((0.32, 3.05, 0), (0.05, 0.2, 3.2), 'blue', 0.01)
    p.box((0, 3.1, 0.2), (0.85, 0.8, 0.6), 'grey', 0.08)
    p.box((0, 3.1, 0.2), (0.26, 2, 0.26), 'silver', 0.03)
    p.rod((0, 2.3, 0.2), (0, 2.12, 0.2), 0.05, 'dark', seg=12, bevel=0)
    p.ball((0, 2.1, 0.2), 0.05, 'orange')
    console(p, 1.9, 2.5)
    return p.finish()


def shipping():
    p = Part('shipping')
    cabinet(p, 3.6, 3.9, panels=3)
    p.box((1.76, 1.7, 0), (0.1, 3, 2.3), 'grey', 0.02)
    p.box((-1.84, 3.35, 0), (0.06, 0.3, 2.3), 'yellow', 0.01)
    for px in (-1.1, 1.0):
        for i in range(3):
            p.box((px, 0.1, 2.75 + i * 0.55), (1.7, 0.16, 0.16), 'wood', 0.01)
        for i in range(5):
            p.box((px - 0.7 + i * 0.35, 0.22, 3.3), (0.26, 0.06, 1.4), 'wood', 0.01)
        for bx in (-0.4, 0.4):
            for bz in (-0.33, 0.33):
                for by in range(2 if px < 0 else 1):
                    p.box((px + bx, 0.54 + by * 0.6, 3.3 + bz), (0.74, 0.56, 0.6), 'grey', 0.03)
                    p.box((px + bx, 0.54 + by * 0.6, 3.3 + bz), (0.76, 0.12, 0.62), 'blue', 0.02)
    return p.finish()


def robot():
    base = Part('robot')
    base.rod((0, 0, 0), (0, 0.16, 0), 0.95, 'dark', seg=40)
    base.rod((0, 0.16, 0), (0, 0.55, 0), 0.72, 'white', 0.62, 40, 0.06)
    base.rod((0, 0.5, 0), (0, 0.6, 0), 0.66, 'orange', seg=40)
    base = base.finish()

    j1 = Part('robot_j1', base, (0, 0.6, 0))
    j1.rod((0, 0, 0), (0, 0.35, 0), 0.6, 'white', 0.5, 36, 0.06)
    for z in (-0.33, 0.33):
        j1.box((0, 0.55, z), (0.7, 0.8, 0.2), 'white', 0.08)
    j1.rod((0, 0.75, -0.5), (0, 0.75, 0.5), 0.34, 'white', seg=32, bevel=0.05)
    j1.rod((0, 0.75, -0.54), (0, 0.75, 0.54), 0.2, 'orange', seg=28)
    j1.box((-0.5, 0.4, 0), (0.5, 0.45, 0.5), 'grey', 0.08)
    j1 = j1.finish()

    j2 = Part('robot_j2', j1, (0, 0.75, 0))
    j2.box((0, 0.85, 0), (0.42, 1.7, 0.4), 'white', 0.12)
    j2.box((0, 0.85, 0.21), (0.16, 1.0, 0.04), 'grey', 0.015)
    j2.rod((0, 0, -0.22), (0, 0, 0.22), 0.36, 'white', seg=32)
    j2.rod((0, 1.7, -0.36), (0, 1.7, 0.36), 0.31, 'white', seg=32, bevel=0.05)
    j2.rod((0, 1.7, -0.4), (0, 1.7, 0.4), 0.18, 'orange', seg=28)
    j2.pipe([(-0.27, 0.15, 0.1), (-0.32, 0.9, 0.1), (-0.27, 1.55, 0.1)], 0.045, 'dark', False)
    j2 = j2.finish()

    j3 = Part('robot_j3', j2, (0, 1.7, 0))
    j3.box((-0.15, 0.1, 0), (0.75, 0.5, 0.46), 'white', 0.12)
    j3.rod((0.2, 0.1, 0), (1.5, 0.1, 0), 0.2, 'white', 0.14, 28)
    j3.rod((0.36, 0.1, 0), (0.46, 0.1, 0), 0.23, 'orange', seg=28)
    j3.rod((1.5, 0.1, -0.19), (1.5, 0.1, 0.19), 0.17, 'white', seg=24)
    j3.rod((1.5, 0.1, -0.21), (1.5, 0.1, 0.21), 0.09, 'orange', seg=20)
    j3 = j3.finish()

    j4 = Part('robot_j4', j3, (1.5, 0.1, 0))
    j4.rod((0, 0, 0), (0, -0.34, 0), 0.12, 'grey')
    j4.rod((0, -0.34, 0), (0, -0.42, 0), 0.19, 'dark')
    j4.box((0, -0.47, 0), (0.24, 0.1, 0.62), 'orange', 0.02)
    for z in (-0.26, 0.26):
        j4.box((0, -0.67, z), (0.2, 0.34, 0.07), 'dark', 0.02)
    j4.finish()


def agv():
    p = Part('agv')
    p.box((0, 0.3, 0), (2, 0.36, 1.25), 'white', 0.13)
    p.box((0, 0.5, 0), (1.9, 0.08, 1.15), 'dark', 0.03)
    p.box((0, 0.57, 0), (1.5, 0.1, 0.95), 'orange', 0.03)
    p.box((0, 0.2, 0), (2.04, 0.05, 1.29), 'cyan', 0.015)
    for x in (-0.6, 0.6):
        for z in (-0.5, 0.5):
            p.rod((x, 0.13, z - 0.08), (x, 0.13, z + 0.08), 0.13, 'black', seg=18)
    for x in (-0.9, 0.9):
        p.rod((x, 0.5, 0), (x, 0.62, 0), 0.08, 'black', seg=16)
    p.box((-0.36, 0.9, 0), (0.62, 0.56, 0.8), 'grey', 0.03)
    p.box((0.36, 0.85, 0), (0.62, 0.46, 0.8), 'blue', 0.03)
    return p.finish()


def warehouse():
    """자동창고: z축 방향으로 긴 선반 두 줄과 스태커 크레인"""
    p = Part('warehouse')
    for x in (-1.9, 1.9):
        for z in range(-9, 10, 3):
            for dx in (-0.6, 0.6):
                p.box((x + dx, 3.6, z), (0.12, 7.2, 0.12), 'blue', 0)
        for level in range(5):
            y = 0.4 + level * 1.4
            for dx in (-0.6, 0.6):
                p.box((x + dx, y, 0), (0.1, 0.14, 18.2), 'orange', 0)
            for i in range(12):
                if (i * 7 + level * 5 + (x > 0)) % 4:
                    p.box((x, y + 0.5, -8.25 + i * 1.5), (1.1, 0.8, 1.1), ('grey', 'white', 'wood')[(i + level) % 3], 0.03)
    p.box((0, 0.1, 0), (0.16, 0.2, 18), 'dark', 0)
    p.box((0, 3.8, 2), (0.4, 7.2, 0.5), 'yellow', 0.04)
    p.box((0, 3, 2.7), (1.1, 0.2, 1.3), 'dark', 0.03)
    p.box((0, 3.45, 2.7), (0.9, 0.7, 0.9), 'grey', 0.03)
    return p.finish()


def building():
    p = Part('building')
    xs = [-55 + i * 11 for i in range(10)]
    back = -52
    for x in xs:
        p.box((x, 5.5, back), (0.7, 11, 0.7), 'white', 0.05)
        p.box((x, 0.5, back), (0.95, 1, 0.95), 'grey', 0.05)
        p.box((x, 1.12, back), (0.78, 0.12, 0.78), 'yellow', 0.01)
        # 지붕 트러스 (뒤쪽 일부만)
        front = back + 6
        p.box((x, 10.8, (back + front) / 2), (0.24, 0.24, front - back), 'white', 0.02)
        p.box((x, 9.7, (back + front - 1.2) / 2), (0.18, 0.18, front - back - 1.2), 'white', 0.02)
        zs = [back + i * 1.2 for i in range(6)]
        for i, z in enumerate(zs[:-1]):
            a, b = (9.7, 10.8) if i % 2 == 0 else (10.8, 9.7)
            p.rod((x, a, z), (x, b, zs[i + 1]), 0.06, 'grey', seg=8, bevel=0)
    for y, z in ((10.8, back), (10.8, back + 6), (10.8, back + 3)):
        p.box((0, y, z), (99.4, 0.26, 0.26), 'white', 0.02)
    # 벽 하부와 창틀
    p.box((0, 1.1, back - 0.5), (100, 2.2, 0.25), 'white', 0.02)
    p.box((0, 2.3, back - 0.45), (100, 0.3, 0.3), 'blue', 0.02)
    p.box((0, 9.9, back - 0.5), (100, 1.9, 0.25), 'white', 0.02)
    for i in range(100):
        if i % 11:
            p.box((-55 + i, 5.7, back - 0.42), (0.07, 6.6, 0.1), 'grey', 0)
    for y in (4, 5.6, 7.2):
        p.box((0, y, back - 0.42), (99, 0.07, 0.1), 'grey', 0)
    # 뒷벽 쪽 배관 랙. 도장·플라즈마 설비의 배기관이 여기에 이어진다.
    for line in (-42,):
        for x in xs:
            p.box((x, 3.1, line - 7.3), (0.3, 6.2, 0.3), 'white', 0.03)
            for y in (4.7, 5.75):
                p.box((x, y, line - 7.3), (0.16, 0.16, 2.6), 'dark', 0.01)
        for z, r, y, m in ((-8, 0.24, 5.02, 'silver'), (-7.3, 0.24, 5.02, 'silver'), (-6.65, 0.16, 4.94, 'orange'),
                           (-7.8, 0.32, 6.15, 'silver'), (-6.9, 0.32, 6.15, 'silver')):
            p.rod((-55, y, line + z), (44, y, line + z), r, m, seg=14, bevel=0)
            for x in range(-52, 44, 8):
                p.rod((x, y, line + z), (x + 0.14, y, line + z), r * 1.3, 'grey', seg=14, bevel=0)
    # 금형 교체용 천장 크레인: 사출기 줄 위를 앞뒤로 오간다
    for x in (-24.6, -13.4):
        p.box((x, 9.3, -26), (0.4, 0.8, 52), 'yellow', 0.04)
        for z in (-49, -35.3, -21.3, -7.3, -0.6):
            p.box((x, 4.5, z), (0.45, 9, 0.45), 'white', 0.04)
    for z in (-36.2, -35):
        p.box((-19, 9.95, z), (11.8, 0.6, 0.35), 'orange', 0.04)
    p.box((-17, 10.4, -35.6), (1.3, 0.5, 1.7), 'dark', 0.05)
    p.rod((-17, 7.6, -35.6), (-17, 10.2, -35.6), 0.04, 'dark', seg=8, bevel=0)
    p.box((-17, 7.4, -35.6), (0.34, 0.45, 0.28), 'yellow', 0.05)
    return p.finish()


def tower(p, x, z, r, h):
    """작업 발판이 달린 옥외 탑"""
    p.rod((x, 0, z), (x, 1, z), r * 1.15, 'grey', seg=32)
    p.rod((x, 1, z), (x, h, z), r, 'silver', seg=36, bevel=0.1)
    p.ball((x, h, z), r * 0.98, 'silver')
    for i in range(1, int(h // 4) + 1):
        y = i * 4
        p.rod((x, y, z), (x, y + 0.12, z), r + 0.75, 'dark', seg=28, bevel=0)
        p.rod((x, y + 0.9, z), (x, y + 0.96, z), r + 0.75, 'yellow', seg=28, bevel=0)
    p.pipe([(x, h + r * 0.8, z), (x, h + r + 0.9, z), (x + r + 0.7, h + r + 0.9, z), (x + r + 0.7, 0.4, z)], 0.24)


def utility():
    """옥외 유틸리티: 냉각수·압축공기·집진 설비와 배관"""
    p = Part('utility')
    for x, z, r, h in ((-34, -60, 1.7, 15), (-27, -62, 1.3, 20), (-20, -59.5, 1.6, 13), (8, -61, 1.8, 17), (15, -59.5, 1.4, 14), (37, -60, 1.7, 18)):
        tower(p, x, z, r, h)
    # 누운 탱크
    for x in (-8, 26):
        p.rod((x - 4, 3, -60), (x + 4, 3, -60), 1.6, 'silver', seg=36, bevel=0.4)
        for dx in (-2.6, 2.6):
            p.box((x + dx, 0.8, -60), (0.5, 1.6, 2.4), 'grey', 0.05)
    for i in range(6):
        z = -55 - i * 0.7
        p.rod((-44, 1.2 + (i % 2) * 0.5, z), (54, 1.2 + (i % 2) * 0.5, z), 0.2, 'silver', seg=12, bevel=0)
    # 오른쪽 마당: 냉각탑과 저장 탱크
    for z in (-30, -22):
        p.box((54, 2.2, z), (6, 4.4, 6), 'white', 0.1)
        p.box((54, 1.2, z), (6.1, 1.4, 5), 'dark', 0.02)
        p.rod((54, 4.4, z), (54, 5.3, z), 2.1, 'grey', 1.9, 36)
        p.rod((54, 5.25, z), (54, 5.33, z), 1.7, 'black', seg=36)
    for z in (-11, -5, 1):
        p.rod((54, 0.3, z), (54, 7, z), 2.3, 'silver', seg=40, bevel=0.3)
        for y in (2, 5.6):
            p.rod((54, y, z), (54, y + 0.16, z), 2.36, 'blue', seg=40, bevel=0)
    for i, x in enumerate((49.4, 50.1, 50.8)):
        y = 0.8 + i * 0.35
        p.pipe([(x, y, 12), (x, y, -55)], 0.18, 'orange' if i == 1 else 'silver')
    for z in range(-52, 12, 6):
        p.box((50.1, 0.35, z), (2.4, 0.7, 0.2), 'dark', 0.02)
    return p.finish()


# ── 사출 공장 설비 ────────────────────────────────────
# 모든 설비의 원점은 벨트 중심 바닥이고, 제품은 x축을 따라 y=1 높이로 지나간다.

def hopper(p, x, z, y, r, h, mat='silver'):
    """아래가 좁아지는 원료 통"""
    p.rod((x, y, z), (x, y + h * 0.35, z), r * 0.25, mat, r, 28)
    p.rod((x, y + h * 0.35, z), (x, y + h, z), r, mat, seg=28)
    p.rod((x, y + h, z), (x, y + h + 0.12, z), r * 1.06, 'dark', seg=28)


def dryer():
    p = Part('dryer')
    p.box((0, 0.1, 0), (4, 0.2, 3), 'dark', 0.04)
    for x in (-1.1, 0.9):
        for dx in (-0.6, 0.6):
            for z in (-0.6, 0.6):
                p.box((x + dx, 1.1, z), (0.1, 2, 0.1), 'dark', 0)
        hopper(p, x, 0, 1.0, 0.8, 3)
        p.box((x, 2.9, 0.78), (0.24, 1.2, 0.08), 'glass', 0)
        p.rod((x, 4.1, 0), (x, 4.7, 0), 0.3, 'blue')
    p.box((-0.1, 0.9, -1.9), (3.4, 1.8, 1), 'white', 0.06)
    p.box((-0.1, 1.85, -1.9), (3.5, 0.12, 1.1), 'blue', 0.02)
    p.pipe([(-1.1, 4.6, 0), (-1.1, 5, 0), (0.9, 5, 0), (0.9, 4.6, 0)], 0.1)
    p.pipe([(-1.4, 1.8, -1.9), (-1.4, 3.4, -1.9), (-1.4, 3.4, -0.7)], 0.13, 'orange')
    console(p, 1.9, 1.9)
    return p.finish()


def doser():
    p = Part('doser')
    for x in (-1.3, 1.3):
        for z in (-1.1, 1.1):
            p.box((x, 1.6, z), (0.14, 3.2, 0.14), 'dark', 0.01)
    p.box((0, 3.2, 0), (2.9, 0.16, 2.6), 'grey', 0.02)
    for x, z, m in ((-0.75, -0.6, 'white'), (0.75, -0.6, 'orange'), (-0.75, 0.6, 'blue'), (0.75, 0.6, 'black')):
        hopper(p, x, z, 3.25, 0.5, 1.2, m)
    hopper(p, 0, 0, 1.2, 0.95, 1.9, 'silver')
    p.box((0, 0.6, 0), (1.5, 1.2, 1.5), 'white', 0.08)
    p.rod((0.75, 0.7, 0), (1.5, 0.7, 0), 0.3, 'orange')
    p.box((0, 0.8, 0.77), (0.7, 0.4, 0.04), 'cyan', 0)
    return p.finish()


def terminal_feeder():
    """단자를 진동으로 정렬하는 볼 피더와 릴"""
    p = Part('terminalFeeder')
    p.box((0, 0.5, -2), (3, 1, 1.8), 'white', 0.06)
    p.rod((-0.7, 1, -2), (-0.7, 1.3, -2), 0.5, 'orange', seg=32)
    p.rod((-0.7, 1.3, -2), (-0.7, 1.7, -2), 0.55, 'silver', 0.75, 32)
    p.box((0.2, 1.62, -1.3), (0.24, 0.1, 1.7), 'silver', 0.01)
    for z in (-2.5, -1.6):
        p.rod((1, 2.3, z), (1, 2.3, z + 0.12), 0.7, 'blue', seg=36, bevel=0)
        p.rod((1, 2.3, z - 0.05), (1, 2.3, z + 0.17), 0.18, 'dark')
    p.box((1, 1.6, -2.1), (0.2, 1.4, 0.3), 'dark', 0.02)
    p.box((0.2, 2.5, -0.9), (0.3, 1.7, 0.3), 'white', 0.04)
    p.box((0.2, 3.2, -0.2), (0.3, 0.3, 1.6), 'white', 0.04)
    p.rod((0.2, 2.1, 0.2), (0.2, 3.1, 0.2), 0.08, 'silver')
    console(p, 1.4, 2)
    return p.finish()


def injection():
    """사출기 본체. x축 방향으로 왼쪽이 형체부, 오른쪽이 사출부다. 원점은 고정측 금형 앞면."""
    p = Part('injection')
    p.box((-1.7, 0.55, 0), (5.4, 1.1, 2.3), 'white', 0.06)
    p.box((3, 0.55, 0), (4, 1.1, 2), 'white', 0.06)
    p.box((0.7, 0.08, 0), (10.3, 0.16, 2.5), 'dark', 0.03)
    p.box((-1.7, 0.95, 1.16), (5.2, 0.16, 0.04), 'blue', 0.01)
    p.box((3, 0.95, 1.01), (3.8, 0.16, 0.04), 'blue', 0.01)
    for x in (-3.4, -2, 2, 4):
        p.box((x, 0.5, 1.17 if x < 0 else 1.02), (1, 0.5, 0.04), 'grey', 0.01)
    # 고정판, 후방판, 타이바
    p.box((0.75, 2.15, 0), (0.55, 2.2, 2.2), 'white', 0.08)
    p.box((-4, 2.15, 0), (0.55, 2.2, 2.2), 'white', 0.08)
    for y in (1.35, 2.95):
        for z in (-0.85, 0.85):
            p.rod((-4.3, y, z), (1.1, y, z), 0.1, 'silver', bevel=0)
    p.rod((-5, 2.15, 0), (-4.2, 2.15, 0), 0.5, 'orange', seg=32)
    p.rod((-3.8, 2.15, 0), (-2.5, 2.15, 0), 0.26, 'silver')
    # 고정측 금형
    p.box((0.24, 2.15, 0), (0.46, 1.5, 1.4), 'grey', 0.03)
    # 가열 실린더: 밴드 히터
    p.rod((1, 2.15, 0), (3.9, 2.15, 0), 0.24, 'silver', bevel=0)
    for i in range(5):
        p.rod((1.25 + i * 0.42, 2.15, 0), (1.55 + i * 0.42, 2.15, 0), 0.32, 'orange' if i % 2 else 'grey', bevel=0.02)
    p.box((4.2, 2.05, 0), (1.3, 1.3, 1.5), 'white', 0.08)
    p.rod((4.85, 2.15, 0), (5.6, 2.15, 0), 0.34, 'dark')
    p.box((3.45, 2.65, 0), (0.5, 0.6, 0.5), 'grey', 0.03)
    hopper(p, 3.45, 0, 2.9, 0.62, 1.5)
    # 안전문: 유리 너머로 금형이 보인다
    p.box((-1.6, 2.1, 1.22), (4.2, 1.9, 0.04), 'glass', 0)
    for x in (-3.7, -1.6, 0.5):
        p.box((x, 2.1, 1.24), (0.08, 1.95, 0.07), 'orange', 0.01)
    p.box((1.5, 2, 1.25), (0.7, 0.9, 0.16), 'dark', 0.03)
    p.box((1.5, 2.1, 1.34), (0.56, 0.55, 0.02), 'cyan', 0)
    # 금형 온조기와 냉각수 호스
    p.box((-2.8, 0.7, -2.1), (1, 1.4, 0.9), 'blue', 0.05)
    for i, m in enumerate(('blue', 'orange')):
        p.pipe([(-2.6 + i * 0.3, 1.3, -1.9), (-2.6 + i * 0.3, 3.6, -1.5), (0.3, 3.6, -0.6), (0.3, 2.8, -0.4 + i * 0.3)], 0.05, m, False)
    # 취출 로봇의 레일 기둥
    p.box((0.75, 3.75, 0), (0.4, 1.2, 0.5), 'white', 0.04)
    p.finish()

    m = Part('injection_platen')
    m.box((-0.75, 0, 0), (0.5, 2.1, 2.1), 'white', 0.08)
    m.box((-0.26, 0, 0), (0.5, 1.5, 1.4), 'blue', 0.03)
    m.finish()


def degate():
    p = Part('degate')
    for z in (-1.5, 1.5):
        p.box((0, 0.5, z), (2.6, 1, 0.7), 'white', 0.07)
        for x in (-1.1, 1.1):
            p.box((x, 1.8, z), (0.14, 1.7, 0.14), 'dark', 0.01)
    p.box((0, 2.7, 0), (2.6, 0.24, 3.7), 'white', 0.05)
    p.box((0, 2.85, 0), (2.7, 0.1, 3.8), 'orange', 0.02)
    p.box((0, 1.75, 1.6), (2.1, 1.5, 0.04), 'glass', 0)
    # 잘라낸 런너를 모으는 통
    p.box((-0.4, 0.5, -2.7), (1.5, 1, 1.2), 'blue', 0.04)
    p.box((-0.4, 1.01, -2.7), (1.3, 0.04, 1), 'black', 0)
    p.box((-0.4, 1.25, -2.05), (0.8, 0.08, 1.1), 'silver', 0.01)
    console(p, 1.9, 2.3)
    return p.finish()


def plasma():
    p = Part('plasma')
    for z in (-1.5, 1.5):
        p.box((0, 1.5, z), (1.8, 3, 0.55), 'white', 0.1)
        p.box((0, 0.1, z), (2, 0.2, 0.75), 'dark')
    p.box((0, 3, 0), (1.8, 0.5, 3.55), 'white', 0.1)
    p.box((0, 3.27, 0), (1.5, 0.08, 3.1), 'orange', 0.03)
    for z in (-0.7, 0, 0.7):
        p.rod((0, 2.3, z), (0, 2.8, z), 0.09, 'silver', 0.16)
    p.rod((0, 3.3, 0), (0, 3.6, 0), 0.7, 'silver', 0.3)
    p.pipe([(0, 3.5, 0), (0, 5, 0), (0, 5, -6.7)], 0.24)
    for x in (-0.4, 0.4):
        p.rod((x, 0, -2.6), (x, 1.6, -2.6), 0.24, 'orange')
        p.ball((x, 1.6, -2.6), 0.24, 'orange')
    console(p, 1.6, 2.4)
    return p.finish()


def paint_booth():
    p = Part('paintBooth')
    p.box((0, 0.08, 0), (6.4, 0.16, 6), 'dark', 0.03)
    p.box((0, 2, -2.9), (6.2, 3.8, 0.2), 'white', 0.04)
    p.box((0, 4, 0), (6.4, 0.3, 6), 'white', 0.06)
    p.box((0, 4.2, 0), (6.5, 0.12, 6.1), 'blue', 0.02)
    for x in (-3.1, 3.1):
        for z in (-2.9, -1.3, 1.3, 2.9):
            p.box((x, 2, z), (0.16, 4, 0.16), 'white', 0.02)
        p.box((x, 3.3, 0), (0.12, 1.3, 2.6), 'white', 0.02)
    p.box((0, 2, 2.9), (6, 3.6, 0.04), 'glass', 0)
    for x in (-1, 1):
        p.box((x, 2, 2.92), (0.1, 3.8, 0.1), 'white', 0.01)
    # 도장 로봇 세 대: 프라이머, 베이스, 클리어
    for x, m in ((-1.9, 'grey'), (0, 'orange'), (1.9, 'blue')):
        p.rod((x, 0.1, -2.1), (x, 0.9, -2.1), 0.36, m, 0.28)
        p.ball((x, 1.1, -2.1), 0.28, 'white')
        p.rod((x, 1.1, -2.1), (x, 2.5, -1.7), 0.15, 'white', 0.13)
        p.ball((x, 2.5, -1.7), 0.2, m)
        p.rod((x, 2.5, -1.7), (x, 2.35, -0.6), 0.12, 'white', 0.08)
        p.rod((x, 2.4, -0.6), (x, 2.12, -0.45), 0.09, 'dark', 0.05)
    for x in (-1.6, 1.6):
        p.rod((x, 4.2, -0.8), (x, 4.7, -0.8), 0.65, 'grey')
        p.pipe([(x, 4.7, -0.8), (x, 5.3, -0.8), (x, 5.3, -6.7)], 0.32)
    return p.finish()


def assembly():
    p = Part('assembly')
    for z in (-1.45, 1.45):
        p.box((0, 0.92, z), (4, 0.1, 0.9), 'white', 0.02)
        for x in (-1.85, 1.85):
            p.box((x, 0.45, z), (0.1, 0.9, 0.7), 'dark', 0.01)
    # 부품 상자 선반
    for y in (1.6, 2.3):
        p.box((0, y, -1.75), (4, 0.06, 0.6), 'grey', 0.01)
        for i in range(6):
            p.box((-1.6 + i * 0.64, y + 0.2, -1.7), (0.5, 0.32, 0.5), ('blue', 'orange', 'yellow')[i % 3], 0.03)
    for x in (-1.95, 1.95):
        p.box((x, 1.9, -1.95), (0.1, 2.9, 0.1), 'dark', 0.01)
        p.box((x, 3.3, -0.9), (0.1, 0.1, 2.2), 'dark', 0.01)
    p.box((0, 3.25, 0), (3.6, 0.1, 0.3), 'cyan', 0.02)
    # 전동 드라이버와 자동 조립 헤드
    p.box((0, 3.35, -0.9), (4, 0.14, 0.14), 'dark', 0.01)
    for x in (-0.8, 0.8):
        p.box((x, 2.9, 0), (0.3, 0.6, 0.3), 'white', 0.05)
        p.rod((x, 2.2, 0), (x, 2.6, 0), 0.08, 'orange')
    p.box((1.3, 1.25, 1.5), (0.7, 0.46, 0.06), 'dark', 0.02)
    p.box((1.3, 1.25, 1.54), (0.6, 0.36, 0.02), 'cyan', 0)
    for x in (-1.2, 0):
        p.box((x, 1.1, 1.45), (0.7, 0.26, 0.5), 'grey', 0.03)
    return p.finish()


def vacuum():
    """진공 챔버: 벨트가 원통 가운데를 지난다"""
    p = Part('vacuum')
    p.rod((-2.1, 1.75, 0), (2.1, 1.75, 0), 1.6, 'silver', seg=48, bevel=0.08)
    for x in (-2.15, -0.7, 0.7, 2.05):
        p.rod((x, 1.75, 0), (x + 0.12, 1.75, 0), 1.72, 'blue', seg=48, bevel=0.02)
    for s in (-1, 1):
        p.rod((s * 2.18, 1.75, 0), (s * 2.3, 1.75, 0), 1.05, 'black', seg=40, bevel=0)
        p.rod((0.5 * s, 1.9, 1.5), (0.5 * s, 1.9, 1.66), 0.3, 'dark', seg=28)
        p.rod((0.5 * s, 1.9, 1.62), (0.5 * s, 1.9, 1.69), 0.22, 'cyan', seg=28, bevel=0)
        p.box((s * 1.4, 0.2, 0), (0.4, 0.5, 2.8), 'dark', 0.04)
    # 진공 펌프
    p.box((0, 0.5, -2.8), (2.4, 1, 1.1), 'white', 0.06)
    for x in (-0.6, 0.6):
        p.rod((x, 1, -2.8), (x, 1.9, -2.8), 0.32, 'orange')
        p.pipe([(x, 1.9, -2.8), (x, 3.7, -2.8), (x, 3.7, 0), (x, 3.2, 0)], 0.14)
    console(p, 2.6, 2.3)
    return p.finish()


def laser_mark():
    p = Part('laserMark')
    p.box((0, 0.1, 0), (3, 0.2, 3.6), 'dark', 0.04)
    p.box((0, 1.6, -1.45), (2.9, 2.8, 0.7), 'white', 0.1)
    p.box((0, 0.6, 1.45), (2.9, 0.85, 0.7), 'white', 0.08)
    p.box((0, 2.9, 0), (2.9, 0.35, 3.6), 'white', 0.1)
    p.box((0, 3.1, 0), (2.5, 0.08, 3.2), 'blue', 0.03)
    p.box((0, 1.85, 1.6), (2.7, 1.6, 0.05), 'glass', 0)
    p.box((0, 2.45, -0.6), (0.6, 0.5, 1.4), 'dark', 0.05)
    p.rod((0, 2.0, 0), (0, 2.3, 0), 0.12, 'orange', 0.2)
    console(p, 2.1, 2.2)
    return p.finish()


def coating():
    p = Part('coating')
    cabinet(p, 4, 2.9)
    p.box((0, 1.8, 1.83), (3, 0.8, 0.05), 'glass', 0)
    for x in (-1, 0, 1):
        p.rod((x, 2.9, 0), (x, 3.7, 0), 0.34, 'white')
        p.rod((x, 3.7, 0), (x, 3.82, 0), 0.38, 'blue')
    p.pipe([(-1.4, 3.3, -0.8), (1.6, 3.3, -0.8), (1.6, 3.3, -2.5), (1.6, 0.1, -2.5)], 0.14)
    console(p, 2.5, 2.4)
    return p.finish()


def leak_test():
    """수조에 담가 기포를 확인하는 시험기"""
    p = Part('leakTest')
    for z in (-1.35, 1.35):
        p.box((0, 0.45, z), (3, 0.9, 0.5), 'white', 0.05)
    p.box((0, 1.6, 1.15), (2.8, 1.5, 0.05), 'glass', 0)
    p.box((0, 1.6, -1.15), (2.8, 1.5, 0.05), 'glass', 0)
    for x in (-1.4, 1.4):
        for z in (-1.15, 1.15):
            p.box((x, 1.7, z), (0.12, 3.4, 0.12), 'dark', 0.01)
    p.box((0, 3.4, 0), (3, 0.3, 2.6), 'white', 0.06)
    p.box((0, 3.58, 0), (2.8, 0.08, 2.4), 'blue', 0.02)
    p.rod((0, 2.6, 0), (0, 3.4, 0), 0.14, 'silver')
    p.box((0, 2.55, 0), (1.4, 0.1, 0.9), 'orange', 0.02)
    p.rod((-0.8, 0, -2.3), (-0.8, 1.8, -2.3), 0.4, 'blue')
    p.pipe([(-0.8, 1.8, -2.3), (-0.8, 3.9, -2.3), (0, 3.9, -0.3), (0, 3.5, -0.3)], 0.06, 'silver', False)
    console(p, 2, 2.2)
    return p.finish()


def chamber():
    """벨트 뒤쪽 신뢰성 시험실: 항온항습 챔버와 진동 시험대"""
    p = Part('chamber')
    for x in (-2, 0.4):
        p.box((x, 1.6, -3), (2.2, 3.2, 2), 'white', 0.08)
        p.box((x, 1.75, -1.97), (1.8, 2.3, 0.08), 'grey', 0.03)
        p.box((x, 2.1, -1.92), (0.9, 0.9, 0.04), 'glass', 0)
        p.box((x, 2.1, -1.94), (0.8, 0.8, 0.02), 'cyan', 0)
        p.box((x + 0.75, 1.6, -1.88), (0.07, 0.7, 0.08), 'silver', 0.01)
        p.box((x, 3.4, -3), (1.4, 0.4, 1.2), 'grey', 0.05)
    p.box((2.9, 0.4, -3), (1.8, 0.8, 1.8), 'dark', 0.06)
    p.rod((2.9, 0.8, -3), (2.9, 1.1, -3), 0.6, 'orange', seg=32)
    p.box((2.9, 1.18, -3), (1.4, 0.12, 1.4), 'silver', 0.02)
    p.box((2.9, 1.5, -3), (0.9, 0.5, 0.5), 'black', 0.08)
    return p.finish()


def cart(p, x, z):
    """칸막이가 있는 회수용 대차"""
    p.box((x, 0.35, z), (2.2, 0.12, 1.5), 'blue', 0.02)
    for dx in (-1, 1):
        for dz in (-0.65, 0.65):
            p.rod((x + dx * 0.9, 0.14, z + dz - 0.05), (x + dx * 0.9, 0.14, z + dz + 0.05), 0.14, 'black', seg=14, bevel=0)
            p.box((x + dx * 1.05, 1.4, z + dz), (0.08, 2.1, 0.08), 'blue', 0)
        p.box((x + dx * 1.05, 2.4, z), (0.08, 0.08, 1.4), 'blue', 0)
    for y in (0.7, 1.5):
        p.box((x, y, z), (2.1, 0.05, 1.4), 'grey', 0)
        for i in range(4):
            p.box((x - 0.75 + i * 0.5, y + 0.34, z), (0.2, 0.55, 1.15), ('blue', 'black', 'white', 'grey')[i], 0.06)


def racking():
    p = Part('racking')
    for x in (-1.6, 1.6):
        for z in (-1.4, 4.2):
            p.box((x, 1.9, z), (0.22, 3.8, 0.22), 'white', 0.02)
        p.box((x, 3.7, 1.4), (0.26, 0.26, 5.8), 'orange', 0.03)
    p.box((0, 3.95, 0.6), (3.6, 0.24, 0.5), 'white', 0.04)
    p.box((0, 3.6, 0.6), (0.6, 0.7, 0.6), 'dark', 0.05)
    p.rod((0, 2.4, 0.6), (0, 3.4, 0.6), 0.08, 'silver')
    p.box((0, 2.35, 0.6), (1.2, 0.1, 0.7), 'orange', 0.02)
    for x in (-5.2, -2.6, 0, 2.6, 5.2):
        cart(p, x, 3.2)
    return p.finish()


def crusher():
    p = Part('crusher')
    p.box((0, 0.7, 0), (2.4, 1.4, 2), 'white', 0.08)
    p.rod((0, 1.4, 0), (0, 2.6, 0), 0.75, 'orange', 1.5, 4)
    p.box((1.6, 0.8, 0), (0.8, 1, 1.2), 'grey', 0.05)
    p.box((0, 0.8, 1.02), (1.4, 0.6, 0.04), 'black', 0.01)
    for x, z in ((-2.6, -0.8), (-2.6, 1)):
        p.box((x, 0.55, z), (1.4, 1.1, 1.4), 'blue', 0.04)
        p.rod((x, 1.0, z), (x, 1.35, z), 0.6, 'grey', 0.1, 18, 0)
    p.pipe([(1.6, 1.3, 0), (1.6, 3.4, 0), (3.2, 3.4, 0), (3.2, 2.4, 0)], 0.14)
    hopper(p, 3.2, 0, 0.4, 0.7, 2)
    console(p, 0.6, 1.9)
    return p.finish()


def mold_rack():
    p = Part('moldRack')
    for z in (-4.5, -1.5, 1.5, 4.5):
        for x in (-1, 1):
            p.box((x, 2.1, z), (0.18, 4.2, 0.18), 'blue', 0.01)
    for level in range(3):
        y = 0.4 + level * 1.4
        p.box((0, y, 0), (2.2, 0.16, 9.2), 'orange', 0.01)
        for i, z in enumerate((-3.6, -2.4, -0.6, 0.6, 2.4, 3.6)):
            if (i + level * 2) % 5 == 4:
                continue
            w = 0.9 - 0.12 * ((i + level) % 3)
            p.box((-0.24, y + 0.5, z), (0.46, 0.8, w), 'blue' if (i + level) % 2 else 'grey', 0.02)
            p.box((0.24, y + 0.5, z), (0.46, 0.8, w), 'silver', 0.02)
            p.rod((0.47, y + 0.5, z), (0.56, y + 0.5, z), 0.13, 'orange', seg=16, bevel=0)
    return p.finish()


def silo():
    """수지별 원료 사일로와 이송 배관"""
    p = Part('silo')
    for i, z in enumerate((-9, -3, 3, 9)):
        for a in range(4):
            t = a * math.tau / 4 + math.tau / 8
            p.box((math.cos(t) * 1.7, 1.6, z + math.sin(t) * 1.7), (0.24, 3.2, 0.24), 'dark', 0.01)
        p.rod((0, 1.2, z), (0, 3.4, z), 0.4, 'silver', 2.1, 40)
        p.rod((0, 3.4, z), (0, 12, z), 2.1, 'white', seg=44, bevel=0.05)
        p.rod((0, 12, z), (0, 13, z), 2.1, 'silver', 0.5, 44)
        for y in (5.5, 9.8):
            p.rod((0, y, z), (0, y + 0.18, z), 2.14, ('blue', 'orange', 'cyan', 'yellow')[i], seg=44, bevel=0)
        p.pipe([(0, 1.3, z), (0, 0.7, z), (3 + i * 0.4, 0.7, z)], 0.14)
        p.pipe([(3 + i * 0.4, 0.7, -9), (3 + i * 0.4, 0.7, 9)], 0.14)
        for y in range(1, 13):
            p.box((2.35, y, z), (0.05, 0.05, 0.5), 'yellow', 0)
        for dz in (-0.25, 0.25):
            p.box((2.35, 6.5, z + dz), (0.05, 12.5, 0.05), 'yellow', 0)
    p.box((0, 12.6, 0), (0.9, 0.08, 20), 'dark', 0)
    rail(p, (0.5, -10), (0.5, 10), 12.6)
    return p.finish()


# ── 음영 bake: 틈새가 어두워지고 때가 낀 느낌을 낸다 ──────

ATLAS, CELLS = 4096, 6
NO_BAKE = ('building', 'utility')  # 너무 커서 한 칸에 담으면 흐려진다


def smooth_noise(img):
    """적은 샘플로 bake한 음영의 알갱이를 없앤다. 밝기가 비슷한 이웃끼리만 평균해 경계는 지킨다."""
    px = np.empty(ATLAS * ATLAS * 4, np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(ATLAS, ATLAS, 4)
    a = px[..., 0].copy()
    for reach in (1, 2, 4):
        total, weight = a.copy(), np.ones_like(a)
        for dy in (-reach, 0, reach):
            for dx in (-reach, 0, reach):
                if dx or dy:
                    b = np.roll(a, (dy, dx), (0, 1))
                    w = np.exp(-((a - b) / 0.22) ** 2)
                    total += b * w
                    weight += w
        a = total / weight
    px[..., :3] = a[..., None]
    img.pixels.foreach_set(px.ravel())


def bake_shading(root):
    obs = [o for o in scene.collection.objects if o.name not in NO_BAKE]
    assert len(obs) <= CELLS * CELLS, len(obs)
    bpy.ops.object.select_all(action='DESELECT')
    img = bpy.data.images.new('shading', ATLAS, ATLAS)
    img.colorspace_settings.name = 'Non-Color'
    img.generated_color = (1, 1, 1, 1)

    home = {}
    for i, o in enumerate(obs):
        uvs = o.data.uv_layers
        uvs.active = uvs.new(name='Shading')
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.0015)
        bpy.ops.object.mode_set(mode='OBJECT')
        o.select_set(False)
        layer = uvs['Shading'].data
        co = [0.0] * (len(layer) * 2)
        layer.foreach_get('uv', co)
        pad, cx, cy = 0.012, i % CELLS, i // CELLS
        co = [((c if c < 1 else 1) * (1 - 2 * pad) + pad + (cx if k % 2 == 0 else cy)) / CELLS for k, c in enumerate(co)]
        layer.foreach_set('uv', co)
        uvs['UVMap'].active_render = True
        # 서로 그림자를 드리우지 않도록 벌린다. 관절로 이어진 부품은 부모를 따라간다.
        if o.parent is None:
            home[o] = o.location.copy()
            o.location = (o.location.x + 60 * cx, o.location.y + 60 * cy, o.location.z)

    ground = bpy.data.meshes.new('ground')
    ground.from_pydata([(-60, -60, -0.01), (400, -60, -0.01), (400, 400, -0.01), (-60, 400, -0.01)], [], [(0, 1, 2, 3)])
    ground = bpy.data.objects.new('ground', ground)
    scene.collection.objects.link(ground)

    targets = []
    for n in ORDER:
        nt = material(n).node_tree
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = img
        nt.nodes.active = t
        targets.append((nt, t))
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 24
    scene.world = scene.world or bpy.data.worlds.new('RF_world')
    scene.world.light_settings.distance = 1.6
    scene.render.bake.margin = 4
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.bake(type='AO')
    smooth_noise(img)
    img.filepath_raw = os.path.join(root, 'public', 'textures', 'shading.jpg')
    img.file_format = 'JPEG'
    img.save(quality=86)
    for nt, t in targets:
        nt.nodes.remove(t)
    bpy.data.objects.remove(ground)
    for o, at in home.items():
        o.location = at


def dress_materials(root):
    """Blender에서 봐도 웹과 비슷하도록 재질에 표면 텍스처를 연결한다."""
    def load(file, data):
        img = bpy.data.images.load(os.path.join(root, 'public', 'textures', file), check_existing=True)
        img.colorspace_settings.name = 'Non-Color' if data else 'sRGB'
        return img

    for name, surface in SURFACE.items():
        nt = material(name).node_tree
        bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
        color, _, rough, _, _ = PALETTE[name]

        def tex(file, data):
            t = nt.nodes.new('ShaderNodeTexImage')
            t.image = load(file, data)
            return t.outputs['Color']

        mul = nt.nodes.new('ShaderNodeVectorMath')
        mul.operation = 'MULTIPLY'
        mul.inputs[1].default_value = linear(color)
        nt.links.new(tex(surface + '_c.jpg', False), mul.inputs[0])
        nt.links.new(mul.outputs[0], bsdf.inputs['Base Color'])
        sep, scale = nt.nodes.new('ShaderNodeSeparateColor'), nt.nodes.new('ShaderNodeMath')
        scale.operation = 'MULTIPLY'
        scale.inputs[1].default_value = rough
        nt.links.new(tex(surface + '_r.jpg', True), sep.inputs[0])
        nt.links.new(sep.outputs[1], scale.inputs[0])
        nt.links.new(scale.outputs[0], bsdf.inputs['Roughness'])
        bump = nt.nodes.new('ShaderNodeNormalMap')
        nt.links.new(tex(surface + '_n.jpg', True), bump.inputs['Color'])
        nt.links.new(bump.outputs[0], bsdf.inputs['Normal'])


def build(root):
    global scene
    old = bpy.data.scenes.get(SCENE)
    if old:
        for ob in list(old.collection.all_objects):
            me = ob.data
            bpy.data.objects.remove(ob)
            if me and me.users == 0:
                bpy.data.meshes.remove(me)
        scene = old
    else:
        scene = bpy.data.scenes.new(SCENE)
    bpy.context.window.scene = scene

    dryer(); doser(); terminal_feeder(); injection(); degate(); plasma(); paint_booth(); oven(); assembly()
    vacuum(); laser_mark(); coating(); leak_test(); press('welder', 3.8, 1.3, 'orange')
    inspection(); cmm(); chamber(); racking(); shipping(); crusher(); mold_rack(); silo()
    robot(); agv(); warehouse(); building(); utility()

    bpy.context.view_layer.update()
    bake_shading(root)
    out = os.path.join(root, 'public', 'models', 'factory.glb')
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_active_scene=True, export_apply=True,
                              export_yup=True, export_texcoords=True, export_animations=False)

    dress_materials(root)

    # Blender에서 살펴보기 좋게 한 줄로 벌려 둔다. 웹에서는 위치를 따로 지정한다.
    row = [o for o in scene.collection.objects if o.parent is None and o.name not in ('building', 'utility', 'warehouse', 'silo', 'injection_platen')]
    names = [o.name for o in row]
    slot = 0
    for o in row:
        if o.name.endswith('_ram'):
            o.location = scene.objects[o.name[:-4]].location + Vector((0, 0, 3))
            continue
        o.location.x = -30 + slot * 5.6
        slot += 1
    bpy.data.libraries.write(os.path.join(root, 'blender', 'rootforge-assets.blend'), {scene}, fake_user=True)
    print(names, os.path.getsize(out) // 1024, 'KB', sum(len(o.data.polygons) for o in scene.objects), 'faces')


build(ROOT)
print('BUILD OK')
