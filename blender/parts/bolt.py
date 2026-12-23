"""Затворная рама, затвор, возвратная пружина. Устройство условное, только для красивой взрыв-схемы."""
import math

from mathutils import Matrix

from lib.core import (BARREL, FAST, PAINT, R_KNURL, R_TAPE, RUBBER, STEEL, Part, circle, fillet, rrect, slot)


def build_carrier():
    p = Part('bolt_carrier', pivot=(0, 0, 4))
    o = fillet([(-74, -3, 2), (-74, 21, 5), (30, 21, 3), (44, 17, 4), (44, 6, 2), (30, 5.5, 2), (24, -2, 3), (-12, -3, 2), (-18, -7, 2), (-60, -7, 3)], 0, 3)
    p.solid(lambda q: q.prism(o, -10.8, 10.8, bevel=0),
            [lambda c: c.prism(slot(-44, 8, 34, 7), -20, -6.5, bevel=0), lambda c: c.prism(slot(4, 12, 26, 5), -20, -8.5, bevel=0),
             lambda c: c.lathe([(-80, 0), (-80, 7.0), (-20, 7.0), (-20, 0)], center=(0, 12), segs=20)], STEEL, bevel=1.1, segs=2)
    p.lathe([(40, 0), (40, 6.6), (92, 6.6), (93, 7.9), (104, 7.9), (104, 0)], STEEL, 24, center=(0, 14.0), rnd=0.7, dens=0.7)
    # рукоятка взведения: приваренный болт с накаткой
    y = -10
    m = Matrix.Translation((10, y, 7)) @ Matrix.Rotation(-math.pi / 2, 4, 'Z')
    p.box(1, 19, -15.5, -9.5, 2.6, 11.2, STEEL, bevel=0.9, r=1.6)
    p.lathe([(0, 0), (0, 4.0), (16, 4.0), (17, 3.6), (19, 3.6), (19, 0)], STEEL, 18, rnd=0.4, m=m)
    p.lathe([(16, 0), (16, 6.8), (19, 6.8), (19, 5.4), (20, 5.4), (20.5, 6.5), (35, 6.9), (38, 6.2, 1.2), (38, 0)], FAST, 24, rnd=0.6, m=m)
    p.lathe([(21.5, 6.75), (22, 7.15), (33.5, 7.35), (34, 6.95)], RUBBER, 24, relief=R_TAPE, m=m)
    p.weld([(2, -15.9, 11.0), (18, -15.9, 11.0)], 1.5, 71)
    p.props = dict(explode_dir=[-0.1, 1.0, 0.0], explode_dist=0.072, explode_order=4)
    return p


def build_bolt():
    p = Part('bolt', pivot=(20, 0, 0))
    p.lathe([(-8, 0), (-8, 4.6), (18, 4.6), (19, 6.8), (44, 6.8), (45, 7.8), (54, 7.8), (54, 4.8), (52.6, 4.6), (52.6, 0)], STEEL, 28, rnd=0.6)
    for a in (0.5, 0.5 + math.pi):
        p.box(44, 53, -4, 4, 6.5, 10.4, STEEL, bevel=0.8, r=1.0, m=Matrix.Rotation(a, 4, 'X'))
    p.box(4, 14, -3.2, 3.2, 3.0, 9.0, STEEL, bevel=0.8, r=1.5)
    p.props = dict(explode_dir=[0.42, 1.0, 0.0], explode_dist=0.030, explode_order=5)
    return p


def build_spring():
    p = Part('recoil_spring', pivot=(-190, 0, 12))
    turns, n = 17, 17 * 12
    x0, x1 = -188.5, -24.0
    path = []
    for i in range(n + 1):
        t = i / n
        a = 2 * math.pi * turns * t
        x = x0 + (x1 - x0) * t
        path.append((x, 5.4 * math.cos(a), 12 + 5.4 * math.sin(a)))
    p.sweep(path, 0.85, STEEL, segs=5, dens=0.6)
    p.props = dict(explode_dir=[-0.55, 1.0, 0.0], explode_dist=0.088, explode_order=5)
    return p


def build_guide():
    p = Part('spring_guide', pivot=(-190, 0, 12))
    p.lathe([(-194, 0), (-194, 7.4), (-189, 7.4), (-189, 3.6), (-60, 3.6), (-58, 2.6), (-58, 0)], STEEL, 18, center=(0, 12), rnd=0.7, dens=0.6)
    p.props = dict(explode_dir=[-1.0, 0.62, 0.0], explode_dist=0.115, explode_order=6)
    return p
