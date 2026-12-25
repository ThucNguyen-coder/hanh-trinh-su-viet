"""A small mesh builder for scenery: every face gets a material name, UVs in metres and a tint."""
import math

import bpy
import numpy as np
from mathutils import Matrix, Vector


def turn(x=0, y=0, z=0):
    return Matrix.Rotation(math.radians(z), 4, 'Z') @ Matrix.Rotation(math.radians(y), 4, 'Y') @ Matrix.Rotation(math.radians(x), 4, 'X')


def at(x=0, y=0, z=0, rx=0, ry=0, rz=0, s=1.0):
    return Matrix.Translation((x, y, z)) @ turn(rx, ry, rz) @ Matrix.Diagonal((s, s, s, 1))


class Model:
    """x right, y back, z up; the front looks towards -y, like the people."""

    def __init__(self, name, seed=0):
        self.name, self.v, self.f, self.uv, self.mat, self.tint, self.smooth = name, [], [], [], [], [], []
        self.here = Matrix.Identity(4)
        self.r = np.random.default_rng(seed)

    def group(self, matrix):
        model = self

        class Move:
            def __enter__(self):
                self.old = model.here
                model.here = model.here @ matrix

            def __exit__(self, *_):
                model.here = self.old

        return Move()

    def face(self, points, uvs, mat, tint=(1, 1, 1), smooth=False):
        base = len(self.v)
        self.v += [self.here @ Vector(p) for p in points]
        self.f.append(tuple(range(base, base + len(points))))
        self.uv.append(uvs)
        self.mat.append(mat)
        self.tint.append(tint)
        self.smooth.append(smooth)

    def grid(self, P, mat, tile=1.0, tint=(1, 1, 1), smooth=True, flip=False, uv=None):
        """A surface from rows x cols points; UVs follow the real lengths."""
        P = np.asarray(P, float)
        rows, cols = P.shape[:2]
        if uv is None:
            along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=2).mean(1))])
            across = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=2).max(0))])
            uv = np.stack(np.meshgrid(across, along), -1) / tile
        base = len(self.v)
        self.v += [self.here @ Vector(p) for p in P.reshape(-1, 3)]
        for i in range(rows - 1):
            for j in range(cols - 1):
                q = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]
                order = q[::-1] if flip else q
                self.f.append(tuple(base + a * cols + b for a, b in order))
                self.uv.append([tuple(uv[a, b]) for a, b in order])
                self.mat.append(mat)
                self.tint.append(tint if not callable(tint) else tint(i / (rows - 1), P[i, j], P[i + 1, j + 1], P[i, j + 1]))
                self.smooth.append(smooth)

    def box(self, center, size, mat, tile=1.0, tint=None, m=None, jitter=0.0):
        """Grain runs along the longest side."""
        tint = tint or tuple(np.full(3, 1 + self.r.uniform(-jitter, jitter)))
        x, y, z = np.array(size) / 2
        c = np.array(center)
        long = int(np.argmax(size))
        off = self.r.uniform(0, 7, 2)
        with self.group(m or Matrix.Identity(4)):
            for axis in range(3):
                a, b = [k for k in range(3) if k != axis]
                if a == long:
                    a, b = b, a  # v runs along the grain
                for s in (-1, 1):
                    pts, uvs = [], []
                    for p, q in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                        w = np.zeros(3)
                        w[axis], w[a], w[b] = s, p, q
                        pts.append(c + w * (x, y, z))
                        uvs.append(((p * size[a] / 2) / tile + off[0], (q * size[b] / 2) / tile + off[1]))
                    n = np.cross(pts[1] - pts[0], pts[2] - pts[0])
                    if n[axis] * s < 0:
                        pts, uvs = pts[::-1], uvs[::-1]
                    self.face(pts, uvs, mat, tint)

    def tube(self, line, radius, mat, sides=10, tile=0.6, tint=(1, 1, 1), caps=True, flat=1.0, smooth=True):
        """Round bar through the points of `line`; radius may change along it."""
        line = np.asarray(line, float)
        n = len(line)
        rad = np.broadcast_to(radius, (n,)).astype(float)
        t = np.gradient(line, axis=0)
        t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9
        ref = np.array([0.0, 0, 1]) if abs(t[0][2]) < 0.9 else np.array([1.0, 0, 0])
        side = np.cross(t, ref)
        side /= np.linalg.norm(side, axis=1, keepdims=True) + 1e-9
        up = np.cross(side, t)
        a = np.linspace(0, 2 * math.pi, sides + 1)
        P = line[:, None] + rad[:, None, None] * (np.cos(a)[None, :, None] * side[:, None] + flat * np.sin(a)[None, :, None] * up[:, None])
        along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]) / tile
        around = np.linspace(0, max(1, round(2 * math.pi * rad.max() / tile)), sides + 1)
        self.grid(P, mat, smooth=smooth, tint=tint, uv=np.stack(np.meshgrid(around, along), -1))
        if caps:
            for k, order in ((0, -1), (-1, 1)):
                if rad[k] > 0.004:
                    ring = P[k][:-1][::order]
                    self.face(list(ring), [(math.cos(q) * rad[k] / tile, math.sin(q) * rad[k] / tile) for q in a[:-1][::order]], mat, tint)

    def lathe(self, profile, center, mat, sides=20, tile=0.6, tint=(1, 1, 1), smooth=True, disc=False, squash=1.0):
        """(radius, height) pairs turned around z. `disc`: texture seen from above."""
        a = np.linspace(0, 2 * math.pi, sides + 1)
        prof = np.array(profile, float)
        P = np.stack([np.stack([center[0] + r * np.cos(a), center[1] + r * np.sin(a) * squash, np.full_like(a, center[2] + h)], 1) for r, h in prof])
        big = prof[:, 0].max()
        uv = None
        if disc:
            uv = np.stack([np.stack([0.5 + 0.5 * r / big * np.cos(a), 0.5 + 0.5 * r / big * np.sin(a)], 1) for r, _ in prof])
        self.grid(P, mat, tile=tile, tint=tint, smooth=smooth, uv=uv)

    def leaf(self, center, size, direction, mat='leaf', tint=(1, 1, 1), up=(0, 0, 1)):
        """A flat card seen from both sides."""
        d = Vector(direction).normalized()
        s = d.cross(Vector(up))
        s = (s if s.length > 0.01 else Vector((1, 0, 0))).normalized() * size[0] / 2
        c = Vector(center)
        top = d * size[1]
        self.face([c - s, c + s, c + s + top, c - s + top], [(0, 0), (1, 0), (1, 1), (0, 1)], mat, tint)

    def finish(self, soft=True):
        me = bpy.data.meshes.new(self.name)
        me.from_pydata([tuple(p) for p in self.v], [], self.f)
        names = sorted(set(self.mat))
        for n in names:
            me.materials.append(bpy.data.materials.get(n) or bpy.data.materials.new(n))
        me.polygons.foreach_set('material_index', [names.index(m) for m in self.mat])
        me.polygons.foreach_set('use_smooth', self.smooth)
        layer = me.uv_layers.new(name='UVMap')
        layer.data.foreach_set('uv', np.concatenate([np.asarray(u, float).ravel() for u in self.uv]))
        color = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
        data = np.concatenate([np.tile([*t, 1.0], (len(f), 1)) for f, t in zip(self.f, self.tint)])
        color.data.foreach_set('color', data.ravel())
        me.update()
        obj = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(obj)
        return obj


def shade(obj, strength=0.85, ground=True, distance=1.6):
    """Multiplies the tint by baked ambient occlusion, so corners darken without cost in the game."""
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 24
    scene.world = scene.world or bpy.data.worlds.new('w')
    scene.world.light_settings.distance = distance
    floor = None
    if ground:
        low = min(v.co.z for v in obj.data.vertices)
        me = bpy.data.meshes.new('floor')
        me.from_pydata([(-60, -60, low - 0.01), (60, -60, low - 0.01), (60, 60, low - 0.01), (-60, 60, low - 0.01)], [], [(0, 1, 2, 3)])
        floor = bpy.data.objects.new('floor', me)
        scene.collection.objects.link(floor)
    me = obj.data
    n = len(me.loops)
    tint = np.empty(n * 4, np.float32)
    me.color_attributes['Color'].data.foreach_get('color', tint)
    ao = me.color_attributes.new('AO', 'FLOAT_COLOR', 'CORNER')
    me.color_attributes.active_color = ao
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    a = np.empty(n * 4, np.float32)
    ao.data.foreach_get('color', a)
    a, tint = a.reshape(-1, 4), tint.reshape(-1, 4)
    tint[:, :3] *= 1 - strength + strength * np.clip(a[:, :1] * 1.2, 0.38, 1)
    me.color_attributes.remove(me.color_attributes['AO'])
    me.color_attributes['Color'].data.foreach_set('color', tint.ravel())
    me.color_attributes.active_color = me.color_attributes['Color']
    if floor:
        bpy.data.objects.remove(floor)
    return obj
