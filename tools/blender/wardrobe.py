"""Clothes, armour, hair. Every function fits itself to the given body.

The look is an artist's impression: no reliable description of 10th-century
Vietnamese armour survives. Ornaments borrow from Đông Sơn bronze drums.
"""
import math

import numpy as np
from mathutils import Vector

import body as B
import textures as T
from body import blur, hair, lathe, pipe, plate, sheet, step

FRONT, BACK, UP = np.array([0, -1.0, 0]), np.array([0, 1.0, 0]), np.array([0, 0, 1.0])
RIGHT = np.array([1.0, 0, 0])  # the person's left hand side, +x

GOLD, GOLD_DARK = (0.98, 0.72, 0.3), (0.22, 0.1, 0.03)


def gold(repeat=2):
    return T.material(f'gold{repeat}', T.scroll(GOLD, GOLD_DARK, repeat=repeat), 5)


def gold_plain():
    return T.material('goldPlain', T.hammered(GOLD), 1.5)


class Fit:
    """Measurements and ray trees shared by all garments of one person."""

    def __init__(self, person):
        self.b = b = person
        wide = b.joint('upperarm_l')[0] + 0.035
        self.torso = b.tree(B.TORSO + ('upperarm_l', 'upperarm_r', 'neck_01'), lambda c: np.abs(c[:, 0]) < wide)
        self.lower = b.tree(('pelvis', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'spine_01'))
        self.head = b.tree(('head',))
        self.neck = b.tree(('neck_01', 'head', 'spine_03'))
        self.waist = b.joint('spine_01')[2] + 0.05
        self.hip = b.joint('thigh_l')[2]
        self.knee = b.joint('calf_l')[2]
        self.ankle = b.joint('foot_l')[2]
        self.shoulder = b.joint('upperarm_l')[2]
        self.neck_z = b.joint('neck_01')[2]
        near = (np.abs(b.co[:, 0]) < 0.1) & b.is_body
        self._mid = lambda z: b.co[near & (np.abs(b.co[:, 2] - z) < 0.03), 1].mean()
        self.eyes = (b.mark['joint-l-eye'] + b.mark['joint-r-eye']) / 2
        ids = b.ids(('head',))
        c = b.co[ids]
        self.top = c[:, 2].max()
        self.face = b.tree(('head', 'neck_01'))
        depth = {}
        for dz in np.arange(-0.072, -0.087, -0.001):  # the lip line is the dent between both lips
            hit = self.face.ray_cast((0, self.eyes[1] - 0.3, self.eyes[2] + dz), (0, 1, 0))[0]
            depth[dz] = hit.y if hit else -1
        self.mouth = max(depth, key=depth.get)
        self.skull = np.array([0, (c[:, 1].min() + c[:, 1].max()) / 2 + 0.008, self.eyes[2] + 0.02])

    def rigid(self, **bones):
        return self.b.rigid(1, **bones)[0]

    def torso_grid(self, z0, z1, rows=26, cols=56, offset=0.02, arc=(0, 2 * math.pi), fan=1.27, soft=(1.5, 2.0)):
        """From z0 up to the base of the neck; the top part fans over the shoulders."""
        rows, cols = self.b.detail(rows), self.b.detail(cols)
        z = np.linspace(z0, z1, rows)
        turn = self.shoulder - 0.16
        base = np.minimum(z, turn)
        lift = np.clip((z - turn) / (self.neck_z + 0.02 - turn), 0, 1)
        tilt = [np.full(1, fan * t) for t in lift]
        o = [np.array([0, self._mid(q), q]) for q in base]
        o, d, r, a = self.b.shell(self.torso, o, BACK, RIGHT, UP, tilt, cols, arc, soft)
        off = offset(z, a) if callable(offset) else offset
        return o + d * (r + off)[..., None]

    def limb_grid(self, points, bones, offset, cols=28, rows=18, arc=(0, 2 * math.pi), first=RIGHT, soft=(1, 1.2)):
        """Around an arm or leg; `points` are the joints along it. Angle 0 is at `first`."""
        rows, cols = self.b.detail(rows), self.b.detail(cols)
        tree = self.b.tree(bones)
        points = np.asarray(points, float)
        seg = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(points, axis=0), axis=1))])
        s = np.linspace(0, seg[-1], rows)
        o = np.stack([np.interp(s, seg, points[:, k]) for k in range(3)], 1)
        o = blur(o[:, None], 1.2, 0, wrap=False)[:, 0]
        t = np.gradient(o, axis=0)
        t /= np.linalg.norm(t, axis=1, keepdims=True)
        u = np.asarray(first, float) - (t @ np.asarray(first, float))[:, None] * t
        u /= np.linalg.norm(u, axis=1, keepdims=True)
        v = np.cross(t, u)
        o, d, r, a = self.b.shell(tree, o, u, v, cols=cols, arc=arc, blur_by=soft)
        off = offset(s / seg[-1], a, d) if callable(offset) else offset
        return o + d * (r + off)[..., None]


# ------------------------------------------------------------------ cloth


def folds(z, a, amount, count=11, seed=0, start=None):
    r = np.random.default_rng(seed)
    p = r.uniform(0, 6, 4)
    grow = np.linspace(0, 1, len(z))[:, None] if start is None else start
    wave = np.sin(a[None] * count + p[0]) + 0.6 * np.sin(a[None] * (count // 2 + 1) + p[1] + grow * 1.5) + 0.35 * np.sin(a[None] * (count * 2 - 1) + p[2])
    return amount * grow * wave


def tunic(f, material, z0=None, offset=0.012):
    P = f.torso_grid(z0 or f.hip - 0.02, f.neck_z + 0.015, offset=lambda z, a: offset + 0.003 * np.sin(z[:, None] * 60 + 3 * np.sin(a * 3)))
    return sheet(f.b, 'tunic', P, material, tile=0.3)


def collar(f, material, width=0.045, side=1, offset=0.01):
    """Crossed collar bands (giao lĩnh)."""
    for s, lift in ((-side, offset + 0.009), (side, offset + 0.017)):
        t = np.linspace(0, 1, 22)
        angle = math.pi + s * (1 - t) * 2.6 - s * t * 0.55
        z = f.neck_z + 0.02 - 0.27 * t**1.25
        rows = []
        for k in (-0.5, -0.45, 0.45, 0.5):
            line = []
            for q, h in zip(angle, z):
                zz = h + k * width
                turn = f.shoulder - 0.16
                tilt = 1.27 * np.clip((zz - turn) / (f.neck_z + 0.02 - turn), 0, 1)
                o = np.array([0, f._mid(min(zz, turn)), min(zz, turn)])
                flat = math.cos(q) * BACK + math.sin(q) * RIGHT
                d = math.cos(tilt) * flat + math.sin(tilt) * UP
                r = max((x for x in (f.b.cast(f.torso, o, d + UP * e) for e in (-0.12, 0, 0.12)) if not np.isnan(x)), default=np.nan)
                line.append(o + d * ((0.12 if np.isnan(r) else r) + lift + (0.006 if abs(k) < 0.5 else 0)))
            rows.append(line)
        P = blur(np.array(rows), 0, 2.2, wrap=False)
        sheet(f.b, 'collar', P[::-1] if s > 0 else P, material, tile=0.15, thick=0.004)


def skirt(f, material, length, flare=0.1, folds_by=0.018, z_top=None, arc=(0, 2 * math.pi), base=0.018, count=13, rows=22, cols=72, tile=0.3, seed=1, name='skirt'):
    """A robe below the belt. Follows both thighs, so walking opens it naturally."""
    b = f.b
    rows, cols = b.detail(rows), b.detail(cols, light=0.75)
    z = np.linspace(z_top or f.waist, length, rows)
    o = [np.array([0, f._mid(max(q, f.hip)), max(q, f.hip - 0.05)]) for q in z]
    o, d, r, a = b.shell(f.lower, o, BACK, RIGHT, cols=cols, arc=arc, blur_by=(1.5, 3.0))
    o = np.repeat(o, len(a), 1)
    o[..., 2] = z[:, None]
    t = np.linspace(0, 1, rows)[:, None]
    r = np.maximum.accumulate(r, 0)  # cloth hangs straight down from the widest point
    P = o + d * (r + base + flare * t**1.1 + folds(z, a, folds_by, count, seed))[..., None]
    return sheet(b, name, P, material, weights=skirt_weights(f, P), tile=tile)


def skirt_weights(f, P, stiff=0.0):
    b = f.b
    q = P.reshape(-1, 3)
    w = np.zeros((len(q), len(b.bones)))
    k = (1 - step(f.hip - 0.24, f.waist - 0.03, q[:, 2])) * (0.88 - stiff)
    below = step(f.knee + 0.08, f.knee - 0.12, q[:, 2]) * 0.9
    side = step(-0.13, 0.13, q[:, 0])
    for s, part in (('l', side), ('r', 1 - side)):
        w[:, b.bones.index('thigh_' + s)] = k * part * (1 - below)
        w[:, b.bones.index('calf_' + s)] = k * part * below
    w[:, b.bones.index('pelvis')] = 1 - k
    return w


def arm_line(b, s):
    return [b.joint(f'clavicle_{s}', True) * 0.7 + b.joint(f'clavicle_{s}') * 0.3, b.joint(f'upperarm_{s}'), b.joint(f'lowerarm_{s}'), b.joint(f'hand_{s}')]


def sleeves(f, material, wide=0.0, offset=0.014, length=1.0, seed=3):
    b = f.b
    for s in 'lr':
        line = arm_line(b, s)
        if length < 1:
            line = line[:2] + [line[2] * length + line[1] * (1 - length)] if length < 0.6 else line[:3] + [line[3] * (length * 2 - 1) + line[2] * (2 - length * 2)]

        def off(t, a, d):
            t = t[:, None]
            crease = 0.004 * np.sin(t * 46 + 2 * np.sin(a[None] * 2)) + 0.003 * np.sin(t * 23 + a[None] * 3)
            hang = wide * t**1.6 * (0.18 + np.clip(-d[..., 2], 0, 1) * 1.1) * (1 + 0.12 * np.sin(a[None] * 9 + seed))
            return offset + crease * (1 + 1.5 * step(0.35, 0.55, t) * (1 - step(0.55, 0.75, t))) + hang

        P = f.limb_grid(line, [f'{q}_{s}' for q in B.ARM[:2]] + [f'clavicle_{s}'] + ['hand_' + s], off, rows=30, cols=32, first=UP, soft=(1.5, 2))
        bones = (f'clavicle_{s}', f'upperarm_{s}', f'lowerarm_{s}')
        sheet(b, 'sleeve', P, material, tile=0.3, bones=bones, flip=s == 'r' and False)


def trousers(f, material, offset=0.02, to=0.0, gather=True):
    b = f.b
    for s in 'lr':
        end = b.joint(f'foot_{s}') * (1 - to) + b.joint(f'calf_{s}') * to
        top = b.joint(f'thigh_{s}') + np.array([0, 0, 0.03])
        off = lambda t, a, d: offset + 0.02 * np.sin(np.clip(t[:, None], 0, 1) * math.pi) ** 2 * gather + 0.005 * np.sin(t[:, None] * 40 + 2 * np.sin(a[None] * 2))
        P = f.limb_grid([top, b.joint(f'calf_{s}'), end], (f'thigh_{s}', f'calf_{s}'), off, rows=24, cols=24, first=BACK)
        sheet(b, 'trousers', P, material, tile=0.3, bones=(f'thigh_{s}', f'calf_{s}', 'pelvis'))


def belt(f, material, width=0.06, offset=0.034, buckle=True, z=None):
    z = z or f.waist
    P = f.torso_grid(z - width / 2, z + width / 2, rows=4, offset=lambda q, a: offset + np.array([0, 0.004, 0.004, 0])[:, None] + 0 * a, soft=(0, 4))
    sheet(f.b, 'belt', P, material, tile=0.1, smooth_w=0)
    if buckle:
        disc(f, z, 0.045, 0.012, offset + 0.004, material=T.material('drum', T.drum(), 6))


def disc(f, z, radius, height, offset, x=0.0, material=None, bone='spine_01'):
    """A round boss on the front of the armour."""
    a = math.pi - math.asin(np.clip(x / 0.16, -1, 1))
    o = np.array([0, f._mid(z), z])
    d = math.cos(a) * BACK + math.sin(a) * RIGHT
    r = f.b.cast(f.torso, o, d)
    place = o + d * (r + offset)
    n = d + UP * 0.08
    material = material or T.material('drum', T.drum(), 6)
    lathe(f.b, 'disc', [(radius, -0.02), (radius * 1.02, 0), (radius * 0.97, height * 0.6), (radius * 0.9, height * 0.55), (radius * 0.6, height * 0.85), (radius * 0.2, height), (0.0005, height * 1.02)], place, n, material, f.rigid(**{bone: 1}), sides=36, uv_disc=True)


# ------------------------------------------------------------------ armour


def edge_bar(f, line, material, radius=0.005, closed=False, bones=None, weights=None):
    w = weights if weights is not None else f.b.weights(np.asarray(line), bones)
    pipe(f.b, 'trim', line, radius, material, w, sides=6, tile=0.05, closed=closed)


def cuirass(f, plates, trim, offset=0.03, low=None, discs=True, gorget=True):
    b = f.b
    P = f.torso_grid(low or f.waist - 0.03, f.neck_z - 0.005, rows=30, cols=64, offset=lambda z, a: offset + 0.012 * np.exp(-(((z[:, None] - (f.shoulder - 0.13)) / 0.1) ** 2)) * np.clip(-np.cos(a[None]), 0, 1), soft=(2.2, 3.0))
    sheet(b, 'cuirass', P, plates, tile=0.17, smooth_w=1.5)
    edge_bar(f, P[0], trim, 0.007, closed=True)
    if gorget:
        G = f.torso_grid(f.neck_z - 0.075, f.neck_z + 0.012, rows=7, cols=64, offset=lambda z, a: offset + 0.012 + 0.004 * np.sin(np.linspace(0, math.pi, len(z)))[:, None] + 0 * a, soft=(1, 2.5))
        sheet(b, 'gorget', G, gold(2), tile=0.09, smooth_w=1.5)
        edge_bar(f, G[0], trim, 0.006, closed=True)
        edge_bar(f, G[-1], trim, 0.006, closed=True)
    if discs:
        disc(f, f.shoulder - 0.155, 0.082, 0.022, offset + 0.016, bone='spine_03')
        for x in (-0.105, 0.105):
            disc(f, f.waist + 0.115, 0.047, 0.014, offset + 0.012, x=x, bone='spine_02')


def pauldrons(f, plates, trim, lames=4, size=1.0, offset=0.035, cap=True):
    b = f.b
    for s, sign in (('l', 1), ('r', -1)):
        up, elbow = b.joint(f'upperarm_{s}'), b.joint(f'lowerarm_{s}')
        axis = (elbow - up) / np.linalg.norm(elbow - up)
        outward = UP - axis * (axis @ UP)
        outward /= np.linalg.norm(outward)
        start = up - axis * 0.035
        for k in range(lames):
            t0, t1 = k * 0.052 * size, (k + 1) * 0.052 * size + 0.03
            flare = lambda t, a, d, k=k: offset + 0.004 * (lames - k) + 0.018 * t[:, None] ** 1.5 + 0.0 * a
            P = f.limb_grid([start + axis * t0, start + axis * t1], (f'upperarm_{s}', f'clavicle_{s}', 'spine_03') if k < 2 else (f'upperarm_{s}',), flare, rows=7, cols=26, arc=(-1.95 + 0.06 * k, 1.95 - 0.06 * k), first=outward, soft=(3, 4))
            w = f.rigid(**{f'upperarm_{s}': 0.55 + 0.15 * k if k < 3 else 1, f'clavicle_{s}': 0.45 - 0.15 * k if k < 3 else 0})
            w = np.repeat(w[None], P.shape[0] * P.shape[1], 0)
            sheet(b, 'lame', P, plates, weights=w, tile=0.13)
            edge_bar(f, P[-1], trim, 0.0055, weights=np.repeat(w[:1], P.shape[1], 0))
            if k == lames - 1:
                continue
        if cap:
            p = start + axis * 0.02 + outward * 0
            r = b.cast(b.tree((f'upperarm_{s}', f'clavicle_{s}')), p, outward + axis * 0.2)
            r = 0.06 if np.isnan(r) else r
            place = p + (outward + axis * 0.2) * (r + offset + 0.012)
            boss = [(0.05, -0.014), (0.052, 0), (0.046, 0.01), (0.036, 0.01), (0.026, 0.02), (0.012, 0.027), (0.0005, 0.029)]
            lathe(b, 'boss', [(q * size, h * size) for q, h in boss], place, outward + axis * 0.35, T.material('drum', T.drum(), 6), f.rigid(**{f'upperarm_{s}': 0.6, f'clavicle_{s}': 0.4}), sides=28, uv_disc=True)


def bracers(f, material, trim):
    b = f.b
    for s in 'lr':
        a, c = b.joint(f'lowerarm_{s}'), b.joint(f'hand_{s}')
        P = f.limb_grid([a * 0.72 + c * 0.28, a * 0.06 + c * 0.94], (f'lowerarm_{s}',), lambda t, q, d: 0.022 + 0.006 * np.abs(t[:, None] - 0.5) * 2 + 0 * q, rows=8, cols=24, first=UP, soft=(1.5, 3))
        w = np.repeat(f.rigid(**{f'lowerarm_{s}': 1})[None], P.shape[0] * P.shape[1], 0)
        sheet(b, 'bracer', P, material, weights=w, tile=0.09)
        for row in (P[0], P[-1]):
            edge_bar(f, row, trim, 0.005, closed=True, weights=w[: P.shape[1]])


def tassets(f, plates, trim, length=None, offset=0.05, flare=0.07):
    """Skirt of armour in panels, open at the front."""
    length = length or f.knee + 0.1
    for lo, hi in ((0.12, 1.5), (1.58, 2.86), (3.42, 4.7), (4.78, 6.16)):
        b = f.b
        z = np.linspace(f.waist - 0.02, length + (0.05 if lo < 1 or hi > 5 else 0), b.detail(16))
        o = [np.array([0, f._mid(max(q, f.hip)), max(q, f.hip - 0.05)]) for q in z]
        o, d, r, a = b.shell(f.lower, o, BACK, RIGHT, cols=b.detail(16), arc=(lo, hi), blur_by=(2, 3))
        o = np.repeat(o, len(a), 1)
        o[..., 2] = z[:, None]
        r = np.maximum.accumulate(r, 0)
        t = np.linspace(0, 1, len(z))[:, None]
        P = o + d * (r + offset + flare * t)[..., None]
        w = skirt_weights(f, P, 0.15)
        sheet(b, 'tasset', P, plates, weights=w, tile=0.17)
        W = w.reshape(P.shape[0], P.shape[1], -1)
        loop = np.concatenate([P[:, 0], P[-1, 1:], P[::-1, -1][1:]])
        lw = np.concatenate([W[:, 0], W[-1, 1:], W[::-1, -1][1:]])
        edge_bar(f, loop, trim, 0.0065, weights=lw)


def boots(f, material, trim=None, shoe='shoes04', offset=0.022):
    b = f.b
    import os
    import bpy
    from bl_ext.user_default.mpfb.services.humanservice import HumanService

    before = set(bpy.data.objects)
    HumanService.add_mhclo_asset(os.path.join(B.ASSETS, 'clothes', shoe, shoe + '.mhclo'), b.mesh, asset_type='Clothes', subdiv_levels=0)
    for obj in set(bpy.data.objects) - before:
        obj.data.materials.clear()
        obj.data.materials.append(material)
        for g in [g for g in obj.vertex_groups if g.name not in b.bones]:
            obj.vertex_groups.remove(g)
        b.parts.append(obj)
    for s in 'lr':
        foot, knee = b.joint(f'foot_{s}'), b.joint(f'calf_{s}')
        P = f.limb_grid([foot * 0.98 + knee * 0.02, foot * 0.25 + knee * 0.75], (f'calf_{s}', f'foot_{s}'), lambda t, a, d: offset + 0.012 * t[:, None] + 0.003 * np.sin(t[:, None] * 30), rows=14, cols=22, first=BACK, soft=(2, 2))
        sheet(b, 'boot', P[::-1], material, tile=0.2, bones=(f'calf_{s}',))
        if trim:
            edge_bar(f, P[-1], trim, 0.006, closed=True, bones=(f'calf_{s}',))


def cape(f, material, length=0.18, spread=1.5, bones=('cape_01', 'cape_02', 'cape_03'), seed=2):
    """Hangs from both shoulders; moved by three bones of its own."""
    b = f.b
    over = b.detail(12)
    rows, cols = over + b.detail(22), 60
    top = f.torso_grid(f.shoulder - 0.16, f.neck_z - 0.01, rows=12, cols=cols, arc=(-spread, spread), offset=0.064, soft=(1.5, 3))
    cols = b.detail(cols)
    a = np.linspace(-spread, spread, cols + 1)
    P = np.empty((rows, cols + 1, 3))
    edge = top[0]
    fall = np.linspace(0, 1, rows - over + 1)
    P[:over] = top[::-1]
    for k, t in enumerate(fall):
        q = edge.copy()
        q[:, 2] = edge[:, 2] * (1 - t) + length * t
        grow = 0.02 + 0.17 * t**0.9
        out = np.stack([np.sin(a), np.cos(a), 0 * a], 1)
        q += out * (grow * (0.55 + 0.45 * np.cos(a / spread * 1.2)))[:, None]
        r = np.random.default_rng(seed).uniform(0, 6, 3)
        wave = np.sin(a * 6.5 + r[0]) + 0.5 * np.sin(a * 11 + r[1] + t) + 0.3 * np.sin(a * 17 + r[2])
        q += out * (0.062 * step(0, 0.7, t) * wave)[:, None]
        P[over - 1 + k] = q
    P = blur(P, 0.8, 0, wrap=False)
    w = np.zeros((rows * (cols + 1), len(b.bones)))
    zz = P[..., 2].ravel()
    z1, z2, z3 = f.shoulder - 0.12, f.hip + 0.02, f.knee
    k1, k2, k3 = step(z1 + 0.12, z1 - 0.12, zz) if False else 1 - step(z1 - 0.1, z1 + 0.1, zz), 1 - step(z2 - 0.12, z2 + 0.12, zz), 1 - step(z3 - 0.1, z3 + 0.12, zz)
    w[:, b.bones.index('spine_03')] = 1 - k1
    w[:, b.bones.index(bones[0])] = k1 * (1 - k2)
    w[:, b.bones.index(bones[1])] = k2 * (1 - k3)
    w[:, b.bones.index(bones[2])] = k3
    sheet(b, 'cape', P, material, weights=w, tile=0.35, thick=0.006)


def scarf(f, material, size=0.017, seed=1):
    b = f.b
    for k, (dz, s) in enumerate(((-0.03, 1.0), (-0.008, 0.75))):
        a = np.linspace(0, 2 * math.pi, 41)
        o = np.array([0, f._mid(f.neck_z + 0.02), f.neck_z + 0.02])
        line = []
        for q in a:
            d = math.cos(q) * BACK + math.sin(q) * RIGHT
            r = b.cast(f.neck, o, d, far=0.3)
            front = max(0, -math.cos(q))
            line.append(o + d * ((0.07 if np.isnan(r) else min(r, 0.085)) + size * 0.7) + UP * (dz + 0.012 - 0.045 * front**2 + 0.008 * math.sin(q * 3 + k)))
        line = blur(np.array(line)[:-1][:, None], 0, 0)[:, 0]
        line = np.concatenate([line, line[:1]])
        rad = size * s * (1 + 0.12 * np.sin(a * 5 + seed + k) + 0.1 * np.sin(a * 13 + seed))
        rad[-1] = rad[0]
        pipe(b, 'scarf', line, rad, material, np.repeat(f.rigid(neck_01=0.55, spine_03=0.45)[None], 41, 0), sides=12, tile=0.12, closed=True, flat=1.5, normal=UP)


# ------------------------------------------------------------------ head


def dome(f, rim, offset, rows=16, cols=56, soft=(2.5, 3.5), round_by=0.55, center=None):
    """A cap over the skull. `rim(angle)` is the elevation of its lower edge; angle 0 is the back."""
    cols = f.b.detail(cols)
    a = np.linspace(0, 2 * math.pi, cols + 1)
    low = np.array([rim(q) for q in a])
    o = f.skull if center is None else center
    t = np.linspace(0, 1, rows)[:, None]
    tilt = low[None] * (1 - t) + (math.pi / 2 - 0.02) * t
    O, d, r, _ = f.b.shell(f.head, [o] * rows, BACK, RIGHT, UP, tilt, cols, blur_by=soft)
    r[-1] = r[-1].mean()
    even = r.mean()
    r = r * (1 - round_by) + round_by * np.sqrt(1 / (((d[..., 0]) / (even * 0.9)) ** 2 + (d[..., 1] / (even * 1.06)) ** 2 + (d[..., 2] / (even * 1.06)) ** 2))
    return O + d * (np.maximum(r, 0.02) + offset)[..., None], tilt


def helmet(f, bowl, trim, plume=None, crest=True, guard=None, offset=0.02, gem=True):
    b, H = f.b, f.rigid(head=1)

    def rim(q):
        front = max(0, -math.cos(q))
        return 0.40 * front**1.5 - 0.02 - 0.12 * max(0, math.cos(q))

    P, _ = dome(f, rim, offset)
    n = P.shape[0] * P.shape[1]
    W = np.repeat(H[None], n, 0)
    sheet(b, 'bowl', P, bowl, weights=W, tile=0.09, flip=True, thick=0.006)
    # brow band
    band = np.stack([P[0] * 1.0, P[1], P[2]])
    out = P[0] - np.array([0, f.skull[1], P[0][:, 2].mean()])
    out[:, 2] = 0
    out /= np.linalg.norm(out, axis=1, keepdims=True)
    rows = [P[0] - UP * 0.004, P[0] + out * 0.008, P[0] * 0.45 + P[2] * 0.55 + out * 0.009, P[2] + out * 0.002]
    sheet(b, 'brow', np.stack(rows), gold(1), weights=np.repeat(H[None], 4 * P.shape[1], 0), tile=0.045, flip=True)
    edge_bar(f, P[0] + out * 0.007, trim, 0.0048, closed=True, weights=np.repeat(H[None], P.shape[1], 0))
    edge_bar(f, P[2] + out * 0.003, trim, 0.0038, closed=True, weights=np.repeat(H[None], P.shape[1], 0))
    cols = P.shape[1] - 1
    for k in range(0, cols, cols // 8):  # ribs with rivets
        line = P[2:-1, k]
        lift = line - f.skull
        lift /= np.linalg.norm(lift, axis=1, keepdims=True)
        edge_bar(f, line + lift * 0.003, trim, np.linspace(0.0045, 0.003, len(line)), weights=np.repeat(H[None], len(line), 0))
    for k in range(0, cols, 2 if b.fine else 4):
        p = P[2, k] + out[k] * 0.004 + UP * 0.012
        lathe(b, 'rivet', [(0.0042, -0.002), (0.0036, 0.002), (0.0005, 0.0038)], p, out[k] + UP * 0.3, trim, H, sides=8)
    top = P[-1].mean(0)
    lathe(b, 'finial', [(0.034, -0.012), (0.03, 0.004), (0.016, 0.01), (0.012, 0.02), (0.017, 0.028), (0.012, 0.038), (0.007, 0.05), (0.006, 0.075), (0.0005, 0.082)], top, UP, trim, H, sides=20)
    front = cols // 2

    def bend(scale=1.0, lean=0.35, base=None, push=0.014, turn=0.0):
        p0 = P[1, front] if base is None else base

        def place(x, y):
            q = math.pi + turn + x / 0.105
            d = math.cos(q) * BACK + math.sin(q) * RIGHT
            center = np.array([0, f.skull[1], 0])
            radius = np.linalg.norm((p0 - center)[:2])
            p = center + d * (radius + push - lean * y * 0.6) + UP * (p0[2] + y)
            n = d * math.cos(lean * 0.5) + UP * math.sin(lean * 0.5)
            return p, n

        return place

    if crest:
        leaf = []  # front plate: a flame between two curls
        for x, y in ((0, 0.085), (0.008, 0.066), (0.017, 0.052), (0.03, 0.056), (0.036, 0.042), (0.03, 0.03), (0.046, 0.034), (0.06, 0.046), (0.064, 0.026), (0.052, 0.008), (0.034, -0.004), (0.016, -0.012), (0, -0.02)):
            leaf.append((x, y))
        shape = leaf + [(-x, y) for x, y in leaf[-2:0:-1]]
        plate(b, 'crest', shape, bend(), gold_plain(), H, thick=0.006, bulge=0.006)
        for s in (-1, 1):  # raised curls on the plate
            t = np.linspace(0, 1, 26)
            ang = 1.2 + t * 7.5
            rad = 0.017 * (1 - 0.8 * t)
            pts = [np.add(*[k * m for k, m in zip(bend(push=0.026)(s * (0.031 + r * math.cos(q)), 0.02 + r * math.sin(q)), (1, 0.001))]) for q, r in zip(ang, rad)]
            edge_bar(f, pts, trim, np.linspace(0.0034, 0.0016, 26), weights=np.repeat(H[None], 26, 0))
        if gem:
            p, n = bend(push=0.024)(0, 0.022)
            lathe(b, 'setting', [(0.0165, -0.004), (0.0165, 0.004), (0.012, 0.005)], p, n, trim, H, sides=20)
            lathe(b, 'gem', [(0.0125, 0.002), (0.011, 0.008), (0.006, 0.0115), (0.0004, 0.0125)], p, n, T.plain('gem', (0.75, 0.02, 0.03), 0.08), H, sides=20)
        for s in (-1, 1):  # wings of flame beside the temples
            outline = [(0, -0.03), (0.02, -0.032), (0.034, -0.012), (0.05, -0.018), (0.048, 0.008), (0.068, 0.012), (0.058, 0.032), (0.075, 0.05), (0.054, 0.055), (0.056, 0.085), (0.036, 0.068), (0.026, 0.098), (0.016, 0.06), (0.004, 0.066), (0.004, 0.03), (-0.008, 0.01)]
            side = P[1, front + s * (cols // 4)]

            def wing(x, y, s=s, side=side):
                back = BACK * x * 0.92 + UP * y
                p = side + np.array([s * (0.03 + 0.28 * max(x, 0) ** 1.0 * 0.6), 0, 0]) + back
                return p, np.array([s * 0.95, -0.25, 0.1])

            shape = [(x * 1.3, y * 1.3 + 0.012) for x, y in outline]
            plate(b, 'wing', shape if s > 0 else shape[::-1], wing, gold_plain(), H, thick=0.005, bulge=0.008)
            for q in (0.0, 0.022, 0.044):
                line = [wing(0.004 + t * (0.02 + q), -0.012 + q * 0.9 + 0.045 * t + 0.01 * math.sin(t * 5))[0] + np.array([s * 0.016, 0, 0]) for t in np.linspace(0, 1, 8)]
                edge_bar(f, line, trim, np.linspace(0.0032, 0.0012, 8), weights=np.repeat(H[None], 8, 0))
    if guard:
        lo = -1.95
        a = np.linspace(lo, -lo, b.detail(45))
        rowsG = []
        for t in np.linspace(0, 1, b.detail(8)):
            ring = []
            for q in a:
                d = math.cos(q) * BACK + math.sin(q) * RIGHT
                k = (q + 2 * math.pi) / (2 * math.pi) * cols % cols
                i = int(k) % cols
                base = P[0, i] * (1 - k % 1) + P[0, (i + 1) % cols] * (k % 1)
                drop = 0.125 - 0.02 * abs(q / lo)
                ring.append(base + d * (0.004 + 0.045 * t**1.6 * (1 - 0.55 * abs(q / lo) ** 2)) - UP * drop * t)
            rowsG.append(ring)
        G = np.array(rowsG)[::-1]
        w = np.repeat(f.rigid(head=0.85, neck_01=0.15)[None], G.shape[0] * G.shape[1], 0)
        sheet(b, 'neckguard', G, guard, weights=w, tile=0.1)
        loop = np.concatenate([G[::-1, 0], G[0, 1:], G[1:, -1]])
        edge_bar(f, loop, trim, 0.0045, weights=w[: len(loop)])
    chin = []
    for t in np.linspace(-1, 1, 21):
        q = math.pi * 0.5 * t
        x = 0.079 * math.sin(q)
        o = np.array([x, f.skull[1] - 0.03, f.skull[2]])
        deep = f.eyes[2] - 0.045 - 0.092 * math.cos(q) ** 0.8
        d = np.array([x * 1.0, (f.skull[1] - 0.03) - f.skull[1], deep - f.skull[2]])
        L = np.linalg.norm(d)
        r = b.cast(f.head, f.skull, d / L, far=0.3)
        chin.append(f.skull + d / L * ((L if np.isnan(r) else r) + 0.003))
    pipe(b, 'chinstrap', blur(np.array(chin)[:, None], 1.2, 0, wrap=False)[:, 0], 0.0055, T.material('strap', T.leather((0.3, 0.12, 0.06)), 2), np.repeat(H[None], 21, 0), sides=6, flat=0.35)
    if plume is not None:
        r = np.random.default_rng(3)
        n = f.b.density(1500)
        roots = top + UP * 0.066 + r.normal(0, 0.006, (n, 3))
        dirs = np.stack([r.normal(0, 0.13, n), r.uniform(0.35, 1.0, n), r.uniform(0.7, 1.1, n)], 1)
        hair(b, 'plume', roots, dirs, 0.27, plume, H, width=0.0022 if n > 900 else 0.0062, segments=9, droop=4.2, seed=4, spread=0.1, curl=1.0)


def strands_on(f, count, inside, direction, length, material, name, width=0.0007, droop=0.6, seed=0, spread=0.35, segments=5, bones=dict(head=1), box=None, curl=0.0):
    """Hair growing from the face wherever `inside(x, dz)` is true; dz is measured from the eyes."""
    b = f.b
    r = np.random.default_rng(seed)
    roots, dirs = [], []
    (x0, x1), (z0, z1) = box
    tries = 0
    while len(roots) < count and tries < count * 60:
        tries += 1
        x, dz = r.uniform(x0, x1), r.uniform(z0, z1)
        if r.random() > inside(x, dz):
            continue
        hit, n, _, _ = f.face.ray_cast((x, f.eyes[1] - 0.3, f.eyes[2] + dz), (0, 1, 0))
        if hit is None:
            continue
        n = np.array(n) * (1 if n[1] < 0 else -1)
        roots.append(np.array(hit) - n * 0.0006)
        dirs.append(np.asarray(direction(x, dz)) + n * 0.45)
    hair(b, name, roots, dirs, length, material, f.rigid(**bones), width=width, segments=segments, droop=droop, seed=seed, spread=spread, curl=curl)


def beard(f, material, style='general', length=0.03):
    """Moustache and beard; positions in metres, measured from the lip line."""
    m, many = f.mouth, f.b.density
    fine = 0.00042 if f.b.fine else 0.0018
    full = style in ('general', 'long')

    def lip(x, dz):
        c = m + 0.0125 - 9 * x * x
        return (abs(dz - c) < 0.0048 - 0.05 * abs(x)) * (0.0025 < abs(x) < 0.036)

    strands_on(f, many(900), lip, lambda x, dz: (np.sign(x) * 1.0, -0.15, -0.45 - 14 * abs(x)), {'long': 0.05, 'thin': 0.015}.get(style, 0.019), material, 'moustache', width=fine, droop=0.6, seed=1, spread=0.22, box=((-0.037, 0.037), (m - 0.014, m + 0.02)))

    def chin(x, dz):
        down = m - dz
        half = 0.026 if full else 0.011
        soul = (abs(x) < 0.005) * (0.011 < down < 0.03) * 0.8
        return max(soul, step(half + 0.006, half - 0.006, abs(x)) * step(0.019, 0.03, down) * (down < 0.062))

    strands_on(f, many(1700 if full else 500), chin, lambda x, dz: (x * 9, -0.35, -1.0), length, material, 'goatee', width=fine, droop=1.6, seed=2, spread=0.3, box=((-0.034, 0.034), (m - 0.062, m - 0.01)), curl=0.35)
    if full:
        def jaw(x, dz):
            x = abs(x)
            low = m - 0.05 + 0.95 * max(0, x - 0.022)  # follows the jawbone up to the ear
            top = low + 0.016 + 0.006 * (x > 0.05)
            beside = (0.03 < x < 0.043) * (m - 0.05 < dz < m + 0.004)
            return max(0.85 * beside, step(low - 0.006, low + 0.002, dz) * step(top + 0.005, top - 0.004, dz) * (x > 0.018))

        strands_on(f, many(2600), jaw, lambda x, dz: (-x * 3, 0.0, -1), 0.012 if style == 'general' else length * 0.6, material, 'jawline', width=fine, seed=3, droop=0.7, spread=0.3, box=((-0.074, 0.074), (m - 0.06, m + 0.02)), curl=0.2)


def brows(f, material, angle=0.32, thick=0.0045, y=0.0225):
    many = f.b.density

    def inside(x, dz):
        t = (abs(x) - 0.012) / 0.046
        if not 0 <= t <= 1:
            return 0
        c = y - 0.004 + 0.046 * angle * t - 0.026 * max(0, t - 0.62) * 2.2 * angle
        return 1.0 * (abs(dz - c) < thick * (1.0 - 0.72 * t) * min(1, 0.55 + t * 6))

    strands_on(f, many(900), inside, lambda x, dz: (np.sign(x) * 1.0, -0.1, 0.42 - 9 * max(0, abs(x) - 0.038)), 0.0095, material, 'brows', width=0.00036 if f.b.fine else 0.0013, droop=0.2, seed=5, spread=0.18, segments=3, box=((-0.06, 0.06), (0.005, 0.06)))


def scalp(f, material, offset=0.012, bun=True, band=None, line=0.0, long_back=False, bun_low=False):
    """Combed-back hair and a topknot (búi tó)."""
    b, H = f.b, f.rigid(head=1)

    def rim(q):
        c = -math.cos(q)
        front = max(0, c)
        temple = math.exp(-(((abs(((q - math.pi + math.pi) % (2 * math.pi)) - math.pi) - 1.15) / 0.3) ** 2))
        return 0.60 * front**0.8 + line * front - 0.55 * max(0, -c) ** 0.7 - 0.28 * temple * (1 - front * 0.3) + 0.05

    P, _ = dome(f, rim, offset, rows=18, cols=64, soft=(1.6, 2.0), round_by=0.35)
    r = np.random.default_rng(0)
    comb = 0.0016 * np.sin(np.arange(P.shape[1]) * 2.6) + r.normal(0, 0.0008, P.shape[1])
    comb[-1] = comb[0]
    n = P - f.skull
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    edge = np.linspace(0, 1, P.shape[0])[:, None]
    P = P + n * (comb[None] * (1 - edge) - 0.009 * np.exp(-edge * 16))[..., None]
    sheet(b, 'scalp', P, material, weights=np.repeat(H[None], P.shape[0] * P.shape[1], 0), tile=0.12, flip=True, thick=0.004)
    if bun:
        place = P[-1].mean(0) + (np.array([0, 0.02, -0.004]) if not bun_low else np.array([0, 0.105, -0.11]))
        axis = UP + BACK * 0.35 if not bun_low else BACK + UP * 0.15
        s = 1.0 if not bun_low else 1.25
        lathe(b, 'bun', [(0.018 * s, -0.012), (0.02 * s, 0.006), (0.034 * s, 0.018 * s), (0.039 * s, 0.034 * s), (0.034 * s, 0.05 * s), (0.02 * s, 0.062 * s), (0.0005, 0.066 * s)], place, axis, material, H, sides=22)
        if band:
            lathe(b, 'bunband', [(0.0215 * s, -0.002), (0.0245 * s, 0.002), (0.0245 * s, 0.012), (0.0215 * s, 0.016)], place, axis, band, H, sides=20)
    many = f.b.density(500)
    a = r.uniform(0, 2 * math.pi, many)
    idx = (a / (2 * math.pi) * (P.shape[1] - 1)).astype(int)
    hair(b, 'fringe', P[0, idx] - n[0, idx] * 0.004, (P[3, idx] - P[0, idx]) / 0.03, 0.035, material, H, width=0.0007 if f.b.fine else 0.0014, segments=3, droop=-0.1, seed=9, spread=0.12)
    if long_back:
        z = np.linspace(0, 1, 18)
        rows = []
        for t in z:
            q = np.linspace(-1.0, 1.0, 25)
            half = 0.07 + 0.035 * math.sin(t * 2.5)
            base = f.skull + np.array([0, 0.085 + 0.055 * math.sin(min(t * 2.2, 1.57)), -0.02 - 0.42 * t])
            rows.append(base + np.stack([q * half, -0.05 * q**2 + 0.006 * np.sin(q * 14), 0 * q], 1))
        w = np.array([f.rigid(head=1 - t, spine_03=t) for t in step(0.1, 0.6, z)])
        sheet(b, 'longhair', np.array(rows), material, weights=np.repeat(w[:, None], 25, 1), tile=0.15, thick=0.02)


def headband(f, material, low=0.33, width=0.03, tails=True):
    b, H = f.b, f.rigid(head=1)
    rim = lambda q: low * max(0, -math.cos(q)) ** 1.2 + 0.05
    P, _ = dome(f, rim, 0.016, rows=26, soft=(1.6, 2), round_by=0.35)
    k = max(3, round(width / 0.011))
    Q = P[:k].copy()
    sheet(b, 'headband', Q, material, weights=np.repeat(H[None], Q.shape[0] * Q.shape[1], 0), tile=0.1, flip=True)
    if tails:
        for s in (-1, 1):
            p = Q[k // 2, 0]
            t = np.linspace(0, 1, 9)[:, None]
            line = p + BACK * (0.008 + 0.05 * np.sin(t * 2)) + RIGHT * s * (0.008 + 0.03 * t) - UP * 0.17 * t
            pipe(b, 'tail', line, 0.011 + 0.003 * t[:, 0], material, np.repeat(H[None], 9, 0), sides=6, flat=0.15, normal=BACK)


# ------------------------------------------------------------------ things


def held(b, hand, lean):
    """Direction and place of something gripped: upright when the forearm is level, tipped forward by `lean`."""
    fore = b.joint(f'hand_{hand}') - b.joint(f'lowerarm_{hand}')
    fore /= np.linalg.norm(fore)
    knuckle = b.joint(f'middle_01_{hand}')
    axis = UP - (UP @ fore) * fore
    axis = axis / np.linalg.norm(axis) + fore * lean
    axis /= np.linalg.norm(axis)
    palm = np.cross(fore, axis) * (1 if hand == 'l' else -1)
    palm *= -1 if palm[0] * (1 if hand == 'l' else -1) > 0 else 1
    return axis, knuckle + palm * 0.026 + fore * 0.004


def upright(b, hand):
    """The direction that points up once the person stands with a spear."""
    import motion

    motion.pose(b.rig, 'idle', 'spear')
    bone = b.rig.pose.bones['hand_' + hand]
    turned = bone.matrix.to_quaternion() @ bone.bone.matrix_local.to_quaternion().inverted()
    axis = np.array(turned.inverted() @ Vector((0.03, -0.06, 1)))
    motion.Pose(b.rig).apply()
    return axis / np.linalg.norm(axis)


def drawn(f, trim):
    """The sword in the right hand is its own mesh; the game shows it only when it is needed."""
    keep = f.b.parts
    f.b.parts = []
    sword(f, trim, hand='r')
    f.b.weapon, f.b.parts = f.b.parts, keep


def sword(f, trim, hand=None, scale=1.0):
    """Sheathed at the left hip, or drawn in a hand."""
    b = f.b
    if hand:
        w = f.rigid(**{f'hand_{hand}': 1})
        axis, origin = held(b, hand, 0.75)
    else:
        w = f.rigid(pelvis=1)
        axis = np.array([0.1, 0.8, -0.62])
        axis /= np.linalg.norm(axis)
        r = b.cast(f.torso, [0, f._mid(f.waist), f.waist - 0.04], RIGHT)
        origin = np.array([(0.16 if np.isnan(r) else r) + 0.075, f._mid(f.waist) - 0.1, f.waist - 0.05])
    axis = np.asarray(axis) / np.linalg.norm(axis)
    side = np.cross(axis, RIGHT)
    side /= np.linalg.norm(side)
    W = lambda n: np.repeat(w[None], n, 0)
    grip = T.material('grip', T.leather((0.35, 0.05, 0.04)), 3)
    pipe(b, 'grip', [origin - axis * t for t in np.linspace(-0.02, 0.2, 9)], 0.0135 + 0.0012 * np.sin(np.arange(9) * 2.2), grip, W(9), sides=10, tile=0.05)
    lathe(b, 'pommel', [(0.012, 0), (0.024, 0.006), (0.026, 0.018), (0.014, 0.03), (0.0005, 0.034)], origin - axis * 0.2, -axis, trim, w, sides=18)
    lathe(b, 'handguard', [(0.012, -0.012), (0.05, -0.004), (0.052, 0.004), (0.014, 0.014)], origin + axis * 0.02, axis, trim, w, sides=24, squash=(1, 0.55))
    if hand:
        steel = T.plain('steel', (0.82, 0.85, 0.88), 0.16, 1.0)
        t = np.linspace(0.03, 0.86 * scale, 12)
        width = 0.021 * (1 - 0.25 * np.linspace(0, 1, 12))
        width[-1], width[-2] = 0.0008, 0.0135
        pipe(b, 'blade', [origin + axis * q for q in t], width, steel, W(12), sides=8, flat=0.2, normal=RIGHT)
    else:
        case = T.material('scabbard', T.leather((0.2, 0.03, 0.03)), 1.5)
        t = np.linspace(0.03, 0.86 * scale, 12)
        pipe(b, 'scabbard', [origin + axis * q for q in t], 0.025 - 0.006 * np.linspace(0, 1, 12), case, W(12), sides=12, flat=0.5, normal=RIGHT)
        for q in (0.05, 0.3, 0.8 * scale):
            pipe(b, 'ring', [origin + axis * (q + e) for e in (-0.02, -0.012, 0.012, 0.02)], np.array([0.024, 0.03, 0.03, 0.024]), trim, W(4), sides=12, flat=0.6, normal=RIGHT)


def spear(f, hand='r', length=2.3, banner=None):
    b = f.b
    w = f.rigid(**{f'hand_{hand}': 1})
    axis, origin = held(b, hand, 0)
    axis = upright(b, hand)
    W = lambda n: np.repeat(w[None], n, 0)
    pipe(b, 'shaft', [origin + axis * t for t in np.linspace(-0.9, length - 0.9, 8)], 0.0145, T.material('shaft', T.wood((0.45, 0.27, 0.13)), 2), W(8), sides=8, tile=0.4)
    tip = origin + axis * (length - 0.9)
    t = np.linspace(0, 0.28, 8)
    pipe(b, 'head', [tip + axis * q for q in t], np.array([0.014, 0.017, 0.03, 0.034, 0.028, 0.019, 0.009, 0.0006]), T.plain('steel', (0.82, 0.85, 0.88), 0.16, 1.0), W(8), sides=8, flat=0.25, normal=RIGHT)
    r = np.random.default_rng(1)
    n = b.density(260)
    hair(b, 'tassel', tip + r.normal(0, 0.008, (n, 3)), r.normal(0, 0.6, (n, 3)) + axis * -0.4, 0.13, T.material('tassel', T.strands((0.75, 0.06, 0.04)), 3), w, width=0.003, segments=4, droop=0.4)


def conical_hat(f, material):
    b, H = f.b, f.rigid(head=1)
    top = np.array([0, f.skull[1], f.top + 0.055])
    lathe(b, 'hat', [(0.255, -0.125), (0.25, -0.118), (0.17, -0.078), (0.085, -0.034), (0.02, -0.004), (0.0005, 0.004)], top, UP, material, H, sides=40)
    lathe(b, 'hatin', [(0.0005, -0.004), (0.085, -0.044), (0.17, -0.088), (0.255, -0.127)], top, UP, material, H, sides=40)


def official_hat(f, material, wings=True, crown=False):
    """Black gauze cap with two stiff wings (futou) or a court crown."""
    b, H = f.b, f.rigid(head=1)
    rim = lambda q: 0.36 * max(0, -math.cos(q)) ** 1.4 - 0.05
    P, _ = dome(f, rim, 0.017, rows=14, round_by=0.6)
    sheet(b, 'cap', P[:10], material, weights=np.repeat(H[None], 10 * P.shape[1], 0), tile=0.1, flip=True, thick=0.006)
    c = np.array([0, f.skull[1] + 0.02, P[8][:, 2].mean() - 0.012])
    lathe(b, 'capTop', [(0.083, -0.02), (0.08, 0.03), (0.068, 0.05), (0.03, 0.057), (0.0005, 0.058)], c, UP + BACK * 0.12, material, H, sides=28, squash=(1, 1))
    if wings and not crown:
        for s in (-1, 1):
            t = np.linspace(0, 1, 9)[:, None]
            line = c + np.array([0, 0.055, 0.0]) + RIGHT * s * (0.05 + 0.24 * t) + UP * (0.012 * np.sin(t * 3) - 0.012 * t)
            pipe(b, 'capWing', line, 0.012 + 0.008 * np.sin(t[:, 0] * 3.1), material, np.repeat(H[None], 9, 0), sides=8, flat=0.16, normal=BACK)
    if crown:
        trim = gold_plain()
        lathe(b, 'crownBase', [(0.098, -0.03), (0.101, -0.026), (0.101, 0.004), (0.097, 0.008)], c - UP * 0.005, UP + BACK * 0.12, gold(1), H, sides=36, squash=(0.88, 1.03))
        board = [(-0.095, -0.17), (0.095, -0.17), (0.095, 0.15), (-0.095, 0.15)]
        level = c + UP * 0.075
        P = np.array([[level + RIGHT * x + BACK * y + UP * (0.03 * (y + 0.02)) for x in np.linspace(-0.085, 0.085, 7)] for y in np.linspace(-0.16, 0.15, 9)])
        for dz, flip in ((0.006, True), (-0.006, False)):
            sheet(b, 'board', P + UP * dz, material, weights=np.repeat(H[None], 63, 0), tile=0.1, flip=flip, thick=0.012 if flip else 0)
        edge = np.concatenate([P[0], P[1:, -1], P[-1, ::-1][1:], P[::-1, 0][1:]])
        edge_bar(f, edge, trim, 0.006, closed=True, weights=np.repeat(H[None], len(edge), 0))
        for y0 in (P[0], P[-1]):
            for p in y0[::1]:
                for k in range(9):
                    lathe(b, 'bead', [(0.0005, -0.0045), (0.0045, 0), (0.0005, 0.0045)], p - UP * (0.012 + 0.0105 * k), UP, T.plain('bead', (0.85, 0.2, 0.15) if k % 3 else (0.95, 0.85, 0.6), 0.2), H, sides=6)


def hair_ornaments(f, trim):
    """Two pins and a small crown of leaves before the topknot."""
    b, H = f.b, f.rigid(head=1)
    top = np.array([0, f.skull[1] + 0.02, f.top + 0.022])
    for s in (-1, 1):
        line = [top + RIGHT * s * (0.02 + t * 0.085) + UP * (0.012 + 0.028 * t) for t in np.linspace(0, 1, 5)]
        pipe(b, 'pin', line, 0.0026, trim, np.repeat(H[None], 5, 0), sides=6)
        lathe(b, 'pinhead', [(0.0005, -0.01), (0.009, -0.004), (0.011, 0.003), (0.0005, 0.012)], line[-1], RIGHT * s + UP * 0.3, trim, H, sides=12)
        for k in range(4):
            lathe(b, 'pearl', [(0.0005, -0.0045), (0.0045, 0), (0.0005, 0.0045)], line[-1] - UP * (0.016 + 0.011 * k), UP, T.plain('pearl', (0.93, 0.9, 0.84), 0.15), H, sides=8)
    leaf = [(0, 0.05), (0.01, 0.03), (0.022, 0.036), (0.026, 0.018), (0.04, 0.02), (0.045, 0.004), (0.03, -0.008), (0, -0.012)]
    shape = leaf + [(-x, y) for x, y in leaf[-2:0:-1]]

    def place(x, y):
        q = math.pi + x / 0.07
        d = math.cos(q) * BACK + math.sin(q) * RIGHT
        return np.array([0, top[1] - 0.005, top[2] - 0.004]) + d * 0.055 + UP * y, d

    plate(b, 'tiara', shape, place, trim, H, thick=0.003, bulge=0.004)
    p, n = place(0, 0.012)
    lathe(b, 'jade', [(0.008, 0.004), (0.007, 0.01), (0.0004, 0.013)], p, n, T.plain('jade', (0.12, 0.5, 0.36), 0.12), H, sides=12)
