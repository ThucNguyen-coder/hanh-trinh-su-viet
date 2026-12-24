"""blender -b --python preview.py -- <person> <out.png> [bust|full] [clip] [time] [armed] : quick look while designing."""
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy

import figure as F
import motion
import people

args = sys.argv[sys.argv.index('--') + 1 :]
name, out, view = args[:3]
F.clear()
t = time.time()
person, obj = people.PEOPLE[name](view == 'bust')
print('BUILT', round(time.time() - t, 1), 's; triangles', sum(len(p.vertices) - 2 for p in obj.data.polygons), 'materials', len(obj.data.materials))
if len(args) > 3:
    if person.sword:
        person.sword.hide_render = args[3] not in ('command', 'fight')
    motion.pose(person.rig, args[3], args[5] if len(args) > 5 else None, float(args[4]) if len(args) > 4 else 0.0)
eye = person.mark['joint-l-eye'][2]
F.use_gpu(bpy.context.scene, 40)
F.world((0.05, 0.045, 0.05), 1)
aim = (0, 0, eye - 0.13) if view == 'bust' else (0, 0, 0.95)
F.lamp((-1.6, -2.0, 2.7), aim, 95, 0.7, (1, 0.87, 0.72))
F.lamp((1.7, 1.2, 2.3), aim, 170, 0.5, (1, 0.45, 0.2))
F.lamp((-1.8, 1.0, 1.8), aim, 60, 0.6, (0.55, 0.7, 1))
F.lamp((1.8, -1.8, 1.2), aim, 22, 1.5, (0.75, 0.8, 1))
if view == 'bust':
    F.camera((0.55, -1.75, eye + 0.04), aim, 75)
    F.picture(out, (720, 900))
else:
    F.camera((1.9, -4.2, 1.35), aim, 72)
    F.picture(out, (640, 900))
