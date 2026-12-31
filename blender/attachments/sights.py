"""Прицелы: голографический, самодельный, оптика 8x. Начало координат: верх планки."""
import math

from mathutils import Matrix, Vector

from lib.core import (EMIT, FAST, GLASS, MAG, PAINT, POLY, R_TAPE, RUBBER, STEEL, Part, ccw, circle, fillet, inset, rrect)
from lib.craft import ROT_Y, jag, spline, wing_nut, wrap


def rail_clamp(p, x0, x1, bolts, zone=PAINT, top=6.0):
    """Губки, обхватывающие планку."""
    o = [(-12.6, -9.0), (-12.6, 1.0, 1), (-10.0, top, 1.5), (10.0, top, 1.5), (12.6, 1.0, 1), (12.6, -9.0), (9.6, -9.0), (9.0, -6.2), (11.4, -3.6), (11.4, -1.4), (9.6, 0.25),
         (-9.6, 0.25), (-11.4, -1.4), (-11.4, -3.6), (-9.0, -6.2), (-9.6, -9.0)]
    p.prism(fillet(o, 0.3, 2), x0, x1, zone, plane='YZ', bevel=0.8)
    for x in bolts:
        p.screw((x, -12.4, -3.6), (0, -1, 0), 3.6, 3.4, 'socket', roll=x)
        p.lathe([(12.0, 0), (12.0, 3.6), (14.6, 3.6), (14.6, 0)], FAST, 6, rnd=0.5, m=Matrix.Translation((x, 0, -3.6)) @ Matrix.Rotation(math.pi / 2, 4, 'Z'))


def build_holo():
    """Самодельный голограф: стальная коробка с наклонным козырьком, линза в раме, батарейный отсек приварен к борту.

    В атласе обвесов зона MAG занята синей изолентой, EMIT красным проводом: так они получают свой цвет без лишних материалов.
    """
    p = Part('att_sight_holo')
    # гнутый швеллер обхватывает планку, губки загнуты под «ласточкин хвост»
    o = [(-15.0, -10.5), (-15.0, 2.0, 3.2), (-12, 5.2, 2.5), (12, 5.2, 2.5), (15.0, 2.0, 3.2), (15.0, -10.5), (11.6, -10.5), (11.6, 0.2, 1.0), (-11.6, 0.2, 1.0), (-11.6, -10.5)]
    p.prism(fillet(o, 0, 3), -36, 36, PAINT, plane='YZ', bevel=0.9)
    for s in (-1, 1):
        p.prism(fillet([(s * 15.0, -10.8), (s * 15.0, -8.0), (s * 9.6, -7.0), (s * 9.6, -9.0)], 0.6, 2), -32, 32, PAINT, plane='YZ', bevel=0.5)
    # поддон
    p.box(-28, 34, -28.6, 28.6, 3.6, 8.4, PAINT, bevel=1.2, r=1.4)
    # борта из листа: кривой край, болты, швы
    for s in (-1, 1):
        side = jag([(-27, 5, 3), (33, 5, 3), (37, 44, 4), (33, 52.6, 2), (-20, 57.6, 2), (-26, 46, 5)], 0.25, 26, 801 + s, 3)
        p.prism(side, *sorted((s * 25.4, s * 28.8)), PAINT, bevel=1.0, segs=2)
        for x, z in ((-16, 47), (25, 43), (-19, 14) if s > 0 else (-20, 36)):
            p.screw((x, s * 28.6, z), (0, s, 0), 3.4, 2.2, 'hex', roll=x, washer=4.9)
        p.bead([(-19, s * 28.4, 57.0), (32, s * 28.6, 52.2)], 1.9, 803 + s, 0.25, (0, s, 0.5))
        p.bead([(-24, s * 28.6, 8.4), (30, s * 28.6, 8.4)], 1.9, 806 + s, 0.25, (0, s, -0.3))
        p.bead([(-34, s * 13.4, 4.6), (-29, s * 13.4, 4.6), (-28.4, s * 24, 5.0)], 1.8, 809 + s, 0.2, (-0.5, 0, 0.8))
    # наклонный козырёк, передний край отогнут вниз
    hood = Matrix.Translation((7, 0, 56.0)) @ Matrix.Rotation(math.radians(5.4), 4, 'Y')
    p.prism(jag([(-31, -30.4, 3), (32, -30.4, 4), (32, 30.4, 4), (-31, 30.4, 3)], 0.3, 26, 811), -1.5, 1.5, PAINT, plane='XY', bevel=0.8, segs=2, m=hood)
    p.box(29.4, 32.0, -27, 27, -4.6, 0.6, PAINT, bevel=0.7, r=0.8, m=hood)
    for y in (-20, 20):
        p.rivet(hood @ Vector((3, y, 1.4)), hood.to_3x3() @ Vector((0, 0, 1)), 3.0, 1.5, FAST, 9)
    # рама линзы
    win = fillet([(-22.2, 12.0, 3), (-22.6, 45.4, 4), (22.4, 46.0, 4), (22.2, 12.0, 3)], 0, 3)
    p.prism(rrect(0, 30.2, 52, 47, 3, 2), -2, 9, PAINT, plane='YZ', holes=[win], bevel=1.2, segs=2)
    p.prism(inset(ccw(win), -1.6), 8.2, 10.4, STEEL, plane='YZ', holes=[inset(ccw(win), 0.5)], bevel=0.5, segs=1)
    # излучатель ниже линии прицеливания
    p.prism(fillet([(-30, 5), (-6, 5), (-6, 10), (-14, 13, 2), (-30, 13, 2)], 1, 2), -15, 15, STEEL, bevel=1.0)
    p.lathe([(-14, 0), (-14, 3.0), (-9.5, 3.0), (-9, 2.2), (-9, 0)], EMIT, 14, center=(0, 11.2), rnd=0.5)
    for y in (-10, 10):
        p.screw((-24, y, 12.8), (0, 0, 1), 2.2, 1.2, 'slot', roll=y)
    # батарейный отсек на правом борту
    p.box(3, 33, -41, -28, 9.5, 24, STEEL, bevel=1.6, r=2.4, segs=3)
    wrap(p, rrect(-34.4, 16.7, 14.6, 15.8, 2.6, 2), 17, 30, 12, MAG, 815, 0.6, n=32, skew=0.6)
    p.screw((9, -40.8, 16.8), (0, -1, 0), 2.6, 1.3, 'slot', roll=9)
    p.bead([(3.4, -29.2, 10), (3.4, -29.2, 23.4)], 1.5, 818, 0.2, (-0.6, -0.8, 0))
    # провода от батареи к излучателю
    p.sweep(spline([(4, -35, 19), (-6, -34, 19.5), (-18, -31.5, 17), (-30, -29.5, 13), (-33, -22, 9.5), (-27, -13, 9)], 6), 1.05, EMIT, segs=7)
    p.sweep(spline([(4, -36, 13.5), (-5, -36.5, 11), (-17, -34, 9), (-31, -30, 9.2), (-35.5, -20, 7.4), (-28, -7, 8)], 6), 1.05, RUBBER, segs=7)
    # барашек с болтом сквозь швеллер, ответная гайка слева
    p.lathe([(-20, 0), (-20, 3.0), (20, 3.0), (20, 0)], FAST, 12, m=Matrix.Translation((-15, 0, -4.4)) @ ROT_Y)
    p.lathe([(0, 3), (0, 9.0), (1.8, 9.0), (1.8, 3)], FAST, 20, rnd=0.4, rsegs=1, m=Matrix.Translation((-15, -15.0, -4.4)) @ ROT_Y)
    wing_nut(p, (-15, -16.8, -4.4), roll=0.62, k=1.12, zone=STEEL)
    p.screw((-15, 15.0, -4.4), (0, 1, 0), 5.0, 3.6, 'hex', roll=0.2, washer=7.6)
    p.screw((22, -15.0, -4.0), (0, -1, 0), 3.8, 2.6, 'hex', roll=0.8, washer=5.6)
    p.screw((22, 15.0, -4.0), (0, 1, 0), 3.8, 2.2, 'slot', roll=0.3, washer=5.6)
    g = Part('glass_holo')
    g.prism(inset(ccw(win), -0.6), 2.4, 3.8, GLASS, plane='YZ', bevel=0.3, segs=1)
    return p, [g], {'cam_ads': (-150, 0, 28.5), 'reticle': (10, 0, 28.5)}


def build_wire():
    p = Part('att_sight_wire')
    # гнутая полоса вместо кронштейна
    o = [(-13.6, -9), (-13.6, 2, 3), (-6, 9, 3), (6, 9, 3), (13.6, 2, 3), (13.6, -9), (11.6, -9), (11.6, 0.4, 2), (-11.6, 0.4, 2), (-11.6, -9)]
    p.prism(fillet(o, 0, 3), -14, 14, STEEL, plane='YZ', bevel=0.5)
    p.screw((0, -13.4, -4), (0, -1, 0), 4.2, 3.0, 'hex', roll=0.4, washer=6.0)
    p.screw((0, 13.4, -4), (0, 1, 0), 4.2, 3.4, 'hex', roll=0.1)
    zc = 25.0
    p.lathe([(-27, 14.6), (31, 14.6), (31, 16.6), (-27, 16.6)], STEEL, 40, closed=True, center=(0, zc), rnd=0.5)
    p.lathe([(-28.5, 14.9), (-20, 14.9), (-20, 18.2), (-28.5, 18.2)], RUBBER, 36, closed=True, center=(0, zc), rnd=0.9, relief=R_TAPE)
    for s in (-1, 1):
        p.bead([(-13, s * 5.6, 10.2), (13, s * 5.6, 10.2)], 1.8, 310 + s, 0.2, (0, s, 0.4))
    # проволочное перекрестье, концы загнуты наружу
    w = 0.42
    for a in (0.0, math.pi / 2):
        c, s = math.cos(a), math.sin(a)
        path = [(27, r * c, zc + r * s) for r in (-17.9, -17.0, -8, 0, 8, 17.0, 17.9)]
        path = [(20, -18.1 * c, zc - 18.1 * s)] + path + [(20, 18.1 * c, zc + 18.1 * s)]
        p.sweep(path, w if a else w, STEEL, segs=6, dens=1.4)
    ring = [(27, 4.6 * math.cos(t), zc + 4.6 * math.sin(t)) for t in [2 * math.pi * k / 26 for k in range(26)]]
    p.sweep(ring, 0.36, STEEL, segs=6, closed=True)
    for x in (14, 22):
        r = [(x + 0.4 * math.sin(2 * t), 17.4 * math.cos(t), zc + 17.4 * math.sin(t)) for t in [2 * math.pi * k / 36 for k in range(36)]]
        p.sweep(r, 0.8, FAST, segs=6, closed=True)
    # хомут вокруг трубки и опоры
    p.clamp(-8, circle(0, zc, 16.5, 36), 7.0, 0.9, screw_at=33)
    return p, [], {'cam_ads': (-165, 0, zc), 'reticle': (27, 0, zc)}


def build_scope():
    p = Part('att_sight_8x')
    zc = 36.0
    body = [(-92, 15.5), (-92, 19.6), (-86, 20.2), (-60, 20.2), (-52, 17.5), (-44, 13.2), (-12, 13.2), (52, 13.2), (66, 18.5), (76, 23.0), (104, 23.6), (116, 23.6), (116, 21.2)]
    p.lathe(body, PAINT, 40, center=(0, zc), rnd=1.2, rsegs=2)
    # внутренние бленды
    p.lathe([(116, 21.2), (108, 20.6), (102, 20.6)], POLY, 40, center=(0, zc), dens=0.5)
    p.lathe([(-83, 15.0), (-86, 15.0), (-93, 15.7)], POLY, 40, center=(0, zc), dens=0.5)
    p.lathe([(-93.5, 15.8), (-90, 15.8), (-90, 21.2), (-93.5, 21.2)], RUBBER, 40, closed=True, center=(0, zc), rnd=1.2)
    # кольцо кратности с рифлением
    p.lathe([(-80, 20.0), (-80, 21.8, 0.6), (-66, 21.8, 0.6), (-66, 20.0)], POLY, 40, center=(0, zc),
            shape=lambda a, x, r: r - (0.9 if int(a / (2 * math.pi) * 20) % 2 and r > 21 else 0))
    p.box(-76, -70, -24.5, -19, zc - 2, zc + 2, POLY, bevel=1.0, r=1.2)
    # барабанчики
    p.lathe([(-14, 13.6), (-13, 15.6, 1), (15, 15.6, 1), (16, 13.6)], PAINT, 40, center=(0, zc))
    flute = lambda a, x, r: r - (0.7 if int(a / (2 * math.pi) * 15) % 2 and r > 9.5 else 0)
    for mt in (Matrix.Rotation(-math.pi / 2, 4, 'Y'), Matrix.Rotation(-math.pi / 2, 4, 'Z'), Matrix.Rotation(math.pi / 2, 4, 'Z')):
        p.lathe([(12, 9.0), (18, 9.0), (18.6, 10.2, 0.5), (27.5, 10.2, 0.8), (28.4, 8.8, 0.5), (28.4, 0)], PAINT, 30, shape=flute, m=Matrix.Translation((1, 0, zc)) @ mt)
    # кольца
    for x in (-33, 38):
        rail_clamp(p, x - 9, x + 9, (x,), top=9)
        p.prism(circle(0, zc, 17.4, 32), x - 8, x + 8, PAINT, plane='YZ', holes=[circle(0, zc, 13.0, 32)], bevel=0.8)
        p.prism(fillet([(-10, 6), (10, 6), (13.5, zc - 9), (-13.5, zc - 9)], 1, 2), x - 7, x + 7, PAINT, plane='YZ', bevel=1.0)
        for s in (-1, 1):
            p.box(x - 7, x + 7, s * 14.5, s * 22.0, zc - 4.6, zc + 4.6, PAINT, bevel=1.0, r=1.2)
            p.screw((x - 3.5, s * 18.6, zc + 4.4), (0, 0, 1), 2.2, 1.4, 'socket')
            p.screw((x + 3.5, s * 18.6, zc + 4.4), (0, 0, 1), 2.2, 1.4, 'socket')
    g1 = Part('glass_ocular')
    g1.lathe([(-85.0, 15.2), (-85.6, 10), (-86.0, 5), (-86.1, 0)], GLASS, 40, center=(0, zc))
    g2 = Part('glass_objective')
    g2.lathe([(103.0, 20.8), (105.2, 14), (106.4, 7), (106.8, 0)], GLASS, 40, center=(0, zc))
    return p, [g1, g2], {'cam_ads': (-160, 0, zc), 'reticle': (-85, 0, zc), 'scope_cam': (118, 0, zc)}
