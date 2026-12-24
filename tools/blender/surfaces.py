"""blender -b --python surfaces.py  : writes the shared textures, skies and library.json.

Photos come from Poly Haven (CC0); metal, cloth, lacquer and leaves are drawn here.
"""
import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np

import textures as T

PH = os.environ.get('SVH_POLYHAVEN', r'D:\Tools\svh-3d\assets\polyhaven')
OUT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'apps', 'web', 'public', 'assets'))


def load(path, data=True, size=None):
    img = bpy.data.images.load(path)
    if data:
        img.colorspace_settings.name = 'Non-Color'
    if size:
        img.scale(*size)
    w, h = img.size
    px = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    return px.reshape(h, w, 4)


def save(name, px, quality=80, alpha=False, fmt='WEBP', folder='textures'):
    h, w = px.shape[:2]
    img = bpy.data.images.new(name, w, h, alpha=alpha, float_buffer=fmt == 'HDR')
    img.colorspace_settings.name = 'Non-Color'  # the numbers are written as they are
    full = np.ones((h, w, 4), np.float32)
    full[..., : px.shape[2]] = px
    if fmt != 'HDR':
        full = np.clip(full, 0, 1)
    img.pixels.foreach_set(full.ravel())
    path = os.path.join(OUT, folder, name + ('.hdr' if fmt == 'HDR' else '.webp'))
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.filepath_raw, img.file_format = path, fmt
    if fmt == 'HDR':
        img.save()
    else:
        img.save(filepath=path, quality=quality)
    bpy.data.images.remove(img)
    print('SAVED', os.path.relpath(path, OUT), os.path.getsize(path) // 1024, 'KB')


def photo(name, source, tint=(1, 1, 1), grey=0.0):
    base = os.path.join(PH, source + '_{}_1k.jpg')
    color = load(base.format('diff'))[..., :3]
    color = (color * (1 - grey) + color.mean(-1, keepdims=True) * grey) * np.array(tint)
    save(name + '-color', color, 78)
    save(name + '-normal', load(base.format('nor_gl'), size=(512, 512))[..., :3], 80)
    save(name + '-orm', load(base.format('arm'), size=(512, 512))[..., :3], 72)


def drawn(name, maps, strength=4):
    color, height, rough, metal = maps
    save(name + '-color', color * np.ones((512, 512, 3)), 82)
    save(name + '-normal', T.normal_map(height, strength), 82)
    save(name + '-orm', np.stack([np.ones_like(rough), np.clip(rough, 0.04, 1), np.clip(metal, 0, 1)], -1), 74)


def leaves(name, shapes, size=512, seed=1, vein=0.12):
    """Each shape: (x, y, angle, length, width, color)."""
    out = np.zeros((size, size, 4))
    out[..., :3] = np.mean([s[5] for s in shapes], 0)
    v, u = np.mgrid[0:size, 0:size] / size
    noise = T.noise(size, 16, 4, seed)
    for x, y, a, L, W, c in shapes:
        dx, dy = u - x, v - y
        t = (dx * math.cos(a) + dy * math.sin(a)) / L
        s = (-dx * math.sin(a) + dy * math.cos(a)) / (W / 2)
        half = np.clip(np.sin(np.pi * np.clip(t, 0, 1) ** 0.75), 0, 1)
        inside = (t > 0) & (t < 1) & (np.abs(s) < half)
        light = 0.72 + 0.35 * t + 0.25 * (noise - 0.5) + 0.1 * (s > 0) - vein * (np.abs(s) < 0.09)
        for k in range(3):
            out[..., k] = np.where(inside, c[k] * light, out[..., k])
        out[..., 3] = np.where(inside, 1, out[..., 3])
    save(name + '-color', out, 84, alpha=True)


def skies():
    # name: source, exposure, tint, degrees shown below the horizon
    for name, source, gain, tint in (
        ('hoang-hon', 'belfast_sunset_puresky', 0.95, (1.06, 0.98, 0.94)),
        ('binh-minh', 'qwantani_dawn_puresky', 1.0, (1, 1, 1)),
        ('am-u', 'kloofendal_overcast_puresky', 0.62, (0.95, 0.98, 1.04)),
        ('ban-ngay', 'kloofendal_48d_partly_cloudy_puresky', 0.62, (1, 1, 1)),
        ('dem-trang', 'qwantani_moonrise_puresky', 1.0, (0.92, 0.97, 1.1)),
    ):
        px = load(os.path.join(PH, source + '_4k.hdr'))[..., :3]
        h = px.shape[0]
        mean = np.median(px.mean(-1)[h // 2 :])
        scale = gain * 0.32 / max(mean, 1e-6)
        part = px[int(h * 0.5) :]  # row 0 is the lowest one
        x = part * scale * np.array(tint)
        x = np.clip((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0, 1) ** (1 / 2.2)
        save(name, x, 82, folder='skies')
        small = load(os.path.join(PH, source + '_1k.hdr'), size=(256, 128))[..., :3] * scale
        small[:62] = small[62:66].mean((0, 1)) * np.array([0.34, 0.31, 0.27])  # ground, seen in reflections
        save(name, np.minimum(small, 60).astype(np.float32), fmt='HDR', folder='skies')


def main():
    lib = {}

    def add(name, **more):
        lib[name] = more

    photos = {
        'planks': ('weathered_planks', (0.86, 0.72, 0.58)), 'darkPlanks': ('dark_wooden_planks', (1.0, 0.86, 0.74)), 'thatch': ('thatch_roof_angled', (0.95, 0.86, 0.7)),
        'roofTile': ('clay_roof_tiles_02', (0.5, 0.42, 0.4)), 'stoneWall': ('old_stone_wall_02', (0.92, 0.88, 0.8)), 'bark': ('bark_brown_02', (1.45, 1.25, 1.06)), 'bamboo': ('bamboo_wall', (0.95, 0.88, 0.7)),
        'stoneFloor': ('stone_tiles_02', (0.9, 0.86, 0.8)), 'mud': ('brown_mud_leaves_01', (0.68, 0.68, 0.68)), 'grass': ('leafy_grass', (0.8, 0.9, 0.62)), 'dryMud': ('dry_mud_field_001', (0.95, 0.84, 0.7)), 'sand': ('damp_sand', (0.88, 0.88, 0.86)), 'karst': ('cliff_side', (1.6, 1.56, 1.46), 0.88),
    }
    for name, args in photos.items():
        photo(name, *args)
        add(name, textures=name, normal=1.0)
    lib['bark'].update(tint='#ffffff')
    for name, maps, strength in (
        ('gold', T.scroll((0.98, 0.72, 0.3), (0.22, 0.1, 0.03)), 5), ('drumFace', T.drum(), 6), ('iron', T.hammered((0.3, 0.29, 0.3)), 2), ('clothRed', T.cloth((0.66, 0.05, 0.045)), 2.5),
        ('clothGold', T.cloth((0.75, 0.5, 0.12), (0.6, 0.08, 0.05)), 3), ('canvas', T.cloth((0.72, 0.64, 0.5), weave=64), 3), ('lacquer', T.wood((0.58, 0.08, 0.055), grain_depth=0.3), 1.2), ('sail', _sail(), 5),
    ):
        drawn(name, maps, strength)
        add(name, textures=name, normal=1.0)
    lib['lacquer']['roughness'] = 0.55
    lib['iron']['roughness'] = 1.0
    add('bronze', textures='gold', tint='#b98a5a', normal=1.0)
    add('clothBlue', textures='canvas', tint='#3a5fa8', normal=1.0)
    add('clothPurple', textures='canvas', tint='#6b4585', normal=1.0)
    add('lacquerDark', textures='lacquer', tint='#6a4a44', normal=1.0)
    add('roofRidge', textures='stoneFloor', tint='#8d8078', normal=0.6)
    add('stone', textures='stoneFloor', tint='#d8d0c2', normal=0.7)
    add('rock', textures='karst', tint='#9b978c', normal=1.0)
    lib['karst']['tint'] = '#ffffff'
    add('clay', textures='dryMud', tint='#b5764f', normal=0.3, roughness=0.7)
    for name in ('clothRed', 'clothBlue', 'clothPurple', 'clothGold', 'canvas', 'sail'):
        lib[name]['twoSided'] = True
    add('rope', color='#a88c5f', roughness=0.95)
    add('paintWhite', color='#ece4d2', roughness=0.6)
    add('paintBlack', color='#14110f', roughness=0.5)
    add('leafSolid', color='#5f7f35', roughness=0.7)
    add('bambooStem', color='#8a9a4c', roughness=0.5)
    add('lanternPaper', color='#e0602c', roughness=0.8, emissive='#ff7a2c')

    r = np.random.default_rng(3)
    green = lambda: tuple(np.array((0.27, 0.4, 0.13)) * r.uniform(0.7, 1.3) + (r.uniform(0, 0.08), 0, 0))
    leaves('leaf', [(0.5 + r.normal(0, 0.16), 0.06 + r.uniform(0, 0.55), math.pi / 2 + r.normal(0, 0.75), r.uniform(0.2, 0.36), r.uniform(0.09, 0.14), green()) for _ in range(34)])
    leaves('leafNarrow', [(0.5 + r.normal(0, 0.05), 0.05 + r.uniform(0, 0.55), math.pi / 2 + r.normal(0, 0.7), r.uniform(0.3, 0.45), r.uniform(0.04, 0.06), green()) for _ in range(22)], seed=2)
    fr = []
    for k in range(46):
        y = 0.02 + k / 46 * 0.94
        for s in (-1, 1):
            fr.append((0.5, y, math.pi / 2 - s * (1.15 - 0.4 * y), 0.47 * (1 - 0.25 * y), 0.035, tuple(np.array((0.33, 0.45, 0.16)) * r.uniform(0.8, 1.25))))
    fr.append((0.5, 0.0, math.pi / 2, 1.05, 0.03, (0.5, 0.48, 0.22)))
    leaves('frond', fr, seed=3)
    blades = [(r.uniform(0.15, 0.85), 0.0, math.pi / 2 + r.normal(0, 0.16), r.uniform(0.55, 0.95), r.uniform(0.018, 0.034), tuple(np.array((0.5, 0.5, 0.24)) * r.uniform(0.7, 1.25))) for _ in range(30)]
    for _ in range(5):
        x, a = r.uniform(0.25, 0.75), math.pi / 2 + r.normal(0, 0.1)
        for q in r.uniform(0.66, 0.92, 40):
            blades.append((x + q * math.cos(a), q * math.sin(a), a + r.normal(0, 0.5), r.uniform(0.05, 0.09), 0.012, tuple(np.array((0.83, 0.74, 0.58)) * r.uniform(0.85, 1.15))))
    leaves('reed', blades, seed=4)
    for name in ('leaf', 'leafNarrow', 'frond', 'reed'):
        add(name, textures=name, alphaTest=True, roughness=0.8)

    skies()
    # Water ripples: a sum of waves that repeats at the edges.
    u, v = T.grid(512)
    h = np.zeros_like(u)
    for _ in range(46):
        kx, ky = r.integers(-14, 15), r.integers(-14, 15)
        k = math.hypot(kx, ky) + 0.1
        h += np.sin(2 * np.pi * (kx * u + ky * v) + r.uniform(0, 6)) / k**0.95
    save('water-normal', T.normal_map((h - h.min()) / np.ptp(h), 13), 100)
    with open(os.path.join(OUT, 'textures', 'library.json'), 'w', encoding='utf-8', newline='\n') as f:
        json.dump(lib, f, indent=2, ensure_ascii=False)
        f.write('\n')


def _sail():
    """Woven mat: strips crossing each other."""
    u, v = T.grid()
    a, b = np.floor(u * 24), np.floor(v * 24)
    over = (a + b) % 2
    along = np.where(over > 0, u * 24 % 1, v * 24 % 1)
    height = 0.35 + 0.5 * np.sin(np.pi * along) + 0.1 * np.sin(np.where(over > 0, v, u) * 24 * 6 * np.pi)
    worn = T.noise(scale=5, seed=5)
    r = T.rng(2).random((24, 24))[b.astype(int) % 24, a.astype(int) % 24]
    color = np.array((0.68, 0.5, 0.3)) * (0.6 + 0.35 * worn + 0.2 * r + 0.12 * height)[..., None]
    return color, height, 0.8 + 0.1 * worn, np.zeros_like(u)


if __name__ == '__main__':
    main()
