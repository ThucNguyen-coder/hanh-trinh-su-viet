"""Assembles one figure: person, clothes, skin, one mesh per material, baked shade."""
import math
import os

import bpy
import numpy as np
from mathutils import Vector

import body as B
import textures as T
from bl_ext.user_default.mpfb.services.humanservice import HumanService

FINGERS = [f'{n}_0{i}_{s}' for n in ('thumb', 'index', 'middle', 'ring', 'pinky') for i in (1, 2, 3) for s in 'lr']


def clear():
    for block in (bpy.data.objects, bpy.data.meshes, bpy.data.materials, bpy.data.images, bpy.data.armatures, bpy.data.actions, bpy.data.lights, bpy.data.cameras, bpy.data.curves):
        for item in list(block):
            block.remove(item)
    T._materials.clear()


def skin_material(folder, tone=(1, 1, 1), contrast=1.0, stubble=0.0, person=None):
    """The CC0 skin photo, toned for people who live outdoors."""
    file = next(f for f in os.listdir(folder) if f.endswith('.png'))
    image = bpy.data.images.load(os.path.join(folder, file))
    image.scale(1024, 1024)
    px = np.empty(1024 * 1024 * 4, np.float32)
    image.pixels.foreach_get(px)
    px = px.reshape(1024, 1024, 4)
    c = px[..., :3]
    grey = c.mean(-1, keepdims=True)
    soft = B.blur(grey[::4, ::4, 0], 5, 5).repeat(4, 0).repeat(4, 1)[..., None]
    c = c + (grey - soft) * contrast
    c = np.clip(c * np.array(tone), 0, 1)
    out = bpy.data.images.new('skin_color', 1024, 1024, alpha=False)
    px[..., :3], px[..., 3] = c, 1
    out.pixels.foreach_set(px.ravel())
    out.pack()
    bpy.data.images.remove(image)
    pores = 0.5 * T.noise(1024, 128, 3, 11) + 0.5 * T.noise(1024, 32, 4, 12)
    mat = bpy.data.materials.new('skin')
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    shader = nodes['Principled BSDF']
    a, n, m = nodes.new('ShaderNodeTexImage'), nodes.new('ShaderNodeTexImage'), nodes.new('ShaderNodeNormalMap')
    a.image = out
    n.image = T._image('skin_normal', T.normal_map(pores, 1.6), True)
    links.new(a.outputs[0], shader.inputs['Base Color'])
    links.new(n.outputs[0], m.inputs['Color'])
    links.new(m.outputs[0], shader.inputs['Normal'])
    shader.inputs['Roughness'].default_value = 0.48
    if person.fine:
        shader.inputs['Subsurface Weight'].default_value = 0.22
        shader.inputs['Subsurface Radius'].default_value = (1.0, 0.35, 0.18)
        shader.inputs['Subsurface Scale'].default_value = 0.012
    return mat


def add_skin(person, material, keep, eye='brown'):
    """Only skin that can be seen stays; the rest would poke through the clothes."""
    src = person.mesh
    used = [f for f in person.faces if all(person.is_body[i] for i in f)]
    names = np.array(person.bones)
    ok = np.isin(names[person.main], keep['bones'])
    if keep.get('above'):
        ok |= (person.co[:, 2] > keep['above']) & (np.abs(person.co[:, 0]) < keep.get('width', 0.12))
    me = src.data
    uv = me.uv_layers[0].data
    faces, uvs, remap = [], [], {}
    for p in me.polygons:
        v = tuple(p.vertices)
        if all(person.is_body[i] for i in v) and any(ok[i] for i in v):
            faces.append([remap.setdefault(i, len(remap)) for i in v])
            uvs += [tuple(uv[k].uv) for k in p.loop_indices]
    ids = np.array(list(remap))
    obj = B.add_mesh(person, 'skin', person.co[ids], faces, np.zeros((len(ids), 2)), person.w[ids], material)
    obj.data.uv_layers[0].data.foreach_set('uv', np.array(uvs).ravel())
    before = set(bpy.data.objects)
    HumanService.add_mhclo_asset(os.path.join(B.ASSETS, 'eyes', 'high-poly' if person.fine else 'low-poly', ('high-poly' if person.fine else 'low-poly') + '.mhclo'), src, asset_type='Eyes', subdiv_levels=0)
    HumanService.add_mhclo_asset(os.path.join(B.ASSETS, 'eyelashes', 'eyelashes02', 'eyelashes02.mhclo'), src, asset_type='Eyelashes', subdiv_levels=0)
    for o in set(bpy.data.objects) - before:
        lash = 'lash' in o.name
        o.data.materials.clear()
        if lash:
            person.parts.append(o)
            lash_mat = T.plain('lash', (0.05, 0.035, 0.03), 0.7)
            tex = lash_mat.node_tree.nodes.new('ShaderNodeTexImage')
            tex.image = bpy.data.images.load(os.path.join(B.ASSETS, 'eyelashes', 'eyelashes02', 'eyelashes02.png'))
            lash_mat.node_tree.links.new(tex.outputs[1], lash_mat.node_tree.nodes['Principled BSDF'].inputs['Alpha'])
            o.data.materials.append(lash_mat)
            if not person.fine:
                person.parts.pop()
                bpy.data.objects.remove(o)
                continue
        else:
            mat = bpy.data.materials.new('eye')
            mat.use_nodes = True
            tex = mat.node_tree.nodes.new('ShaderNodeTexImage')
            tex.image = bpy.data.images.load(os.path.join(B.ASSETS, 'eyes', 'materials', f'{eye}_eye.png'))
            mat.node_tree.links.new(tex.outputs[0], mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
            if person.fine:  # the outer shell of the eye is clear
                mat.node_tree.links.new(tex.outputs[1], mat.node_tree.nodes['Principled BSDF'].inputs['Alpha'])
            mat.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.08
            o.data.materials.append(mat)
            person.parts.append(o)
        for g in [g for g in o.vertex_groups if g.name not in person.bones]:
            o.vertex_groups.remove(g)


def report(person):
    count = {}
    for o in person.parts:
        key = o.name.split('.')[0]
        count[key] = count.get(key, 0) + sum(len(p.vertices) - 2 for p in o.data.polygons)
    print('PARTS', sorted(count.items(), key=lambda x: -x[1]))


def join(person, name):
    report(person)
    weapon = _join(person, person.weapon, name + '_weapon') if person.weapon else None
    if weapon:
        weapon.hide_render = True
    obj = _join(person, person.parts, name)
    bpy.data.objects.remove(person.mesh)
    person.rig.name = name + '_rig'
    person.body, person.sword = obj, weapon
    return obj


def _join(person, parts, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:
        for m in [m for m in o.modifiers]:
            o.modifiers.remove(m)
        o.parent = None
        layer = o.data.uv_layers
        while len(layer) > 1:
            layer.remove(layer[-1])
        if layer:
            layer[0].name = 'UVMap'
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = name
    mod = obj.modifiers.new('rig', 'ARMATURE')
    mod.object = person.rig
    obj.parent = person.rig
    return obj


# ------------------------------------------------------------------ pictures


def use_gpu(scene, samples):
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'OPTIX'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == 'OPTIX'
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'GPU'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'


def lamp(at, target, energy, size, color):
    data = bpy.data.lights.new('lamp', 'AREA')
    data.energy, data.size, data.color = energy, size, color
    obj = bpy.data.objects.new('lamp', data)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = at
    obj.rotation_euler = (Vector(target) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    return obj


def camera(at, target, lens, fstop=None):
    scene = bpy.context.scene
    data = bpy.data.cameras.new('camera')
    data.lens = lens
    obj = bpy.data.objects.new('camera', data)
    scene.collection.objects.link(obj)
    obj.location = at
    obj.rotation_euler = (Vector(target) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    if fstop:
        data.dof.use_dof = True
        data.dof.focus_distance = (Vector(target) - Vector(at)).length - 0.09
        data.dof.aperture_fstop = fstop
    scene.camera = obj


def world(color, strength=1.0):
    w = bpy.data.worlds.new('world')
    bpy.context.scene.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (*color, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = strength


def picture(path, size, transparent=False):
    r = bpy.context.scene.render
    r.resolution_x, r.resolution_y, r.resolution_percentage = *size, 100
    r.film_transparent = transparent
    r.image_settings.file_format = 'PNG'
    r.filepath = path
    bpy.ops.render.render(write_still=True)
