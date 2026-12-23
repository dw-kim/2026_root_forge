"""RootForge 표면 텍스처와 반사 환경 생성 (Blender 5.x)

이음매 없이 반복되는 텍스처를 numpy로 만들고, 공장 내부 모습의 HDR 환경을 Cycles로 렌더링한다.
실행: blender -b -P blender/surfaces.py -- <프로젝트 경로>
"""
import math
import os
import random
import sys

import bpy
import numpy as np

ROOT = sys.argv[sys.argv.index('--') + 1]
OUT = os.path.join(ROOT, 'public', 'textures')
rng = np.random.default_rng(7)


# ── 텍스처 ────────────────────────────────────────────

def noise(n, power, stretch=(1, 1), low=0):
    """주파수 공간에서 만든 노이즈. 상하좌우가 이어진다. 평균 0, 표준편차 1."""
    fy = np.fft.fftfreq(n)[:, None] * n * stretch[1]
    fx = np.fft.fftfreq(n)[None, :] * n * stretch[0]
    f = np.sqrt(fx * fx + fy * fy)
    f[0, 0] = 1
    amp = f ** -power
    amp[f < low] = 0
    amp[0, 0] = 0
    h = np.fft.ifft2(np.fft.fft2(rng.standard_normal((n, n))) * amp).real
    return (h - h.mean()) / h.std()


def step(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def scratches(n, count, length, strength=1.0):
    img = np.zeros((n, n))
    for _ in range(count):
        x, y = rng.uniform(0, n, 2)
        a = rng.uniform(0, math.tau)
        k = int(rng.uniform(0.3, 1) * length)
        t = np.arange(k)
        bend = rng.uniform(-0.4, 0.4) / length
        px = (x + np.cos(a + bend * t) * t).astype(int) % n
        py = (y + np.sin(a + bend * t) * t).astype(int) % n
        img[py, px] = np.maximum(img[py, px], rng.uniform(0.3, 1) * strength * np.sin(np.pi * (t + 1) / (k + 1)))
    return img


def save(name, rgb, quality=88):
    h, w = rgb.shape[:2]
    if rgb.ndim == 2:
        rgb = np.repeat(rgb[..., None], 3, 2)
    px = np.ones((h, w, 4), np.float32)
    px[..., :3] = np.clip(rgb, 0, 1)
    img = bpy.data.images.new(name, w, h)
    img.colorspace_settings.name = 'Non-Color'
    img.pixels.foreach_set(px[::-1].ravel())
    img.filepath_raw = os.path.join(OUT, name + '.jpg')
    img.file_format = 'JPEG'
    img.save(quality=quality)


def save_normal(name, height, strength):
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * strength
    nz = 1 / np.sqrt(dx * dx + dy * dy + 1)
    save(name, np.stack([-dx * nz, dy * nz, nz], -1) * 0.5 + 0.5, 92)


def save_rough(name, rough):
    one = np.ones_like(rough)
    save(name, np.stack([one, rough, one], -1))  # G: roughness, B: metalness


def surfaces():
    n = 1024
    # 도장 철판: 미세한 오렌지 필, 손자국 같은 광택 차이, 잔흠집
    smudge, streak, cut = noise(n, 1.7), noise(n, 1.4, (4, 0.6)), scratches(n, 90, 160)
    save('paint_c', 0.93 + 0.022 * smudge + 0.018 * streak - 0.10 * step(noise(n, 1.5), 1.6, 2.6) + 0.05 * cut)
    save_rough('paint_r', 0.74 + 0.085 * smudge + 0.03 * streak + 0.16 * cut)
    save_normal('paint_n', 0.6 * noise(n, 1.0, low=60) + 0.5 * noise(n, 2.2) - 1.2 * cut, 0.09)

    # 브러시드 스틸: 한 방향 결
    grain, wide, cut = noise(n, 0.55, (26, 0.7)), noise(n, 1.8), scratches(n, 60, 220)
    save('steel_c', 0.88 + 0.045 * grain + 0.035 * wide - 0.06 * step(wide, 1.2, 2.4))
    save_rough('steel_r', 0.70 + 0.09 * grain + 0.09 * wide + 0.12 * cut)
    save_normal('steel_n', grain - 0.8 * cut, 0.07)

    # 분체 도장: 거친 알갱이와 모서리 먼지
    fine, wide = noise(n, 0.7, low=90), noise(n, 1.7)
    save('powder_c', 0.86 + 0.04 * fine + 0.05 * wide)
    save_rough('powder_r', 0.86 + 0.05 * wide + 0.03 * fine)
    save_normal('powder_n', fine, 0.16)

    # 나무
    ring = np.sin(noise(n, 2.0, (6, 0.5)) * 5) * 0.5 + 0.5
    fiber = noise(n, 0.6, (24, 0.6))
    save('wood_c', np.stack([0.80 - 0.16 * ring, 0.76 - 0.19 * ring, 0.70 - 0.21 * ring], -1) + 0.05 * fiber[..., None])
    save_rough('wood_r', 0.88 + 0.05 * fiber)
    save_normal('wood_n', fiber, 0.1)

    # 에폭시 코팅 콘크리트 바닥 (한 장 = 16m)
    n = 2048
    cloud, stain, fleck = noise(n, 1.7), noise(n, 1.5, low=5), noise(n, 0.5, low=200)
    cut = scratches(n, 260, 420)
    marks = step(noise(n, 2.1, low=2), 0.4, 2.6)
    axis = np.minimum(np.arange(n) % (n // 4), n // 4 - np.arange(n) % (n // 4))
    joint = np.maximum((axis < 1.5)[:, None], (axis < 1.5)[None, :]).astype(float) * np.ones((n, n))
    halo = np.exp(-np.minimum(axis[:, None], axis[None, :]) / 9.0)
    base = 0.60 + 0.022 * cloud + 0.010 * fleck - 0.05 * marks - 0.05 * halo - 0.03 * cut
    base = base * (1 - 0.62 * joint)
    save('floor_c', np.stack([base * 0.985, base, base * 0.995], -1), 85)
    save_rough('floor_r', np.clip(0.34 + 0.05 * cloud + 0.03 * stain + 0.14 * marks + 0.18 * cut + 0.4 * joint, 0.16, 1))
    save_normal('floor_n', 0.5 * fleck + 1.2 * cloud - 6 * joint, 0.045)


# ── 반사용 공장 내부 HDR ──────────────────────────────

def environment():
    random.seed(3)
    scene = bpy.data.scenes.new('env')
    bpy.context.window.scene = scene

    def mat(name, color, rough=0.6, glow=0):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
        b.inputs['Base Color'].default_value = (*color, 1)
        b.inputs['Roughness'].default_value = rough
        if glow:
            b.inputs['Emission Color'].default_value = (*color, 1)
            b.inputs['Emission Strength'].default_value = glow
        return m

    def box(at, size, m):
        x, y, z = (s / 2 for s in size)
        v = [(sx * x + at[0], sy * y + at[1], sz * z + at[2]) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
        me = bpy.data.meshes.new('b')
        me.from_pydata(v, [], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])
        me.materials.append(m)
        scene.collection.objects.link(bpy.data.objects.new('b', me))

    wall, floor, steel = mat('wall', (0.32, 0.34, 0.36)), mat('floor', (0.30, 0.31, 0.31), 0.35), mat('st', (0.10, 0.11, 0.12))
    lamp, day = mat('lamp', (1.0, 0.95, 0.86), glow=26), mat('day', (0.72, 0.86, 1.0), glow=6)
    things = [mat(f't{i}', c) for i, c in enumerate(((0.55, 0.56, 0.55), (0.05, 0.12, 0.22), (0.45, 0.14, 0.03), (0.06, 0.07, 0.08)))]
    W, D, H = 60, 40, 13
    box((0, 0, -0.1), (W, D, 0.2), floor)
    box((0, 0, H + 0.1), (W, D, 0.2), wall)
    for s in (-1, 1):
        box((0, s * D / 2, H / 2), (W, 0.2, H), wall)
        box((s * W / 2, 0, H / 2), (0.2, D, H), wall)
        for x in range(-26, 27, 5):
            box((x, s * (D / 2 - 0.2), 8), (3.8, 0.1, 5), day if s > 0 else wall)
            box((x + 2.5, s * (D / 2 - 0.4), H / 2), (0.5, 0.5, H), steel)
    for x in range(-25, 26, 10):
        box((x, 0, H - 1), (0.4, D, 0.9), steel)
    for x in range(-24, 25, 6):
        for y in (-13, -4.5, 4.5, 13):
            box((x, y, H - 1.7), (3.6, 0.45, 0.1), lamp)
    for _ in range(46):
        x, y = random.uniform(-27, 27), random.uniform(-17, 17)
        if math.hypot(x, y) < 6:
            continue
        s = (random.uniform(1.5, 4), random.uniform(1.5, 3), random.uniform(1.5, 4))
        box((x, y, s[2] / 2), s, random.choice(things))

    cam = bpy.data.cameras.new('c')
    cam.type = 'PANO'
    try:
        cam.panorama_type = 'EQUIRECTANGULAR'
    except AttributeError:
        cam.cycles.panorama_type = 'EQUIRECTANGULAR'
    ob = bpy.data.objects.new('c', cam)
    ob.location, ob.rotation_euler = (0, 0, 2.6), (math.pi / 2, 0, 0)
    scene.collection.objects.link(ob)
    scene.camera = ob
    r = scene.render
    r.engine = 'CYCLES'
    scene.cycles.samples = 160
    scene.cycles.use_denoising = True
    r.resolution_x, r.resolution_y, r.resolution_percentage = 1024, 512, 100
    r.image_settings.file_format = 'HDR'
    r.filepath = os.path.join(OUT, 'factory_env.hdr')
    bpy.ops.render.render(write_still=True, scene=scene.name)


os.makedirs(OUT, exist_ok=True)
surfaces()
if '--no-env' not in sys.argv:
    environment()
print('SURFACES OK')
