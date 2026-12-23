"""Прицелы: голографический, самодельный, оптика 8x. Начало координат: верх планки."""
import math

from mathutils import Matrix, Vector

from lib.core import (BARREL, EMIT, FAST, GLASS, PAINT, POLY, R_CAST, R_KNURL, R_TAPE, RUBBER, STEEL, WELD, Part, circle, fillet,
                      inset, rrect, slot)


def rail_clamp(p, x0, x1, bolts, zone=PAINT, top=6.0):
    """Губки, обхватывающие планку."""
    o = [(-12.6, -9.0), (-12.6, 1.0, 1), (-10.0, top, 1.5), (10.0, top, 1.5), (12.6, 1.0, 1), (12.6, -9.0), (9.6, -9.0), (9.0, -6.2), (11.4, -3.6), (11.4, -1.4), (9.6, 0.25),
         (-9.6, 0.25), (-11.4, -1.4), (-11.4, -3.6), (-9.0, -6.2), (-9.6, -9.0)]
    p.prism(fillet(o, 0.3, 2), x0, x1, zone, plane='YZ', bevel=0.8)
    for x in bolts:
        p.screw((x, -12.4, -3.6), (0, -1, 0), 3.6, 3.4, 'socket', roll=x)
        p.lathe([(12.0, 0), (12.0, 3.6), (14.6, 3.6), (14.6, 0)], FAST, 6, rnd=0.5, m=Matrix.Translation((x, 0, -3.6)) @ Matrix.Rotation(math.pi / 2, 4, 'Z'))


def build_holo():
    p = Part('att_sight_holo')
    rail_clamp(p, -34, 30, (-20, 16))
    p.prism(fillet([(-36, 5), (30, 5), (30, 11, 2), (22, 14.5, 3), (-30, 14.5, 3), (-36, 11, 3)], 1, 3), -14.5, 14.5, PAINT, bevel=1.6, segs=3)
    # корпус с окном
    out = fillet([(-21, 11), (-23, 18, 3), (-23, 41, 7), (-16, 48, 6), (16, 48, 6), (23, 41, 7), (23, 18, 3), (21, 11)], 1, 4)
    win = fillet([(-16.5, 15.5), (16.5, 15.5), (17.5, 38, 6), (13, 42.5, 5), (-13, 42.5, 5), (-17.5, 38, 6)], 3, 4)
    p.prism(out, -4, 26, PAINT, plane='YZ', holes=[win], bevel=1.3, segs=3)
    # защитный козырёк потолще
    p.prism(inset(out, -2.0), 8, 20, PAINT, plane='YZ', holes=[inset(out, 1.0)], bevel=1.0, segs=2)
    # отсек батареи и кнопки
    p.lathe([(-15, 0), (-15, 8), (13, 8), (14, 6.4), (18, 6.4), (18, 0)], POLY, 24, rnd=0.9, m=Matrix.Translation((-24, 0, 15)) @ Matrix.Rotation(math.pi / 2, 4, 'Z'))
    for y in (-6, 0, 6):
        p.prism(rrect(y, 14, 4.4, 4.0, 1.2, 3), -37.4, -34, RUBBER, plane='YZ', bevel=0.6)
    p.screw((17, -22.8, 26), (0, -1, 0), 3.0, 1.4, 'slot', roll=0.5)
    p.screw((17, 22.8, 26), (0, 1, 0), 3.0, 1.4, 'slot', roll=1.2)
    p.weld([(-3.6, -14, 14.2), (-3.6, 14, 14.2)], 1.3, 301)
    g = Part('glass_holo')
    g.prism(inset(win, 0.2), 10.0, 11.2, GLASS, plane='YZ', bevel=0.2, segs=1)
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
        p.weld([(-13, s * 5.6, 10.2), (13, s * 5.6, 10.2)], 1.7, 310 + s)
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
