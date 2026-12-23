"""Изогнутый ребристый магазин с окнами, пружина, патроны."""
import math

import bpy
from mathutils import Matrix, Vector

from lib.core import (BRASS, FAST, MAG, PAINT, R_TAPE, RUBBER, STEEL, Part, circle, empty, fillet, slot, smooth)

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


def build_magazine():
    p = Part('magazine', pivot=(-21.5, 0, -45))
    L, W = 66.0, 25.0
    base = subdiv(section(L, W, 5.0, 4), 8.5)
    ins = subdiv(section(L - 3.4, W - 3.4, 3.6, 4), 8.5)
    n = min(len(base), len(ins))
    ribs = [104, 118, 132, 146, 160, 172]
    ss = [0, 1.2, 8, 24, 40, 56, 72, 88, 97]
    for r in ribs:
        ss += [r - 4.6, r - 2.6, r, r + 2.6, r + 4.6]
    ss = sorted(set([s for s in ss if s < LEN - 2] + [LEN]))

    def shell(q):
        out = []
        for s in ss:
            g = max([math.exp(-((s - r) / 3.0) ** 4) for r in ribs] + [0])
            rows = []
            for a, y in base:
                side = smooth(6.0, 10.5, abs(y)) * smooth(L / 2 + 0.5, L / 2 - 9, abs(a))
                back = smooth(L / 2 - 6, L / 2, abs(a)) if a > 0 else 0
                gg = 1.25 * g * max(side, back * 0.8)
                k = 1 - (0.03 if s == 0 else 0)
                yy = (y + math.copysign(gg * side, y)) * k
                aa = (a + (gg * back if a > 0 else 0)) * k
                rows.append(to3(s, aa, yy))
            out.append(rows)
        q.loft(out, MAG)

    def cavity(c):
        rr = []
        for s in [-12, 10, 40, 70, 100, 130, 160, 183]:
            rr.append([to3(s, a, y) for a, y in ins])
        c.loft(rr, MAG)

    def window(s, ln, w):
        def f(c):
            ct, t, nn = frame(s)
            ang = math.atan2(nn.y, nn.x)
            c.prism(slot(ct.x - 2 * nn.x, ct.y - 2 * nn.y, ln, w, ang, 6), -40, 40, bevel=0)
        return f
    p.solid(shell, [cavity, window(34, 34, 9.5), window(53, 34, 9.5), window(72, 34, 9.5), window(91, 34, 9.5)], MAG, bevel=0.4, segs=1, angle=48)

    # гребень на задней стенке и пята
    for a, w in ((-L / 2 - 0.6, 7.0), (L / 2 + 0.4, 5.0)):
        rr = []
        for s in [30, 34, 60, 90, 120, 150, 178, 182]:
            h = 1.9 if 32 < s < 180 else 0.3
            q = [(a - h, -w / 2 + 1), (a - h, w / 2 - 1), (a, w / 2), (a + h, w / 2 - 1), (a + h, -w / 2 + 1), (a, -w / 2)]
            rr.append([to3(s, u, v) for u, v in q])
        p.loft(rr, MAG)
    pl = subdiv(section(L + 6, W + 5, 6.0, 4), 60)
    rr = []
    for s, k in ((LEN - 1.0, 0.985), (LEN - 0.2, 1.0), (LEN + 4.2, 1.0), (LEN + 5.4, 0.975)):
        rr.append([to3(s, a * k, y * k) for a, y in pl])
    p.loft(rr, PAINT)
    c, t, nn = frame(LEN + 5.2)
    p.screw((c.x, 0, c.y), (t.x, 0, t.y), 4.2, 2.0, 'slot', roll=0.4)
    # зацеп и упор защёлки
    p.box(-58.6, -53.5, -6, 6, -72, -58, STEEL, bevel=1.0, r=1.4)
    p.box(9.5, 14.8, -7, 7, -58, -49, STEEL, bevel=1.0, r=1.4)
    p.props = dict(explode_dir=[0.18, -1.0, 0.0], explode_dist=0.105, explode_order=1)
    return p


def build_tape():
    """Изолента на магазине: отдельная деталь, уезжает вместе с ним."""
    p = Part('mag_tape', pivot=(-21.5, 0, -45))
    L, W = 66.0, 25.0
    base = subdiv(section(L + 1.6, W + 3.6, 6.0, 4), 9)
    for j, (s0, w, sk) in enumerate(((106, 19, 3.2), (119, 19, -2.6), (133, 18, 1.8))):
        rr = []
        for ds, g in ((0, -1.4), (0.5, 0.0), (w * 0.5, 0.35), (w - 0.5, 0.0), (w, -1.4)):
            row = []
            for i, (a, y) in enumerate(base):
                q = Vector((a, y))
                q = q + q.normalized() * (g + 0.25 * j)
                row.append(to3(s0 + ds + sk * a / L * 2 + 0.4 * math.sin(i * 1.7 + j), q.x, q.y))
            rr.append(row)
        p.loft(rr, RUBBER, R_TAPE, caps=False)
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
    p.props = dict(explode_dir=[0.05, -1.0, 0.0], explode_dist=0.032, explode_order=1)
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
