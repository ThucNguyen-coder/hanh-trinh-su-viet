"""Turns a model with many materials into one light mesh with one set of textures."""
import bpy
import numpy as np


def freeze(objects, name):
    """Applies the pose and joins everything."""
    deps = bpy.context.evaluated_depsgraph_get()
    out = []
    for o in objects:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(deps), depsgraph=deps)
        me.transform(o.matrix_world)
        n = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(n)
        out.append(n)
    bpy.ops.object.select_all(action='DESELECT')
    for o in out:
        o.select_set(True)
    bpy.context.view_layer.objects.active = out[0]
    if len(out) > 1:
        bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.vertex_groups.clear()
    return obj


def triangles(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


def simplify(obj, target):
    count = triangles(obj)
    if count <= target:
        return
    mod = obj.modifiers.new('less', 'DECIMATE')
    mod.ratio = target / count
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)


def _principled(mat):
    return next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')


def atlas(obj, size, normal=True, margin=6, glow=False):
    """Bakes colour, roughness+metal and normals to one texture each."""
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 1
    scene.cycles.device = 'CPU'
    scene.render.bake.margin = margin
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    me = obj.data
    old = me.uv_layers[0].name
    new = me.uv_layers.new(name='atlas')
    me.uv_layers.active = new
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.004, area_weight=0.3)
    bpy.ops.object.mode_set(mode='OBJECT')
    images = {}
    mats = [m for m in me.materials if m]
    for m in mats:  # existing textures must keep reading the old map
        nt = m.node_tree
        uv = nt.nodes.new('ShaderNodeUVMap')
        uv.uv_map = old
        for n in list(nt.nodes):
            if n.type == 'TEX_IMAGE' and not n.inputs[0].is_linked:
                nt.links.new(uv.outputs[0], n.inputs[0])
            if n.type == 'NORMAL_MAP':
                n.uv_map = old

    def bake(kind, how, data):
        img = bpy.data.images.new(obj.name + '_' + kind, size, size, alpha=False)
        img.colorspace_settings.name = 'Non-Color' if data else 'sRGB'
        for m in mats:
            node = m.node_tree.nodes.new('ShaderNodeTexImage')
            node.image = img
            m.node_tree.nodes.active = node
        bpy.ops.object.bake(type=how, margin=margin)
        images[kind] = img

    if normal:
        bake('normal', 'NORMAL', True)

    def emit(socket):
        for m in mats:
            nt, bsdf = m.node_tree, _principled(m)
            e = nt.nodes.get('bakeEmit') or nt.nodes.new('ShaderNodeEmission')
            e.name = 'bakeEmit'
            for l in list(e.inputs[0].links):
                nt.links.remove(l)
            if socket == 'orm':
                mix = nt.nodes.get('bakeOrm') or nt.nodes.new('ShaderNodeCombineColor')
                mix.name = 'bakeOrm'
                mix.inputs[0].default_value = 1
                for i, key in ((1, 'Roughness'), (2, 'Metallic')):
                    src = bsdf.inputs[key]
                    if src.is_linked:
                        nt.links.new(src.links[0].from_socket, mix.inputs[i])
                    else:
                        mix.inputs[i].default_value = src.default_value
                nt.links.new(mix.outputs[0], e.inputs[0])
            else:
                src = bsdf.inputs[socket]
                if src.is_linked:
                    nt.links.new(src.links[0].from_socket, e.inputs[0])
                else:
                    e.inputs[0].default_value = src.default_value
            out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
            nt.links.new(e.outputs[0], out.inputs[0])

    emit('Base Color')
    bake('color', 'EMIT', False)
    emit('orm')
    bake('orm', 'EMIT', True)

    mat = bpy.data.materials.new(obj.name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes['Principled BSDF']
    for key, img in images.items():
        img.pack()
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = img
        if key == 'color':
            nt.links.new(t.outputs[0], bsdf.inputs['Base Color'])
        elif key == 'orm':
            sep = nt.nodes.new('ShaderNodeSeparateColor')
            nt.links.new(t.outputs[0], sep.inputs[0])
            nt.links.new(sep.outputs[1], bsdf.inputs['Roughness'])
            nt.links.new(sep.outputs[2], bsdf.inputs['Metallic'])
        else:
            nm = nt.nodes.new('ShaderNodeNormalMap')
            nt.links.new(t.outputs[0], nm.inputs['Color'])
            nt.links.new(nm.outputs[0], bsdf.inputs['Normal'])
    me.materials.clear()
    me.materials.append(mat)
    me.polygons.foreach_set('material_index', np.zeros(len(me.polygons), int))
    me.uv_layers.remove(me.uv_layers[old])
    me.uv_layers[0].name = 'UVMap'
    print('ATLAS', obj.name, triangles(obj), 'triangles')
