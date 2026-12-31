"""Изогнутый сварной магазин, лента, пружина, патроны."""
import math
import random

import bpy
from mathutils import Matrix, Vector

from lib.core import BRASS, FAST, MAG, PAINT, RUBBER, STEEL, Part, fillet
from lib.craft import resample, wrap

R = 330.0
TOP = Vector((-21.5, -31.0))
LEN = 186.0


def frame(s):
    """Точка и оси на дуге магазина: s в мм от верха."""
    f = s / R
    c = Vector((TOP.x + R * (1 - math.cos(f)), TOP.y - R * math.sin(f)))
    t = Vector((math.sin(f), -math.cos(f)))
    n = Vector((math.cos(f), math.sin(f)))
    return c, t, n


def to3(s, a, y):
    c, _, n = frame(s)
    return (c.x + n.x * a, y, c.y + n.y * a)


def section(L, W, r, n=5):
    return fillet([(-L / 2, -W / 2), (L / 2, -W / 2), (L / 2, W / 2), (-L / 2, W / 2)], r, n)


def subdiv(poly, maxd):
    out = []
    for i in range(len(poly)):
        a, b = Vector(poly[i]), Vector(poly[(i + 1) % len(poly)])
        k = max(1, math.ceil((b - a).length / maxd))
        for j in range(k):
            out.append(tuple(a.lerp(b, j / k)))
    return out


def arc_rib(p, a, y, s0, s1, w, h, zone):
    """Продольное ребро на стенке: полоса, приваренная снаружи."""
    n = 12
    sg = math.copysign(1, y)
    rows = []
    for k in range(n + 1):
        s = s0 + (s1 - s0) * k / n
        e = h if 0 < k < n else 0.2
        rows.append([to3(s, a - w / 2, y), to3(s, a - w / 4, y + sg * e), to3(s, a + w / 4, y + sg * e), to3(s, a + w / 2, y), to3(s, a, y - sg * 1.0)])
    p.loft(rows, zone)


def build_magazine():
    """Короб из двух половин: гнутые борта, рёбра-полосы, два шва по задней кромке."""
    p = Part('magazine', pivot=(-21.5, 0, -45))
    L, W = 70.0, 27.5
    n = 44
    rnd = random.Random(760)
    ss = [LEN * k / 18 for k in range(19)]
    dent = [(rnd.uniform(0.25, 0.9) * LEN, rnd.uniform(-22, 22), rnd.choice((-1, 1)), rnd.uniform(0.5, 1.0)) for _ in range(7)]

    def wall(l, w, r, k):
        rows = []
        for s in ss:
            row = []
            for a, y in resample(section(l, w, r, 3), n):
                d = sum(h * math.exp(-((s - s0) / 11) ** 2 - ((a - a0) / 9) ** 2) for s0, a0, sg, h in dent if sg * y > 0) * k     # вмятины от молотка
                row.append(to3(s, a, y - math.copysign(d, y) if abs(y) > w * 0.4 else y))
            rows.append(row)
        return rows
    p.loft(wall(L, W, 6.5, 1), MAG, inner=wall(L - 3.6, W - 3.6, 5.0, 0.6))
    for s in (-1, 1):
        for a in (-17, 0.5, 18):
            arc_rib(p, a, s * 13.5, 32, 176, 9.5, 2.1, MAG)
        p.bead([to3(30 + 148 * k / 24, 34.4, s * 9.6) for k in range(25)], 1.9, 761 + s, 0.4, (1, s * 0.4, 0.2))
        for a, q in ((-26.5, 40), (-26.5, 170), (9.2, 170)):
            c = to3(q, a, s * 13.6)
            p.rivet(c, (0, s, 0), 2.4, 1.3, FAST, 8)
    pl = subdiv(section(77, 34, 6.5, 3), 60)
    p.loft([[to3(q, a * k, y * k) for a, y in pl] for q, k in ((LEN - 1, 0.98), (LEN, 1.0), (LEN + 5, 1.0), (LEN + 6, 0.975))], MAG)
    c, t, _ = frame(LEN + 5.8)
    p.screw((c.x, 0, c.y), (t.x, 0, t.y), 4.2, 2.0, 'slot', roll=0.4)
    p.box(-62, -55, -7.5, 7.5, -77, -60, STEEL, bevel=1.4, r=2)
    p.props = dict(explode_dir=[0.18, -1.0, 0.0], explode_dist=0.105, explode_order=1)
    return p


def build_tape():
    """Лента на магазине: отдельная деталь, уезжает вместе с ним."""
    p = Part('mag_tape', pivot=(-21.5, 0, -45))
    wrap(p, section(71.4, 31.6, 7.5, 4), 104, 148, 21, RUBBER, 765, 0.8, 0.5, pos=to3, skew=1.8, n=40)
    p.props = dict(explode_dir=[0.18, -1.0, 0.0], explode_dist=0.105, explode_order=1)
    return p


def build_mag_spring():
    p = Part('mag_spring', pivot=(-21.5, 0, -45))
    n = 9
    path = []
    s0, s1 = 171.0, 183.5
    k = 16
    for i in range(n * k + 1):
        t = i / (n * k)
        a = 2 * math.pi * n * t
        q = 0.45
        x = math.copysign(abs(math.cos(a)) ** q, math.cos(a)) * 25
        y = math.copysign(abs(math.sin(a)) ** q, math.sin(a)) * 7.6
        path.append(to3(s0 + (s1 - s0) * t, x, y))
    p.sweep(path, 0.65, STEEL, segs=4, dens=0.5)
    # подаватель
    o = subdiv(section(56, 19, 4, 3), 60)
    p.loft([[to3(s, a * k2, y * k2) for a, y in o] for s, k2 in ((166.4, 0.94), (167.4, 1), (170, 1), (171, 0.96))], PAINT, dens=0.6)
    p.props = dict(explode_dir=[1.0, -0.7, 0.0], explode_dist=0.105, explode_order=1)     # уходит вперёд из-под магазина, на свободное место
    return p


ROUND_PROF = [(-27.0, 0), (-27.0, 5.5), (-25.5, 5.6), (-25.0, 4.7), (-24.0, 4.8), (-23.3, 5.6), (6.5, 5.25), (9.5, 4.2), (13.05, 4.05),
              (17, 3.8), (22, 2.9), (26, 1.3), (27.5, 0)]


def build_round_mesh(name='round_00', segs=9):
    p = Part(name)
    p.lathe([q for q in ROUND_PROF], BRASS, segs, rnd=0.0)
    for f in p.bm.faces:
        if f.calc_center_median().x > 13.0:
            f[p.zl] = STEEL
    return p


def build_shell():
    p = Part('shell')
    prof = [(-19, 0), (-19, 5.6), (-17.6, 5.6), (-17.2, 4.7), (-16.3, 4.7), (-15.6, 5.6), (13, 5.2), (15.5, 4.2), (19, 4.1), (19, 3.6), (6, 3.6), (6, 0)]
    p.lathe(prof, BRASS, 11)
    return p


def rounds(coll):
    """30 патронов в шахматном порядке. Одна общая сетка, отдельные узлы."""
    first = build_round_mesh().finish(coll)
    obs = []
    for i in range(30):
        s = 7.0 + 5.35 * i
        y = 4.35 if i % 2 else -4.35
        c, t, n = frame(s)
        ob = first if i == 0 else bpy.data.objects.new(f'round_{i:02d}', first.data)
        ob.location = Vector((c.x - 1.0 * n.x, y, c.y - 1.0 * n.y)) * 0.001
        ob.rotation_mode = 'QUATERNION'
        ob.rotation_quaternion = Matrix.Rotation(-math.atan2(n.y, n.x), 4, 'Y').to_quaternion()
        if i:
            coll.objects.link(ob)
        ob['explode_dir'] = [-0.76, -1.5, 0.0]
        ob['explode_dist'] = 0.105
        ob['explode_order'] = 1
        obs.append(ob)
    return obs
