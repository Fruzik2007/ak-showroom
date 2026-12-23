"""Ствол, газовый блок, газоотводная трубка, мушка, цевьё, дульная гайка."""
import math

from mathutils import Matrix, Vector

from lib.core import (BARREL, FAST, PAINT, R_KNURL, R_TAPE, R_THREAD, RUBBER, STEEL, WOOD, Part, circle, fillet, rrect, slot, smooth)


def build_barrel():
    p = Part('barrel', pivot=(62, 0, 0))
    prof = [(58, 0), (58, 12.5), (74, 12.5, 1), (76, 10.4, 1), (250, 9.4), (252, 8.6), (296, 8.6), (300, 8.0), (386, 7.6), (418, 7.6), (419, 6.9), (444, 6.9), (445, 6.4),
            (445, 4.2), (441, 3.7), (300, 3.7), (300, 0)]
    p.lathe(prof, BARREL, 36, rnd=0.35, rsegs=1)
    # резьба на дульном срезе
    p.lathe([(420, 7.0), (442, 7.0)], BARREL, 40, relief=R_THREAD)
    # самодельное утолщение: приваренная муфта
    p.lathe([(318, 7.4), (318, 11.4), (344, 11.4), (344, 7.4)], STEEL, 32, rnd=0.9, relief=0)
    for x in (317.6, 344.4):
        ring = [(x, 8.9 * math.cos(a), 8.9 * math.sin(a)) for a in [2 * math.pi * k / 40 for k in range(41)]]
        p.weld(ring, 1.8, int(x), pitch=2.5)
    # шомпол
    p.lathe([(150, 0), (150, 2.4), (408, 2.4), (409, 3.4), (419, 3.4), (420, 2.2), (420, 0)], STEEL, 12, center=(0, -13.4), rnd=0.5)
    p.props = dict(explode_dir=[1.0, 0.0, 0.0], explode_dist=0.205, explode_order=4)
    return p


def build_gas_tube():
    p = Part('gas_tube', pivot=(100, 0, 23))
    prof = [(96, 0), (96, 8.6), (112, 8.6), (113, 9.8), (244, 9.8), (245, 8.4), (262, 8.4), (262, 0)]
    p.lathe(prof, BARREL, 28, center=(0, 23), rnd=0.6, dens=0.8)
    p.props = dict(explode_dir=[0.72, 1.0, 0.0], explode_dist=0.155, explode_order=4)
    return p


def build_gas_block():
    p = Part('gas_block', pivot=(276, 0, 0))
    o = fillet([(258, 14, 1), (258, 31, 5), (272, 32.5, 4), (286, 26, 4), (298, 9, 4), (299, -10, 5), (292, -13, 4), (270, -13, 4), (264, -9, 4), (266, 10, 5)], 0, 4)
    p.prism(o, -8.2, 8.2, PAINT, bevel=2.2, segs=3)
    p.lathe([(264, 8.6), (264, 13.2), (300, 13.2), (300, 8.6)], PAINT, 32, rnd=1.4)
    p.lathe([(255, 8.2), (255, 12.2), (269, 12.2), (269, 0)], PAINT, 28, center=(0, 23), rnd=1.2)
    p.lathe([(268, 0), (268, 6.2), (288, 6.2), (288, 0)], STEEL, 6, center=(0, 21.5), rnd=0.5)
    p.lathe([(280, 2.4), (280, 5.2), (300, 5.2), (300, 2.4)], PAINT, 16, center=(0, -13.4), rnd=1.0)
    for x in (270, 291):
        p.lathe([(-14.6, 0), (-14.6, 2.3), (14.6, 2.3), (14.6, 0)], FAST, 12, rnd=0.5, m=Matrix.Translation((x, 0, -8.0)) @ Matrix.Rotation(math.pi / 2, 4, 'Z'))
    for s in (-1, 1):
        p.weld([(262, s * 7.6, 12.6), (274, s * 8.6, 13.4), (287, s * 7.4, 13.8)], 1.7, 51 + s)
    p.props = dict(explode_dir=[1.0, 0.0, 0.0], explode_dist=0.265, explode_order=3)
    return p


def build_front_sight():
    p = Part('front_sight', pivot=(398, 0, 0))
    p.lathe([(377, 7.2), (377, 12.4), (415, 12.4), (415, 7.2)], PAINT, 32, rnd=1.3)
    o = fillet([(376, 8), (416, 8), (410, 22, 9), (407, 39, 3), (389, 39, 3), (386, 22, 9)], 1, 4)
    p.prism(o, -6.6, 6.6, PAINT, holes=[circle(398, 25, 4.2, 18)], bevel=1.4, segs=3)
    # щёки мушки: согнутая пластина
    ears = [(-6.4, 36), (-12.0, 45, 5), (-10.0, 60.5, 1.1), (-7.0, 60.5, 1.1), (-8.4, 46, 4), (-4.6, 39.6, 2.5), (4.6, 39.6, 2.5), (8.4, 46, 4), (7.0, 60.5, 1.1), (10.0, 60.5, 1.1), (12.0, 45, 5), (6.4, 36)]
    p.prism(fillet(ears, 0.4, 4), 387.5, 408.5, PAINT, plane='YZ', bevel=0.6)
    # мушка: винт с гайкой
    up = Matrix.Translation((398, 0, 38.5)) @ Matrix.Rotation(-math.pi / 2, 4, 'Y')
    p.lathe([(0, 0), (0, 3.4), (4.0, 3.4), (4.0, 0)], FAST, 6, rnd=0.4, m=up)
    p.lathe([(3.5, 1.5), (11.2, 1.25), (11.6, 1.0), (11.6, 0)], STEEL, 14, relief=0, m=up)
    p.lathe([(394, 2.4), (394, 5.0), (412, 5.0), (412, 2.4)], PAINT, 16, center=(0, -13.4), rnd=0.9)
    for s in (-1, 1):
        p.weld([(380, s * 6.7, 11.6), (413, s * 6.7, 11.6)], 1.7, 61 + s)
    # скрутка проволоки
    for j, x in enumerate((416.9, 418.8)):
        ring = [(x + 0.5 * math.sin(3 * a), 8.4 * math.cos(a), 8.4 * math.sin(a)) for a in [2 * math.pi * k / 28 for k in range(28)]]
        p.sweep(ring, 0.95, STEEL, segs=6, closed=True)
    tw = [(417.8 + 1.0 * math.cos(k * 1.1), -8.6 - 1.0 * math.sin(k * 1.1) - k * 0.12, -2 - k * 0.75) for k in range(13)]
    p.sweep(tw, 0.85, STEEL, segs=6)
    p.props = dict(explode_dir=[1.0, 0.0, 0.0], explode_dist=0.325, explode_order=2)
    return p


def _wood_ring(x, zc, hz, hy, e, n=32, start=0.0):
    r = []
    for k in range(n):
        a = 2 * math.pi * k / n + start
        r.append((x, math.copysign(abs(math.cos(a)) ** e, math.cos(a)) * hy, zc + math.copysign(abs(math.sin(a)) ** e, math.sin(a)) * hz))
    return r


def build_handguard():
    p = Part('handguard', pivot=(160, 0, 0))

    def lower(q):
        xs = [68, 69, 71, 78, 92, 112, 135, 160, 185, 208, 226, 240, 247, 249, 250]
        rings = []
        for x in xs:
            t = (x - 68) / 182
            edge = min(x - 68, 250 - x)
            k = 1 - 0.055 * (1 - smooth(0, 3, edge))
            belly = math.sin(math.pi * min(1, t * 1.02)) ** 0.8
            hy = (20.0 + 2.6 * belly) * k
            zb = -24.5 - 6.0 * belly - 1.5 * t
            zt = 7.6
            rings.append(_wood_ring(x, (zb + zt) / 2, (zt - zb) / 2 * k, hy, 0.50, 36, -math.pi / 2 - math.pi / 36))
        q.loft(rings, WOOD)
    cuts = []
    for i, x in enumerate((104, 138, 172, 206)):
        cuts.append(lambda c, x=x: c.prism(slot(x, -8.5, 24, 6.6), -40, 40, bevel=0))
    p.solid(lower, cuts, WOOD, bevel=0.8, segs=2, angle=40)

    def upper(q):
        xs = [114, 115, 117, 124, 140, 160, 180, 200, 222, 236, 240, 241.5, 242.5]
        rings = []
        for x in xs:
            t = (x - 114) / 128.5
            edge = min(x - 114, 242.5 - x)
            k = 1 - 0.06 * (1 - smooth(0, 3, edge))
            belly = math.sin(math.pi * t) ** 0.7
            hy = (16.0 + 1.8 * belly) * k
            zt = 35.5 + 2.6 * belly
            zb = 8.7
            rings.append(_wood_ring(x, (zb + zt) / 2, (zt - zb) / 2 * k, hy, 0.55, 32, -math.pi / 2 - math.pi / 32))
        q.loft(rings, WOOD)
    cuts = []
    for x in (142, 177, 212):
        cuts.append(lambda c, x=x: c.prism(slot(x, 23, 24, 6.0), -40, 40, bevel=0))
    p.solid(upper, cuts, WOOD, bevel=0.8, segs=2, angle=40)
    # внутренние экраны, чтобы прорези не смотрели в пустоту
    p.tube(74, 246, 14.2, 12.8, BARREL, 24, rnd=0.2, dens=0.4)
    # скобы
    def band(x0, x1, zt, zb, hy, r):
        p.prism(rrect(0, (zt + zb) / 2, hy * 2, zt - zb, r, 5), x0, x1, PAINT, plane='YZ', holes=[circle(0, 0, 9.0, 20)], bevel=1.0, segs=2)
    band(62.5, 70, 9, -25, 20.5, 9)
    band(247.5, 256.5, 9.2, -26, 20.8, 10)
    p.prism(rrect(0, 23, 35, 29, 9, 5), 240.5, 247, PAINT, plane='YZ', holes=[circle(0, 23, 10.2, 20)], bevel=0.9)
    p.prism(rrect(0, 22, 33, 28, 9, 5), 110.5, 116, PAINT, plane='YZ', holes=[circle(0, 23, 10.2, 20)], bevel=0.9)
    # хомут, стягивающий обе половины
    o = fillet([(-23.6, -20, 9), (-15, -32.6, 8), (15, -32.6, 8), (23.6, -20, 9), (22.8, 6, 8), (17.6, 32, 8), (9, 38.6, 7), (-9, 38.6, 7), (-17.6, 32, 8), (-22.8, 6, 8)], 0, 4)
    p.clamp(189, o, 8.5, 0.9, screw_at=next(i for i in range(len(o)) if o[i][0] < -20 and abs(o[i][1] - 3) < 9 and o[i - 1][0] < -20), zone=FAST)
    p.props = dict(explode_dir=[0.62, -1.0, 0.0], explode_dist=0.145, explode_order=5)
    return p


def build_muzzle():
    p = Part('muzzle_default', pivot=(432, 0, 0))
    hexs = lambda a, x, r: r * (1 / math.cos(((a + math.pi / 6) % (math.pi / 3)) - math.pi / 6)) if r > 9 else r
    p.lathe([(420, 7.1), (420, 10.2), (433, 10.2), (433, 7.1)], PAINT, 48, rnd=0.7, shape=lambda a, x, r: min(hexs(a, x, r), 11.35) if r > 8 else r)
    p.lathe([(433, 6.0), (433, 9.6), (451, 9.6), (451, 8.0, 0.4), (448.5, 5.6), (445, 5.2), (445, 6.0)], PAINT, 40, closed=True, rnd=0.7)
    p.props = dict(explode_dir=[1.0, 0.0, 0.0], explode_dist=0.41, explode_order=1)
    return p
