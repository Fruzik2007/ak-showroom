"""Вариант D: цельный. Тот же самодельный дух, но оружие собрано плотно и выглядит рабочим.

Правила: одна тёмная сталь, одно старое дерево, чёрная лента. Детали садятся друг в друга без щелей,
крепёж мелкий и по делу, силуэт массивный. Дизайн свой, чужая модель не повторяется.
"""
import math

from mathutils import Matrix, Vector

from lib.core import FAST, Part, ccw, circle, fillet, inset, rrect, slot, smooth
from parts.magazine import LEN, section, to3
from parts.receiver import arch

from . import shared as S
from .looks import BARE, CABLE, DARK, DARK2, LENS, OLDCOP, OLDWOOD, RAG, RET, TAPE, TAPEN
from .shared import PI, bead, jag, wrap
from .variants import inner, ring

T, R = Matrix.Translation, Matrix.Rotation
HW = 18.0


def props(p, d, dist, order):
    p.props = dict(explode_dir=list(d), explode_dist=dist, explode_order=order)
    return p


def receiver():
    p = Part('receiver')
    o = jag([(-207, -46, 8), (-130, -51, 6), (-64, -51, 2), (-61, -57, 2.5), (21, -57, 2.5), (25, -50, 3), (56, -49, 7), (67, -38, 5), (67, 9, 1), (-207, 9, 1)], 0.25, 34, 701, 4)
    p.solid(lambda q: q.prism(o, -HW, HW, bevel=4.6, segs=4),
            [lambda c: c.box(-192, 36, -15.4, 15.4, -9, 40, r=0, bevel=0), lambda c: c.prism(fillet([(-74, -3.5, 3), (31, -3.5, 3), (31, 30), (-74, 30)], 0, 3), -30, -10, bevel=0),
             lambda c: c.box(-116, -76, -4.5, 4.5, -70, -40, r=0, bevel=0)], DARK, bevel=0.5, segs=2, angle=50)
    p.box(33, 68, -15.6, 15.6, -34, 12, DARK2, bevel=1.2)
    for s in (-1, 1):
        y0, y1 = sorted((s * (HW - 0.6), s * (HW + 2.2)))
        # усиление горловины: один лист, обваренный по краю
        p.prism(jag([(-66, -53, 4), (24, -53, 4), (30, -40, 5), (30, -20, 5), (20, -11, 5), (-60, -11, 5), (-71, -22, 5), (-71, -42, 5)], 0.35, 22, 702 + s), y0, y1, DARK, bevel=1.0, segs=2)
        # выбитое ребро жёсткости сзади
        p.prism(fillet([(-196, -39), (-140, -41), (-136, -34), (-196, -31)], 2.6, 3), *sorted((s * (HW - 0.6), s * (HW + 1.3))), DARK, bevel=1.2, segs=3)
        yb = s * (HW + 1.6)
        bead(p, (-71, yb, -41), (-71, yb, -23), 1.7, 703 + s, 0.25)
        bead(p, (-58, yb, -11), (18, yb, -11), 1.7, 705 + s, 0.25)
        bead(p, (30.4, yb, -21), (30.4, yb, -39), 1.7, 707 + s, 0.25)
        bead(p, (67.4, s * 15, -36), (67.4, s * 15, 6), 2.0, 709 + s, 0.3)
        for x, z, r in ((54, -8, 3.6), (54, -36, 3.6), (40, -22, 3.2), (-197, -8, 3.6), (-184, -46 + 25, 3.2), (-126, -44, 3.0), (-82, -44, 3.0)):
            p.rivet((x, s * (HW - 0.1), z), (0, s, 0), r, 1.7, DARK2)
        for x, z in ((-61, -46), (20, -46), (-20, -18)):
            p.rivet((x, s * (HW + 2.0), z), (0, s, 0), 3.2, 1.7, DARK2)
    # фланец горловины и полка скобы
    p.box(-64, 24, -20.6, 20.6, -60, -56.4, DARK, bevel=0.9, r=1.4)
    p.box(-146, -58, -9, 9, -54.6, -50, DARK, bevel=0.9, r=1)
    return props(p, (0, 0, 0), 0.0, 0)


def cover():
    """Крышка сидит плотно, но видно, что её выгибали молотком."""
    p = Part('dust_cover', pivot=(-196, 0, 6))
    x0, x1 = -207.0, 68.0
    ribs = (-172, -148, -124, -100)
    xs = sorted({x0, -205, -201, -196, -190, -184, -60, -40, -10, 20, 44, 60, x1} | {c + d for c in ribs for d in (-7.5, -5, -2.6, 2.6, 5, 7.5)})
    rows = []
    for x in xs:
        h = 1.5 * max(math.exp(-((x - c) / 4.8) ** 4) for c in ribs)
        dent = -0.9 * math.exp(-((x + 30) / 26) ** 2)
        k = 1 - 0.52 * smooth(-184, -207, x) ** 1.5
        zt = 5 + (30.5 + h + dent) * k
        o = arch(HW + 0.9 + h * 0.5, 2.0, zt, 13.5 * k)
        i = arch(HW - 0.9 + h * 0.4, 2.0, zt - 1.8, 12.4 * k)
        rows.append([(x, a, b) for a, b in o] + [(x, a, b) for a, b in reversed(i)])
    m = T((0, 0, 6)) @ R(math.radians(0.7), 4, 'X') @ T((0, 0, -6))
    port = fillet([(-68, -4), (30, -4), (30, 21.5, 4), (-56, 21.5, 5), (-68, 13, 4)], 0, 3)
    p.solid(lambda q: q.loft(rows, caps=True, m=m), [lambda c: c.prism(port, -34, -6, bevel=0)], DARK, bevel=0.45, segs=2, angle=50)
    p.prism(arch(HW - 0.4, -4, 19.6, 8), -207.5, -203, DARK, plane='YZ', bevel=0.9)
    p.box(-210, -204, -5, 5, 5, 13, DARK2, bevel=1.2, r=2)
    return props(p, (-0.12, 1, 0), 0.135, 3)


def rail():
    p = Part('rail', pivot=(-58, 0, 34))
    S.rail_bar(p, -122, 16, DARK2, 711, 11.8)
    p.box(-124, 18, -9.6, 9.6, 31.5, 38, DARK, bevel=0.9)
    for s in (-1, 1):
        for a, b, k in ((-122, -92, 0), (-66, -40, 1), (-12, 15, 2)):
            bead(p, (a, s * 10.0, 34.8), (b, s * 10.0, 34.8), 1.9, 712 + k + 4 * s, 0.3)
    return props(p, (0, 1, 0), 0.215, 1)


def rear():
    p = Part('rear_sight', pivot=(80, 0, 40))
    o = fillet([(63, 5, 1), (110, 5, 2), (111, 22, 4), (104, 35, 6), (84, 38.5, 5), (63, 40.5, 2)], 0, 4)
    p.prism(o, -15.5, 15.5, DARK, bevel=3.2, segs=3)
    p.prism(fillet([(-9, 37), (9, 37), (9.4, 50, 1.4), (3.2, 50, 0.6), (0, 45.5), (-3.2, 50, 0.6), (-9.4, 50, 1.4)], 0, 2), 70, 73.2, DARK2, plane='YZ', bevel=0.5)
    p.prism([(73, 39), (88, 37), (73, 46)], -1.8, 1.8, DARK2, bevel=0.4)
    for s in (-1, 1):
        p.rivet((78, s * 15.4, 22), (0, s, 0), 3.4, 1.8, DARK2)
        bead(p, (66, s * 15.6, 8), (107, s * 15.6, 8), 1.9, 715 + s, 0.3)
    return props(p, (0.15, 1, 0), 0.15, 2)


def trigger():
    p = Part('trigger', pivot=(-94, 0, -47))
    S.trigger(p, [(-60, -1), (-65, -3, 5), (-68, -25, 11), (-80, -36, 11), (-108, -35, 11), (-119, -23, 10), (-121, -3, 5), (-127, -1)], DARK, 3.2, 14.5, zb=-52)
    return props(p, (0, -1, 0), 0.09, 6)


def selector():
    y = -HW - 0.4
    p = Part('selector', pivot=(-160, y, -4))
    o = fillet([(-169, -5, 7), (-162, 3.5, 7), (-150, 1.5, 4), (-96, -1.6, 2.5), (-95, -8.8, 2.5), (-150, -8.0, 4), (-162, -13, 7)], 0, 4)
    p.prism(o, y - 2.6, y, DARK2, bevel=0.6)
    p.prism(fillet([(-104, -8.2), (-95.4, -8.8), (-96, -1.4), (-104, -1.0)], 1.4, 3), y - 9.5, y - 1, DARK2, bevel=1.0)
    p.screw((-162, y - 2.2, -5), (0, -1, 0), 4.6, 2.6, 'slot', zone=FAST, roll=0.6)
    return props(p, (0, 0, 1), 0.10, 2)


def grip():
    p = Part('grip', pivot=(-132, 0, -56))
    ss = [-9, 0, 8, 20, 34, 48, 62, 76, 86, 92, 95, 96]
    ww = [52, 50, 46, 42, 41, 42, 42, 43, 46, 47, 45, 41]
    tt = [32, 32, 31, 30, 31, 32, 32.5, 32.5, 33.5, 34, 33, 29]

    def sec(w, t):
        return fillet(S.cham(w, t, 9), 5, 2)
    n = 40
    p.loft([[S.grip_pos(s + (a * -0.42 if s < 4 else 0), a, b) for a, b in S.resample(sec(w, t), n)] for s, w, t in zip(ss, ww, tt)], OLDWOOD)
    wrap(p, sec(42.4, 32.4), 22, 70, 17, TAPE, 721, 0.8, 0.5, pos=S.grip_pos, skew=1.6)
    p.screw(S.grip_pos(95.5, 0, 0), (S.GA.x, 0, S.GA.y), 5, 2.0, 'slot', roll=0.5, washer=8)
    return props(p, (-0.35, -1, 0), 0.10, 5)


def barrel():
    p = Part('barrel', pivot=(62, 0, 0))
    p.lathe([(58, 0), (58, 15), (74, 15, 1), (76, 12.4, 1), (290, 11.6), (380, 11.0), (418, 10.6), (420, 7.4), (445, 7.2), (445, 4.4), (430, 4.0), (430, 0)], DARK2, 36, rnd=0.4, rsegs=1)
    p.lathe([(318, 10.8), (318, 14.6), (338, 14.6), (338, 10.8)], DARK, 28, rnd=1.4)
    S.scales(p, ring(317.4, 12.0), 1.9, 731, 2.8)
    # пруток под стволом
    p.lathe([(240, 0), (240, 3.0), (402, 3.0), (404, 4.0), (412, 4.0), (413, 2.8), (413, 0)], DARK2, 14, center=(0, -17.2), rnd=0.6)
    return props(p, (1, 0, 0), 0.205, 4)


def gas():
    p = Part('gas_tube', pivot=(100, 0, 23))
    p.lathe([(100, 0), (100, 13.4), (112, 13.4, 1), (113, 11.8, 1), (258, 11.8), (258, 0)], OLDCOP, 32, center=(0, 22.5), rnd=0.8,
            shape=lambda a, x, r: r - (0.8 * math.exp(-((a - 4.9) / 0.5) ** 2) if 11 < r < 12.5 else 0))
    return props(p, (0.72, 1, 0), 0.155, 4)


def block():
    p = Part('gas_block', pivot=(276, 0, 0))
    o = fillet([(253, -21, 5), (284, -21, 5), (292, -10, 4), (292, 9, 5), (284, 19, 8), (277, 34, 6), (253, 37, 4)], 0, 4)
    p.prism(o, -12.6, 12.6, DARK, bevel=3.6, segs=3)
    p.lathe([(256, 11), (256, 15.6), (296, 15.0), (296, 11)], DARK, 32, rnd=1.6)
    p.lathe([(274, 0), (274, 7.6), (286, 7.6), (287, 6.6), (287, 0)], FAST, 6, center=(0, 23.5), rnd=0.8)
    for s in (-1, 1):
        bead(p, (260, s * 13.0, 13.0), (289, s * 12.2, 12.4), 1.9, 741 + s, 0.3)
        p.rivet((266, s * 12.4, 25), (0, s, 0), 3.4, 1.8, DARK2)
        p.rivet((272, s * 14.8, -4), (0, s, 0), 3.4, 1.8, DARK2)
    return props(p, (1, 0, 0), 0.265, 3)


def front():
    p = Part('front_sight', pivot=(398, 0, 0))
    o = fillet([(373, -21.5, 4), (409, -21.5, 4), (414, -10, 4), (414, 10, 4), (405, 22, 8), (402.5, 41, 2), (386, 42, 2), (383, 22, 8), (373, 12, 4)], 0, 4)
    p.prism(o, -8.6, 8.6, DARK, bevel=2.6, segs=3)
    p.lathe([(372, 10), (372, 15.2), (414, 15.2), (414, 10)], DARK, 32, rnd=1.6)
    ear = [(-12.6, 58.5, 1.6), (-9.0, 58.5, 1.4), (-8.6, 44, 4), (8.6, 44, 4), (9.0, 58.5, 1.4), (12.6, 58.5, 1.6), (13.4, 44, 6), (8, 38, 3), (-8, 38, 3), (-13.4, 44, 6)]
    p.prism(fillet(ear, 0, 4), 385, 403, DARK, plane='YZ', bevel=0.9)
    up = T((394, 0, 41)) @ R(-PI / 2, 4, 'Y')
    p.lathe([(0, 0), (0, 3.8), (4.6, 3.8), (4.6, 1.6), (13.5, 1.5), (14, 0)], FAST, 12, rnd=0.3, m=up)
    for s in (-1, 1):
        bead(p, (376, s * 9.2, 13.0), (411, s * 9.2, 13.0), 1.9, 745 + s, 0.3)
        p.rivet((392, s * 8.4, 28), (0, s, 0), 3.0, 1.6, DARK2)
    return props(p, (1, 0, 0), 0.325, 2)


def lerp_table(tab, x):
    """Плавная интерполяция по таблице {x: (значения)}."""
    ks = sorted(tab)
    x = max(ks[0], min(ks[-1], x))
    for a, b in zip(ks, ks[1:]):
        if a <= x <= b:
            t = (x - a) / (b - a)
            return [p + (q - p) * t for p, q in zip(tab[a], tab[b])]


def facet(poly, k=3):
    """Каждая грань сечения делится на k частей: у всех сечений одно число точек."""
    out = []
    for i in range(len(poly)):
        a, b = Vector(poly[i]), Vector(poly[(i + 1) % len(poly)])
        out += [tuple(a.lerp(b, j / k)) for j in range(k)]
    return out


# накладка: x -> низ, полуширина
HG = {67: (-23.0, 20.0), 84: (-27.0, 21.4), 112: (-30.4, 22.6), 150: (-32.5, 23.0), 200: (-31.6, 22.6), 230: (-28.6, 21.8), 248: (-24.5, 20.6)}


def hg_sec(x):
    zb, w = lerp_table(HG, x)
    return [(-w + 8.5, zb), (w - 8.5, zb), (w, zb + 9.5), (w, 2.5), (w - 7.0, 13.5), (-w + 7.0, 13.5), (-w, 2.5), (-w, zb + 9.5)]


def hg_hull(x):
    """Сечение «дерево + трубка»: по нему идут скобы, хомут и лента."""
    zb, w = lerp_table(HG, x)
    r = [(w - 8.5, zb, 3), (w, zb + 9.5, 3), (w, 2.5, 3), (13.4, 15.5, 4), (12.2, 26, 7), (4, 35.0, 7)]
    return fillet(r + [(-q[0], *q[1:]) for q in reversed(r)], 0, 3)


def handguard():
    """Массивная деревянная накладка: ствол и трубка лежат в ней, как в ложе."""
    p = Part('handguard', pivot=(160, 0, 0))
    rnd = S.random.Random(751)
    xs = [67, 72, 84, 98, 112, 131, 150, 175, 200, 216, 230, 242, 248]

    def body(q):
        rows = []
        for x in xs:
            j = [rnd.uniform(-0.45, 0.45) for _ in range(8)]
            rows.append([(x, a, b) for a, b in facet([(a + j[i], b + j[-i]) for i, (a, b) in enumerate(hg_sec(x))])])
        q.loft(rows, OLDWOOD)
    p.solid(body, [lambda c: c.lathe([(40, 0), (40, 12.6), (300, 12.6), (300, 0)], segs=28), lambda c: c.lathe([(40, 0), (40, 12.0), (300, 12.0), (300, 0)], segs=28, center=(0, 22.5))],
            OLDWOOD, bevel=1.1, segs=2, angle=28)
    for x0, x1 in ((64, 74), (242, 253)):
        p.prism(inset(ccw(hg_hull((x0 + x1) / 2)), -1.5), x0, x1, DARK, plane='YZ', bevel=1.4, segs=2)
        for s in (-1, 1):
            p.rivet(((x0 + x1) / 2, s * (hg_sec(x0)[2][0] + 1.6), -7), (0, s, 0), 2.8, 1.6, DARK2)
    wrap(p, hg_hull, 88, 134, 20, TAPE, 752, 0.9, 0.5, skew=1.6)
    p.clamp(222, inset(ccw(hg_hull(222)), -0.4), 10, 1.2, screw_at=0, zone=DARK2)
    return props(p, (0.62, -1, 0), 0.145, 5)


def muzzle():
    """Толстая муфта с косым срезом. Только наружная оболочка."""
    p = Part('muzzle_default', pivot=(432, 0, 0))

    def body(q):
        q.lathe([(416, 7), (416, 13.6), (419, 14.8), (464, 14.8), (464, 8)], DARK, 36, closed=True, rnd=0.6)
    cut = lambda c: c.prism([(438, 20), (470, -11.5), (490, -11.5), (490, 30), (438, 30)], -30, 30, bevel=0)
    slots = [lambda c, x=x: c.prism(slot(x, 0, 15, 4.4, math.radians(-46)), -30, 30, bevel=0) for x in (433, 442)]
    p.solid(body, [cut] + slots, DARK, bevel=0.9, segs=2, angle=40)
    S.scales(p, ring(416.4, 12.6), 2.0, 755, 2.9)
    return props(p, (1, 0, 0), 0.41, 1)


def mag():
    p = Part('magazine', pivot=(-21.5, 0, -45))
    S.mag_curved(p, DARK, 70, 27.5, r=6.5)
    for s in (-1, 1):
        for a in (-17, 0.5, 18):
            S.arc_rib(p, a, s * 13.7, 32, 176, 9.5, 1.9, DARK)
    S.mag_weld(p, 34.6, -9.6, 30, 178, 1.6, 761)
    S.mag_weld(p, 34.6, 9.6, 30, 178, 1.6, 762)
    S.mag_floor(p, DARK2, 77, 34, 6.5)
    p.box(-63, -55, -7.5, 7.5, -77, -58, DARK2, bevel=1.4, r=2)
    return props(p, (0.18, -1, 0), 0.105, 1)


def tape():
    p = Part('mag_tape', pivot=(-21.5, 0, -45))
    o = section(71.4, 31.2, 7.5, 4)
    pos = lambda s, a, b: to3(s, a, b)
    wrap(p, o, 104, 148, 21, TAPE, 765, 0.8, 0.5, pos=pos, skew=1.8)
    return props(p, (0.18, -1, 0), 0.105, 1)


# приклад: x -> верх, низ, полутолщина, фаска
ST = {-198: (5, -47, 15.8, 4), -226: (3, -46.5, 16.6, 5), -248: (-2, -45, 17.0, 6), -268: (-4.5, -45.5, 17.2, 7), -286: (-4.5, -50, 17.4, 7), -300: (-4, -60, 17.6, 7.5), -314: (-3.4, -77, 17.8, 8),
      -328: (-3, -93, 17.8, 8), -346: (-3.2, -105, 17.8, 8), -372: (-4, -116, 17.8, 8), -410: (-6, -128, 17.6, 7.5), -446: (-8.5, -138, 17.2, 7)}


def st_sec(x):
    t, b, w, c = lerp_table(ST, x)
    return [(-w + c * 0.8, b), (w - c * 0.8, b), (w, b + c), (w, t - c), (w - c * 0.8, t), (-w + c * 0.8, t), (-w, t - c), (-w, b + c)]


def stock():
    """Весло из толстой доски: шейка заходит в коробку, железные накладки держат её на болтах."""
    p = Part('stock_wood', pivot=(-205, 0, -24))
    rnd = S.random.Random(771)

    def body(q):
        rows = []
        for x in sorted(ST, reverse=True):
            j = [rnd.uniform(-0.55, 0.55) for _ in range(8)]
            rows.append([(x, a, b) for a, b in facet([(a + j[i] * 0.6, b + j[-i]) for i, (a, b) in enumerate(st_sec(x))])])
        q.loft(rows, OLDWOOD)
    p.solid(body, [lambda c: c.prism([(-405, 0), (-396, -11.5), (-384, 0)], -30, -9, bevel=0, m=R(0.05, 4, 'X')), lambda c: c.prism([(-372, -126), (-358, -103), (-350, -118)], -40, -12, bevel=0),
                   lambda c: c.prism([(-446, -62.5), (-376, -58.5), (-376, -58.1), (-446, -61.2)], -30, -14.5, bevel=0)], OLDWOOD, bevel=1.2, segs=2, angle=28)
    # железо на шейке
    for s in (-1, 1):
        p.prism(jag([(-204, -40, 2), (-246, -37, 8), (-254, -24, 8), (-246, -10, 8), (-204, -5, 2)], 0.3, 22, 772 + s), *sorted((s * 16.6, s * 19.4)), DARK, bevel=0.9, segs=2)
        p.screw((-217, s * 19.2, -23), (0, s, 0), 4.8, 3.0, 'hex', roll=0.4)
        p.screw((-240, s * 19.2, -24), (0, s, 0), 4.4, 2.0, 'slot', roll=1.1)
        # стяжка поперёк полотна
        p.prism(jag([(-351, -13, 3), (-335, -13, 3), (-335, -88, 3), (-351, -95, 3)], 0.3, 22, 775 + s), *sorted((s * 17.0, s * 20.0)), DARK, bevel=0.8, segs=2)
        for z in (-21, -52, -82):
            p.rivet((-343, s * 19.8, z), (0, s, 0), 3.4, 1.8, DARK2)
    wrap(p, st_sec, -290, -258, 19, TAPE, 777, 0.9, 0.5, skew=1.6)
    # затыльник
    p.prism(jag([(-453, -141, 4), (-445, -141, 2), (-441.5, -5, 2), (-449, -4, 4)], 0.3, 30, 778), -19.4, 19.4, DARK, bevel=2.0, segs=3)
    for z in (-30, -114):
        p.screw((-450.6 - (z + 30) * -0.03, 0, z), (-1, 0, 0), 5, 2, 'slot', roll=z)
    for s in (-1, 1):
        p.prism(jag([(-449, -136, 2), (-424, -128, 6), (-421, -20, 6), (-446, -9, 2)], 0.4, 24, 780 + s), *sorted((s * 17.0, s * 19.4)), DARK, bevel=0.9, segs=2)
        for z in (-32, -74, -116):
            p.screw((-433, s * 19.2, z), (0, s, 0), 3.8, 1.6, 'slot', roll=z * 0.7)
    return props(p, (-1, 0, 0), 0.13, 3)


AXIS = S.AXIS


def build_sight():
    """Голограф-коробка: стенки от планки до козырька, линза в раме, батарейный отсек приварен к борту."""
    p = Part('sight')
    o = [(-15.0, -10.5), (-15.0, 2.0, 3.2), (-12, 5.2, 2.5), (12, 5.2, 2.5), (15.0, 2.0, 3.2), (15.0, -10.5), (11.6, -10.5), (11.6, 0.2, 1.0), (-11.6, 0.2, 1.0), (-11.6, -10.5)]
    p.prism(fillet(o, 0, 3), -36, 36, DARK, plane='YZ', bevel=0.9)
    for s in (-1, 1):
        p.prism(fillet([(s * 15.0, -10.8), (s * 15.0, -8.0), (s * 9.6, -7.0), (s * 9.6, -9.0)], 0.6, 2), -32, 32, DARK, plane='YZ', bevel=0.5)
    # поддон под корпусом
    p.box(-28, 34, -28.6, 28.6, 3.6, 8.4, DARK, bevel=1.2, r=1.4)
    # стенки
    for s in (-1, 1):
        side = jag([(-27, 5, 3), (33, 5, 3), (37, 44, 4), (33, 52.6, 2), (-20, 57.6, 2), (-26, 46, 5)], 0.25, 26, 801 + s, 3)
        p.prism(side, *sorted((s * 25.4, s * 28.8)), DARK, bevel=1.0, segs=2)
        for x, z in ((-16, 47), (25, 43)):
            p.screw((x, s * 28.6, z), (0, s, 0), 3.4, 2.2, 'hex', roll=x)
        bead(p, (-18, s * 28.6, 57.2), (32, s * 28.8, 52.4), 1.5, 803 + s, 0.2)
        bead(p, (-24, s * 28.8, 8.2), (30, s * 28.8, 8.2), 1.5, 806 + s, 0.2)
    # козырёк
    hood = T((7, 0, 56.0)) @ R(math.radians(5.4), 4, 'Y')
    p.prism(jag([(-31, -30.4, 3), (32, -30.4, 4), (32, 30.4, 4), (-31, 30.4, 3)], 0.3, 26, 811), -1.5, 1.5, DARK, plane='XY', bevel=0.8, segs=2, m=hood)
    # рама линзы
    win = fillet([(-22.2, 12.0, 3), (-22.6, 45.4, 4), (22.4, 46.0, 4), (22.2, 12.0, 3)], 0, 3)
    p.prism(rrect(0, 30.2, 52, 47, 3, 2), -2, 9, DARK, plane='YZ', holes=[win], bevel=1.2, segs=2)
    # излучатель: ниже линии прицеливания
    p.prism(fillet([(-30, 5), (-6, 5), (-6, 10), (-14, 13, 2), (-30, 13, 2)], 1, 2), -15, 15, DARK2, bevel=1.0)
    p.lathe([(-14, 0), (-14, 3.0), (-9.5, 3.0), (-9, 2.2), (-9, 0)], CABLE, 14, center=(0, 11.2), rnd=0.5)
    for y in (-10, 10):
        p.screw((-24, y, 12.8), (0, 0, 1), 2.2, 1.2, 'slot', roll=y)
    # батарейный отсек на правом борту
    p.box(3, 33, -41, -28, 9.5, 24, DARK2, bevel=1.6, r=2.4, segs=3)
    wrap(p, rrect(-34.4, 16.7, 14.6, 15.8, 2.6, 2), 17, 30, 12, TAPEN, 815, 0.6, n=36, skew=0.6)
    for x in (9,):
        p.screw((x, -40.8, 16.8), (0, -1, 0), 2.6, 1.3, 'slot', roll=x)
    p.sweep(S.spline([(4, -35, 19), (-6, -34, 19.5), (-18, -31.5, 17), (-30, -29.5, 13), (-33, -22, 9.5), (-27, -13, 9)], 6), 1.05, CABLE, segs=8)
    # барашек и ответный болт
    p.lathe([(-20, 0), (-20, 3.0), (20, 3.0), (20, 0)], FAST, 12, m=T((-15, 0, -4.4)) @ S.ROT_Y)
    p.lathe([(0, 3), (0, 9.0), (1.8, 9.0), (1.8, 3)], FAST, 22, rnd=0.4, m=T((-15, -15.0, -4.4)) @ S.ROT_Y)
    S.wing_nut(p, (-15, -16.8, -4.4), roll=0.62, k=1.0, zone=DARK2)
    p.screw((-15, 15.0, -4.4), (0, 1, 0), 5.0, 3.6, 'hex', roll=0.2, washer=7.6)
    p.screw((22, -15.0, -4.0), (0, -1, 0), 3.8, 2.6, 'hex', roll=0.8, washer=5.6)
    g = Part('lens')
    g.prism(inset(ccw(win), -0.6), 2.4, 3.8, LENS, plane='YZ', bevel=0.3, segs=1)
    return p, g, S.reticle()


def build():
    return [receiver(), cover(), rail(), rear(), trigger(), selector(), grip(), barrel(), gas(), block(), front(), handguard(), muzzle(), mag(), tape(), stock()] + inner()
