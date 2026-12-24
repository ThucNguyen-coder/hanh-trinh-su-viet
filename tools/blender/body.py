"""A person from MPFB (MakeHuman, CC0) plus tools that fit clothes and armour to that body."""
import math
import os

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.targetservice import TargetService

ASSETS = os.environ.get('SVH_MH_ASSETS', r'D:\Tools\svh-3d\assets')
ARM = ('upperarm', 'lowerarm', 'hand')
TORSO = ('pelvis', 'spine_01', 'spine_02', 'spine_03', 'clavicle_l', 'clavicle_r')
LEGS = ('thigh_l', 'thigh_r', 'calf_l', 'calf_r')


def blur(a, si, sj, wrap=True):
    """Gaussian blur of a grid: rows are clamped, columns wrap around the body."""
    for axis, s in ((0, si), (1, sj)):
        if s <= 0:
            continue
        r = int(s * 3) + 1
        k = np.exp(-0.5 * (np.arange(-r, r + 1) / s) ** 2)
        k /= k.sum()
        pad = [(0, 0)] * a.ndim
        pad[axis] = (r, r)
        p = np.pad(a, pad, mode='wrap' if axis == 1 and wrap else 'edge')
        a = np.apply_along_axis(lambda m: np.convolve(m, k, 'valid'), axis, p)
    return a


def step(a, b, x):
    """Smooth 0 to 1 from a to b; b may be the smaller one."""
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


class Body:
    def __init__(self, macro, targets, skin, fine=False):
        self.fine = fine  # many hairs for close-up pictures, few for the game
        info = TargetService.get_default_macro_info_dict()
        info.update({k: v for k, v in macro.items()})
        info['race'] = dict(asian=1.0, caucasian=0.0, african=0.0)
        self.mesh = HumanService.create_human(macro_detail_dict=info)
        for name, weight in targets.items():
            names = [f'l-{name}', f'r-{name}'] if name.startswith(('eye-', 'cheek-')) else [name]
            for n in names:
                TargetService.load_target(self.mesh, TargetService.target_full_path(n), weight=weight)
        TargetService.bake_targets(self.mesh)
        self.rig = HumanService.add_builtin_rig(self.mesh, 'game_engine')
        self._add_cape_bones()
        self.skin = os.path.join(ASSETS, 'skins', skin)
        self.parts, self.weapon = [], []
        self._read()

    def detail(self, count, least=4, light=0.6):
        return count if self.fine else max(least, round(count * light))

    def density(self, count):
        return count * 3 if self.fine else max(24, round(count * 0.11))

    def _add_cape_bones(self):
        bpy.context.view_layer.objects.active = self.rig
        bpy.ops.object.mode_set(mode='EDIT')
        bones = self.rig.data.edit_bones
        top, hip, knee = bones['clavicle_l'].tail.z, bones['thigh_l'].head.z, bones['calf_l'].head.z
        parent = bones['spine_03']
        for name, a, b in (('cape_01', top - 0.02, hip + 0.02), ('cape_02', hip + 0.02, knee), ('cape_03', knee, 0.1)):
            bone = bones.new(name)
            bone.head, bone.tail = (0, 0.14, a), (0, 0.16, b)
            bone.parent, bone.use_deform = parent, True
            parent = bone
        bpy.ops.object.mode_set(mode='OBJECT')

    def _read(self):
        me = self.mesh.data
        n = len(me.vertices)
        self.co = np.empty(n * 3)
        me.vertices.foreach_get('co', self.co)
        self.co = self.co.reshape(-1, 3)
        self.bones = [b.name for b in self.rig.data.bones]
        index = {g.index: self.bones.index(g.name) for g in self.mesh.vertex_groups if g.name in self.bones}
        self.w = np.zeros((n, len(self.bones)))
        groups = {g.name: g.index for g in self.mesh.vertex_groups}
        body_group = groups['body']
        self.is_body = np.zeros(n, bool)
        marks = {}
        for v in me.vertices:
            for g in v.groups:
                if g.group in index:
                    self.w[v.index, index[g.group]] = g.weight
                elif g.group == body_group:
                    self.is_body[v.index] = True
        for g in self.mesh.vertex_groups:
            if g.name.startswith('joint-') or g.name in ('helper-l-eye', 'helper-r-eye'):
                marks[g.index] = []
        for v in me.vertices:
            for g in v.groups:
                if g.group in marks:
                    marks[g.group].append(v.index)
        self.mark = {self.mesh.vertex_groups[i].name: self.co[ids].mean(0) for i, ids in marks.items() if ids}
        total = self.w.sum(1, keepdims=True)
        self.w /= np.where(total > 0, total, 1)
        self.main = self.w.argmax(1)
        self.faces = [tuple(p.vertices) for p in me.polygons]
        self._kd = {}

    def joint(self, bone, end=False):
        b = self.rig.data.bones[bone]
        return np.array(b.tail_local if end else b.head_local)

    def ids(self, bones):
        wanted = [self.bones.index(b) for b in bones]
        return np.isin(self.main, wanted) & self.is_body

    def tree(self, bones, extra=None):
        ok = self.ids(bones)
        if extra is not None:
            ok &= extra(self.co)
        faces = [f for f in self.faces if all(ok[i] for i in f)]
        return BVHTree.FromPolygons([Vector(c) for c in self.co], faces)

    def cast(self, tree, origin, direction, far=0.9, near=0.0):
        """Distance from `origin` to the outermost hit, looking back from outside."""
        d = Vector(direction).normalized()
        o = Vector(origin)
        hit, _, _, dist = tree.ray_cast(o + d * far, -d, far - near)
        return far - dist if hit else np.nan

    def weights(self, points, bones=None, k=8):
        """Skin weights copied from the nearest skin."""
        key = tuple(bones or ())
        if key not in self._kd:
            ids = np.where(self.ids(bones) if bones else self.is_body)[0]
            kd = KDTree(len(ids))
            for i in ids:
                kd.insert(self.co[i], int(i))
            kd.balance()
            self._kd[key] = kd
        out = np.zeros((len(points), len(self.bones)))
        for i, p in enumerate(points):
            near = self._kd[key].find_n(p, k)
            f = np.array([1 / (d + 0.004) for _, _, d in near])
            out[i] = (self.w[[j for _, j, _ in near]] * f[:, None]).sum(0) / f.sum()
        return out

    def rigid(self, count, **bones):
        w = np.zeros((count, len(self.bones)))
        for name, value in bones.items():
            w[:, self.bones.index(name)] = value
        return w

    # ------------------------------------------------------------------ surfaces

    def shell(self, tree, origins, axis_u, axis_v, up=None, tilt=None, cols=48, arc=(0, 2 * math.pi), blur_by=(1.2, 1.2)):
        """Rays from an axis to the skin. Angle 0 points along axis_u. Returns origins, directions, radii."""
        rows = len(origins)
        closed = arc[1] - arc[0] > 6.2
        angles = np.linspace(arc[0], arc[1], cols + 1)
        d = np.empty((rows, cols + 1, 3))
        r = np.empty((rows, cols + 1))
        for i in range(rows):
            u, v = np.asarray(axis_u[i] if np.ndim(axis_u) == 2 else axis_u, float), np.asarray(axis_v[i] if np.ndim(axis_v) == 2 else axis_v, float)
            flat = np.cos(angles)[:, None] * u + np.sin(angles)[:, None] * v
            if tilt is not None:
                t = np.broadcast_to(tilt[i], angles.shape)[:, None]
                flat = np.cos(t) * flat + np.sin(t) * np.asarray(up, float)
            d[i] = flat
            r[i] = [self.cast(tree, origins[i], x) for x in flat]
        for i in range(rows):  # holes take the value of their neighbours
            bad = np.isnan(r[i])
            if bad.all():
                r[i] = r[i - 1] if i else 0.1
            elif bad.any():
                idx = np.arange(cols + 1)
                r[i][bad] = np.interp(idx[bad], idx[~bad], r[i][~bad])
        if closed:
            r = blur(r[:, :-1], *blur_by)
            r = np.concatenate([r, r[:, :1]], 1)
        else:
            r = blur(r, *blur_by, wrap=False)
        return np.asarray(origins, float)[:, None, :], d, r, angles


def add_mesh(body, name, points, faces, uvs, weights, material, smooth=True):
    """points Nx3, faces lists of indices, uvs per point."""
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(map(float, p)) for p in points], [], [tuple(map(int, f)) for f in faces])
    layer = me.uv_layers.new(name='UVMap')
    loops = np.empty(len(me.loops), int)
    me.loops.foreach_get('vertex_index', loops)
    layer.data.foreach_set('uv', np.asarray(uvs, float)[loops].ravel())
    me.materials.append(material)
    for p in me.polygons:
        p.use_smooth = smooth
    obj = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(obj)
    w = np.asarray(weights)
    keep = np.argsort(-w, 1)[:, :4]
    for b in np.unique(keep):
        group = None
        rows = np.where((keep == b).any(1) & (w[:, b] > 0.01))[0]
        for i in rows:
            group = group or obj.vertex_groups.new(name=body.bones[b])
            group.add([int(i)], float(w[i, b]), 'REPLACE')
    body.parts.append(obj)
    return obj


def sheet(body, name, P, material, weights=None, tile=0.25, bones=None, thick=0.004, u_turns=None, flip=False, smooth_w=2.0):
    """A grid of points (rows x cols x 3) becomes cloth or plate with a visible rim."""
    P = np.asarray(P, float)
    rows, cols = P.shape[:2]
    flat = P.reshape(-1, 3)
    if weights is None:
        w = body.weights(flat, bones).reshape(rows, cols, -1)
        if smooth_w:
            closed = np.allclose(P[:, 0], P[:, -1])
            w = blur(w, smooth_w, smooth_w, wrap=False)
            if closed:
                w[:, 0] = w[:, -1] = (w[:, 0] + w[:, -1]) / 2
        weights = w
    weights = np.asarray(weights).reshape(rows, cols, -1)
    along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=2).mean(1))])
    girth = np.linalg.norm(np.diff(P, axis=1), axis=2).sum(1).max()
    turns = u_turns or max(1, round(girth / tile))
    u = np.linspace(0, turns, cols)
    uv = np.stack(np.meshgrid(u, -along / tile), -1)
    # normals of the grid, for the inner side
    di, dj = np.gradient(P, axis=0), np.gradient(P, axis=1)
    n = np.cross(dj, di)
    n /= np.linalg.norm(n, axis=2, keepdims=True) + 1e-9
    if flip:
        n = -n
    points, uvs, ws, faces = [flat], [uv.reshape(-1, 2)], [weights.reshape(rows * cols, -1)], []
    idx = np.arange(rows * cols).reshape(rows, cols)
    quad = lambda a, b, c, d: faces.append((a, b, c, d) if not flip else (d, c, b, a))
    for i in range(rows - 1):
        for j in range(cols - 1):
            quad(idx[i, j], idx[i + 1, j], idx[i + 1, j + 1], idx[i, j + 1])
    closed = np.allclose(P[:, 0], P[:, -1])
    if thick:  # a turned-in rim along open edges
        edges = [(idx[0], P[0], n[0], weights[0], uv[0], 1), (idx[-1], P[-1], n[-1], weights[-1], uv[-1], -1)]
        if not closed:
            edges += [(idx[:, 0], P[:, 0], n[:, 0], weights[:, 0], uv[:, 0], -1), (idx[:, -1], P[:, -1], n[:, -1], weights[:, -1], uv[:, -1], 1)]
        base = rows * cols
        for ids, p, nn, ww, uu, side in edges:
            inner = p - nn * thick
            points.append(inner)
            uvs.append(uu + 0.02)
            ws.append(ww)
            for k in range(len(ids) - 1):
                f = (ids[k], ids[k + 1], base + k + 1, base + k)
                quad(*(f if side == 1 else f[::-1]))
            base += len(ids)
    return add_mesh(body, name, np.concatenate(points), faces, np.concatenate(uvs), np.concatenate(ws), material)


def pipe(body, name, line, radius, material, weights, sides=8, tile=0.1, closed=False, flat=1.0, normal=None):
    """A round (or flattened) bar along a line of points."""
    line = np.asarray(line, float)
    if not body.fine:
        sides = 4 if sides <= 6 else sides
    n = len(line)
    radius = np.broadcast_to(radius, (n,))
    tangent = np.gradient(line, axis=0)
    if closed:
        tangent[0] = tangent[-1] = line[1] - line[-2]
    tangent /= np.linalg.norm(tangent, axis=1, keepdims=True) + 1e-9
    if normal is None:
        side = np.cross(tangent, [0.02, 0.03, 1.0])
    else:
        side = np.cross(tangent, np.broadcast_to(normal, line.shape))
    side /= np.linalg.norm(side, axis=1, keepdims=True) + 1e-9
    out = np.cross(side, tangent)
    a = np.linspace(0, 2 * np.pi, sides + 1)
    P = line[:, None] + radius[:, None, None] * (np.cos(a)[None, :, None] * side[:, None] + flat * np.sin(a)[None, :, None] * out[:, None])
    w = np.repeat(np.asarray(weights).reshape(n, 1, -1), sides + 1, 1) if np.ndim(weights) == 2 else weights
    return sheet(body, name, P, material, weights=w, tile=tile, thick=0, u_turns=1)


def lathe(body, name, profile, place, axis, material, weights_row, sides=32, uv_disc=False, squash=(1, 1)):
    """Turns (radius, height) pairs around an axis placed on the body."""
    sides = body.detail(sides, 6)
    axis = Vector(axis).normalized()
    side = axis.orthogonal().normalized() if abs(axis.z) > 0.9 else Vector((0, 0, 1)).cross(axis).normalized()
    top = axis.cross(side)
    side, top, axis = np.array(side), np.array(top), np.array(axis)
    a = np.linspace(0, 2 * np.pi, sides + 1)
    P, uv = [], []
    big = max(r for r, _ in profile)
    for k, (r, h) in enumerate(profile):
        P.append(np.asarray(place) + h * axis + r * (np.cos(a)[:, None] * side * squash[0] + np.sin(a)[:, None] * top * squash[1]))
        uv.append(np.stack([0.5 + 0.5 * r / big * np.cos(a), 0.5 + 0.5 * r / big * np.sin(a)], 1) if uv_disc else np.stack([a / (2 * np.pi) * 4, np.full_like(a, k / 3)], 1))
    P, uv = np.array(P), np.array(uv)
    rows, cols = P.shape[:2]
    idx = np.arange(rows * cols).reshape(rows, cols)
    faces = [(idx[i, j], idx[i, j + 1], idx[i + 1, j + 1], idx[i + 1, j]) for i in range(rows - 1) for j in range(cols - 1)]
    return add_mesh(body, name, P.reshape(-1, 3), faces, uv.reshape(-1, 2), np.repeat(np.asarray(weights_row).reshape(1, -1), rows * cols, 0), material)


def plate(body, name, outline, bend, material, weights_row, thick=0.004, bulge=0.006, tile=0.08):
    """A flat drawing (list of 2D points around its centre) bent onto the body by `bend(x, y) -> 3D, normal`."""
    outline = np.asarray(outline, float)
    c = outline.mean(0)
    rings = (1.0, 0.9, 0.6, 0.25)
    points, uvs, faces = [], [], []
    m = len(outline)
    for s in rings:
        for q in c + (outline - c) * s:
            p, n = bend(*q)
            lift = thick + bulge * math.sqrt(max(0, 1 - s * s)) if s < 1 else 0
            points.append(np.asarray(p) + np.asarray(n) * lift)
            uvs.append(q / tile)
    p, n = bend(*c)
    points.append(np.asarray(p) + np.asarray(n) * (thick + bulge))
    uvs.append(c / tile)
    for k in range(len(rings) - 1):
        for j in range(m):
            a, b = k * m + j, k * m + (j + 1) % m
            faces.append((a, b, b + m, a + m))
    last = (len(rings) - 1) * m
    faces += [(last + j, last + (j + 1) % m, len(points) - 1) for j in range(m)]
    return add_mesh(body, name, points, faces, uvs, np.repeat(np.asarray(weights_row).reshape(1, -1), len(points), 0), material)


def hair(body, name, roots, directions, length, material, weights_row, width=0.0012, segments=5, droop=0.5, seed=0, spread=0.25, curl=0.0):
    """Tapered three-sided strands; opaque, so they never need sorting."""
    if not body.fine:
        segments = max(2, round(segments * 0.5))
    r = np.random.default_rng(seed)
    points, faces, uvs = [], [], []
    down = np.array([0, 0, -1.0])
    for root, d in zip(roots, directions):
        d = np.asarray(d, float) + r.normal(0, spread, 3) * 0.5
        d /= np.linalg.norm(d)
        size = length * r.uniform(0.7, 1.15)
        p = np.asarray(root, float)
        base = len(points)
        wave = r.uniform(0, 6)
        tone = r.uniform(0, 1)
        for s in range(segments + 1):
            t = s / segments
            side = np.cross(d, [0.3, 1, 0.2])
            side /= np.linalg.norm(side) + 1e-9
            other = np.cross(side, d)
            thick = width * (1 - t) ** 0.7 + 0.00005
            for a in (0, 2.094, 4.189):
                points.append(p + thick * (math.cos(a) * side + math.sin(a) * other))
                uvs.append((tone, t * 0.5))
            if s:
                for k in range(3):
                    a, b = base + (s - 1) * 3 + k, base + (s - 1) * 3 + (k + 1) % 3
                    faces.append((a, b, b + 3, a + 3))
            d = d + down * droop / segments + curl * np.array([math.sin(wave + t * 9), math.cos(wave + t * 7), 0]) / segments
            d /= np.linalg.norm(d)
            p = p + d * size / segments
    return add_mesh(body, name, points, faces, uvs, np.repeat(np.asarray(weights_row).reshape(1, -1), len(points), 0), material)
