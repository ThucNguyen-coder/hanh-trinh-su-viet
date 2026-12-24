"""blender -b --python figures.py -- <job>...   Jobs:

  game:<person>             animated model for the game (.glb)
  crowd:<person>:<clip>     one light, posed figure for crowds (.glb, single texture)
  portrait:<person>         close-up picture shown beside the dialogue (.webp)
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy

import bake
import figure as F
import motion
import people

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'apps', 'web', 'public', 'assets'))

ARMED = {'ngo-quyen': 'hilt', 'duong-dinh-nghe': 'hilt', 'kieu-cong-tien': 'hilt', 'hoang-thao': 'hilt', 'linh-viet': 'spear', 'linh-han': 'spear'}
CLIPS = {
    'ngo-quyen': ('idle', 'talk', 'command', 'walk', 'bow', 'kneel'),
    'duong-dinh-nghe': ('idle', 'talk', 'command', 'walk', 'fight'),
    'kieu-cong-tien': ('idle', 'talk', 'command', 'bow'),
    'duong-thi': ('idle', 'talk', 'bow', 'walk', 'kneel'),
    'luu-cung': ('idle', 'talk', 'sit', 'command'),
    'tieu-ich': ('idle', 'talk', 'bow'),
    'hoang-thao': ('idle', 'talk', 'command', 'bow', 'fight'),
    'nghia-binh': ('idle', 'talk', 'walk', 'bow', 'fight', 'row', 'haul', 'kneel'),
    'tuong': ('idle', 'talk', 'walk', 'bow', 'fight', 'row', 'haul', 'kneel'),
    'linh-viet': ('idle', 'talk', 'walk', 'command'),
    'linh-han': ('idle', 'talk', 'walk', 'command'),
    'lao-chai': ('idle', 'talk', 'row', 'bow'),
    'may': ('idle', 'talk', 'row', 'walk', 'haul'),
}


def save_glb(path, objects, animated=False):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.hide_set(False)
        o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_image_format='WEBP', export_image_quality=78, export_yup=True, export_apply=False,
        export_animations=animated, export_animation_mode='NLA_TRACKS', export_frame_step=motion.STEP, export_force_sampling=True, export_optimize_animation_size=True,
        export_skins=animated, export_all_influences=False, export_morph=False, export_tangents=False, export_vertex_color='NONE', export_extras=False,
    )
    print('SAVED', os.path.basename(path), round(os.path.getsize(path) / 1024), 'KB')


def game(name):
    person, obj = people.PEOPLE[name](False)
    motion.record(person.rig, CLIPS[name], ARMED.get(name))
    parts = [person.rig, obj] + ([person.sword] if person.sword else [])
    save_glb(os.path.join(ROOT, 'models', 'nhan-vat', name + '.glb'), parts, animated=True)


def crowd(name, clip):
    person, obj = people.PEOPLE[name](False)
    motion.pose(person.rig, clip, ARMED.get(name) if clip == 'idle' else None, 0.25 if clip in ('walk', 'fight') else 0.1)
    parts = [obj] + ([person.sword] if person.sword and clip == 'fight' else [])
    flat = bake.freeze(parts, name + '-' + clip)
    bake.simplify(flat, 6500)
    bake.atlas(flat, 512)
    save_glb(os.path.join(ROOT, 'models', 'doan-quan', f'{name}-{clip}.glb'), [flat])


LOOK = {  # turn of the body, of the head, colour of the rim light
    'ngo-quyen': (12, -6, (1, 0.42, 0.16)), 'duong-dinh-nghe': (-10, 8, (1, 0.6, 0.3)), 'kieu-cong-tien': (22, -16, (0.5, 0.55, 1)), 'duong-thi': (-14, 10, (1, 0.6, 0.35)),
    'luu-cung': (8, 0, (1, 0.7, 0.3)), 'tieu-ich': (-16, 10, (0.8, 0.75, 1)), 'hoang-thao': (16, -10, (0.45, 0.65, 1)), 'nghia-binh': (-12, 8, (1, 0.55, 0.28)),
    'tuong': (14, -10, (1, 0.5, 0.25)), 'linh-viet': (10, -6, (1, 0.55, 0.3)), 'linh-han': (-12, 6, (0.45, 0.6, 1)), 'lao-chai': (14, -8, (1, 0.72, 0.42)), 'may': (-14, 10, (1, 0.62, 0.36)),
}


def portrait(name):
    person, obj = people.PEOPLE[name](True)
    turn, head, rim = LOOK[name]
    p = motion.base(person.rig, ARMED.get(name) if ARMED.get(name) != 'spear' else None, 0.1)
    p.head(nod=2, turn=head).apply()
    person.rig.rotation_euler.z = turn * 3.14159 / 180
    bpy.context.view_layer.update()
    eye = person.mark['joint-l-eye'][2]
    F.use_gpu(bpy.context.scene, 96)
    F.world((0.07, 0.065, 0.075), 1)
    aim = (0, 0, eye - 0.1)
    F.lamp((-1.3, -1.9, eye + 0.75), aim, 74, 0.7, (1, 0.88, 0.74))
    F.lamp((1.5, 1.2, eye + 0.6), aim, 190, 0.5, rim)
    F.lamp((-1.7, 1.0, eye + 0.3), aim, 75, 0.6, (0.6, 0.72, 1))
    F.lamp((1.7, -1.6, eye - 0.3), aim, 26, 1.5, (0.95, 0.78, 0.66))
    F.lamp((0.1, -2.4, eye + 0.05), aim, 7, 0.25, (1, 1, 1))  # a spark in the eyes
    F.camera((0.0, -2.2, eye + 0.02), aim, 82)
    path = os.path.join(ROOT, 'chan-dung', name + '.webp')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    r = bpy.context.scene.render
    F.picture(path[:-5] + '.png', (720, 900), transparent=True)
    r.image_settings.file_format = 'WEBP'
    r.image_settings.color_mode = 'RGBA'
    r.image_settings.quality = 88
    bpy.data.images['Render Result'].save_render(path)
    os.remove(path[:-5] + '.png')
    print('SAVED', os.path.basename(path), round(os.path.getsize(path) / 1024), 'KB')


if __name__ == '__main__':
    for job in sys.argv[sys.argv.index('--') + 1 :]:
        kind, *args = job.split(':')
        F.clear()
        {'game': game, 'crowd': crowd, 'portrait': portrait}[kind](*args)
