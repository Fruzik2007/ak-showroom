"""Три приклада: деревянный, из черенка и полотна лопаты, композитный."""
import math

from mathutils import Matrix, Vector

from lib.core import (BARREL, FAST, PAINT, POLY, R_CAST, R_CHECKER, R_CLOTH, R_TAPE, RUBBER, STEEL, WOOD, Part, circle, fillet, inset,
                      rrect, slot, smooth)

XB = -205.0


def ell_ring(x, zc, hz, hy, e, n=32, tilt=0.0):
    r = []
    for k in range(n):
        a = 2 * math.pi * (k + 0.5) / n - math.pi / 2
        y = math.copysign(abs(math.cos(a)) ** e, math.cos(a)) * hy
        z = math.copysign(abs(math.sin(a)) ** e, math.sin(a)) * hz
        r.append((x + z * tilt, y, zc + z))
    return r


def build_wood():
    p = Part('stock_wood', pivot=(XB, 0, -24))
    xs = [-204, -206, -210, -222, -238, -258, -282, -310, -340, -370, -400, -424, -436, -440.5, -442]

    def body(q):
        rings = []
        for x in xs:
            t = (-204 - x) / 238
            top = 1.5 - 9.0 * t - 3.0 * math.sin(math.pi * t) * (1 - t)
            bot = -46 - 26 * smooth(0.0, 0.55, t) * t - 62 * smooth(0.10, 1.0, t) * t ** 0.75
            neck = 1 - 0.17 * math.exp(-((t - 0.16) / 0.09) ** 2)
            hz = (top - bot) / 2 * (neck if t < 0.35 else 1)
            hy = 16.6 + 4.2 * smooth(0.1, 0.75, t)
            e = 0.52 + 0.20 * math.exp(-((t - 0.2) / 0.16) ** 2) + 0.12 * smooth(0.4, 0.9, t)
            edge = min(-204 - x, x + 442)
            k = 1 - 0.05 * (1 - smooth(0, 3, edge))
            rings.append(ell_ring(x, (top + bot) / 2, hz * k, hy * k, e, 40, tilt=0.05 * smooth(0.5, 1, t)))
        q.loft(rings, WOOD)
    p.solid(body, [lambda c: c.prism(slot(-392, -40, 40, 11, math.radians(90)), -40, 40, bevel=0)], WOOD, bevel=1.6, segs=3, angle=45)
    # металлическая окантовка прорези под ремень
    for s in (-1, 1):
        a = slot(-392, -40, 46, 17, math.radians(90), 7)
        y = s * 20.6
        p.prism(a, y - 0.6, y + 0.6, FAST, holes=[slot(-392, -40, 39, 10, math.radians(90), 7)], bevel=0.45, segs=1)
    # затыльник
    hz, zc = 66.5, -70.5
    out = [(y, z) for _, y, z in ell_ring(0, zc, hz, 21.6, 0.64, 40)]
    p.prism(out, -447.5, -441.6, STEEL, plane='YZ', bevel=1.5, segs=3, m=Matrix.Translation((-444, 0, zc)) @ Matrix.Rotation(0.05, 4, 'Y') @ Matrix.Translation((444, 0, -zc)))
    for z in (-30, -112):
        p.screw((-447.4 + 0.05 * (z - zc), 0, z), (-1, 0, 0), 4.4, 1.5, 'slot', roll=0.3 + z)
    # хвостовик коробки: полка с болтами
    p.box(-243, -200, -8, 8, -4.5, 3.6, STEEL, bevel=1.1, r=2.0)
    p.screw((-234, 0, 3.4), (0, 0, 1), 4.0, 2.2, 'hex', roll=0.2)
    p.screw((-215, 0, 3.4), (0, 0, 1), 3.8, 1.7, 'slot', roll=1.1)
    # трещина стянута двумя скобами и проволокой
    for j, x in enumerate((-300, -315)):
        for s in (-1, 1):
            p.sweep([(x - 1, s * 17.2, -26), (x, s * 21.2, -27), (x + 1, s * 21.6, -40), (x, s * 21.2, -53), (x - 1, s * 17.0, -54)], 1.5, STEEL, segs=7)
    # тканевая обмотка шейки
    p.props = dict(explode_dir=[-1.0, 0.0, 0.0], explode_dist=0.13, explode_order=3)
    return p


def build_shovel():
    p = Part('stock_shovel', pivot=(XB, 0, -24))
    # переходник: сварной кронштейн
    p.box(-216, -203, -15.5, 15.5, -50, 2, STEEL, bevel=1.4, r=3)
    p.prism(fillet([(-214, -46), (-214, -2), (-262, -14), (-262, -39)], 4, 3), -2.4, 2.4, STEEL, bevel=0.7)
    ang = math.radians(9.0)
    M = Matrix.Translation((-212, 0, -22)) @ Matrix.Rotation(math.pi - ang, 4, 'Y')
    # черенок
    pr = [(0, 0), (0, 13.4), (2, 13.8), (40, 14.2), (90, 14.8), (128, 14.6), (132, 0)]
    p.lathe(pr, WOOD, 28, rnd=0.8, m=M)
    p.lathe([(-1, 15.6), (-1, 17.0), (30, 17.0), (30, 15.0)], PAINT, 28, rnd=0.6, m=M)
    ring = [M @ Vector((30.4, 16.4 * math.cos(a), 16.4 * math.sin(a))) for a in [2 * math.pi * k / 40 for k in range(41)]]
    p.weld(ring, 1.5, 81)
    ring = [M @ Vector((0.6, 17.2 * math.cos(a), 17.2 * math.sin(a))) for a in [2 * math.pi * k / 40 for k in range(41)]]
    p.weld(ring, 1.9, 82)
    p.screw(M @ Vector((16, 0, 0)) + Vector((0, -16.8, 0)), (0, -1, 0), 3.8, 3.0, 'hex', roll=0.4, washer=5.4)
    # обмотка тряпкой
    for j in range(6):
        x = 46 + j * 8.6
        w = 10.4
        prof = [(x, 14.5), (x + 0.6, 16.0 + 0.25 * (j % 2)), (x + w * 0.5, 16.7), (x + w - 0.6, 16.1), (x + w, 14.5)]
        p.lathe(prof, RUBBER, 26, relief=R_CLOTH, m=M @ Matrix.Rotation(0.07 * (-1) ** j, 4, 'Z'), shape=lambda a, xx, r, j=j: r + 0.35 * math.sin(3 * a + j * 2))
    # полотно лопаты: выпуклый лист в вертикальной плоскости
    def blade(u, v):
        """u: 0..1 от втулки к острию, v: -1..1 поперёк."""
        ln = 168
        wmax = 62
        w = wmax * (math.sqrt(min(1.0, 0.42 + u / 0.075 * 0.58)) * (1 - 0.06 * u)) * (math.sqrt(max(0.0, 1 - smooth(0.56, 1.0, u) ** 1.6)))
        x = 128 + ln * u
        dish = -9.0 * (1 - v * v) * smooth(-0.05, 0.25, u) * (1 - 0.55 * u) + 4.0
        rib = 4.2 * math.exp(-(v * w / 7.5) ** 2) * (1 - smooth(0.30, 0.62, u))
        return x, v * w, dish - rib
    us = [0, 0.012, 0.03, 0.05, 0.075, 0.12, 0.2, 0.3, 0.4, 0.5, 0.6, 0.68, 0.76, 0.83, 0.89, 0.94, 0.975, 0.995]
    vs = [-1, -0.86, -0.7, -0.52, -0.34, -0.2, -0.1, 0, 0.1, 0.2, 0.34, 0.52, 0.7, 0.86, 1]
    rings = []
    for u in us:
        top = [blade(u, v) for v in vs]
        r = [M @ Vector((x, -(d - 1.1), z)) for x, z, d in top] + [M @ Vector((x, -(d + 1.1), z)) for x, z, d in reversed(top)]
        rings.append([tuple(q) for q in r])
    p.loft(rings, PAINT)
    # втулка полотна
    p.lathe([(112, 14.6), (112, 17.4), (150, 17.0), (178, 9), (190, 3)], PAINT, 24, rnd=1.0, m=M)
    p.rivet(M @ Vector((124, 0, 0)) + Vector((0, -16.9, 0)), (0, -1, 0), 3.6, 2.0)
    p.rivet(M @ Vector((124, 0, 0)) + Vector((0, 16.9, 0)), (0, 1, 0), 3.6, 2.0)
    # резиновый протектор на кромке: разрезанный шланг
    edge = []
    for u in (0.62, 0.7, 0.78, 0.85, 0.91, 0.955, 0.985):
        x, z, d = blade(u, 1)
        edge.append(M @ Vector((x + 1, -d, z)))
    tip = blade(0.997, 0)
    edge.append(M @ Vector((tip[0] + 1.5, -tip[2] * 0.3 - 1.0, 0)))
    for u in (0.985, 0.955, 0.91, 0.85, 0.78, 0.7, 0.62):
        x, z, d = blade(u, -1)
        edge.append(M @ Vector((x + 1, -d, z)))
    pts = []
    for i in range(len(edge) - 1):
        for k in range(3):
            pts.append(edge[i].lerp(edge[i + 1], k / 3))
    pts.append(edge[-1])
    p.sweep(pts, 5.0, RUBBER, segs=12)
    for i in (5, 21, 37):
        c, d = pts[i], (pts[i + 1] - pts[i - 1]).normalized()
        q = [c + d * k for k in (-3.6, -3.2, 3.2, 3.6)]
        p.sweep(q, lambda i, t: 5.75 if 0 < i < 3 else 5.0, FAST, segs=12)
    p.props = dict(explode_dir=[-1.0, 0.0, 0.0], explode_dist=0.13, explode_order=3)
    return p


def build_tactical():
    p = Part('stock_tactical', pivot=(XB, 0, -24))
    # труба и адаптер
    p.box(-214, -203, -15.6, 15.6, -50, 4, PAINT, bevel=1.4, r=3)
    p.lathe([(-420, 0), (-420, 13.0), (-216, 13.0), (-215, 17.4), (-207, 17.4), (-207, 0)], BARREL, 32, center=(0, -13), rnd=0.8, dens=0.8)
    for x in (-243, -262, -281):
        p.lathe([(x - 2, 13.02), (x - 1.6, 13.6), (x + 1.6, 13.6), (x + 2, 13.02)], STEEL, 32, center=(0, -13))
    # корпус со сквозными окнами
    o = fillet([(-292, 6, 6), (-424, 8, 5), (-432, 2, 5), (-436, -128, 7), (-428, -134, 6), (-408, -132, 10), (-330, -58, 16), (-296, -44, 12), (-288, -30, 6)], 0, 5)
    w1 = fillet([(-408, -40), (-344, -40), (-336, -48), (-404, -108), (-412, -102)], 5, 4)
    p.solid(lambda q: q.prism(o, -17.5, 17.5, bevel=0),
            [lambda c: c.prism(w1, -40, 40, bevel=0),
             lambda c: c.prism(fillet([(-420, -34), (-300, -34), (-300, 20), (-420, 20)], 3, 2), 15.2, 40, bevel=0),
             lambda c: c.prism(fillet([(-420, -34), (-300, -34), (-300, 20), (-420, 20)], 3, 2), -40, -15.2, bevel=0),
             lambda c: c.prism(slot(-424, -70, 44, 7, math.radians(88)), -40, 40, bevel=0)], POLY, bevel=2.2, segs=3, angle=30)
    # щека
    o = [(-15, 0), (-17, 6, 4), (-10, 13.5, 6), (10, 13.5, 6), (17, 6, 4), (15, 0)]
    p.prism(fillet(o, 1, 4), -418, -306, POLY, plane='YZ', bevel=2.4, segs=3, relief=R_CAST, m=Matrix.Translation((0, 0, 2)))
    for x in (-396, -362, -328):
        for s in (-1, 1):
            p.screw((x, s * 15.1, -13), (0, s, 0), 3.7, 2.2, 'socket', roll=x)
    # рычаг регулировки
    p.prism(fillet([(-352, -52), (-300, -44), (-296, -50), (-318, -58), (-352, -62)], 2.5, 3), -6, 6, STEEL, bevel=1.2)
    # резиновый затыльник с рёбрами
    out = rrect(0, -62, 35, 146, 13, 5)
    p.prism(out, -449, -435, RUBBER, plane='YZ', bevel=3.0, segs=3)
    for k in range(9):
        z = -62 + (k - 4) * 14
        p.box(-451.0, -447, -14.5, 14.5, z - 3.4, z + 3.4, RUBBER, bevel=1.0, r=1.2)
    p.prism(out, -436, -431.5, POLY, plane='YZ', bevel=0.8, m=Matrix.Translation((0, 0, 0)))
    # антабка
    p.lathe([(-18.2, 0), (-18.2, 6.5), (18.2, 6.5), (18.2, 0)], STEEL, 20, rnd=0.8, m=Matrix.Translation((-310, 0, -40)) @ Matrix.Rotation(math.pi / 2, 4, 'Z'))
    p.props = dict(explode_dir=[-1.0, 0.0, 0.0], explode_dist=0.13, explode_order=3)
    return p
