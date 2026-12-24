"""blender -b --python props.py -- <model>... | all [--picture=<folder>]

Exports scenery without textures: material names point into assets/textures/library.json,
so many models share one set of pictures.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy

import bake
import build
import figure as F
import scenery

OUT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'apps', 'web', 'public', 'assets'))
LIB = json.load(open(os.path.join(OUT, 'textures', 'library.json'), encoding='utf-8'))


def shown(name):
    """The library material rebuilt for Blender, only for looking at the result."""
    d, mat = LIB[name], bpy.data.materials[name]
    mat.use_nodes = True
    nt = mat.node_tree
    b = nt.nodes['Principled BSDF']
    vc = nt.nodes.new('ShaderNodeVertexColor')
    vc.layer_name = 'Color'
    mul = nt.nodes.new('ShaderNodeMix')
    mul.data_type, mul.blend_type = 'RGBA', 'MULTIPLY'
    mul.inputs[0].default_value = 1
    nt.links.new(vc.outputs[0], mul.inputs[7])
    hexa = lambda c: tuple((int(c[i : i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5)) + (1,)
    if 'textures' in d:
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = bpy.data.images.load(os.path.join(OUT, 'textures', d['textures'] + '-color.webp'), check_existing=True)
        nt.links.new(t.outputs[0], mul.inputs[6])
        if d.get('alphaTest'):
            nt.links.new(t.outputs[1], b.inputs['Alpha'])
        else:
            n, nm = nt.nodes.new('ShaderNodeTexImage'), nt.nodes.new('ShaderNodeNormalMap')
            n.image = bpy.data.images.load(os.path.join(OUT, 'textures', d['textures'] + '-normal.webp'), check_existing=True)
            n.image.colorspace_settings.name = 'Non-Color'
            nt.links.new(n.outputs[0], nm.inputs[1])
            nt.links.new(nm.outputs[0], b.inputs['Normal'])
            o, sep = nt.nodes.new('ShaderNodeTexImage'), nt.nodes.new('ShaderNodeSeparateColor')
            o.image = bpy.data.images.load(os.path.join(OUT, 'textures', d['textures'] + '-orm.webp'), check_existing=True)
            o.image.colorspace_settings.name = 'Non-Color'
            nt.links.new(o.outputs[0], sep.inputs[0])
            nt.links.new(sep.outputs[1], b.inputs['Roughness'])
            nt.links.new(sep.outputs[2], b.inputs['Metallic'])
    else:
        mul.inputs[6].default_value = hexa(d['color'])
        b.inputs['Roughness'].default_value = d.get('roughness', 0.7)
    out = mul.outputs[2]
    if 'tint' in d:
        m2 = nt.nodes.new('ShaderNodeMix')
        m2.data_type, m2.blend_type = 'RGBA', 'MULTIPLY'
        m2.inputs[0].default_value = 1
        m2.inputs[7].default_value = hexa(d['tint'])
        nt.links.new(out, m2.inputs[6])
        out = m2.outputs[2]
    nt.links.new(out, b.inputs['Base Color'])


def picture(obj, path):
    xs = [obj.matrix_world @ v.co for v in obj.data.vertices]
    lo = [min(v[i] for v in xs) for i in range(3)]
    hi = [max(v[i] for v in xs) for i in range(3)]
    c = [(a + b) / 2 for a, b in zip(lo, hi)]
    size = max(hi[i] - lo[i] for i in range(3))
    for m in obj.data.materials:
        shown(m.name)
    F.use_gpu(bpy.context.scene, 32)
    F.world((0.45, 0.5, 0.6), 0.9)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy, sun.data.angle, sun.data.color = 4, 0.03, (1, 0.9, 0.75)
    sun.rotation_euler = (0.85, 0.2, 0.7)
    bpy.context.scene.collection.objects.link(sun)
    F.camera((c[0] + size * 1.0, c[1] - size * 1.7, c[2] + size * 0.62), c, 42)
    F.picture(path, (640, 560))


args = sys.argv[sys.argv.index('--') + 1 :]
folder = next((a.split('=', 1)[1] for a in args if a.startswith('--picture=')), None)
names = [a for a in args if not a.startswith('--')]
for name in list(scenery.ALL) if names == ['all'] else names:
    F.clear()
    obj = scenery.ALL[name]().finish()
    missing = [m.name for m in obj.data.materials if m.name not in LIB]
    assert not missing, f'{name}: {missing} not in library.json'
    if name not in scenery.NO_SHADE:
        build.shade(obj)
    path = os.path.join(OUT, 'models', 'canh-vat', name + '.glb')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_animations=False, export_skins=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True)
    print('SAVED', name, bake.triangles(obj), 'triangles', os.path.getsize(path) // 1024, 'KB')
    if folder:
        picture(obj, os.path.join(folder, name + '.png'))
