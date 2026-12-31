"""Ствольная коробка, крышка, планка, целик, спуск, переводчик, рукоятка.

Коробка согнута из листа и обварена вручную. Швы здесь простые валики: чешуя запекается в карту нормалей.
"""
import math
import random

from mathutils import Matrix, Vector

from lib.core import (BARREL, FAST, PAINT, RUBBER, STEEL, WOOD, Part, fillet, rrect, smooth)
from lib.craft import cham, jag, resample, wrap

T, R = Matrix.Translation, Matrix.Rotation
HW = 18.0          # полуширина коробки
X0, X1 = -207.0, 67.0


def props(p, d, dist, order):
    p.props = dict(explode_dir=[float(v) for v in d], explode_dist=dist, explode_order=order)
    return p


def arch(hw, z0, z1, r, n=7):
    """Дуга крышки от правого борта к левому (замкнутая снизу отрезком)."""
    pts = [(-hw, z0), (-hw, (z0 + z1 - r) / 2), (-hw, z1 - r)]
    for k in range(1, n):
        a = math.pi - math.pi / 2 * k / n
        pts.append((-hw + r + r * math.cos(a), z1 - r + r * math.sin(a)))
    pts += [(-hw + r, z1), (0, z1 + 0.4), (hw - r, z1)]
    for k in range(1, n):
        a = math.pi / 2 - math.pi / 2 * k / n
        pts.append((hw - r + r * math.cos(a), z1 - r + r * math.sin(a)))
    pts += [(hw, z1 - r), (hw, (z0 + z1 - r) / 2), (hw, z0)]
    return pts


def build_receiver():
    p = Part('receiver')
    o = fillet([(X0, -46, 8), (-130, -51, 14), (-65, -51, 3), (-59, -57, 7), (20, -57, 7), (26, -50, 4), (56, -49, 8), (X1, -38, 8), (X1, 9), (X0, 9)], 0, 4)
    p.solid(lambda q: q.prism(o, -HW, HW, bevel=4.4, segs=4),
            [lambda c: c.box(-192, 36, -15.4, 15.4, -9, 40, r=0, bevel=0),                                            # полость под раму
             lambda c: c.prism(fillet([(-78, -3.5, 3), (31, -3.5, 3), (31, 30), (-78, 30)], 0, 3), -30, -10, bevel=0),   # окно выброса
             lambda c: c.box(-116, -76, -4.5, 4.5, -70, -40, r=0, bevel=0),                                           # щель спуска
             lambda c: c.box(-58, 15, -14.7, 14.7, -70, -4, r=0, bevel=0)], PAINT, bevel=0.5, segs=2, angle=50)       # горловина
    # вкладыш ствола и направляющие рамы
    p.box(33, 68, -15.6, 15.6, -34, 12, STEEL, bevel=1.2, dens=0.8)
    for s in (-1, 1):
        p.box(-186, 30, *sorted((s * 11.8, s * 15.6)), *((-7.0, -5.2) if s < 0 else (1.6, 3.4)), STEEL, bevel=0.3, segs=1, r=0.3, dens=0.5)
    for s in (-1, 1):
        out = (0, s, 0)
        # усиление горловины: лист внахлёст, обваренный по краю
        p.prism(jag([(-66, -53, 4), (24, -53, 4), (30, -40, 5), (30, -20, 5), (20, -11, 5), (-60, -11, 5), (-71, -22, 5), (-71, -42, 5)], 0.35, 22, 702 + s),
                *sorted((s * (HW - 0.6), s * (HW + 2.2))), PAINT, bevel=1.0, segs=2)
        # выбитое ребро жёсткости сзади
        p.prism(fillet([(-196, -39), (-140, -41), (-136, -34), (-196, -31)], 2.6, 3), *sorted((s * (HW - 0.6), s * (HW + 1.3))), PAINT, bevel=1.2, segs=3)
        yb = s * (HW + 1.2)
        p.bead([(-71.4, yb, -42), (-71.4, yb, -22), (-60, yb, -10.8), (20, yb, -10.8), (30.4, yb, -20.5), (30.4, yb, -40)], 2.0, 703 + s, 0.3, out)
        p.bead([(X1 + 0.3, s * 16.6, -38), (X1 + 0.3, s * 17.2, 6)], 2.3, 709 + s, 0.3, (0.7, s * 0.7, 0))
        p.bead([(-57, s * (HW + 0.4), -56.2), (18, s * (HW + 0.4), -56.2)], 1.9, 713 + s, 0.3, (0, s * 0.8, -0.6))
        for x, z, r in ((54, -8, 3.6), (54, -36, 3.6), (40, -22, 3.2), (-197, -8, 3.6), (-184, -25, 3.2), (-126, -44, 3.0), (-82, -44, 3.0)):
            p.rivet((x, s * (HW - 0.1), z), out, r, 1.7, FAST, 9)
        for x, z in ((-61, -46), (20, -46), (-20, -18)):
            p.rivet((x, s * (HW + 2.0), z), out, 3.2, 1.7, FAST, 9)
    # левый борт: заплата из полосы на трёх разных винтах
    p.prism(jag([(-172, -27, 2), (-92, -25, 2), (-92, -10, 2), (-172, -11, 2)], 0.35, 20, 718), HW - 0.4, HW + 1.9, STEEL, bevel=0.7)
    p.bead([(-171, HW + 1.0, -10.2), (-94, HW + 1.0, -9.4)], 1.8, 719, 0.3, (0, 1, 0.3))
    for x, k, r in ((-163, 'hex', 3.6), (-132, 'slot', 3.8), (-101, 'hex', 4.2)):
        p.screw((x, HW + 1.8, -18), (0, 1, 0), r, 2.3, k, roll=x)
    # фланец горловины и полка скобы
    p.prism(rrect(-20.5, 0, 89, 41, 2.4, 2), -60, -56.4, PAINT, plane='XY', holes=[rrect(-21.5, 0, 72.6, 29.4, 6, 3)], bevel=0.9)
    p.box(-146, -58, -9, 9, -54.6, -50, PAINT, bevel=0.9, r=1)
    # спусковая скоба: гнутая полоса. Она часть коробки, поэтому при нажатии на спуск стоит на месте
    path = fillet([(-60, -53), (-65, -55, 5), (-68, -77, 11), (-80, -88, 11), (-108, -87, 11), (-119, -75, 10), (-121, -55, 5), (-127, -53)], 0, 4)
    p.sweep([(x, 0, z) for x, z in path], 1.0, PAINT, prof=rrect(0, 0, 3.0, 14.5, 0.8, 2), up=(0, 0.0001, 1))
    for x in (-138, -63):
        for y in (-4.4, 4.4):
            p.rivet((x, y, -54.4), (0, 0, -1), 2.3, 1.2, FAST, 8)
    # защёлка магазина
    p.prism(fillet([(-65, -56), (-59.5, -56), (-59, -70), (-62, -82), (-67, -83), (-65, -69)], 1.4, 3), -5.5, 5.5, STEEL, bevel=0.8)
    return props(p, (0, 0, 0), 0.0, 0)


def build_dust_cover():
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
    # окно выброса с хвостом под рукоятку: на полном откате она уходит на 72 мм назад
    port = fillet([(-78, -4), (30, -4), (30, 21.5, 4), (-54, 21.5, 5), (-60, 14, 4), (-78, 14, 4)], 0, 3)
    p.solid(lambda q: q.loft(rows, caps=True, m=m), [lambda c: c.prism(port, -34, -6, bevel=0)], PAINT, bevel=0.45, segs=2, angle=50)
    p.prism(arch(HW - 0.4, -4, 19.6, 8), -207.5, -203, PAINT, plane='YZ', bevel=0.9)
    p.box(-210, -204, -5, 5, 5, 13, STEEL, bevel=1.2, r=2)
    # отбойник гильз: уголок, приваренный за окном
    p.prism(fillet([(-63, 17), (-55, 25), (-63, 27.5)], 1.0, 2), -HW - 5.0, -HW + 2, PAINT, bevel=0.7)
    p.bead([(-64.5, -HW - 0.8, 17), (-64.5, -HW - 0.2, 27)], 1.6, 721, 0.2, (0, -1, 0.2))
    return props(p, (-0.12, 1, 0), 0.135, 3)


def rail_bar(p, xa, xb, zone, seed=1, notch=11.5):
    """Самодельный «ласточкин хвост»: брусок с пропилами от ножовки. Верх на высоте socket_sight."""
    rnd = random.Random(seed)
    prof = [(-10.4, 41.6), (-10.4, 39.8), (-7.6, 36.8), (7.6, 36.8), (10.4, 39.8), (10.4, 41.6), (8.9, 43.2), (-8.9, 43.2)]
    cuts = []
    x = xa + 8
    while x < xb - 7:
        w, sk, d = rnd.uniform(1.5, 2.6), rnd.uniform(-0.05, 0.05), rnd.uniform(39.8, 41.0)
        cuts.append(lambda c, x=x, w=w, sk=sk, d=d: c.box(-w, w, -20, 20, d, 52, r=0, bevel=0, m=T((x, 0, 0)) @ R(sk, 4, 'Z')))
        x += notch * rnd.uniform(0.85, 1.15)
    p.solid(lambda q: q.prism(prof, xa, xb, plane='YZ', bevel=0), cuts, zone, bevel=0.5, segs=1)


def build_rail():
    p = Part('rail', pivot=(-58, 0, 34))
    rail_bar(p, -122, 16, PAINT, 711, 11.8)
    p.box(-124, 18, -9.6, 9.6, 31.5, 38, PAINT, bevel=0.9)
    for s in (-1, 1):
        for a, b, k in ((-122, -92, 0), (-66, -40, 1), (-12, 15, 2)):
            p.bead([(a, s * 10.0, 34.9), (b, s * 10.0, 34.9)], 2.1, 722 + k + 4 * s, 0.3, (0, s * 0.6, 0.8))
    return props(p, (0, 1, 0), 0.215, 1)


def build_rear_sight():
    """Целик: линия прицеливания без оптики идёт на высоте cam_ads, z = 51,6."""
    p = Part('rear_sight', pivot=(80, 0, 40))
    o = fillet([(63, 5), (110, 5), (111, 22, 6), (104, 35, 8), (84, 38.5, 9), (63, 40.5)], 0, 4)
    p.prism(o, -15.5, 15.5, PAINT, bevel=3.0, segs=3)
    p.prism(fillet([(-9, 37), (9, 37), (9.4, 52.4, 1.4), (3.4, 52.4, 0.6), (0, 47.2), (-3.4, 52.4, 0.6), (-9.4, 52.4, 1.4)], 0, 2), 70, 73.2, STEEL, plane='YZ', bevel=0.5)
    p.prism([(73, 39), (88, 37), (73, 46)], -1.8, 1.8, STEEL, bevel=0.4)
    p.bead([(69.4, -8.6, 40.6), (69.4, 8.6, 40.6)], 1.7, 716, 0.2, (-0.6, 0, 0.8))
    for s in (-1, 1):
        p.rivet((78, s * 15.4, 22), (0, s, 0), 3.4, 1.8, FAST)
        p.bead([(66, s * 15.4, 8), (107, s * 15.4, 8)], 2.0, 715 + 2 * s, 0.3, (0, s, 0.4))
    return props(p, (0.15, 1, 0), 0.15, 2)


def build_trigger():
    p = Part('trigger', pivot=(-94, 0, -47))
    o = fillet([(-101, -46), (-87, -46), (-86, -55), (-85.0, -64), (-81.5, -74), (-79.0, -78.5, 1), (-82.6, -80, 1), (-88.5, -73), (-93, -62), (-96, -54)], 2.5, 4)
    p.prism(o, -3.6, 3.6, STEEL, bevel=1.3, segs=3)
    p.lathe([(-6, 0), (-6, 4), (6, 4), (6, 0)], STEEL, 14, rnd=0.6, m=T((-94, 0, -47)) @ R(math.pi / 2, 4, 'Z'))
    return props(p, (0, -1, 0), 0.09, 6)


def build_selector():
    """Переводчик: стальная полоса, согнутая в тисках."""
    y = -HW - 0.4
    p = Part('selector', pivot=(-160, y, -4))
    o = fillet([(-169, -5, 7), (-162, 3.5, 7), (-150, 1.5, 4), (-96, -1.6, 2.5), (-95, -8.8, 2.5), (-150, -8.0, 4), (-162, -13, 7)], 0, 4)
    p.prism(o, y - 2.6, y, STEEL, bevel=0.6)
    p.prism(fillet([(-104, -8.2), (-95.4, -8.8), (-96, -1.4), (-104, -1.0)], 1.4, 3), y - 9.5, y - 1, STEEL, bevel=1.0)
    p.screw((-162, y - 2.2, -5), (0, -1, 0), 4.6, 2.6, 'slot', zone=FAST, roll=0.6)
    return props(p, (0, 0, 1), 0.10, 2)


TOP, BOT = Vector((-132, -55)), Vector((-168, -144))
GA = (BOT - TOP).normalized()
GF = Vector((-GA.y, GA.x))


def grip_pos(s, a, b):
    """s вдоль рукоятки, a вперёд-назад, b вбок."""
    c = TOP + GA * s + GF * a
    return (c.x, b, c.y)


def build_grip():
    """Рукоятка из того же дерева, середина обмотана лентой."""
    p = Part('grip', pivot=(-132, 0, -56))
    ss = [-9, 0, 8, 20, 34, 48, 62, 76, 86, 92, 95, 96]
    ww = [52, 50, 46, 42, 41, 42, 42, 43, 46, 47, 45, 41]
    tt = [32, 32, 31, 30, 31, 32, 32.5, 32.5, 33.5, 34, 33, 29]

    def sec(w, t):
        return fillet(cham(w, t, 9), 5, 2)
    p.loft([[grip_pos(s + (a * -0.42 if s < 4 else 0), a, b) for a, b in resample(sec(w, t), 40)] for s, w, t in zip(ss, ww, tt)], WOOD)
    wrap(p, sec(42.4, 32.4), 22, 70, 17, RUBBER, 731, 0.8, 0.5, pos=grip_pos, skew=1.6)
    p.screw(grip_pos(95.5, 0, 0), (GA.x, 0, GA.y), 5, 2.0, 'slot', roll=0.5, washer=8)
    return props(p, (-0.35, -1, 0), 0.10, 5)
