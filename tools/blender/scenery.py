"""Buildings, boats, plants and things. An artist's impression, not a reconstruction."""
import math

import numpy as np

from build import Model, at, turn

RED, DARK = (0.95, 0.9, 0.9), (0.62, 0.56, 0.5)


def curve(points, n=24):
    """A smooth line through a few points."""
    p = np.asarray(points, float)
    s = np.linspace(0, len(p) - 1, n)
    out = []
    for q in s:
        i = min(int(q), len(p) - 2)
        t = q - i
        a, b, c, d = p[max(i - 1, 0)], p[i], p[i + 1], p[min(i + 2, len(p) - 1)]
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3))
    return np.array(out)


# ------------------------------------------------------------------ roofs


def roof(m, width, depth, height, z, mat, over=0.5, curl=0.35, tile=1.6, thick=0.16, hip=0.0, ridge='lacquerDark', sag=0.12):
    """Two slopes with raised corners. `hip` shortens the ridge."""
    w, d = width / 2 + over, depth / 2 + over
    nu, nv = 15, 9
    for s in (-1, 1):
        top = []
        for i in range(nv):
            t = i / (nv - 1)  # 0 at the ridge
            half = (width / 2 - hip) * (1 - t) + w * t + (over * 0.5 if hip == 0 else 0) * (1 - t)
            row = []
            for j in range(nu):
                u = j / (nu - 1) * 2 - 1
                lift = curl * abs(u) ** 4 * t**2
                row.append((u * half, s * d * t, z + height * (1 - t) - sag * math.sin(math.pi * t) * height + lift))
            top.append(row)
        P = np.array(top)
        uv = np.stack([np.stack([P[i, :, 0] / tile, np.full(nu, i / (nv - 1) * math.hypot(d, height) / tile)], 1) for i in range(nv)])
        m.grid(P, mat, flip=s < 0, uv=uv)
        m.grid(P - (0, 0, thick), mat, flip=s > 0, uv=uv, tint=(0.55, 0.5, 0.45))
        m.grid(np.stack([P[-1], P[-1] - (0, 0, thick)]), mat, flip=s < 0, tile=tile)
        if hip == 0:
            for j, f in ((0, s > 0), (-1, s < 0)):
                m.grid(np.stack([P[:, j], P[:, j] - (0, 0, thick)]), mat, flip=f, tile=tile)
    if hip:
        for s in (-1, 1):  # end slopes
            rows = []
            for i in range(nv):
                t = i / (nv - 1)
                row = []
                for j in range(9):
                    u = j / 8 * 2 - 1
                    row.append((s * ((width / 2 - hip) * (1 - t) + w * t), u * d * t, z + height * (1 - t) - sag * math.sin(math.pi * t) * height + curl * abs(u) ** 4 * t**2))
                rows.append(row)
            P = np.array(rows)
            m.grid(P, mat, flip=s > 0, tile=tile)
            m.grid(P - (0, 0, thick), mat, flip=s < 0, tile=tile, tint=(0.55, 0.5, 0.45))
            m.grid(np.stack([P[-1], P[-1] - (0, 0, thick)]), mat, flip=s > 0, tile=tile)
    if ridge:
        half = width / 2 - hip + (over * 0.5 if hip == 0 else 0)
        line = [(x, 0, z + height + 0.05 + 0.3 * curl * (abs(x) / half) ** 3) for x in np.linspace(-half, half, 11)]
        m.tube(line, 0.13, ridge, sides=6, tile=0.8)
        if hip:
            for sx in (-1, 1):
                for sy in (-1, 1):
                    pts = []
                    for t in np.linspace(0, 1, 7):
                        pts.append((sx * ((width / 2 - hip) * (1 - t) + w * t), sy * d * t, z + height * (1 - t) - sag * math.sin(math.pi * t) * height + curl * t**2 + 0.05))
                    pts.append((sx * (w + 0.22), sy * (d + 0.2), z + curl + 0.3))
                    m.tube(pts, [0.1] * 7 + [0.03], ridge, sides=6, tile=0.8)


def posts(m, xs, ys, height, radius, mat, z=0.0, base=None, tint=None):
    for x in xs:
        for y in ys:
            m.tube([(x, y, z + h) for h in np.linspace(0, height, 5)], [radius, radius, radius * 0.98, radius * 0.96, radius * 0.92], mat, sides=14, tile=1.2, tint=tint or (1, 1, 1))
            if base:
                m.lathe([(radius * 1.7, 0), (radius * 1.75, 0.08), (radius * 1.5, 0.16), (radius * 1.1, 0.22)], (x, y, z), base, sides=14)


# ------------------------------------------------------------------ buildings


def stilt_house():
    m = Model('nha-san', 1)
    posts(m, (-3, -1, 1, 3), (-2, 2), 4.0, 0.13, 'bark')
    for y in (-2, 2):
        m.tube([(-3.5, y, 1.3), (3.5, y, 1.3)], 0.11, 'bark')
        m.tube([(-3.5, y, 3.95), (3.5, y, 3.95)], 0.1, 'bark')
    for x in np.arange(-3.4, 3.45, 0.34):
        m.box((x, 0, 1.45), (0.32, 4.7, 0.07), 'planks', jitter=0.18)
    for y, x0, x1 in ((2, -3, 3), (-2, -3, -0.8), (-2, 0.9, 3)):
        m.box(((x0 + x1) / 2, y, 2.65), (x1 - x0, 0.07, 2.35), 'bamboo', tile=1.4)
    for x in (-3, 3):
        m.box((x, 0, 2.65), (0.07, 4, 2.35), 'bamboo', tile=1.4)
    roof(m, 6.6, 4.6, 2.7, 3.7, 'thatch', over=0.95, curl=0.3, thick=0.3, ridge='bark', sag=0.08)
    for k in range(5):
        m.box((0.05, -2.45 - k * 0.3, 1.28 - k * 0.27), (1.1, 0.3, 0.06), 'planks', jitter=0.15)
    for x in (-0.5, 0.6):
        m.tube([(x, -2.3, 1.4), (x, -3.85, 0)], 0.06, 'bark', sides=7)
    for x, y in ((2.2, -2.7), (2.75, -2.75), (2.5, -3.15)):
        jar(m, (x, y, 0), 0.8)
    return m


def jar(m, p, s=1.0, mat='clay'):
    m.lathe([(0.15 * s, 0), (0.27 * s, 0.2 * s), (0.3 * s, 0.36 * s), (0.22 * s, 0.55 * s), (0.15 * s, 0.62 * s), (0.18 * s, 0.68 * s), (0.15 * s, 0.68 * s), (0.12 * s, 0.5 * s)], p, mat, sides=16)


def jars():
    m = Model('chum-vai', 2)
    for x, y, s in ((0, 0, 1.2), (0.65, 0.1, 1.0), (0.3, -0.55, 0.8), (-0.5, -0.3, 0.7)):
        jar(m, (x, y, 0), s)
    return m


def hall(name='dien', rich=False):
    """Inside of a great hall: pillars, beams, dais, open front (towards -y)."""
    m = Model(name, 3)
    w, d, h = 16, 18, 6.6
    P = np.array([[(x, y, 0) for x in np.linspace(-w / 2 - 1, w / 2 + 1, 9)] for y in np.linspace(-d / 2 - 1, d / 2 + 1, 10)])
    m.grid(P, 'stoneFloor' if rich else 'darkPlanks', tile=2.4 if rich else 2.0, smooth=False)
    post = 'lacquer' if rich else 'darkPlanks'
    posts(m, (-7.6, -4.4, 4.4, 7.6), np.linspace(-8, 8, 5), h, 0.3, post, base='stone', tint=(1, 1, 1) if rich else (0.9, 0.72, 0.6))
    if rich:
        for x in (-4.4, 4.4):
            for y in np.linspace(-8, 8, 5):
                m.lathe([(0.32, 0), (0.33, 0.02), (0.33, 0.46), (0.32, 0.5)], (x, y, 1.0), 'gold', sides=18, tile=0.4)
                m.lathe([(0.32, 0), (0.33, 0.02), (0.33, 0.46), (0.32, 0.5)], (x, y, h - 1.0), 'gold', sides=18, tile=0.4)
    for y in np.linspace(-8, 8, 5):
        m.box((0, y, h + 0.15), (w + 1, 0.34, 0.5), post, tile=1.5)
        for x in (-4.4, 4.4):
            for k in range(3):
                m.box((x, y, h - 0.12 - k * 0.17), (1.7 - k * 0.42, 0.26, 0.15), 'gold' if rich and k == 1 else post, tile=1)
        m.box((0, y, h + 1.5), (7.5, 0.26, 0.36), post, tile=1.5)
        for x in (-3, 3):
            m.box((x, y, h + 0.85), (0.24, 0.24, 1.0), post)
    for x in (-7.6, -4.4, 4.4, 7.6):
        m.box((x, 0, h + 0.05), (0.3, d + 1, 0.42), post, tile=1.5)
    for s in (-1, 1):  # underside of the roof
        P = np.array([[(s * (w / 2 + 1) * (1 - t), y, h + 0.5 + 3.1 * t) for y in np.linspace(-d / 2 - 1, d / 2 + 1, 13)] for t in np.linspace(0, 1, 5)])
        m.grid(P, 'darkPlanks', tile=1.6, flip=s > 0, tint=(0.62, 0.5, 0.44))
        for y in np.arange(-9, 9.2, 0.75):
            m.tube([(s * (w / 2 + 1), y, h + 0.4), (0, y, h + 3.5)], 0.06, post, sides=5, caps=False)
    m.box((0, d / 2 + 0.2, h / 2), (w + 1, 0.16, h), 'lacquer' if rich else 'darkPlanks', tile=2.2, tint=(0.8, 0.8, 0.8))
    for s in (-1, 1):
        for y0 in np.linspace(-6, 6, 4):  # side walls with lattice windows
            m.box((s * 7.7, y0, 0.6), (0.14, 3.5, 1.2), post, tile=1.6)
            m.box((s * 7.7, y0, h - 0.9), (0.14, 3.5, 1.5), post, tile=1.6)
            for y in np.linspace(y0 - 1.55, y0 + 1.55, 9):
                m.box((s * 7.7, y, 3.1), (0.07, 0.07, 3.9), post)
            for z in (1.9, 3.1, 4.3):
                m.box((s * 7.7, y0, z), (0.07, 3.4, 0.08), post)
    for k in range(3):  # dais
        m.box((0, 6.0 + k * 0.35, 0.11 + k * 0.2), (8.2 - k * 0.7, 5.4 - k * 0.7, 0.22), 'stone' if rich else 'darkPlanks', tile=1.8, tint=(1.0, 0.95, 0.9))
    m.box((0, 8.9, 3.4), (5.2, 0.1, 4.6), 'gold' if rich else 'lacquer', tile=0.9 if rich else 2)
    for s in (-1, 1):
        m.box((s * 2.7, 8.8, 3.4), (0.24, 0.24, 5.0), 'lacquer')
        m.box((0, 8.8, 3.4 + s * 2.4), (5.6, 0.24, 0.24), 'lacquer')
    if not rich:
        with m.group(at(0, 8.8, 3.6, rx=90)):
            m.lathe([(1.15, 0), (1.18, 0.05), (1.1, 0.1), (0.0, 0.12)], (0, 0, 0), 'drumFace', sides=40, disc=True)
    P = np.array([[(x, y, 0.015) for x in (-1.4, 1.4)] for y in np.linspace(-9, 3.6, 9)])
    m.grid(P, 'clothRed', tile=1.2, tint=(0.8, 0.8, 0.8))
    return m


def throne():
    m = Model('ngai', 4)
    m.box((0, 0, 0.42), (1.5, 0.9, 0.14), 'lacquer')
    m.box((0, 0, 0.18), (1.35, 0.78, 0.34), 'gold', tile=0.35)
    m.box((0, 0, 0.52), (1.3, 0.75, 0.08), 'clothGold', tile=0.5)
    m.box((0, 0.42, 1.1), (1.45, 0.1, 1.2), 'lacquer')
    m.box((0, 0.365, 1.1), (1.15, 0.04, 0.95), 'gold', tile=0.38)
    for s in (-1, 1):
        m.tube(curve([(s * 0.7, 0.45, 1.65), (s * 0.95, 0.42, 1.8), (s * 1.02, 0.36, 1.62), (s * 0.9, 0.36, 1.55)], 12), np.linspace(0.07, 0.03, 12), 'gold', tile=0.3)
        m.tube(curve([(s * 0.7, 0.42, 1.0), (s * 0.74, 0.0, 0.98), (s * 0.76, -0.42, 0.92), (s * 0.78, -0.55, 0.78), (s * 0.74, -0.42, 0.74)], 16), np.linspace(0.055, 0.045, 16), 'gold', tile=0.3)
        m.box((s * 0.7, -0.35, 0.7), (0.09, 0.09, 0.5), 'lacquer')
    m.lathe([(0.0, 0.02), (0.16, 0.0), (0.2, -0.05), (0.0, -0.06)], (0, 0.4, 1.8), 'gold', sides=14)
    return m


def wall_segment():
    """12 m of rammed-earth and stone wall with a walkway."""
    m = Model('tuong-thanh', 5)
    h, w = 5.2, 12.0
    for y0, y1, f in ((-1.5, -1.15, True), (1.9, 1.5, False)):
        P = np.array([[(x, y0 + (y1 - y0) * t, h * t) for x in np.linspace(-w / 2, w / 2, 13)] for t in np.linspace(0, 1, 6)])
        m.grid(P, 'stoneWall', tile=2.6, flip=not f, smooth=False)
    m.box((0, 0.2, h - 0.05), (w, 2.7, 0.16), 'stone', tile=2)
    m.box((0, -1.05, h + 0.35), (w, 0.38, 0.7), 'stoneWall', tile=2.6)
    for x in np.arange(-w / 2 + 0.6, w / 2, 1.2):
        m.box((x, -1.05, h + 1.0), (0.68, 0.38, 0.62), 'stoneWall', tile=2.6, jitter=0.1)
        m.box((x, -1.05, h + 1.34), (0.76, 0.46, 0.09), 'stone')
    return m


def gate():
    """Gate with a tower, 14 m wide."""
    m = Model('cong-thanh', 6)
    h = 6.0
    for s in (-1, 1):
        m.box((s * 4.6, 0.2, h / 2), (5.0, 4.4, h), 'stoneWall', tile=2.6)
    a = np.linspace(0, math.pi, 13)
    arch = [(2.1 * math.cos(q), 2.7 + 2.0 * math.sin(q)) for q in a]
    for y, f in ((-2.0, False), (2.4, True)):  # wall above the arch
        for (x0, z0), (x1, z1) in zip(arch, arch[1:]):
            pts = [(x0, y, z0), (x0, y, h), (x1, y, h), (x1, y, z1)]
            m.face(pts if not f else pts[::-1], [(p[0] / 2.6, p[2] / 2.6) for p in (pts if not f else pts[::-1])], 'stoneWall')
    m.grid(np.array([[(x, y, z) for y in (-2.0, 0.2, 2.4)] for x, z in [(2.1, 0), *arch, (-2.1, 0)]]), 'stoneWall', tile=2.6, tint=(0.75, 0.72, 0.7))
    line = [(x * 1.05, -2.05, z + 0.02) for x, z in [(2.1, 0), *arch, (-2.1, 0)]]
    m.tube(line, 0.17, 'stone', sides=6)
    m.box((0, 0.2, h + 0.1), (14.2, 4.6, 0.22), 'stone', tile=2)
    for x in np.arange(-6.6, 6.7, 1.2):
        m.box((x, -2.0, h + 0.62), (0.7, 0.34, 0.85), 'stoneWall', tile=2.6, jitter=0.1)
    for s in (-1, 1):  # doors, standing open
        with m.group(at(s * 2.05, 1.6, 0, rz=s * 64)):
            for k in range(5):
                m.box((-s * (0.22 + k * 0.4), 0, 2.0), (0.39, 0.13, 4.0), 'planks', jitter=0.15, tint=None)
            for z in (0.7, 2.0, 3.3):
                m.box((-s * 1.02, -0.09, z), (2.0, 0.05, 0.22), 'iron')
    posts(m, (-4.6, -1.6, 1.6, 4.6), (-1.3, 1.7), 3.0, 0.17, 'lacquer', z=h + 0.2, base='stone')
    m.box((0, 0.2, h + 1.0), (9.2, 0.08, 1.0), 'lacquer', tile=1.4)
    for y in (-1.3, 1.7):
        m.box((0, y, h + 3.1), (10.4, 0.24, 0.36), 'lacquer')
        m.box((0, y, h + 0.85), (9.4, 0.08, 0.1), 'lacquer')
        for x in np.arange(-4.4, 4.5, 0.55):
            m.box((x, y, h + 0.55), (0.07, 0.07, 0.6), 'lacquer')
    roof(m, 10.2, 4.2, 2.3, h + 3.1, 'roofTile', over=1.2, curl=0.75, hip=2.0, ridge='roofRidge')
    m.box((0, -1.62, h + 2.45), (2.6, 0.1, 0.8), 'lacquer')
    m.box((0, -1.69, h + 2.45), (2.3, 0.04, 0.55), 'gold', tile=0.4)
    return m


def pavilion():
    """A hall seen from outside, for palaces in the distance."""
    m = Model('dien-ngoai', 7)
    for k in range(3):
        m.box((0, 0, 0.2 + k * 0.4), (20 - k * 1.2, 13 - k * 1.2, 0.4), 'stone', tile=2)
    for k in range(6):
        m.box((0, -6.9 - k * 0.32 + 0.4, 1.1 - k * 0.2), (5, 0.36, 0.2), 'stone', tile=2)
    posts(m, np.linspace(-7.5, 7.5, 6), (-4.2, 4.2), 4.6, 0.26, 'lacquer', z=1.2, base='stone')
    m.box((0, 0.4, 3.4), (14.4, 7.0, 4.4), 'darkPlanks', tile=2.2, tint=(1.0, 0.7, 0.6))
    for x in np.linspace(-6, 6, 5):
        m.box((x, -3.16, 3.0), (2.0, 0.08, 3.4), 'lacquer', tile=1.2)
        for q in np.linspace(-0.75, 0.75, 5):
            m.box((x + q, -3.22, 3.6), (0.06, 0.06, 2.0), 'gold')
    m.box((0, 0, 5.85), (16.6, 9.4, 0.34), 'lacquer', tile=1.5)
    roof(m, 16.5, 9.4, 1.9, 5.9, 'roofTile', over=1.7, curl=0.9, hip=1.7, ridge='roofRidge')
    m.box((0, 0, 8.0), (11.5, 4.8, 1.3), 'lacquer', tile=1.5)
    roof(m, 12, 5.4, 2.6, 8.5, 'roofTile', over=1.4, curl=1.0, hip=2.2, ridge='roofRidge')
    return m


def tent():
    m = Model('leu', 8)
    n = 12
    a = np.linspace(0, 2 * math.pi, n * 3 + 1)
    rows = []
    for t in np.linspace(0, 1, 8):
        r = 2.7 * t**0.85 + 0.1
        z = 3.6 - 2.1 * t - 0.25 * math.sin(math.pi * t)
        rows.append([(r * math.cos(q) * (1 + 0.03 * math.cos(n * q) * t), r * math.sin(q) * (1 + 0.03 * math.cos(n * q) * t), z - 0.07 * t * math.cos(n * q)) for q in a])
    m.grid(rows, 'canvas', tile=1.8, flip=True)
    door = [q for q in a if not (4.37 < q < 5.06)]
    for part in ([q for q in a if q <= 4.4], [q for q in a if q >= 5.03]):
        P = [[(2.72 * math.cos(q), 2.72 * math.sin(q), z) for q in part] for z in (1.6, 0.8, 0)]
        m.grid(P, 'canvas', tile=1.8, flip=True, tint=(0.88, 0.84, 0.8))
    m.lathe([(2.86, 0), (2.88, 0.26), (2.84, 0.27)], (0, 0, 1.42), 'clothRed', sides=36, tile=0.7)
    m.tube([(0, 0, 0), (0, 0, 4.1)], 0.07, 'bark')
    for q in np.linspace(0, 2 * math.pi, n, endpoint=False):
        m.tube([(2.75 * math.cos(q), 2.75 * math.sin(q), 1.6), (4.0 * math.cos(q), 4.0 * math.sin(q), 0)], 0.015, 'rope', sides=4)
        m.tube([(4.0 * math.cos(q), 4.0 * math.sin(q), -0.05), (4.05 * math.cos(q), 4.05 * math.sin(q), 0.28)], 0.03, 'bark', sides=5)
    return m


def palisade():
    m = Model('hang-rao', 9)
    for k, x in enumerate(np.arange(-4, 4.05, 0.3)):
        h = 2.5 + m.r.uniform(-0.18, 0.18)
        lean = m.r.uniform(-0.05, 0.05)
        m.tube([(x, 0, 0), (x + lean, 0, h * 0.85), (x + lean, 0, h)], [0.13, 0.12, 0.01], 'bark', sides=7, tint=tuple(np.full(3, m.r.uniform(0.75, 1.1))))
    for z in (0.7, 1.7):
        m.tube([(-4.2, 0.15, z), (4.2, 0.15, z)], 0.07, 'bark', sides=6)
    return m


# ------------------------------------------------------------------ boats


def hull(m, length, beam, depth, sheer, mat='planks', bow=0.75, stern=0.5, rows=9, cols=33, tint=(1, 1, 1), thick=0.08, square=0.0):
    """Returns the deck line: (y, half width, height). The bow points towards -y."""
    ys = np.linspace(-1, 1, cols)

    def half(u):
        pinch = 1 - abs(u) ** (2.4 if u < 0 else 3.2) * (1 - (0.06 if u < 0 else square))
        return beam / 2 * max(pinch, 0.03)

    def top(u):
        return depth + sheer * (abs(u) ** 2.2) * (bow if u < 0 else stern) * 2

    outer = []
    for t in np.linspace(0, 1, rows):  # keel to gunwale
        row = []
        for u in ys:
            k = math.sin(t * math.pi / 2) ** 0.62
            low = sheer * (abs(u) ** 3) * (0.9 if u < 0 else 0.7)
            row.append((half(u) * k, u * length / 2 * (0.93 + 0.07 * t), low + (top(u) - low) * t**1.25))
        outer.append(row)
    P = np.array(outer)
    uv = np.stack([np.stack([np.full(cols, i / (rows - 1) * (depth + beam / 2) / 1.0), P[i, :, 1] / 1.0], 1) for i in range(rows)])
    for s in (-1, 1):
        Q = P * (s, 1, 1)
        m.grid(Q, mat, flip=s < 0, uv=uv, tint=tint)
        I = Q.copy()
        I[..., 0] -= s * np.minimum(thick, np.abs(I[..., 0]))
        I[0, :, 2] += 0.05
        m.grid(I, mat, flip=s > 0, uv=uv, tint=tuple(np.array(tint) * 0.75))
        rail = [(q[0] - s * thick / 2, q[1], q[2] + 0.02) for q in Q[-1]]
        m.tube(rail, max(0.045, thick * 0.75), mat, sides=6, tint=tuple(np.array(tint) * 0.85))
    for c in (0, -1):  # planks that close the bow and the stern
        cap = np.stack([P[:, c], P[:, c] * (-1, 1, 1)], 1)
        for f in (False, True):
            m.grid(cap, mat, flip=f, tint=tuple(np.array(tint) * 0.9))
        m.tube([tuple((P[i, c] * (0, 1, 1))) for i in range(rows)], max(0.05, thick * 0.9), mat, sides=6, tint=tuple(np.array(tint) * 0.8))
    return [(u * length / 2, half(u), top(u)) for u in ys]


def light_boat():
    """Fast rowing boat, about 9 m."""
    m = Model('thuyen-nhe', 10)
    hull(m, 9, 1.7, 0.72, 0.42, tint=(0.95, 0.85, 0.75))
    for y in np.arange(-3.2, 3.3, 0.24):
        w = 1.7 * (1 - abs(y / 4.5) ** 2.6) * 0.86
        m.box((0, y, 0.24), (max(w, 0.3), 0.22, 0.05), 'planks', jitter=0.16)
    for y in (-2.6, -1.0, 0.6, 2.2):
        m.box((0, y, 0.6), (1.6 * (1 - abs(y / 4.5) ** 2.6), 0.26, 0.05), 'planks', jitter=0.1)
    for s in (-1, 1):
        for y in (-1.8, -0.2, 1.4):
            m.tube([(s * 0.55, y + 0.1, 1.05), (s * 0.95, y - 0.05, 0.8), (s * 2.1, y - 0.5, -0.12)], 0.028, 'bark', sides=6)
            with m.group(at(s * 2.3, y - 0.59, -0.24, rz=s * -20, ry=s * 38)):
                m.box((0, 0, 0), (0.6, 0.18, 0.025), 'planks')
    m.lathe([(0.0, 0.14), (0.16, 0.06), (0.17, 0.0), (0.0, -0.1)], (0, -4.3, 1.3), 'lacquer', sides=10)
    m.tube([(0, 3.7, 0.9), (0, 3.7, 2.7)], 0.03, 'bark', sides=6)
    flag(m, (0, 3.7, 2.65), 0.9, 0.55, 'clothRed')
    return m


def flag(m, p, w, h, mat, wave=0.12, side=1):
    rows = []
    for t in np.linspace(0, 1, 6):
        rows.append([(p[0] + wave * math.sin(u * 6 + t) * u, p[1] + side * u * w * (1 - 0.35 * t * u), p[2] - t * h - 0.12 * h * u) for u in np.linspace(0, 1, 11)])
    m.grid(rows, mat, tile=0.8)


def war_junk(name='thuyen-chien', wreck=False):
    """Large warship with a castle at the stern and two mat sails."""
    m = Model(name, 11)
    char = (0.36, 0.31, 0.28) if wreck else (0.78, 0.62, 0.52)
    L, B, D = 26, 6.4, 2.7
    line = hull(m, L, B, D, 1.5, tint=char, thick=0.16, square=0.55, cols=41, rows=11)
    if not wreck:
        for s in (-1, 1):  # painted strake
            for off, mat in ((-0.35, 'lacquer'), (-0.62, 'gold')):
                m.tube([(s * (hw + 0.03), y, z + off) for y, hw, z in line[2:-1]], 0.085 if mat == 'lacquer' else 0.045, mat, sides=6)
    for y in np.arange(-11, 11.2, 0.42):
        u = y / (L / 2)
        w = B * max(0.05, 1 - abs(u) ** (2.4 if u < 0 else 3.2) * (0.94 if u < 0 else 0.45)) - 0.3
        if wreck and m.r.random() < 0.3:
            continue
        m.box((0, y, D - 0.25 + 0.9 * max(0, abs(u) - 0.35) ** 1.6), (max(w, 0.4), 0.4, 0.09), 'planks', tint=tuple(np.array(char) * m.r.uniform(0.95, 1.3)))
    for s in (-1, 1):  # shields on the rail
        for y, hw, z in line[8:-7:2]:
            if wreck and m.r.random() < 0.6:
                continue
            with m.group(at(s * (hw + 0.06), y, z + 0.32, ry=s * 90)):
                m.lathe([(0.0, 0.1), (0.12, 0.09), (0.14, 0.05), (0.42, 0.03), (0.45, 0.0)], (0, 0, 0), 'lacquer', sides=14)
                m.lathe([(0.0, 0.14), (0.1, 0.11), (0.13, 0.06)], (0, 0, 0), 'gold', sides=10, tile=0.2)
    base = 3.5
    if not wreck:  # stern castle
        m.box((0, 8.0, base + 0.75), (4.6, 5.4, 2.3), 'darkPlanks', tile=1.8, tint=(1.0, 0.72, 0.62))
        for s in (-1, 1):
            for y in (6.2, 7.6, 9.0, 10.2):
                m.box((s * 2.33, y, base + 1.0), (0.06, 0.7, 0.8), 'gold', tile=0.4)
        m.box((0, 8.0, base + 1.98), (5.2, 6.0, 0.16), 'planks', tint=char)
        posts(m, (-2.1, 2.1), (5.7, 8.0, 10.3), 2.1, 0.1, 'lacquer', z=base + 2.0)
        roof(m, 4.6, 5.0, 1.3, base + 4.1, 'roofTile', over=0.7, curl=0.5, hip=1.0, ridge='roofRidge', thick=0.1)
        for s in (-1, 1):
            m.tube([(s * 2.5, y, base + 2.7) for y in np.linspace(5.1, 10.9, 5)], 0.05, 'lacquer', sides=6)
    for y, h, w in ((-5.2, 9.6, 5.6), (1.8, 12.6, 7.4)):
        lean = 0.06 if not wreck else 0.22
        if wreck and y > 0:
            m.tube([(0, y, 1.2), (0.25, y + 0.3, 6.2), (0.5, y + 0.4, 6.8)], [0.24, 0.2, 0.05], 'bark', tint=char)
            continue
        top = np.array([lean * h * 0.2, y + lean * h, D + h])
        m.tube([(0, y, 1.0), (0, y + lean * h * 0.4, D + h * 0.4), top], [0.24, 0.2, 0.11], 'bark', sides=10, tint=char if wreck else (1, 1, 1))
        n = 7
        rows = []
        for i in range(n * 2 + 1):
            t = i / (n * 2)
            z = D + 1.5 + (h - 1.9) * t
            half = w / 2 * (1 - 0.35 * t**1.6)
            belly = 0.55 * math.sin(math.pi * min(1, t * 1.05)) + 0.1 * (i % 2)
            row = []
            for j, u in enumerate(np.linspace(-1, 1, 11)):
                x = half * (u * 0.92 + 0.12)
                row.append((x, y + lean * z - 0.22 - belly * (1 - u * u * 0.8), z + 0.55 * u * t))
            rows.append(row)
        P = np.array(rows)
        if wreck:
            P = P[:7]
        m.grid(P, 'sail', tile=1.5, tint=(0.4, 0.32, 0.27) if wreck else (1, 1, 1))
        for i in range(0, len(P), 2):
            m.tube(P[i][::2] - (0, 0.05, 0), 0.05, 'bamboo', sides=5, tint=(0.4, 0.3, 0.25) if wreck else (0.9, 0.7, 0.5))
        if not wreck:
            flag(m, tuple(top + (0, 0, 0.0)), 1.9, 0.7, 'clothBlue', wave=0.2)
            for s in (-1, 1):
                m.tube([top - (0, 0, 0.4), (s * 2.7, y + 3.2, D + 0.7)], 0.022, 'rope', sides=4)
    eye = line[3]
    for s in (-1, 1):  # painted eyes at the bow
        with m.group(at(s * (eye[1] + 0.02), eye[0] + 0.3, eye[2] - 0.55, ry=s * 90)):
            m.lathe([(0.0, 0.14), (0.2, 0.12), (0.34, 0.04), (0.36, -0.05)], (0, 0, 0), 'paintWhite', sides=16)
            m.lathe([(0.0, 0.2), (0.12, 0.17), (0.17, 0.1)], (0, 0, 0), 'paintBlack', sides=12)
    return m


def raft():
    m = Model('be-coc', 12)
    for k in range(9):
        x = (k - 4) * 0.3
        L = 6 + m.r.uniform(-0.4, 0.4)
        m.tube([(x, -L / 2, 0.02), (x, L / 2, 0.02)], 0.15, 'bark', sides=8, tint=tuple(np.full(3, m.r.uniform(0.8, 1.15))))
    for k in range(5):
        stake(m, at((k - 2) * 0.34, 0.1 + m.r.uniform(-0.2, 0.2), 0.36, rx=90, rz=m.r.uniform(-3, 3)), 4.4)
    for y in (-2.2, 2.0):
        m.tube([(-1.4, y, 0.2), (1.4, y, 0.2)], 0.05, 'bark', sides=6)
    return m


# ------------------------------------------------------------------ stakes


def stake(m, where, length=4.4, radius=0.15):
    """A log whose head is sharpened and covered with iron."""
    with m.group(where):
        k = m.r.uniform(0.75, 1.05)
        z = np.linspace(-length / 2, length / 2 - 0.75, 6)
        m.tube([(m.r.uniform(-0.02, 0.02), m.r.uniform(-0.02, 0.02), q) for q in z], np.linspace(radius * 1.12, radius, 6), 'bark', sides=9, tint=(k, k * 0.92, k * 0.85))
        a, b = length / 2 - 0.78, length / 2
        m.lathe([(radius * 1.08, a), (radius * 1.1, a + 0.05), (radius * 0.85, a + 0.3), (radius * 0.4, a + 0.62), (0.0, b)], (0, 0, 0), 'iron', sides=9, tile=0.5)
        for h in (0.02, 0.2):
            m.lathe([(radius * 1.13, a + h), (radius * 1.2, a + h + 0.02), (radius * 1.2, a + h + 0.05), (radius * 1.1, a + h + 0.07)], (0, 0, 0), 'iron', sides=9)


def stake_one():
    m = Model('coc', 13)
    stake(m, at(0, 0, 1.0), 5.0)
    return m


def stake_field():
    """A patch of 12 x 8 m; every stake leans a little, towards the sea (-y)."""
    m = Model('bai-coc', 14)
    for i in range(5):
        for j in range(4):
            x, y = (i - 2) * 2.4 + m.r.uniform(-0.6, 0.6) + (j % 2) * 1.2, (j - 1.5) * 2.1 + m.r.uniform(-0.5, 0.5)
            stake(m, at(x, y, 0.4 + m.r.uniform(-0.3, 0.3), rx=m.r.uniform(6, 16), ry=m.r.uniform(-6, 6)), 5.0, m.r.uniform(0.13, 0.18))
    return m


def stake_pile():
    m = Model('dong-coc', 15)
    for k, (x, z) in enumerate([(-0.68, 0.17), (-0.34, 0.17), (0, 0.17), (0.34, 0.17), (0.68, 0.17), (-0.5, 0.46), (-0.16, 0.46), (0.18, 0.46), (0.52, 0.46), (-0.3, 0.75), (0.05, 0.75), (0.36, 0.75)]):
        stake(m, at(x, m.r.uniform(-0.2, 0.2), z, rx=90, rz=m.r.uniform(-2, 2)), 4.6)
    return m


def tripod():
    """Frame with a heavy log for driving stakes."""
    m = Model('gia-dong-coc', 16)
    for q in (90, 210, 330):
        a = math.radians(q)
        m.tube([(1.7 * math.cos(a), 1.7 * math.sin(a), 0), (0.08 * math.cos(a), 0.08 * math.sin(a), 5.4)], 0.09, 'bark', sides=8)
    m.lathe([(0.2, 0), (0.22, 0.12), (0.12, 0.2), (0.2, 0.3), (0.2, 0.36)], (0, 0, 5.0), 'rope', sides=12, tile=0.2)
    m.tube([(0, 0, 3.4), (0, 0, 5.1)], 0.025, 'rope', sides=5)
    m.tube([(0, 0, 2.5), (0, 0, 3.4)], 0.26, 'bark', sides=12)
    m.lathe([(0.27, 0), (0.29, 0.02), (0.29, 0.1), (0.27, 0.12)], (0, 0, 2.55), 'iron', sides=12)
    for q in (30, 150, 270):
        a = math.radians(q)
        m.tube([(0.1 * math.cos(a), 0.1 * math.sin(a), 5.1), (2.3 * math.cos(a), 2.3 * math.sin(a), 1.2)], 0.018, 'rope', sides=4)
    stake(m, at(0, 0, 0.2), 4.4)
    return m


# ------------------------------------------------------------------ things


def bronze_drum():
    m = Model('trong-dong', 17)
    m.lathe([(0.62, 0), (0.66, 0.03), (0.5, 0.22), (0.48, 0.42), (0.6, 0.55), (0.68, 0.72), (0.66, 0.84), (0.7, 0.88)], (0, 0, 0.12), 'bronze', sides=36, tile=0.5)
    m.lathe([(0.7, 1.0), (0.0, 1.005)], (0, 0, 0), 'drumFace', sides=36, disc=True)
    for q in (45, 135, 225, 315):
        a = math.radians(q)
        m.lathe([(0.0, 0.08), (0.05, 0.05), (0.07, 0)], (0.56 * math.cos(a), 0.56 * math.sin(a), 1.0), 'bronze', sides=8)
    for q in (0, 90, 180, 270):
        m.box((0.5, 0, 0.06), (0.4, 0.16, 0.12), 'darkPlanks', m=turn(z=q))
    return m


def war_drum():
    m = Model('trong-tran', 18)
    with m.group(at(0, 0, 1.35, rx=90)):
        m.lathe([(0.62, -0.55), (0.75, -0.25), (0.78, 0), (0.75, 0.25), (0.62, 0.55)], (0, 0, 0), 'lacquer', sides=28, tile=1)
        for s in (-1, 1):
            m.lathe([(0.63, s * 0.52), (0.66, s * 0.56), (0.0, s * 0.57)][:: s], (0, 0, 0), 'canvas', sides=28, tint=(1.1, 0.98, 0.8))
            m.lathe([(0.65, s * 0.44), (0.7, s * 0.47), (0.67, s * 0.5)], (0, 0, 0), 'gold', sides=28, tile=0.3)
    for s in (-1, 1):
        m.tube([(s * 0.95, 0.35, 0), (s * 0.7, 0, 1.4), (s * 0.7, 0, 2.3)], 0.06, 'darkPlanks', sides=8)
        m.tube([(s * 0.95, -0.35, 0), (s * 0.7, 0, 1.3)], 0.06, 'darkPlanks', sides=8)
    m.tube([(-0.95, 0, 2.2), (0.95, 0, 2.2)], 0.06, 'lacquer', sides=8)
    return m


def banner(name, cloth, emblem='gold'):
    m = Model(name, 19)
    m.tube([(0, 0, 0), (0, 0, 5.2)], [0.05, 0.035], 'bark', sides=8)
    m.lathe([(0.0, 0.42), (0.03, 0.22), (0.07, 0.12), (0.02, 0.0)], (0, 0, 5.2), 'gold', sides=8, tile=0.2)
    m.tube([(-0.02, 0, 4.95), (1.15, 0, 4.95)], 0.025, 'bark', sides=6)
    rows = []
    for t in np.linspace(0, 1, 16):
        rows.append([(0.06 + u * 1.05 + 0.03 * math.sin(t * 7), 0.13 * t * math.sin(t * 6 + u * 2.2), 4.92 - 3.3 * t - (0.35 * (1 - abs(2 * u - 1)) if t == 1 else 0)) for u in np.linspace(0, 1, 7)])
    m.grid(rows, cloth, tile=0.9)
    for s in (-1, 1):
        with m.group(at(0.585, s * 0.03 + 0.045, 4.1, rx=90 * s)):
            m.lathe([(0.34, 0), (0.33, 0.012), (0.0, 0.016)], (0, 0, 0), 'drumFace' if emblem == 'drum' else 'gold', sides=24, disc=True, tile=0.3)
    return m


def torch():
    m = Model('duoc', 20)
    m.tube([(0, 0, 0), (0, 0, 1.75)], 0.045, 'bark', sides=7)
    m.lathe([(0.05, 0), (0.12, 0.1), (0.15, 0.28), (0.11, 0.3), (0.0, 0.26)], (0, 0, 1.7), 'iron', sides=10)
    return m


def brazier():
    m = Model('lo-lua', 21)
    for q in (90, 210, 330):
        a = math.radians(q)
        m.tube([(0.42 * math.cos(a), 0.42 * math.sin(a), 0), (0.2 * math.cos(a), 0.2 * math.sin(a), 0.55), (0.42 * math.cos(a), 0.42 * math.sin(a), 0.95)], 0.03, 'iron', sides=6)
    m.lathe([(0.12, 0.55), (0.36, 0.66), (0.45, 0.88), (0.41, 0.88), (0.3, 0.72), (0.0, 0.7)], (0, 0, 0), 'bronze', sides=20, tile=0.4)
    for k in range(6):
        q = k * 1.1
        m.tube([(0.24 * math.cos(q), 0.24 * math.sin(q), 0.74), (-0.16 * math.cos(q), -0.16 * math.sin(q), 0.98)], 0.045, 'bark', sides=6, tint=(0.35, 0.28, 0.25))
    return m


def lantern():
    m = Model('den-long', 22)
    m.tube([(0, 0, 0.42), (0, 0, 1.6)], 0.008, 'rope', sides=4)
    m.lathe([(0.1, -0.22), (0.2, -0.12), (0.24, 0.05), (0.2, 0.22), (0.1, 0.32)], (0, 0, 0), 'lanternPaper', sides=16)
    for h in (-0.24, 0.32):
        m.lathe([(0.1, h), (0.12, h + 0.02), (0.1, h + 0.05)], (0, 0, 0), 'lacquer', sides=12)
    m.tube([(0, 0, -0.24), (0, 0, -0.55)], [0.02, 0.035], 'clothRed', sides=6)
    return m


def map_table():
    m = Model('ban-do', 23)
    m.box((0, 0, 0.82), (2.6, 1.5, 0.1), 'darkPlanks', tint=(1.0, 0.8, 0.68))
    for sx in (-1, 1):
        for sy in (-1, 1):
            m.box((sx * 1.15, sy * 0.6, 0.4), (0.13, 0.13, 0.8), 'darkPlanks', tint=(0.9, 0.7, 0.6))
    m.box((0, 0, 0.7), (2.3, 1.2, 0.1), 'darkPlanks')
    P = np.array([[(x, y, 0.885 + 0.012 * math.sin(x * 5) + (0.05 if abs(x) > 0.95 else 0)) for x in np.linspace(-1.02, 1.02, 13)] for y in (-0.56, 0, 0.56)])
    m.grid(P, 'canvas', tile=1.4, tint=(1.1, 0.95, 0.72))
    river = curve([(-0.9, 0.35), (-0.5, 0.12), (-0.1, 0.2), (0.3, -0.08), (0.95, -0.3)], 16)
    m.grid(np.array([[(x, y - 0.05 - 0.05 * i / 16, 0.903), (x, y + 0.05 + 0.05 * i / 16, 0.903)] for i, (x, y) in enumerate(river)]), 'clothBlue', flip=True, tile=0.4)
    for k in range(9):
        i = 9 + k % 3
        x, y = river[i]
        m.tube([(x + (k // 3 - 1) * 0.05, y + (k // 3 - 1) * 0.07, 0.9), (x + (k // 3 - 1) * 0.05, y + (k // 3 - 1) * 0.07, 0.98)], [0.008, 0.002], 'iron', sides=5)
    for x, y, mat in ((-0.55, -0.25, 'lacquer'), (-0.35, -0.33, 'lacquer'), (0.72, -0.05, 'clothBlue'), (0.82, 0.08, 'clothBlue'), (0.62, 0.1, 'clothBlue')):
        m.lathe([(0.045, 0), (0.045, 0.05), (0.02, 0.06), (0.0, 0.1)], (x, y, 0.9), mat, sides=8)
    m.lathe([(0.04, 0), (0.06, 0.05), (0.05, 0.12), (0.0, 0.12)], (-0.85, -0.45, 0.9), 'bronze', sides=10)
    return m


def altar():
    m = Model('ban-tho', 24)
    m.box((0, 0, 1.0), (2.8, 1.0, 0.12), 'lacquer')
    m.box((0, 0, 0.5), (2.5, 0.85, 0.9), 'lacquer', tint=(0.8, 0.8, 0.8))
    m.box((0, -0.45, 0.62), (2.3, 0.05, 0.45), 'gold', tile=0.4)
    m.box((0, 0.3, 1.18), (1.8, 0.35, 0.24), 'lacquer')
    m.box((0, 0.3, 1.72), (0.42, 0.08, 0.85), 'darkPlanks', tint=(0.8, 0.55, 0.45))
    m.box((0, 0.25, 1.74), (0.26, 0.03, 0.62), 'gold', tile=0.3)
    m.lathe([(0.1, 0), (0.18, 0.06), (0.2, 0.2), (0.17, 0.22), (0.0, 0.19)], (0, -0.12, 1.06), 'bronze', sides=16)
    for x in (-0.05, 0.0, 0.05):
        m.tube([(x, -0.12, 1.24), (x * 1.5, -0.12, 1.62)], 0.006, 'lacquer', sides=4)
    for s in (-1, 1):
        m.lathe([(0.09, 0), (0.05, 0.05), (0.03, 0.25), (0.07, 0.32), (0.03, 0.34)], (s * 0.75, -0.1, 1.06), 'bronze', sides=12)
        m.tube([(s * 0.75, -0.1, 1.38), (s * 0.75, -0.1, 1.62)], 0.026, 'paintWhite', sides=8)
        jar(m, (s * 1.12, 0.2, 1.06), 0.42, 'bronze')
    for s in (-1, 1):  # white mourning cloth
        P = np.array([[(s * (1.0 + 0.45 * u) + 0.03 * math.sin(t * 9 + u * 5), 0.55 + 0.06 * math.sin(u * 9 + t * 2), 3.6 - 3.5 * t) for u in np.linspace(0, 1, 9)] for t in np.linspace(0, 1, 9)])
        m.grid(P, 'canvas', tile=1.2, tint=(1.35, 1.32, 1.28))
    return m


def weapon_rack():
    m = Model('gia-vu-khi', 25)
    for s in (-1, 1):
        m.box((s * 1.1, 0, 0.75), (0.1, 0.1, 1.5), 'darkPlanks')
        m.box((s * 1.1, 0, 0.05), (0.12, 0.8, 0.1), 'darkPlanks')
    for z in (0.55, 1.35):
        m.box((0, 0, z), (2.4, 0.09, 0.09), 'darkPlanks')
    for k, x in enumerate(np.linspace(-0.9, 0.9, 7)):
        m.tube([(x, -0.35, 0.02), (x, 0.12, 2.3)], 0.02, 'bark', sides=6)
        m.tube([(x, 0.12, 2.3), (x, 0.135, 2.38), (x, 0.17, 2.6)], [0.018, 0.045, 0.002], 'iron', sides=6, flat=0.3)
        if k % 2:
            m.tube([(x, 0.115, 2.27), (x, 0.09, 2.1)], [0.025, 0.05], 'clothRed', sides=6)
    for x in (-0.6, 0.6):
        with m.group(at(x, -0.32, 0.55, rx=74)):
            m.lathe([(0.45, 0), (0.44, 0.03), (0.16, 0.07), (0.13, 0.12), (0.0, 0.14)], (0, 0, 0), 'lacquer', sides=20)
    return m


def crates():
    m = Model('thung-hang', 26)
    for x, y, z, s, q in ((0, 0, 0.4, 0.8, 5), (0.95, 0.15, 0.35, 0.7, -12), (0.35, 0.05, 1.08, 0.56, 24), (-0.75, 0.5, 0.3, 0.6, 40)):
        with m.group(at(x, y, z, rz=q)):
            m.box((0, 0, 0), (s, s, s), 'planks', jitter=0.1)
            for a in (-1, 1):
                for b in (-1, 1):
                    m.box((a * s / 2, b * s / 2, 0), (0.07, 0.07, s + 0.02), 'darkPlanks')
                    m.box((0, a * s / 2, b * s / 2), (s, 0.07, 0.07), 'darkPlanks')
    for x, y in ((1.7, -0.3), (1.95, 0.4)):
        m.lathe([(0.0, 0), (0.32, 0.03), (0.4, 0.22), (0.3, 0.46), (0.1, 0.55), (0.12, 0.62), (0.0, 0.6)], (x, y, 0), 'canvas', sides=14, tint=(0.95, 0.82, 0.62))
    return m


def cart():
    m = Model('xe-bo', 27)
    m.box((0, 0, 0.85), (1.5, 2.6, 0.1), 'planks')
    for s in (-1, 1):
        m.box((s * 0.72, 0, 1.1), (0.06, 2.6, 0.42), 'bamboo', tile=0.8)
        m.tube([(s * 0.55, -1.2, 0.8), (s * 0.45, -3.4, 0.7)], 0.05, 'bark', sides=7)
        with m.group(at(s * 0.95, 0.25, 0.72, ry=90)):
            m.lathe([(0.62, -0.05), (0.72, -0.05), (0.72, 0.05), (0.62, 0.05), (0.62, -0.05)], (0, 0, 0), 'darkPlanks', sides=24, smooth=False)
            m.lathe([(0.0, -0.12), (0.12, -0.1), (0.12, 0.1), (0.0, 0.12)], (0, 0, 0), 'darkPlanks', sides=10)
            for q in range(8):
                m.box((0.37, 0, 0), (0.54, 0.05, 0.05), 'darkPlanks', m=turn(z=q * 45))
    for x, y, z, s in ((-0.3, 0.5, 1.2, 0.8), (0.3, -0.2, 1.2, 0.9), (0, 0.2, 1.62, 0.7), (-0.25, -0.75, 1.15, 0.65)):
        m.lathe([(0.0, -0.3 * s), (0.4 * s, -0.25 * s), (0.48 * s, 0), (0.36 * s, 0.24 * s), (0.0, 0.32 * s)], (x, y, z), 'canvas', sides=12, tint=tuple(np.array((0.85, 0.7, 0.5)) * m.r.uniform(0.7, 1.2)))
    return m


def dock():
    m = Model('cau-ben', 28)
    for y in np.arange(-6, 6.05, 0.28):
        m.box((m.r.uniform(-0.05, 0.05), y, 0.72), (2.6, 0.26, 0.07), 'planks', jitter=0.2)
    for x in (-1.15, 1.15):
        m.tube([(x, -6, 0.62), (x, 6, 0.62)], 0.09, 'bark', sides=7)
        for y in np.linspace(-5.6, 5.6, 5):
            m.tube([(x, y, -3), (x, y, 1.25 if y in (-5.6, 5.6) else 0.68)], 0.12, 'bark', sides=8)
    return m


def tags():
    """Two small wooden tags on a branch."""
    m = Model('the-go', 29)
    m.tube(curve([(-0.7, 0, 0.1), (-0.2, 0, 0.16), (0.3, 0, 0.1), (0.8, 0, 0.18)], 12), np.linspace(0.05, 0.02, 12), 'bark', sides=8)
    for x, q, z in ((-0.09, -7, -0.22), (0.12, 9, -0.27)):
        m.tube([(x, 0, 0.14), (x, 0, z + 0.14)], 0.004, 'clothRed', sides=4)
        with m.group(at(x, 0, z, rz=q * 2, ry=q * 0.4)):
            m.box((0, 0, 0), (0.12, 0.018, 0.26), 'planks', tile=0.4, tint=(1.15, 0.92, 0.7))
            for k in range(3):
                m.box((0, -0.0105, 0.06 - k * 0.06), (0.06, 0.002, 0.012), 'paintBlack')
                m.box((0.012 * (k - 1), -0.0105, 0.035 - k * 0.06), (0.01, 0.002, 0.035), 'paintBlack')
    return m


# ------------------------------------------------------------------ nature


def tree(name, seed, height=8.0, spread=3.4, cards=420, tint=(1, 1, 1)):
    m = Model(name, seed)
    r = m.r
    ends = []

    def branch(p, d, length, radius, level):
        pts = [np.array(p)]
        d = np.array(d, float)
        for _ in range(5):
            d = d + r.normal(0, 0.09 + 0.05 * level, 3) + (0, 0, 0.05)
            d /= np.linalg.norm(d)
            pts.append(pts[-1] + d * length / 5)
        m.tube(pts, np.linspace(radius, radius * 0.45, 6), 'bark', sides=max(5, 11 - level * 3), tile=0.9, caps=False)
        if level >= 2:
            ends.extend(pts[2:])
            return
        for k in range(5 if level == 0 else 4):
            i = r.integers(2, 6) if level else 1 + k
            q = k * 2.4 + level * 1.1 + r.uniform(-0.4, 0.4)  # spread evenly around the trunk
            out = np.array([math.cos(q), math.sin(q), r.uniform(0.15, 0.75)])
            branch(pts[min(i, 5)], d * 0.35 + out, length * r.uniform(0.5, 0.72), radius * 0.5, level + 1)

    m.tube([(0, 0, -0.3), (0, 0, 0.0), (0.02, 0, 0.6)], [height * 0.055, height * 0.045, height * 0.032], 'bark', sides=11, caps=False)
    branch((0, 0, 0.4), (0.05, 0.02, 1), height * 0.55, height * 0.032, 0)
    ends = np.array(ends)
    center = ends.mean(0)
    for _ in range(cards):
        p = ends[r.integers(len(ends))] + r.normal(0, spread * 0.13, 3)
        d = p - center + r.normal(0, 0.6, 3) + (0, 0, 0.5)
        k = 0.62 + 0.5 * np.clip((p[2] - center[2]) / spread + 0.45, 0, 1) + r.uniform(-0.08, 0.08)
        s = r.uniform(0.75, 1.25)
        m.leaf(p, (s, s), d, 'leaf', tuple(np.array(tint) * k), up=r.normal(0, 1, 3))
    return m


def palm(name='cau', seed=31, height=8.0, fronds=13, long=2.6):
    m = Model(name, seed)
    trunk = curve([(0, 0, -0.2), (0.12, 0.02, height * 0.35), (0.3, 0.1, height * 0.7), (0.34, 0.1, height)], 12)
    m.tube(trunk, np.linspace(0.15, 0.09, 12), 'bark', sides=9, tile=0.5, tint=(1.15, 1.1, 1.0))
    top = trunk[-1]
    m.tube([top, top + (0, 0, 0.7)], [0.11, 0.05], 'leafSolid', sides=8)
    for k in range(fronds):
        a = k * 2.4 + m.r.uniform(-0.2, 0.2)
        rise = m.r.uniform(0.1, 1.0)
        out = np.array([math.cos(a), math.sin(a), 0])
        t = np.linspace(0, 1, 7)
        spine = np.array([top + (0, 0, 0.55) + out * long * q * (0.92 - 0.1 * rise) + np.array([0, 0, 1]) * (rise * 1.5 * q - 2.3 * q * q) for q in t])
        side = np.array([-out[1], out[0], 0])
        rows = np.stack([spine + side * w[:, None] - np.array([0, 0, 1]) * (np.abs(w) * 0.5)[:, None] for w in (-0.42 * np.sin(np.pi * (0.12 + 0.86 * t)), 0 * t, 0.42 * np.sin(np.pi * (0.12 + 0.86 * t)))])
        uv = np.stack([np.stack([np.full(7, u), t], 1) for u in (0.0, 0.5, 1.0)])
        m.grid(rows, 'frond', uv=uv, tint=tuple(np.full(3, m.r.uniform(0.8, 1.1))))
    return m


def bamboo():
    m = Model('bui-tre', 32)
    for k in range(17):
        x, y = m.r.normal(0, 0.55, 2)
        h = m.r.uniform(5.5, 9)
        lean = np.array([x, y]) * m.r.uniform(0.5, 1.4)
        line = [(x + lean[0] * q**2, y + lean[1] * q**2, h * q - 0.5 * q**4) for q in np.linspace(0, 1, 9)]
        m.tube(line, np.linspace(0.055, 0.016, 9), 'bambooStem', sides=6, tile=0.8, caps=False, tint=tuple(np.array((0.95, 1.0, 0.85)) * m.r.uniform(0.75, 1.15)))
        for q in m.r.uniform(0.35, 1, 11):
            i = q * 8
            a, b = np.array(line[int(i)]), np.array(line[min(int(i) + 1, 8)])
            p = a + (b - a) * (i % 1)
            s = m.r.uniform(0.7, 1.15)
            m.leaf(p, (s, s), m.r.normal(0, 1, 3) * (1, 1, 0.4) + (0, 0, -0.1), 'leafNarrow', tuple(np.full(3, m.r.uniform(0.75, 1.15))), up=m.r.normal(0, 1, 3))
    return m


def reeds():
    m = Model('lau-say', 33)
    for k in range(26):
        x, y = m.r.uniform(-0.9, 0.9), m.r.uniform(-0.6, 0.6)
        h, w = m.r.uniform(1.5, 2.5), m.r.uniform(0.8, 1.15)
        q = m.r.uniform(0, math.pi)
        lean = m.r.normal(0, 0.14, 2)
        m.leaf((x, y, -0.15), (w, h), (lean[0], lean[1], 1), 'reed', tuple(np.array((1.0, 0.97, 0.85)) * m.r.uniform(0.75, 1.15)), up=(math.cos(q), math.sin(q), 0))
    return m


def bush():
    m = Model('bui-cay', 34)
    for k in range(70):
        d = m.r.normal(0, 1, 3)
        d[2] = abs(d[2])
        d /= np.linalg.norm(d)
        p = d * (0.75, 0.75, 0.6) * m.r.uniform(0.4, 1)
        s = m.r.uniform(0.55, 0.85)
        m.leaf(p, (s, s), d + m.r.normal(0, 0.4, 3), 'leaf', tuple(np.full(3, 0.55 + 0.55 * p[2])), up=m.r.normal(0, 1, 3))
    return m


def rock(name, seed, size=(1, 1, 0.8), n=16, rough=0.24, tile=1.6):
    m = Model(name, seed)
    freq = m.r.normal(0, 1, (14, 3)) * np.linspace(1, 6, 14)[:, None]
    phase = m.r.uniform(0, 6, 14)
    P = []
    for t in np.linspace(0, math.pi, n):
        row = []
        for q in np.linspace(0, 2 * math.pi, n * 2 + 1):
            d = np.array([math.sin(t) * math.cos(q), math.sin(t) * math.sin(q), math.cos(t)])
            p = d * (1 + sum(rough / (1 + i * 0.35) * math.sin(freq[i] @ d + phase[i]) for i in range(14)) * 0.55)
            row.append((p[0] * size[0], p[1] * size[1], max(p[2], -0.15) * size[2]))
        P.append(row)
    P = np.array(P)
    P[:, -1] = P[:, 0]
    down = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=2).mean(1))]) / tile
    m.grid(P, 'rock', uv=np.stack(np.meshgrid(round(2 * math.pi * max(size[:2]) / tile) * np.linspace(0, 1, n * 2 + 1), down), -1), flip=True)
    return m


def karst(name, seed, wide, high, peaks=3):
    """Limestone hills like those around the river mouth: steep pale cliffs, green tops."""
    import textures as T

    m = Model(name, seed)
    n = 61
    size = 128
    big, fine = T.noise(size, 4, 5, seed), T.noise(size, 16, 3, seed + 1)
    ax = np.linspace(-1, 1, n)
    H = np.zeros((n, n))
    for _ in range(peaks):
        cx, cy = m.r.uniform(-0.62, 0.62, 2)
        r = m.r.uniform(0.16, 0.3)
        h = m.r.uniform(0.45, 1.0) * (1.15 - 0.6 * math.hypot(cx, cy))
        X, Y = np.meshgrid(ax, ax)
        d = np.hypot(X - cx, (Y - cy) * 1.15) / r + (big[: n, : n] - 0.5) * 0.9 + (fine[: n, : n] - 0.5) * 0.35
        dome = np.clip(1.05 - 0.55 * np.clip(d, 0, 2) ** 1.7, 0, 1)  # round top, then a cliff
        H = np.maximum(H, h * dome / (1 + np.exp((d - 1.0) * 8)) * (0.8 + 0.4 * big[n : 2 * n, : n]))
    H += (fine[:n, :n] - 0.5) * 0.1 * np.clip(H * 4, 0, 1)
    X, Y = np.meshgrid(ax * wide, ax * wide)
    P = np.stack([X, Y, H * high - 1.2], -1)
    along = np.stack([X / 11, (Y + P[..., 2]) / 11], -1)

    def tint(_, a, b, c):
        normal = np.cross(c - a, b - a)
        flat = abs(normal[2]) / (np.linalg.norm(normal) + 1e-9)
        patch = m.r.uniform(-0.12, 0.2) + 0.35 * math.sin(a[0] * 0.31 + a[2] * 0.23) * math.sin(a[1] * 0.27)
        green = np.clip((flat - 0.3 + patch) * 2.6, 0, 1)
        k = m.r.uniform(0.9, 1.1)
        return tuple(k * (np.array((0.95, 0.93, 0.86)) * (1 - green) + np.array((0.24, 0.36, 0.15)) * green))

    m.grid(P, 'karst', uv=along, tint=tint)
    keep = [k for k, face in enumerate(m.f) if max(m.v[i][2] for i in face) > -0.9]  # the flat rim is under the ground
    for part in ('f', 'uv', 'mat', 'tint', 'smooth'):
        values = getattr(m, part)
        setattr(m, part, [values[k] for k in keep])
    return m


ALL = {
    'nha-san': stilt_house, 'chum-vai': jars, 'dien': hall, 'cung-dien': lambda: hall('cung-dien', True), 'ngai': throne, 'tuong-thanh': wall_segment, 'cong-thanh': gate,
    'dien-ngoai': pavilion, 'leu': tent, 'hang-rao': palisade, 'thuyen-nhe': light_boat, 'thuyen-chien': war_junk, 'xac-thuyen': lambda: war_junk('xac-thuyen', True),
    'be-coc': raft, 'coc': stake_one, 'bai-coc': stake_field, 'dong-coc': stake_pile, 'gia-dong-coc': tripod, 'trong-dong': bronze_drum, 'trong-tran': war_drum,
    'co-do': lambda: banner('co-do', 'clothRed', 'drum'), 'co-xanh': lambda: banner('co-xanh', 'clothBlue'), 'co-tim': lambda: banner('co-tim', 'clothPurple'), 'duoc': torch, 'lo-lua': brazier,
    'den-long': lantern, 'ban-do': map_table, 'ban-tho': altar, 'gia-vu-khi': weapon_rack, 'thung-hang': crates, 'xe-bo': cart, 'cau-ben': dock, 'the-go': tags,
    'cay-lon': lambda: tree('cay-lon', 41, 9.5, 4.2, 900), 'cay-nho': lambda: tree('cay-nho', 42, 5.5, 2.4, 420, (1.1, 1.12, 0.9)), 'cau': palm, 'bui-tre': bamboo, 'lau-say': reeds, 'bui-cay': bush,
    'da': lambda: rock('da', 51), 'nui-1': lambda: karst('nui-1', 52, 30, 40, 7), 'nui-2': lambda: karst('nui-2', 58, 46, 30, 12),
}
NO_SHADE = {'lau-say', 'bui-cay', 'nui-1', 'nui-2', 'the-go'}
