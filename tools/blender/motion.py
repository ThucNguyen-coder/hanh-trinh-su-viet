"""Movement clips keyed by code. Angles are in degrees, in the person's own axes.

swing: forward/back of a limb, out: away from the body, bend: elbow or knee.
"""
import math

import bpy
from mathutils import Matrix, Quaternion, Vector

FPS = 30
STEP = 3  # one key every 3 frames is enough, the game interpolates
X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))


def rot(axis, degrees):
    return Quaternion(axis, math.radians(degrees))


class Pose:
    def __init__(self, rig):
        self.rig, self.turn, self.shift = rig, {}, Vector((0, 0, 0))

    def set(self, bone, q):
        self.turn[bone] = q
        return self

    def spine(self, lean=0, twist=0, side=0):
        for b in ('spine_01', 'spine_02', 'spine_03'):
            self.set(b, rot(X, lean / 3) @ rot(Z, twist / 3) @ rot(Y, side / 3))
        return self

    def head(self, nod=0, turn=0, tilt=0):
        self.set('neck_01', rot(X, nod * 0.4) @ rot(Z, turn * 0.4))
        return self.set('head', rot(X, nod * 0.6) @ rot(Z, turn * 0.6) @ rot(Y, tilt))

    def toward(self, bone, direction, degrees):
        b = self.rig.data.bones[bone]
        d = (b.tail_local - b.head_local).normalized()
        return rot(d.cross(Vector(direction)).normalized(), degrees)

    def line(self, bone):
        b = self.rig.data.bones[bone]
        return (b.tail_local - b.head_local).normalized()

    def arm(self, s, swing=0, out=8, bend=15, across=0, twist=0, wrist=0):
        """out is measured from the body: 0 hangs straight down."""
        k = 1 if s == 'l' else -1
        b = self.rig.data.bones['upperarm_' + s]
        d = b.tail_local - b.head_local
        rest = math.degrees(math.atan2(abs(d.x), -d.z))
        self.set('upperarm_' + s, rot(Z, -k * across) @ rot(X, -swing) @ rot(Y, k * (rest - out)) @ rot(d.normalized(), k * twist))
        upper, fore = d.normalized(), self.line('lowerarm_' + s)
        self.set('lowerarm_' + s, rot(upper.cross(fore).normalized(), bend - math.degrees(upper.angle(fore))))
        return self.set('hand_' + s, self.toward('hand_' + s, (0, -1, 0), wrist))

    def leg(self, s, swing=0, out=2, bend=0, foot=0):
        k = 1 if s == 'l' else -1
        self.set('thigh_' + s, rot(X, -swing) @ rot(Y, -k * out))
        self.set('calf_' + s, rot(X, bend))
        return self.set('foot_' + s, rot(X, -foot + swing - bend))

    def grip(self, s, amount=1.0):
        k = 1 if s == 'l' else -1
        palm = Vector((-0.7 * k, 0, -0.7))
        for f in ('index', 'middle', 'ring', 'pinky'):
            for i, deg in ((1, 62), (2, 78), (3, 45)):
                self.set(f'{f}_0{i}_{s}', self.toward(f'{f}_0{i}_{s}', palm, deg * amount))
        for i, deg in ((1, 12), (2, 28), (3, 30)):
            self.set(f'thumb_0{i}_{s}', self.toward(f'thumb_0{i}_{s}', palm + Vector((0, 0.4, 0)), deg * amount))
        return self

    def cape(self, back=0, wave=0):
        for i, b in enumerate(('cape_01', 'cape_02', 'cape_03')):
            self.set(b, rot(X, back * (0.3, 0.35, 0.35)[i]) @ rot(Y, wave * (0.2, 0.4, 0.7)[i]))
        return self

    def apply(self):
        for p in self.rig.pose.bones:
            p.rotation_mode = 'QUATERNION'
            rest = p.bone.matrix_local.to_quaternion()
            p.rotation_quaternion = rest.inverted() @ self.turn.get(p.name, Quaternion()) @ rest
            p.location = (0, 0, 0)
        pelvis = self.rig.pose.bones['pelvis']
        pelvis.location = pelvis.bone.matrix_local.to_quaternion().inverted() @ self.shift
        return self


def base(rig, armed, t, breath=1.0):
    """Relaxed standing; `t` runs 0..1 through a loop."""
    w = math.sin(2 * math.pi * t)
    p = Pose(rig)
    p.spine(lean=-1.5 + 1.0 * w * breath).head(nod=1.5 * math.sin(2 * math.pi * t + 0.6), turn=3 * math.sin(2 * math.pi * t))
    p.leg('l', swing=4, out=5, bend=3).leg('r', swing=-3, out=7, bend=2)
    p.arm('l', swing=2, out=15 + w, bend=22).arm('r', swing=0, out=15 + w, bend=20)
    p.grip('l', 0.35).grip('r', 0.35).cape(3 + 2 * w, 2 * math.cos(2 * math.pi * t))
    if armed == 'spear':
        p.arm('r', swing=8, out=17, bend=78 + w).grip('r', 0.95)
    if armed == 'hilt':
        p.arm('l', swing=-14, out=24, bend=62 + w, across=-10).grip('l', 0.8)
    return p


def idle(rig, armed, t):
    return base(rig, armed, t)


def talk(rig, armed, t):
    a, b = math.sin(2 * math.pi * t), math.sin(4 * math.pi * t + 0.7)
    p = base(rig, armed, t)
    p.head(nod=4 * b, turn=5 * a).spine(lean=1 + 1.5 * b, twist=4 * a)
    if armed != 'spear':
        p.arm('r', swing=26 + 9 * b, out=16 + 6 * a, bend=66 + 16 * b, twist=-12, wrist=8 * a).grip('r', 0.2 + 0.1 * b)
    else:
        p.arm('l', swing=22 + 8 * b, out=16, bend=62 + 12 * a).grip('l', 0.25)
    return p


def command(rig, armed, t):
    a = math.sin(2 * math.pi * t)
    p = base(rig, armed, t)
    p.leg('l', swing=17, out=5, bend=10).leg('r', swing=-14, out=7, bend=3)
    p.shift = Vector((0, 0, -0.018))
    p.spine(lean=5, twist=14 + 2 * a).head(nod=-4, turn=-10)
    return p.arm('r', swing=88 + 4 * a, out=14, bend=6).grip('r', 0.15).cape(16 + 3 * a, 5 * a)


def bow(rig, armed, t):
    a = math.sin(2 * math.pi * t)
    p = base(rig, None, t)
    p.spine(lean=17 + 1.5 * a).head(nod=15)
    for s in 'lr':
        p.arm(s, swing=52, out=16, bend=72, across=24, twist=20).grip(s, 0.7)
    return p


def walk(rig, armed, t):
    a, c = math.sin(2 * math.pi * t), math.cos(2 * math.pi * t)
    p = Pose(rig)
    p.shift = Vector((0, 0, -0.022 + 0.014 * math.cos(4 * math.pi * t)))
    p.spine(lean=3, twist=-6 * a).head(nod=-1, turn=4 * a)
    p.leg('l', swing=25 * a + 2, bend=6 + 44 * max(0, c) ** 1.5, foot=8 * a).leg('r', swing=-25 * a + 2, bend=6 + 44 * max(0, -c) ** 1.5, foot=-8 * a)
    p.arm('l', swing=-20 * a, out=13, bend=22).arm('r', swing=20 * a, out=13, bend=22)
    if armed == 'spear':
        p.arm('r', swing=8 + 4 * a, out=17, bend=78)
    return p.grip('l', 0.4).grip('r', 0.95 if armed == 'spear' else 0.4).cape(15 + 4 * c, 5 * a)


def fight(rig, armed, t):
    """Raise, strike, recover."""
    up = math.sin(math.pi * min(1, t / 0.45)) if t < 0.45 else 0
    hit = math.sin(math.pi * (t - 0.35) / 0.5) if 0.35 < t < 0.85 else 0
    p = base(rig, None, t)
    p.shift = Vector((0, -0.05 * hit, -0.05 - 0.05 * hit))
    p.leg('l', swing=28 + 10 * hit, bend=30 + 12 * hit, out=6).leg('r', swing=-20 - 6 * hit, bend=14, out=9)
    p.spine(lean=6 + 16 * hit - 8 * up, twist=22 * up - 24 * hit).head(nod=-6, turn=-10 * up + 12 * hit)
    p.arm('r', swing=55 + 95 * up + 5 * hit, out=22, bend=50 + 35 * up - 38 * hit, across=-10 * up + 24 * hit).grip('r', 1)
    return p.arm('l', swing=34 - 20 * hit, out=34, bend=58).grip('l', 0.7).cape(14 + 12 * hit, 8 * up)


def row(rig, armed, t):
    """Pushing an oar while standing, as on river boats."""
    a = math.sin(2 * math.pi * t)
    p = base(rig, None, t)
    p.shift = Vector((0, -0.05 * a, -0.03))
    p.leg('l', swing=20, bend=16 + 8 * a).leg('r', swing=-16, bend=8 - 4 * a)
    p.spine(lean=14 + 13 * a).head(nod=-8 - 5 * a)
    for s in 'lr':
        p.arm(s, swing=52 + 20 * a, out=11, bend=52 - 28 * a, across=9).grip(s, 1)
    return p


def haul(rig, armed, t):
    """Lifting and driving a post down."""
    a = math.sin(2 * math.pi * t)
    p = base(rig, None, t)
    p.shift = Vector((0, 0, -0.07 + 0.05 * a))
    p.leg('l', swing=24, bend=34 - 14 * a, out=8).leg('r', swing=8, bend=30 - 14 * a, out=10)
    p.spine(lean=24 - 18 * a).head(nod=6 - 10 * a)
    for s in 'lr':
        p.arm(s, swing=62 + 48 * a, out=10, bend=44, across=14).grip(s, 1)
    return p


def kneel(rig, armed, t):
    """On one knee, head low: oath, wound or mourning."""
    a = math.sin(2 * math.pi * t)
    p = base(rig, None, t)
    leg = (rig.data.bones['calf_l'].head_local - rig.data.bones['foot_l'].head_local).length
    p.shift = Vector((0, 0.05, -leg * 0.985))
    p.leg('l', swing=88, bend=86, out=6).leg('r', swing=6, bend=92, out=6, foot=-40)
    p.spine(lean=16 + 1.5 * a).head(nod=22 + 2 * a)
    p.arm('l', swing=34, out=12, bend=40).arm('r', swing=30, out=10, bend=98, across=26).grip('r', 0.9)
    return p.cape(-4, 0)


def sit(rig, armed, t):
    a = math.sin(2 * math.pi * t)
    p = base(rig, None, t)
    thigh = (rig.data.bones['thigh_l'].head_local - rig.data.bones['calf_l'].head_local).length
    p.shift = Vector((0, 0, -thigh * 0.93))
    p.leg('l', swing=86, bend=84, out=11).leg('r', swing=86, bend=84, out=11)
    p.spine(lean=-1 + a).head(nod=3 * a, turn=5 * a)
    for s in 'lr':
        p.arm(s, swing=24, out=17, bend=56)
    return p.cape(-2, 0)


CLIPS = {'idle': (idle, 4.0), 'talk': (talk, 4.0), 'command': (command, 3.0), 'bow': (bow, 4.0), 'walk': (walk, 1.1), 'fight': (fight, 1.6), 'row': (row, 2.4), 'haul': (haul, 2.0), 'kneel': (kneel, 4.0), 'sit': (sit, 4.0)}


def pose(rig, clip, armed=None, t=0.0):
    CLIPS[clip][0](rig, armed, t).apply()
    bpy.context.view_layer.update()


def record(rig, clips, armed=None):
    """One action per clip, each on its own muted track, so glTF exports them by name."""
    bpy.context.scene.render.fps = FPS
    rig.animation_data_create()
    for name in clips:
        make, seconds = CLIPS[name]
        action = bpy.data.actions.new(name)
        rig.animation_data.action = action
        frames = max(2, round(seconds * FPS / STEP))
        last = {}
        for k in range(frames + 1):
            make(rig, armed, (k / frames) % 1.0).apply()
            for p in rig.pose.bones:
                q = p.rotation_quaternion
                if p.name in last and last[p.name].dot(q) < 0:
                    q = p.rotation_quaternion = -q
                last[p.name] = q.copy()
                p.keyframe_insert('rotation_quaternion', frame=k * STEP)
                if p.name == 'pelvis':
                    p.keyframe_insert('location', frame=k * STEP)
        track = rig.animation_data.nla_tracks.new()
        track.name = name
        track.strips.new(name, 0, action)
        track.mute = True
        rig.animation_data.action = None
