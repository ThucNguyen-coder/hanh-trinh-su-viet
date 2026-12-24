"""Tileable surface textures drawn with numpy, so every pixel is our own work.

Each function returns (color, height, roughness, metal) arrays in 0..1; `material`
turns them into a Principled material that Cycles and glTF both understand.
"""
import bpy
import numpy as np

SIZE = 512
_materials = {}


def rng(seed):
    return np.random.default_rng(seed)


def grid(n=SIZE):
    v, u = np.mgrid[0:n, 0:n] / n
    return u, v


def noise(n=SIZE, scale=8, octaves=5, seed=0):
    """Periodic value noise, 0..1."""
    r, out, amp, total = rng(seed), np.zeros((n, n)), 1.0, 0.0
    for _ in range(octaves):
        g = r.random((scale, scale))
        t = np.arange(n) / n * scale
        i = t.astype(int)
        f = t - i
        f = f * f * (3 - 2 * f)
        i, j = i % scale, (i + 1) % scale
        a = g[np.ix_(i, i)] * (1 - f)[None, :] + g[np.ix_(i, j)] * f[None, :]
        b = g[np.ix_(j, i)] * (1 - f)[None, :] + g[np.ix_(j, j)] * f[None, :]
        out += amp * (a * (1 - f)[:, None] + b * f[:, None])
        total += amp
        amp *= 0.5
        scale = min(scale * 2, n)
    return out / total


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def tint(mask, low, high):
    low, high = np.array(low), np.array(high)
    return low + (high - low) * mask[..., None]


def lamellar(plate, cord, rows=6, cols=8, metal=1.0, seed=1, scale_shape=False):
    """Small plates in rows, each row covering the top of the one below, tied with cord."""
    u, v = grid()
    v = 1 - v  # plates hang down, towards smaller v
    height, shade, cords = np.zeros_like(u), np.full_like(u, 0.05), np.zeros_like(u)
    jitter = rng(seed).random((rows, cols))
    y = v * rows
    row = np.floor(y).astype(int)
    # The plate of this row first, then the lower end of the row above over it.
    for above in (0, 1):
        r = row - above
        depth = y - r
        x = u * cols + (r % 2) * 0.5
        col = np.floor(x).astype(int) % cols
        fx = np.abs(x - np.floor(x) - 0.5)
        length, tail = 1.5, 0.75 if scale_shape else 0.28
        t = np.clip((depth - (length - tail)) / tail, 0, 1)
        half = 0.49 * np.sqrt(np.clip(1 - t**2, 0, 1)) if scale_shape else 0.48 * (1 - 0.45 * t**3)
        inside = (fx < half) & (depth < length)
        edge = np.minimum(half - fx, (length - depth) * 0.7)
        bevel = smooth(0, 0.07, edge)
        h = 0.2 + 0.5 * depth / length + 0.3 * bevel * (1 - 1.6 * fx**2)
        value = (0.72 + 0.28 * jitter[r % rows, col]) * (0.35 + 0.65 * bevel)
        tie = smooth(0.09, 0.05, np.abs(fx - 0.2)) * smooth(0.16, 0.12, np.abs(depth - 1.12))
        height, shade = np.where(inside, h, height), np.where(inside, value, shade * (0.55 if above else 1))
        cords = np.where(inside, tie, cords)
    worn = noise(scale=10, seed=seed + 5)
    color = tint(np.clip(shade * (0.7 + 0.6 * worn), 0, 1), np.array(plate) * 0.12, plate)
    c = np.clip(cords, 0, 1)
    color = color * (1 - c[..., None]) + np.array(cord) * c[..., None]
    rough = 0.26 + 0.35 * worn + 0.35 * c
    return color, height + 0.12 * c, np.clip(rough, 0, 1), np.clip(metal - c, 0, 1)


def scroll(high, low, seed=2, repeat=2):
    """Cast metal covered with spirals, after the wave bands of old bronze work."""
    u, v = grid()
    x, y = (u * repeat) % 1 - 0.5, (v * repeat) % 1 - 0.5
    flip = np.where((np.floor(u * repeat) + np.floor(v * repeat)) % 2 == 0, 1, -1)
    r = np.hypot(x, y) + 1e-6
    a = np.arctan2(y, x * flip)
    spiral = 0.5 + 0.5 * np.cos(a - r * 30)
    body = smooth(0.44, 0.36, r)
    ring = np.exp(-(((r - 0.42) / 0.03) ** 2))
    corner = smooth(0.13, 0.08, np.hypot(np.abs(x) - 0.5, np.abs(y) - 0.5))
    height = smooth(0.35, 0.65, spiral) * body + ring + corner
    height = np.clip(height, 0, 1)
    grime = noise(scale=12, seed=seed)
    color = tint(np.clip(height * 0.9 + 0.25 * grime, 0, 1), low, high)
    return color, height, 0.22 + 0.4 * (1 - height) + 0.12 * grime, np.full_like(u, 1.0)


def drum():
    """The face of a bronze drum: a star with rays, rings and small tangents (Đông Sơn motif)."""
    u, v = grid()
    x, y = u - 0.5, v - 0.5
    r, a = np.hypot(x, y) * 2, np.arctan2(y, x)
    height = np.zeros_like(u)
    rays = 14
    saw = np.abs(((a / (2 * np.pi) * rays) % 1) - 0.5) * 2
    star = r < 0.12 + 0.24 * np.clip(saw, 0, 1) ** 2.2
    height = np.where(star, 1.0, height)
    for radius in (0.4, 0.45, 0.6, 0.65, 0.8, 0.86, 0.97):
        height = np.maximum(height, np.exp(-(((r - radius) / 0.012) ** 2)))
    ticks = (np.abs(((a / (2 * np.pi) * 60) % 1) - 0.5) < 0.2) & (r > 0.67) & (r < 0.78)
    height = np.where(ticks, 0.8, height)
    dot = np.hypot(((a / (2 * np.pi) * 28) % 1) - 0.5, (r - 0.525) * 9) < 0.34
    height = np.where(dot, 0.9, height)
    bird = np.abs(((a / (2 * np.pi) * 10 + r * 2) % 1) - 0.5) < 0.24 - np.abs(r - 0.915) * 5
    height = np.where(bird, 0.85, height)
    grime = noise(scale=9, seed=8)
    color = tint(np.clip(0.25 + 0.75 * height + 0.2 * (grime - 0.5), 0, 1), (0.16, 0.08, 0.02), (0.95, 0.66, 0.25))
    return color, height, 0.25 + 0.35 * (1 - height), np.ones_like(u)


def cloth(base, motif=None, seed=3, repeat=2, weave=96):
    """Woven fabric, optionally brocade with cloud-like rosettes in thread of another colour."""
    u, v = grid()
    threads = 0.5 + 0.25 * np.sin(u * weave * 2 * np.pi) * np.cos(v * weave * np.pi) + 0.25 * np.sin(v * weave * 2 * np.pi)
    worn = noise(scale=6, seed=seed)
    color = np.array(base) * (0.72 + 0.4 * worn)[..., None] * (0.88 + 0.2 * threads)[..., None]
    crease = noise(scale=5, octaves=3, seed=seed + 9)
    height, metal = threads * 0.12 + crease * 1.4, np.zeros_like(u)
    rough = 0.72 + 0.2 * worn
    if motif is not None:
        x, y = (u * repeat + 0.5 * (np.floor(v * repeat) % 2)) % 1 - 0.5, (v * repeat) % 1 - 0.5
        r, a = np.hypot(x, y), np.arctan2(y, x)
        petals = np.abs(r - 0.2 - 0.06 * np.cos(a * 6)) < 0.018
        heart = np.abs(r - 0.1 - 0.03 * np.cos(a * 6 + np.pi)) < 0.013
        curl = (np.abs(np.sin(a * 3 - r * 26)) < 0.22) & (r > 0.27) & (r < 0.38)
        m = (petals | heart | (r < 0.035) | curl).astype(float)
        m = (m + np.roll(m, 1, 0) + np.roll(m, 1, 1) + np.roll(m, -1, 0) + np.roll(m, -1, 1)) / 5
        color = color * (1 - m[..., None]) + np.array(motif) * (0.75 + 0.4 * threads)[..., None] * m[..., None]
        height = height + 0.5 * m
        rough = rough * (1 - m) + 0.38 * m
        metal = 0.55 * m
    return color, height, rough, metal


def leather(base, seed=4):
    n = noise(scale=24, seed=seed)
    fine = noise(scale=64, octaves=3, seed=seed + 1)
    height = 0.6 * n + 0.4 * np.abs(fine - 0.5) * 2
    return np.array(base) * (0.55 + 0.75 * n)[..., None], height, 0.45 + 0.3 * fine, np.zeros_like(n)


def hammered(base, seed=5):
    n, fine = noise(scale=16, seed=seed), noise(scale=6, seed=seed + 2)
    return np.array(base) * (0.6 + 0.6 * fine)[..., None], n, 0.22 + 0.45 * fine, np.ones_like(n)


def strands(base, seed=6):
    """Hair combed along v."""
    line = noise(scale=64, octaves=3, seed=seed)[0:1, :].repeat(SIZE, 0)
    wave = noise(scale=4, seed=seed + 1)
    color = np.array(base) * (0.45 + 1.0 * line)[..., None] * (0.8 + 0.4 * wave)[..., None]
    return color, line, 0.38 + 0.25 * line, np.zeros_like(line)


def wood(base, seed=7, grain_depth=1.0):
    u, v = grid()
    n = noise(scale=4, seed=seed)
    grain = 0.5 + 0.5 * np.sin((u * 14 + n * 3.0) * 2 * np.pi)
    fine = noise(scale=64, octaves=2, seed=seed)[0:1, :].repeat(SIZE, 0)
    height = 0.55 * grain + 0.45 * fine
    height = 0.5 + (height - 0.5) * grain_depth
    return np.array(base) * (0.5 + 0.7 * height)[..., None], height, 0.6 + 0.3 * fine, np.zeros_like(u)


def _image(name, rgb, data):
    n = rgb.shape[0]
    image = bpy.data.images.new(name, n, n, alpha=False)
    image.colorspace_settings.name = 'Non-Color' if data else 'sRGB'
    pixels = np.ones((n, n, 4), np.float32)
    pixels[..., :3] = np.clip(rgb, 0, 1)
    image.pixels.foreach_set(pixels.ravel())
    image.pack()
    return image


def normal_map(height, strength):
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * strength
    z = np.ones_like(height)
    length = np.sqrt(dx * dx + dy * dy + 1)
    return np.stack([-dx / length, -dy / length, z / length], -1) * 0.5 + 0.5


def material(name, maps, normal=4.0, two_sided=True, emission=None):
    """Maps are (color, height, rough, metal); the colours are given as sRGB."""
    if name in _materials:
        return _materials[name]
    color, height, rough, metal = maps
    mat = bpy.data.materials.new(name)
    mat.use_fake_user = True  # MPFB purges materials that nothing uses yet
    mat.use_nodes = True
    mat.use_backface_culling = not two_sided
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    shader = nodes['Principled BSDF']

    def tex(image):
        node = nodes.new('ShaderNodeTexImage')
        node.image = image
        return node

    links.new(tex(_image(name + '_color', color, False)).outputs[0], shader.inputs['Base Color'])
    orm = np.stack([np.ones_like(rough), np.clip(rough, 0.05, 1), np.clip(metal, 0, 1)], -1)
    split = nodes.new('ShaderNodeSeparateColor')
    links.new(tex(_image(name + '_orm', (orm[::2, ::2] + orm[1::2, 1::2]) / 2, True)).outputs[0], split.inputs[0])
    links.new(split.outputs[1], shader.inputs['Roughness'])
    links.new(split.outputs[2], shader.inputs['Metallic'])
    bump = nodes.new('ShaderNodeNormalMap')
    links.new(tex(_image(name + '_normal', normal_map(height, normal), True)).outputs[0], bump.inputs['Color'])
    links.new(bump.outputs[0], shader.inputs['Normal'])
    _materials[name] = mat
    return mat


def plain(name, color, rough=0.5, metal=0.0, emission=None, strength=0.0):
    if name in _materials:
        return _materials[name]
    mat = bpy.data.materials.new(name)
    mat.use_fake_user = True  # MPFB purges materials that nothing uses yet
    mat.use_nodes = True
    shader = mat.node_tree.nodes['Principled BSDF']
    shader.inputs['Base Color'].default_value = (*[c ** 2.2 for c in color], 1)
    shader.inputs['Roughness'].default_value = rough
    shader.inputs['Metallic'].default_value = metal
    if emission:
        shader.inputs['Emission Color'].default_value = (*emission, 1)
        shader.inputs['Emission Strength'].default_value = strength
    _materials[name] = mat
    return mat
