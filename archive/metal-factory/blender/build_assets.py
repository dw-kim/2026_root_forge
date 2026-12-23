"""RootForge 3D 에셋 생성 스크립트 (Blender 5.x)

별도 Scene 'RootForge_Assets'에 모델을 만들고 public/models/factory.glb로 내보낸다.
좌표는 웹(three.js)과 같은 Y-up 기준으로 적고, 메시를 만들 때 Blender의 Z-up으로 바꾼다.
ROOT 변수에 프로젝트 경로를 넣고 실행한다.
"""
import math
import os
import bmesh
import bpy
from mathutils import Matrix, Vector

SCENE = 'RootForge_Assets'
PREFIX = 'RF_'

# 이름: (색상 sRGB, metallic, roughness, alpha, 발광 세기)
PALETTE = {
    'white': ('e6ebee', 0.1, 0.38, 1, 0),
    'grey': ('aab6be', 0.35, 0.45, 1, 0),
    'dark': ('39444c', 0.4, 0.5, 1, 0),
    'black': ('14191d', 0.3, 0.35, 1, 0),
    'blue': ('1674b8', 0.2, 0.4, 1, 0),
    'orange': ('f07c1c', 0.15, 0.42, 1, 0),
    'yellow': ('efb21f', 0.1, 0.5, 1, 0),
    'silver': ('cfd7dc', 0.95, 0.24, 1, 0),
    'brick': ('8f6a58', 0.0, 0.9, 1, 0),
    'wood': ('b98f5e', 0.0, 0.85, 1, 0),
    'glass': ('a9d8ee', 0.0, 0.06, 0.26, 0),
    'cyan': ('35c8f5', 0.0, 0.4, 1, 2.5),
}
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
        w = min(bevel, r * 0.3, d.length * 0.3)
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

    def finish(self):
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


# ── 설비 ──────────────────────────────────────────────

def melt_furnace():
    p = Part('meltFurnace')
    cabinet(p, 3.4, 2.9)
    p.rod((0, 2.9, 0), (0, 4.5, 0), 1.38, 'grey', 1.28, 40, 0.06)
    for y in (3.1, 3.7, 4.3):
        p.rod((0, y, 0), (0, y + 0.13, 0), 1.46, 'blue', seg=40)
    p.rod((0, 4.45, 0), (0, 4.62, 0), 1.2, 'brick', seg=40)
    for i in range(10):
        a = i * math.tau / 10
        p.box((math.cos(a) * 1.4, 3.5, math.sin(a) * 1.4), (0.1, 1.0, 0.14), 'dark', 0.02, yaw=-a)
    p.pipe([(-1.35, 3.5, -0.6), (-2.3, 3.5, -0.6), (-2.3, 5.4, -0.6), (-2.3, 5.4, -6.7)], 0.24)
    p.pipe([(1.3, 3.3, 0.5), (1.9, 3.3, 0.5), (1.9, 0.1, 0.5 + 1.8)], 0.08, 'orange')
    console(p, 2.4, 2.6)
    return p.finish()


def die_casting():
    p = Part('dieCasting')
    p.box((0, 0.3, 0), (3.6, 0.6, 7.2), 'dark', 0.06)
    p.box((0, 0.64, 0), (3.4, 0.1, 7), 'blue', 0.03)
    for z in (-1.7, 1.7):
        p.box((0, 2.05, z), (2.9, 2.8, 0.75), 'white', 0.12)
        p.box((0, 1.75, z * 0.75), (1.9, 1.3, 0.12), 'silver', 0.03)
        for x in (-1.15, 1.15):
            for y in (0.95, 3.1):
                p.rod((x, y, z - 0.5), (x, y, z + 0.5), 0.26, 'grey')
    for x in (-1.15, 1.15):
        p.rod((x, 3.1, -2.7), (x, 3.1, 2.7), 0.14)
    p.rod((0, 1.95, -3.3), (0, 1.95, -2), 0.52, 'grey', seg=32)
    p.rod((0, 1.95, -3.5), (0, 1.95, -3.3), 0.62, 'orange', seg=32)
    p.box((0, 1.4, 2.95), (2.5, 1.5, 1.1), 'white', 0.08)
    p.box((0, 1.55, 3.52), (1.9, 0.75, 0.05), 'grey', 0.02)
    p.box((0, 2.2, 2.95), (2.56, 0.16, 1.16), 'blue', 0.04)
    for x in (-0.7, 0.7):
        p.rod((x, 2.5, -2.7), (x, 3.7, -2.7), 0.24, 'orange')
        p.ball((x, 3.7, -2.7), 0.24, 'orange')
        p.pipe([(x, 2.55, -2.7), (x, 0.9, -2.7)], 0.07, 'dark', False)
    console(p, 2.4, 2.6)
    return p.finish()


def shakeout():
    p = Part('shakeout')
    cabinet(p, 3.6, 2.9)
    p.box((0, 1.95, 1.83), (2.6, 0.85, 0.06), 'black', 0.02)
    p.box((0, 1.95, 1.87), (2.4, 0.68, 0.02), 'glass', 0)
    p.rod((0, 2.9, 0), (0, 3.7, 0), 1.15, 'silver', 0.42, 32)
    p.pipe([(0, 3.6, 0), (0, 4.4, 0), (0, 4.4, -6.7)], 0.38)
    p.rod((-1.1, 0.5, -2.7), (-1.1, 2.7, -2.7), 0.55, 'grey', seg=28)
    p.rod((-1.1, 0.05, -2.7), (-1.1, 0.5, -2.7), 0.16, 'grey', 0.55, 28)
    p.pipe([(-1.1, 2.7, -2.7), (-1.1, 3.3, -2.7), (-1.1, 3.3, -0.6)], 0.17)
    return p.finish()


def billet_furnace():
    p = Part('billetFurnace')
    cabinet(p, 5, 3.1, panels=4)
    for x in (-2.4, -0.8, 0.8, 2.4):
        p.box((x, 1.6, 1.86), (0.16, 3.0, 0.14), 'dark', 0.03)
    for x in (-1.6, 0, 1.6):
        p.rod((x, 3.1, 0), (x, 3.5, 0), 0.42, 'grey')
        p.rod((x, 3.5, 0), (x, 3.72, 0), 0.24, 'orange')
    p.pipe([(-2.1, 3.95, 0.8), (2.1, 3.95, 0.8)], 0.11, 'yellow')
    for x in (-1.6, 0, 1.6):
        p.pipe([(x, 3.95, 0.8), (x, 3.6, 0.3)], 0.06, 'yellow', False)
    p.pipe([(2, 3.05, -0.9), (2, 4.7, -0.9), (2, 4.7, -3.2), (2, 0.1, -3.2)], 0.22)
    console(p, 3.1, 2.4)
    return p.finish()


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


def heat_treat():
    p = Part('heatTreat')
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


def cnc():
    p = Part('cnc')
    p.box((0, 0.1, 0), (4.5, 0.2, 3.8), 'dark', 0.04)
    p.box((0, 1.7, -1.5), (4.4, 3, 0.75), 'white', 0.1)
    p.box((0, 0.6, 1.5), (4.4, 0.85, 0.75), 'white', 0.08)
    p.box((0, 3.0, 0), (4.4, 0.45, 3.75), 'white', 0.1)
    p.box((0, 3.05, 1.89), (4.2, 0.16, 0.04), 'blue', 0.01)
    for x, w in ((-2.05, 0.3), (1.45, 1.5)):
        p.box((x, 1.9, 1.5), (w, 1.85, 0.75), 'white', 0.06)
    # 유리문 너머로 가공 장면이 보이도록 한다
    p.box((-0.6, 1.9, 1.78), (2.62, 1.7, 0.05), 'glass', 0)
    for x in (-1.9, -0.6, 0.7):
        p.box((x, 1.9, 1.82), (0.07, 1.75, 0.07), 'dark', 0.01)
    p.box((-0.42, 1.8, 1.9), (0.05, 0.6, 0.06), 'silver', 0.01)
    p.box((1.45, 1.95, 1.92), (0.95, 1.05, 0.12), 'dark', 0.03)
    p.box((1.45, 2.12, 1.985), (0.78, 0.55, 0.02), 'cyan', 0)
    for i in range(5):
        p.box((1.17 + i * 0.14, 1.62, 1.985), (0.08, 0.08, 0.03), 'grey', 0.01)
    p.box((-0.3, 2.5, -0.95), (1.1, 1.1, 0.6), 'grey', 0.05)
    p.rod((-0.3, 3, 0), (-0.3, 2.35, 0), 0.26, 'silver')
    p.box((-1.2, 3.45, -0.8), (1.3, 0.5, 1.2), 'grey', 0.05)
    p.pipe([(0.9, 3.2, -0.8), (0.9, 3.8, -0.8), (0.9, 3.8, -2.5), (0.9, 0.1, -2.5)], 0.14)
    p.box((-1, 0.75, -2.5), (1.8, 1.3, 1), 'blue', 0.06)
    p.finish()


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


# ── 로봇 팔: 관절마다 노드를 나눠 웹에서 직접 회전시킨다 ──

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


# ── 건물: 앞쪽과 지붕을 연 단면 구조 ──

def building():
    p = Part('building')
    xs = [-44 + i * 11 for i in range(9)]
    back = -38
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
        p.box((0, y, z), (88.4, 0.26, 0.26), 'white', 0.02)
    # 벽 하부와 창틀
    p.box((0, 1.1, back - 0.5), (89, 2.2, 0.25), 'white', 0.02)
    p.box((0, 2.3, back - 0.45), (89, 0.3, 0.3), 'blue', 0.02)
    p.box((0, 9.9, back - 0.5), (89, 1.9, 0.25), 'white', 0.02)
    for i in range(89):
        if i % 11:
            p.box((-44 + i, 5.7, back - 0.42), (0.07, 6.6, 0.1), 'grey', 0)
    for y in (4, 5.6, 7.2):
        p.box((0, y, back - 0.42), (88, 0.07, 0.1), 'grey', 0)
    # 라인마다 뒤쪽 위로 지나가는 배관 랙. 설비 배관이 여기에 이어진다.
    for line in (-28, -14, 0):
        for x in xs:
            p.box((x, 3.1, line - 7.3), (0.3, 6.2, 0.3), 'white', 0.03)
            for y in (4.7, 5.75):
                p.box((x, y, line - 7.3), (0.16, 0.16, 2.6), 'dark', 0.01)
        for z, r, y, m in ((-8, 0.24, 5.02, 'silver'), (-7.3, 0.24, 5.02, 'silver'), (-6.65, 0.16, 4.94, 'orange'),
                           (-7.8, 0.32, 6.15, 'silver'), (-6.9, 0.32, 6.15, 'silver')):
            p.rod((-44, y, line + z), (44, y, line + z), r, m, seg=14, bevel=0)
            for x in range(-40, 44, 8):
                p.rod((x, y, line + z), (x + 0.14, y, line + z), r * 1.3, 'grey', seg=14, bevel=0)
    # 천장 크레인
    for x in (22, 23.1):
        p.box((x, 9.1, -30), (0.3, 0.75, 16), 'yellow', 0.04)
    for z in (-37.4, -22.3):
        p.box((22.55, 9.1, z), (1.8, 0.5, 0.5), 'dark', 0.04)
    p.box((22.55, 9.65, -31), (1.9, 0.5, 1.3), 'orange', 0.06)
    p.rod((22.55, 7, -31), (22.55, 9.4, -31), 0.035, 'dark', seg=8, bevel=0)
    p.box((22.55, 6.8, -31), (0.34, 0.45, 0.28), 'yellow', 0.05)
    return p.finish()


# ── 확장 공정 설비 ────────────────────────────────────

def pattern_shop():
    p = Part('patternShop')
    cabinet(p, 3.4, 2.8)
    p.box((0, 1.9, 1.83), (2.4, 0.7, 0.06), 'glass', 0)
    p.box((0, 0.85, 3.1), (2.8, 0.1, 1), 'wood', 0.02)
    for x in (-1.25, 1.25):
        p.box((x, 0.4, 3.1), (0.12, 0.8, 0.8), 'dark', 0.01)
    p.rod((-0.8, 0.9, 3.1), (-0.8, 1.35, 3.1), 0.32, 'wood', 0.26)
    p.box((0.1, 1.05, 3.1), (0.6, 0.3, 0.5), 'wood', 0.03)
    p.rod((0.9, 0.9, 3.1), (0.9, 1.1, 3.1), 0.36, 'wood')
    p.pipe([(0, 2.8, -0.5), (0, 4, -0.5), (0, 4, -2.6), (0, 0.1, -2.6)], 0.2)
    return p.finish()


def molding_machine():
    p = Part('moldingMachine')
    p.box((0, 0.3, 0), (3.6, 0.6, 3.9), 'dark', 0.06)
    for x in (-1.45, 1.45):
        for z in (-1.5, 1.5):
            p.box((x, 1.9, z), (0.42, 2.9, 0.42), 'white', 0.05)
    p.box((0, 3.1, 0), (3.5, 0.6, 3.6), 'orange', 0.08)
    p.box((0, 2.6, 0), (1.7, 0.4, 1.4), 'grey', 0.04)
    # 모래 호퍼
    p.rod((0, 3.4, 0), (0, 4.4, 0), 0.6, 'white', 1.35, 4)
    p.rod((0, 4.4, 0), (0, 5.0, 0), 1.35, 'white', seg=4)
    p.box((-2.4, 4.7, -2.6), (4.4, 0.16, 0.8), 'dark', 0.02, pitch=0.5)
    p.rod((-3.6, 0, -2.6), (-3.6, 3, -2.6), 1.0, 'silver', seg=32)
    p.rod((-3.6, 3, -2.6), (-3.6, 3.5, -2.6), 1.0, 'silver', 0.3, 32)
    console(p, 2.4, 2.6)
    return p.finish()


def pouring():
    p = Part('pouring')
    # 뒤쪽 용해로
    p.box((0, 0.5, -3.2), (3.4, 1, 2.6), 'dark', 0.06)
    p.rod((0, 1, -3.2), (0, 3.3, -3.2), 1.2, 'white', seg=36, bevel=0.06)
    for y in (1.3, 2.9):
        p.rod((0, y, -3.2), (0, y + 0.14, -3.2), 1.27, 'blue', seg=36)
    p.rod((0, 3.2, -3.2), (0, 3.35, -3.2), 1.0, 'brick', seg=36)
    # 벨트 위 주입 갠트리와 래들
    for x in (-1.6, 1.6):
        for z in (-1.6, 1.6):
            p.box((x, 1.9, z), (0.3, 3.8, 0.3), 'white', 0.04)
        p.box((x, 3.8, 0), (0.34, 0.34, 3.6), 'orange', 0.04)
    p.box((0, 3.85, 0), (3.4, 0.3, 0.6), 'yellow', 0.04)
    p.rod((0, 3.1, 0), (0, 3.8, 0), 0.05, 'dark', seg=8, bevel=0)
    p.rod((0, 2.6, 0), (0, 3.25, 0), 0.42, 'brick', 0.55, 28)
    p.rod((-0.3, 2.68, 0), (-0.42, 2.55, 0), 0.12, 'brick')
    console(p, 2.6, 2.6)
    return p.finish()


def cooling_tunnel():
    p = Part('coolingTunnel')
    cabinet(p, 5.6, 3, panels=4)
    for x in (-1.8, 0, 1.8):
        p.rod((x, 3, 0), (x, 3.45, 0), 0.78, 'grey', seg=36)
        p.rod((x, 3.45, 0), (x, 3.5, 0), 0.68, 'black', seg=36)
        p.box((x, 3.53, 0), (1.3, 0.04, 0.16), 'silver', 0)
        p.box((x, 3.53, 0), (0.16, 0.04, 1.3), 'silver', 0)
    p.pipe([(-2.2, 2.4, -1.7), (-2.2, 2.4, -2.5), (2.2, 2.4, -2.5), (2.2, 0.1, -2.5)], 0.15, 'blue')
    return p.finish()


def degasser():
    p = Part('degasser')
    for z in (-1.5, 1.5):
        p.box((0, 1.6, z), (2.2, 3.2, 0.6), 'white', 0.1)
        p.box((0, 0.1, z), (2.4, 0.2, 0.8), 'dark')
    p.box((0, 3.05, 0), (2.2, 0.5, 3.5), 'white', 0.1)
    p.box((0, 3.33, 0), (1.8, 0.08, 3.1), 'blue', 0.03)
    p.rod((0, 3.3, 0), (0, 4.4, 0), 0.4, 'orange')
    p.rod((0, 2.15, 0), (0, 2.9, 0), 0.09, 'silver')
    p.rod((0, 2.1, 0), (0, 2.25, 0), 0.3, 'grey')
    for x in (-0.6, 0, 0.6):
        p.rod((x, 0, -2.6), (x, 1.7, -2.6), 0.22, 'blue')
        p.ball((x, 1.7, -2.6), 0.22, 'blue')
    p.pipe([(0, 1.9, -2.6), (0, 3.9, -2.6), (0, 3.9, -0.3)], 0.06, 'silver', False)
    console(p, 1.8, 2.6)
    return p.finish()


def saw():
    p = Part('saw')
    cabinet(p, 3.2, 2.8, band='orange')
    p.box((0, 1.9, 1.83), (2, 0.8, 0.05), 'black', 0.02)
    p.rod((0, 1.9, 1.86), (0, 1.9, 1.92), 0.36, 'silver', seg=40, bevel=0)
    # 환봉 적재대
    for x in (-1.6, 0, 1.6):
        p.box((x, 0.5, -3.2), (0.14, 1, 1.6), 'yellow', 0.02)
    for row, n in enumerate((5, 4, 3)):
        for i in range(n):
            p.rod((-2.2, 1.14 + row * 0.24, -3.2 + (i - (n - 1) / 2) * 0.28), (2.2, 1.14 + row * 0.24, -3.2 + (i - (n - 1) / 2) * 0.28), 0.13, 'silver', seg=12, bevel=0)
    return p.finish()


def shot_blast():
    p = Part('shotBlast')
    cabinet(p, 3.8, 3.3, band='orange')
    for x in (-1, 1):
        p.rod((x, 3.3, 0), (x, 3.75, 0), 0.5, 'orange')
        p.box((x, 3.95, 0), (0.5, 0.4, 0.9), 'grey', 0.05)
    # 집진기
    p.box((0, 2.4, -3), (2.4, 2.6, 1.5), 'white', 0.06)
    for x in (-0.6, 0.6):
        p.rod((x, 0.3, -3), (x, 1.15, -3), 0.12, 'grey', 0.6, 4)
    for x in (-1.1, 1.1):
        for z in (-3.6, -2.4):
            p.box((x, 0.6, z), (0.12, 1.2, 0.12), 'dark', 0.01)
    p.pipe([(0, 3.2, 0), (0, 4.4, 0), (0, 4.4, -3), (0, 3.6, -3)], 0.26)
    return p.finish()


def grinder():
    p = Part('grinder')
    p.box((0, 0.1, 0), (3.5, 0.2, 3.8), 'dark', 0.04)
    p.box((0, 1.6, -1.5), (3.4, 2.8, 0.75), 'white', 0.1)
    p.box((0, 0.6, 1.5), (3.4, 0.85, 0.75), 'blue', 0.08)
    p.box((0, 2.8, 0), (3.4, 0.4, 3.75), 'white', 0.1)
    p.box((1.25, 1.85, 1.5), (0.9, 1.6, 0.75), 'white', 0.06)
    p.box((1.25, 2, 1.9), (0.6, 0.6, 0.08), 'cyan', 0.01)
    p.box((-1.6, 1.85, 1.5), (0.2, 1.6, 0.75), 'white', 0.04)
    p.box((-0.35, 1.85, 1.78), (2.3, 1.55, 0.05), 'glass', 0)
    p.rod((0, 2.35, -0.95), (0, 2.35, -0.1), 0.13, 'silver')
    p.rod((0, 2.35, -0.12), (0, 2.35, 0.1), 0.34, 'orange', seg=36)
    p.pipe([(-1, 3, -0.6), (-1, 3.4, -0.6), (-1, 3.4, -2.5), (-1, 0.1, -2.5)], 0.16)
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
    """옥외 유틸리티: 가스·냉각수·집진 설비와 배관"""
    p = Part('utility')
    for x, z, r, h in ((-34, -46, 1.7, 15), (-27, -48, 1.3, 20), (-20, -45.5, 1.6, 13), (8, -47, 1.8, 17), (15, -45.5, 1.4, 14), (37, -46, 1.7, 18)):
        tower(p, x, z, r, h)
    # 누운 탱크
    for x in (-8, 26):
        p.rod((x - 4, 3, -46), (x + 4, 3, -46), 1.6, 'silver', seg=36, bevel=0.4)
        for dx in (-2.6, 2.6):
            p.box((x + dx, 0.8, -46), (0.5, 1.6, 2.4), 'grey', 0.05)
    for i in range(6):
        z = -41 - i * 0.7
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
        p.pipe([(x, y, 12), (x, y, -41)], 0.18, 'orange' if i == 1 else 'silver')
    for z in range(-38, 12, 6):
        p.box((50.1, 0.35, z), (2.4, 0.7, 0.2), 'dark', 0.02)
    return p.finish()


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

    melt_furnace(); die_casting(); shakeout(); billet_furnace()
    press('forgePress', 5.4, 1.7, 'orange')
    press('trimPress', 3.9, 1.3, 'blue')
    heat_treat(); cnc(); inspection(); shipping(); robot(); agv(); building()
    pattern_shop(); molding_machine(); pouring(); cooling_tunnel(); degasser(); saw()
    press('preformPress', 4.4, 1.5, 'blue')
    shot_blast(); grinder(); cmm(); warehouse(); utility()

    bpy.context.view_layer.update()
    out = os.path.join(root, 'public', 'models', 'factory.glb')
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_active_scene=True, export_apply=True,
                              export_yup=True, export_texcoords=False, export_animations=False)

    # Blender에서 살펴보기 좋게 한 줄로 벌려 둔다. 웹에서는 위치를 따로 지정한다.
    row = [o for o in scene.collection.objects if o.parent is None and o.name not in ('building', 'utility', 'warehouse')]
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
