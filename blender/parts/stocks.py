"""Три приклада: деревянный, из черенка и полотна лопаты, композитный."""
import math
import random

from mathutils import Matrix, Vector

from lib.core import (BARREL, FAST, PAINT, POLY, R_CAST, R_CHECKER, R_CLOTH, R_TAPE, RUBBER, STEEL, WOOD, Part, circle, fillet, inset,
                      rrect, slot, smooth)
from lib.craft import facet, jag, lerp_table, wrap

XB = -205.0
R = Matrix.Rotation


# полотно: x -> верх, низ, полутолщина, срез ребра
ST = {-198: (5, -47, 15.8, 4), -226: (3, -46.5, 16.6, 5), -248: (-2, -45, 17.0, 6), -268: (-4.5, -45.5, 17.2, 7), -286: (-4.5, -50, 17.4, 7), -300: (-4, -60, 17.6, 7.5), -314: (-3.4, -77, 17.8, 8),
      -328: (-3, -93, 17.8, 8), -346: (-3.2, -105, 17.8, 8), -372: (-4, -116, 17.8, 8), -410: (-6, -128, 17.6, 7.5), -446: (-8.5, -138, 17.2, 7)}


def st_sec(x):
    t, b, w, c = lerp_table(ST, x)
    return [(-w + c * 0.8, b), (w - c * 0.8, b), (w, b + c), (w, t - c), (w - c * 0.8, t), (-w + c * 0.8, t), (-w, t - c), (-w, b + c)]


def build_wood():
    """Весло из грубой доски: шейка заходит в коробку, железные накладки держат её на болтах."""
    p = Part('stock_wood', pivot=(XB, 0, -24))
    rnd = random.Random(771)

    def body(q):
        rows = []
        for x in sorted(ST, reverse=True):
            j = [rnd.uniform(-0.55, 0.55) for _ in range(8)]
            rows.append([(x, a, b) for a, b in facet([(a + j[i] * 0.6, b + j[-i]) for i, (a, b) in enumerate(st_sec(x))])])
        q.loft(rows, WOOD)
    p.solid(body, [lambda c: c.prism([(-405, 0), (-396, -11.5), (-384, 0)], -30, -9, bevel=0, m=R(0.05, 4, 'X')),           # скол сверху
                   lambda c: c.prism([(-372, -126), (-358, -103), (-350, -118)], -40, -12, bevel=0),                        # скол снизу
                   lambda c: c.prism([(-312, 4), (-303, -7.6), (-296, 4)], 8.5, 30, bevel=0, m=R(-0.06, 4, 'X')),
                   lambda c: c.prism([(-446, -62.5), (-376, -58.5), (-376, -58.1), (-446, -61.2)], -30, -14.2, bevel=0),      # трещины по волокну
                   lambda c: c.prism([(-446, -92.0), (-392, -90.2), (-392, -89.8), (-446, -90.8)], 14.6, 30, bevel=0),
                   lambda c: c.prism(slot(-398, -112, 26, 9, math.radians(96), 5), -40, 40, bevel=0)], WOOD, bevel=1.2, segs=2, angle=28)
    for s in (-1, 1):
        out = (0, s, 0)
        # железо на шейке
        p.prism(jag([(-204, -40, 2), (-246, -37, 8), (-254, -24, 8), (-246, -10, 8), (-204, -5, 2)], 0.3, 22, 772 + s), *sorted((s * 16.6, s * 19.4)), PAINT, bevel=0.9, segs=2)
        p.screw((-217, s * 19.2, -23), out, 4.8, 3.0, 'hex', roll=0.4)
        p.screw((-240, s * 19.2, -24), out, 4.4, 2.0, 'slot', roll=1.1)
        # стяжка поперёк полотна
        p.prism(jag([(-351, -13, 3), (-335, -13, 3), (-335, -88, 3), (-351, -95, 3)], 0.3, 22, 775 + s), *sorted((s * 17.0, s * 20.0)), PAINT, bevel=0.8, segs=2)
        for z in (-21, -52, -82):
            p.rivet((-343, s * 19.8, z), out, 3.4, 1.8, FAST, 9)
    wrap(p, st_sec, -292, -256, 19, RUBBER, 777, 0.9, 0.42, skew=1.6)
    # затыльник из полосы
    p.prism(jag([(-453, -141, 4), (-445, -141, 2), (-441.5, -5, 2), (-449, -4, 4)], 0.3, 30, 778), -19.4, 19.4, PAINT, bevel=2.0, segs=3)
    for z in (-30, -114):
        p.screw((-450.6 - (z + 30) * -0.03, 0, z), (-1, 0, 0), 5, 2, 'slot', roll=z)
    for s in (-1, 1):
        p.prism(jag([(-449, -136, 2), (-424, -128, 6), (-421, -20, 6), (-446, -9, 2)], 0.4, 24, 780 + s), *sorted((s * 17.0, s * 19.4)), PAINT, bevel=0.9, segs=2)
        for z in (-32, -74, -116):
            p.screw((-433, s * 19.2, z), (0, s, 0), 3.8, 1.6, 'slot', roll=z * 0.7)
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
    p.bead(ring, 1.7, 81, 0.2, lambda c: c - M @ Vector((30, 0, 0)))
    ring = [M @ Vector((0.6, 17.2 * math.cos(a), 17.2 * math.sin(a))) for a in [2 * math.pi * k / 40 for k in range(41)]]
    p.bead(ring, 2.0, 82, 0.2, lambda c: c - M @ Vector((0, 0, 0)))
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
