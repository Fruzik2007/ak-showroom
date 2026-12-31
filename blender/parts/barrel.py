"""Ствол, газовый блок, открытая газоотводная трубка, мушка, накладка, дульная муфта. Снаружи похоже, внутри условно."""
import math
import random

from mathutils import Matrix

from lib.core import (BARREL, FAST, PAINT, R_THREAD, RUBBER, STEEL, WOOD, Part, ccw, fillet, inset, slot)
from lib.craft import PI, away, facet, jag, lerp_table, ring, wrap
from .receiver import props

T, R = Matrix.Translation, Matrix.Rotation


def build_barrel():
    p = Part('barrel', pivot=(62, 0, 0))
    p.lathe([(58, 0), (58, 15), (74, 15, 1), (76, 12.4, 1), (290, 11.6), (380, 11.0), (418, 10.6), (420, 7.0), (445, 6.9), (445, 4.4), (430, 4.0), (430, 0)], BARREL, 36, rnd=0.4, rsegs=1)
    p.lathe([(421, 7.05), (443, 7.05)], BARREL, 36, relief=R_THREAD)
    # приваренная муфта
    p.lathe([(318, 10.8), (318, 14.6), (338, 14.6), (338, 10.8)], PAINT, 28, rnd=1.4)
    p.bead(ring(317.4, 12.2), 2.0, 731, 0.2, away())
    # пруток под стволом стянут с ним хомутом
    p.lathe([(240, 0), (240, 3.0), (402, 3.0), (404, 4.0), (412, 4.0), (413, 2.8), (413, 0)], STEEL, 14, center=(0, -17.2), rnd=0.6)
    o = fillet([(-11.9, 0, 11.9), (-11.9, 11.9, 11.9), (11.9, 11.9, 11.9), (11.9, 0, 11.9), (4.4, -20.6, 4.0), (-4.4, -20.6, 4.0)], 0, 5)
    k = next(i for i in range(len(o)) if o[i][0] < -8 and o[i - 1][0] < -8 and abs(o[i][1] + 5) < 8)
    p.clamp(356, o, 8.0, 0.9, screw_at=k, zone=FAST)
    return props(p, (1, 0, 0), 0.205, 4)


def build_gas_tube():
    """Открытая трубка: лёгкая вмятина сбоку, цвета побежалости даёт скин."""
    p = Part('gas_tube', pivot=(100, 0, 23))
    p.lathe([(100, 0), (100, 13.4), (112, 13.4, 1), (113, 11.8, 1), (150, 11.8), (170, 11.8), (190, 11.8), (258, 11.8), (258, 0)], BARREL, 32, center=(0, 22.5), rnd=0.8,
            shape=lambda a, x, r: r - (1.1 * math.exp(-((a - 2.5) / 0.4) ** 2 - ((x - 170) / 16) ** 2) if 11 < r < 12.5 else 0))
    p.bead(ring(113.4, 12.4, 0, 22.5), 1.7, 733, 0.2, away(0, 22.5))
    return props(p, (0.72, 1, 0), 0.155, 4)


def build_gas_block():
    p = Part('gas_block', pivot=(276, 0, 0))
    o = fillet([(253, -21), (284, -21, 8), (292, -10, 8), (292, 9, 9), (284, 19, 8), (277, 34, 9), (253, 37)], 0, 4)
    p.prism(o, -12.6, 12.6, PAINT, bevel=3.4, segs=3)
    p.lathe([(256, 11), (256, 15.6), (296, 15.0), (296, 11)], PAINT, 32, rnd=1.6)
    p.lathe([(274, 0), (274, 7.6), (286, 7.6), (287, 6.6), (287, 0)], FAST, 6, center=(0, 23.5), rnd=0.8)
    p.bead(ring(296.4, 12.6), 2.0, 743, 0.2, away())
    for s in (-1, 1):
        p.bead([(260, s * 12.8, 13.2), (289, s * 12.0, 12.6)], 2.1, 741 + s, 0.3, (0, s, 0.5))
        p.rivet((266, s * 12.4, 25), (0, s, 0), 3.4, 1.8, FAST)
        p.rivet((272, s * 14.8, -4), (0, s, 0), 3.4, 1.8, FAST)
    return props(p, (1, 0, 0), 0.265, 3)


def build_front_sight():
    p = Part('front_sight', pivot=(398, 0, 0))
    o = fillet([(373, -21.5, 6), (409, -21.5, 6), (414, -10, 6), (414, 10, 6), (405, 22, 9), (402.5, 41), (386, 42), (383, 22, 9), (373, 12, 6)], 0, 4)
    p.prism(o, -8.6, 8.6, PAINT, bevel=2.6, segs=3)
    p.lathe([(372, 10), (372, 15.2), (414, 15.2), (414, 10)], PAINT, 32, rnd=1.6)
    ear = [(-12.6, 58.5, 1.6), (-9.0, 58.5, 1.4), (-8.6, 44, 4), (8.6, 44, 4), (9.0, 58.5, 1.4), (12.6, 58.5, 1.6), (13.4, 44, 6), (8, 38, 3), (-8, 38, 3), (-13.4, 44, 6)]
    p.prism(fillet(ear, 0, 4), 385, 403, PAINT, plane='YZ', bevel=0.9)
    # мушка: винт с гайкой, вершина на линии прицеливания (z = 51,6)
    up = T((394, 0, 41)) @ R(-PI / 2, 4, 'Y')
    p.lathe([(0, 0), (0, 3.8), (4.6, 3.8), (4.6, 1.5), (10.2, 1.4), (10.6, 1.0), (10.6, 0)], FAST, 12, rnd=0.3, rsegs=1, m=up)
    for s in (-1, 1):
        p.bead([(376, s * 9.0, 13.2), (411, s * 9.0, 13.2)], 2.1, 745 + s, 0.3, (0, s, 0.5))
        p.rivet((392, s * 8.4, 28), (0, s, 0), 3.0, 1.6, FAST)
    return props(p, (1, 0, 0), 0.325, 2)


# накладка: x -> низ, полуширина
HG = {67: (-23.0, 20.0), 84: (-27.0, 21.4), 112: (-30.4, 22.6), 150: (-31.6, 23.0), 200: (-31.2, 22.6), 230: (-28.6, 21.8), 248: (-24.5, 20.6)}


def hg_sec(x):
    zb, w = lerp_table(HG, x)
    return [(-w + 8.5, zb), (w - 8.5, zb), (w, zb + 9.5), (w, 2.5), (w - 7.0, 13.5), (-w + 7.0, 13.5), (-w, 2.5), (-w, zb + 9.5)]


def hg_hull(x):
    """Сечение «дерево + трубка»: по нему идут скобы, хомут и лента."""
    zb, w = lerp_table(HG, x)
    r = [(w - 8.5, zb, 3), (w, zb + 9.5, 3), (w, 2.5, 3), (13.4, 15.5, 4), (12.2, 26, 7), (4, 35.0, 7)]
    return fillet(r + [(-q[0], *q[1:]) for q in reversed(r)], 0, 3)


def build_handguard():
    """Массивная деревянная накладка: ствол и открытая трубка лежат в ней, как в ложе."""
    p = Part('handguard', pivot=(160, 0, 0))
    rnd = random.Random(751)
    xs = [67, 72, 84, 98, 112, 131, 150, 175, 200, 216, 230, 242, 248]

    def body(q):
        rows = []
        for x in xs:
            j = [rnd.uniform(-0.45, 0.45) for _ in range(8)]
            rows.append([(x, a, b) for a, b in facet([(a + j[i], b + j[-i]) for i, (a, b) in enumerate(hg_sec(x))])])
        q.loft(rows, WOOD)
    p.solid(body, [lambda c: c.lathe([(40, 0), (40, 12.6), (300, 12.6), (300, 0)], segs=28), lambda c: c.lathe([(40, 0), (40, 12.0), (300, 12.0), (300, 0)], segs=28, center=(0, 22.5)),
                   lambda c: c.prism([(150, -40), (163, -28.4), (171, -40)], -30, -9, bevel=0, m=R(0.5, 4, 'X')),          # сколы на нижней кромке
                   lambda c: c.prism([(208, 6), (199, 11.6), (190, 20), (212, 20)], -26, -17.4, bevel=0),
                   lambda c: c.prism([(140, -13.4), (214, -11.2), (214, -10.7), (140, -12.2)], -30, -20.4, bevel=0)],         # трещина по волокну
            WOOD, bevel=1.1, segs=2, angle=28)
    for x0, x1 in ((64, 74), (242, 253)):
        p.prism(inset(ccw(hg_hull((x0 + x1) / 2)), -1.5), x0, x1, PAINT, plane='YZ', bevel=1.4, segs=2)
        for s in (-1, 1):
            p.rivet(((x0 + x1) / 2, s * (hg_sec(x0)[2][0] + 1.6), -7), (0, s, 0), 2.8, 1.6, FAST)
    wrap(p, hg_hull, 88, 134, 20, RUBBER, 752, 0.9, 0.5, skew=1.6)
    h = inset(ccw(hg_hull(205)), -0.4)
    k = next(i for i in range(len(h)) if h[i][0] < -19 and h[(i + 1) % len(h)][0] < -19 and abs(h[i][1] - h[(i + 1) % len(h)][1]) > 6)
    p.clamp(205, h, 10, 1.2, screw_at=k, zone=FAST)
    return props(p, (0.62, -1, 0), 0.145, 5)


def build_muzzle():
    """Толстая муфта с косым срезом: центр среза стоит в точке fx_muzzle. Только наружная оболочка."""
    p = Part('muzzle_default', pivot=(432, 0, 0))

    def body(q):
        q.lathe([(416, 7.2), (416, 13.6), (419, 14.8), (462, 14.8), (462, 8)], PAINT, 36, closed=True, rnd=0.6)
    cut = lambda c: c.prism([(432.5, 20), (465, -11.7), (490, -11.7), (490, 30), (432.5, 30)], -30, 30, bevel=0)
    slots = [lambda c, x=x: c.prism(slot(x, 0, 15, 4.4, math.radians(-46)), -30, 30, bevel=0) for x in (429, 438)]
    p.solid(body, [cut] + slots, PAINT, bevel=0.9, segs=2, angle=40)
    p.bead(ring(416.3, 12.6), 2.1, 755, 0.2, away())
    p.screw((424, -14.6, 0), (0, -1, 0), 2.6, 1.8, 'slot', roll=0.4)
    return props(p, (1, 0, 0), 0.41, 1)
