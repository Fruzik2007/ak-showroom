"""Фонарик под цевьём и лазерный целеуказатель сбоку."""
import math

from mathutils import Matrix

from lib.core import (EMIT, FAST, GLASS, PAINT, POLY, R_CAST, R_TAPE, RUBBER, STEEL, Part, fillet)


def build_flashlight():
    """Начало координат: нижняя точка цевья."""
    p = Part('att_flashlight')
    zc = -20.5
    prof = [(-58, 0), (-58, 10.6), (-55, 12.0), (-34, 12.0), (-33, 12.9), (24, 12.9), (32, 17.8), (36, 18.6), (54, 18.6), (57, 17.4), (57, 15.6), (50, 14.2), (40, 6), (39, 0)]
    p.lathe(prof, PAINT, 44, center=(0, zc), rnd=0.8, m=None)
    p.lathe([(-28, 12.95), (-27.4, 13.6), (18, 13.6), (18.6, 12.95)], PAINT, 44, center=(0, zc), relief=R_CAST)
    p.lathe([(-62, 0), (-62, 6.2), (-60.5, 7.4), (-57, 7.4)], RUBBER, 24, center=(0, zc), rnd=0.8)
    for k in range(5):
        x = 38 + 3.4 * k
        p.lathe([(x - 0.9, 18.5), (x - 0.6, 19.4), (x + 0.6, 19.4), (x + 0.9, 18.5)], PAINT, 44, center=(0, zc))
    # зубчатый край
    for k in range(8):
        a = 2 * math.pi * k / 8
        p.box(55, 60.5, -3.4, 3.4, 15.4, 18.2, PAINT, bevel=0.7, r=1.2, m=Matrix.Translation((0, 0, zc)) @ Matrix.Rotation(a, 4, 'X'))
    # крепление: два хомута из полосы и прокладка
    p.box(-24, 16, -8.5, 8.5, -8.0, 1.8, STEEL, bevel=1.4, r=2.4)
    for x in (-18, 10):
        p.clamp(x, fillet([(-14.4, zc, 12), (-14.4, zc - 14.4, 14), (14.4, zc - 14.4, 14), (14.4, zc, 12), (9.6, -4.5, 3), (-9.6, -4.5, 3)], 0, 5), 7.0, 0.9, screw_at=0 if x < 0 else 1)
    # хомут вокруг цевья
    H = 31.2
    o = fillet([(-23.6, H - 20, 9), (-15, H - 33.0, 8), (15, H - 33.0, 8), (23.6, H - 20, 9), (23.2, H + 6, 8), (18.6, H + 32, 8), (9, H + 38.9, 7), (-9, H + 38.9, 7),
                (-18.6, H + 32, 8), (-23.2, H + 6, 8)], 0, 4)
    p.clamp(-9, o, 8.5, 1.0, screw_at=next(i for i in range(len(o)) if o[i][0] > 20 and o[i - 1][0] > 20 and abs(o[i][1] - H) < 9))
    g = Part('glass_flash')
    g.lathe([(54.6, 15.6), (55.4, 9), (55.8, 0)], GLASS, 36, center=(0, zc))
    r = Part('emit_flash')
    r.lathe([(41, 0), (41, 3.6), (42.4, 3.0), (43, 0)], EMIT, 20, center=(0, zc))
    return p, [g, r], {'fx_flashlight': (57, 0, zc)}


def build_laser():
    """Начало координат: правый борт цевья, корпус висит в сторону -Y (правая сторона)."""
    p = Part('att_laser')
    yc = -11.0
    o = fillet([(-24, -9), (20, -9), (24, -6), (24, 7), (19, 9.5), (-20, 9.5), (-24, 6)], 1.6, 3)
    p.prism(o, yc - 8.4, yc + 8.4, POLY, bevel=1.7, segs=3)
    p.lathe([(22, 0), (22, 6.4), (27, 6.4, 0.8), (31, 5.4, 0.6), (31, 3.6), (29.5, 3.2), (29.5, 0)], STEEL, 28, center=(yc, 0.5))
    p.box(-14, 12, yc - 9.6, yc - 7.6, -5, 5, PAINT, bevel=0.5, r=1.4)
    p.screw((-10, yc - 9.4, 0), (0, -1, 0), 2.4, 1.2, 'slot', roll=0.6)
    p.screw((8, yc - 9.4, 0), (0, -1, 0), 2.4, 1.2, 'slot', roll=1.9)
    # тумблер
    p.lathe([(8.5, 0), (8.5, 3.6), (11, 3.6), (11, 1.4), (17, 1.9, 0.6), (17, 0)], FAST, 14, rnd=0.3, m=Matrix.Translation((-12, yc, 0)) @ Matrix.Rotation(-math.pi / 2, 4, 'Y'))
    # площадка и изолента
    p.box(-20, 18, -4.6, 3.4, -7, 7.6, RUBBER, bevel=1.0, r=1.8)
    o = fillet([(yc - 9.2, -9.8), (yc + 9.0, -9.8), (3.2, -9.0), (3.2, 9.4), (yc + 9.0, 10.3), (yc - 9.2, 10.3)], 2.0, 3)
    for x0, x1 in ((-21, -15), (13, 19)):
        p.prism(o, x0, x1, RUBBER, plane='YZ', bevel=0.5, relief=R_TAPE)
    # проводок
    path = [(-23, yc, -3), (-27, yc, -4), (-31, yc + 3, -3), (-34, yc + 8, 1), (-39, yc + 11, 4), (-46, yc + 11.6, 4)]
    p.sweep(path, 1.1, RUBBER, segs=7)
    g = Part('glass_laser')
    g.lathe([(29.7, 3.3), (30.0, 0)], EMIT, 18, center=(yc, 0.5))
    return p, [g], {'fx_laser': (31, yc, 0.5)}
