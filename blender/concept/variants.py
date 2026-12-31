"""Три черновых силуэта. A: гаражный хардкор. B: утяжелённый металлолом. C: ржавый каркас.

Имена деталей совпадают с узлами рабочей модели, чтобы выбранный вариант встал на её место без правок сайта.
Внутренности условные, размеры подобраны на глаз под общий силуэт.
"""
import math

from mathutils import Matrix, Vector

from lib.core import (BARREL, FAST, MAG, R_THREAD, Part, circle, fillet, inset, rrect, slot)
from parts import bolt as bolts
from parts import magazine
from parts.magazine import LEN, section, subdiv, to3
from parts.receiver import arch

from . import shared as S
from .looks import BARE, CABLE, CLOTH, COPPER, PINE, PLATE, PLY, PRIMER, RUST, SHEET, TBLACK, TBLUE
from .shared import PI, bead, bolt, coil, hull2, jag, wavy, wire, wrap

T = Matrix.Translation
R = Matrix.Rotation


def ring(x, r, cz=0.0, n=40):
    return [(x, r * math.cos(a), cz + r * math.sin(a)) for a in [2 * PI * k / n for k in range(n + 1)]]


def inner():
    """Рама, затвор, пружина, направляющая: из рабочей модели, они не меняются."""
    return [bolts.build_carrier(), bolts.build_bolt(), bolts.build_spring(), bolts.build_guide()]


# ================================================================ A

def a_receiver():
    p = Part('receiver')
    o = jag([(-206, -44, 5), (-196, -52, 5), (-124, -54), (-60, -53), (-58, -59, 2), (20, -58, 2), (24, -49, 3), (56, -45, 6), (63, -36, 4), (62, 4), (-60, 6), (-205, 3)], 0.6, 24, 101)
    p.solid(lambda q: q.prism(o, -17, 17, bevel=3.4, segs=3),
            [lambda c: c.box(-190, 34, -15, 15, -9, 40, r=0, bevel=0), lambda c: c.prism(jag([(-84, -4, 2), (29, -3, 2), (28, 30), (-83, 30)], 0.5, 18, 7), -30, -10, bevel=0)],
            SHEET, bevel=0.4, segs=1, angle=50)
    p.box(30, 64, -14.6, 14.6, -34, 11, BARE, bevel=1.0)
    p.box(-206, -197, -14.8, 14.8, -6, 23, RUST, bevel=1.6, r=5)
    # борт собран из двух внахлёст приклёпанных листов
    y0, y1 = -19.0, -16.8
    rear = jag([(-207, -45, 4), (-190, -53.5, 4), (-120, -55, 1), (-86, -53, 2), (-79, -22, 2), (-88, 4, 1), (-206, 5, 2)], 1.0, 15, 102)
    front = jag([(-64, -52, 2), (-54, -59.5, 2), (18, -58.5, 2), (27, -47, 3), (59, -44, 5), (62, -14, 1), (36, -7.5, 2), (-70, -8.5, 2)], 1.0, 14, 103)
    mid = jag([(-92, -52, 2), (-56, -50, 2), (-60, -12, 2), (-88, -10, 2)], 0.9, 12, 104)
    p.prism(rear, y0, y1, PRIMER, bevel=0.5)
    p.prism(front, y0 - 0.2, y1, SHEET, bevel=0.5)
    p.prism(mid, y0 - 2.0, y0 + 0.4, RUST, bevel=0.5)
    p.prism(jag([(-206, -46, 4), (-120, -53, 2), (24, -50, 3), (60, -42, 4), (60, 2), (-206, 2)], 0.8, 20, 105), 16.8, 18.8, SHEET, bevel=0.5)
    # клёпки вразнобой
    for i, (x, z, r) in enumerate(((-198, -3, 4.2), (-199, -41, 4.4), (-172, -48, 4.0), (-141, -50, 4.4), (-104, -49, 4.0), (-104, -1.5, 3.8), (-140, 0, 4.2), (52, -20, 4.6), (52, -38, 4.2),
                                   (30, -41, 4.0), (10, -52.5, 4.0), (-14, -53, 4.4), (-42, -53, 4.0), (30, -14, 4.0), (-52, -14, 3.8), (0, -14.5, 3.8))):
        p.rivet((x, y0 - 0.1, z), (0, -1, 0), r, 2.3)
        p.rivet((x, 18.7, z), (0, 1, 0), r, 2.2)
    for x, z in ((-85, -46), (-64, -45), (-83, -17), (-65, -18)):
        p.rivet((x, y0 - 1.9, z), (0, -1, 0), 3.6, 2.0)
    bolt(p, -178, -24, y0, 6.0, 4.4, roll=0.5, washer=8.6)
    p.screw((36, y0, -28), (0, -1, 0), 4.6, 2.4, 'slot', roll=0.9, washer=6.6)
    # грубые швы
    bead(p, (-62, y0 - 0.6, -13), (-58, y0 - 0.6, -50), 2.9, 111, 0.9)
    bead(p, (62.4, -16.6, -36), (62.4, -16.6, 2), 3.1, 112)
    bead(p, (-124, y0 + 0.4, -54.6), (-90, y0 + 0.4, -53.4), 2.6, 113)
    bead(p, (-207, -17.4, -40), (-207, -17.4, 0), 2.7, 114)
    bead(p, (24, y0 + 0.4, -52), (56, y0 + 0.4, -44.4), 2.7, 115, 0.9)
    # отогнутый нижний фланец и горловина
    p.box(-60, 21, -20.4, 20.4, -61.5, -58.6, RUST, bevel=0.6, r=1)
    p.box(-142, -56, -9, 9, -56.6, -53.4, RUST, bevel=0.6)
    p.props = dict(explode_dir=[0.0, 0.0, 0.0], explode_dist=0.0, explode_order=0)
    return p


def a_cover():
    """Крышка: лист, согнутый на колене. Сидит криво, задний край задран."""
    p = Part('dust_cover', pivot=(-196, 0, 6))
    x0, x1 = -199.0, 61.0
    rnd = S.random.Random(5)
    ribs = [(-168, 1.5), (-121, 2.1), (-88, 1.3), (14, 1.7)]
    xs = sorted({x0, x0 + 3, -190, -150, -140, -104, -70, -50, -30, -10, 0, 30, 44, x1 - 3, x1} | {c + d for c, _ in ribs for d in (-7, -4.4, -2.0, 2.0, 4.4, 7)})
    rows = []
    for x in xs:
        h = sum(k * math.exp(-((x - c) / 4.6) ** 4) for c, k in ribs)
        dent = -2.6 * math.exp(-((x + 40) / 20) ** 2) + rnd.uniform(-0.35, 0.35)
        lip = 2.2 if x >= x1 - 3 else 0
        drop = 6.5 * max(0.0, (-186 - x) / 13)
        o = arch(17.4 + h * 0.5 + lip * 0.4, 3.0 + rnd.uniform(-0.7, 0.7), 31 + h + dent + lip - drop, 10.5)
        i = arch(15.8 + h * 0.4 + lip * 0.4, 3.0, 29.2 + h + dent + lip - drop, 9.4)
        rows.append([(x, a, b) for a, b in o] + [(x, a, b) for a, b in reversed(i)])
    m = T((-196, 0, 6)) @ R(math.radians(-1.5), 4, 'Z') @ R(math.radians(2.6), 4, 'X') @ R(math.radians(0.9), 4, 'Y') @ T((196, 0, -5.2))
    port = jag([(-74, -5), (27, -5), (28, 20, 4), (-62, 21.5, 6), (-74, 14, 3)], 0.7, 14, 121)
    p.solid(lambda q: q.loft(rows, caps=True, m=m), [lambda c: c.prism(port, -34, -6, bevel=0)], SHEET, bevel=0.3, segs=1, angle=50)
    # заплата и клёпки
    pt = jag([(-180, 8, 2), (-128, 9, 2), (-126, 21, 2), (-178, 22, 2)], 0.9, 11, 122)
    p.prism(pt, -19.9, -17.2, RUST, bevel=0.5, m=m)
    for x, z in ((-174, 12), (-133, 13), (-152, 18.5)):
        p.rivet(m @ Vector((x, -19.8, z)), (0, -1, 0), 3.4, 2.0)
    bead(p, tuple(m @ Vector((-124, -18.0, 5))), tuple(m @ Vector((-86, -17.8, 5))), 2.4, 123)
    p.props = dict(explode_dir=[-0.12, 1.0, 0.0], explode_dist=0.135, explode_order=3)
    return p


def a_rail():
    p = Part('rail', pivot=(-58, 0, 34))
    S.rail_bar(p, -112, 4, BARE, 131)
    S.leg(p, -101, 15, RUST, seed=132)
    S.leg(p, 33, 13, RUST, seed=135)
    p.box(-4, 40, -8.6, 8.6, 36.2, 39.4, RUST, bevel=0.6)
    for x, r in ((-101, 5.0), (33, 4.6)):
        bolt(p, x, 1.0, -20.4, r, 3.8, roll=x, washer=7.2)
    p.props = dict(explode_dir=[0.0, 1.0, 0.0], explode_dist=0.215, explode_order=1)
    return p


def a_rear():
    p = Part('rear_sight', pivot=(80, 0, 40))
    o = jag([(62, 8, 2), (98, 8, 2), (99, 26, 5), (92, 36, 4), (70, 38, 4), (62, 33, 3)], 0.5, 12, 141)
    p.prism(o, -13.5, 13.5, SHEET, bevel=2.0, segs=2)
    leaf = [(-10, 36), (10, 36), (10.6, 50), (4.0, 50.6), (0, 45), (-4.0, 50.2), (-10.4, 50.4)]
    p.prism(fillet(leaf, 0.7, 2), 74, 77, BARE, plane='YZ', bevel=0.4)
    p.prism([(77, 36.5), (90, 36), (77, 45)], -1.6, 1.6, RUST, bevel=0.3)
    bead(p, (64, -13.6, 9), (97, -13.6, 9), 2.6, 142)
    bead(p, (75, -9.5, 38), (75, 9.5, 38), 1.9, 143, 0.3)
    p.props = dict(explode_dir=[0.15, 1.0, 0.0], explode_dist=0.15, explode_order=2)
    return p


def a_barrel():
    p = Part('barrel', pivot=(62, 0, 0))
    p.lathe([(58, 0), (58, 14), (78, 13.4, 1), (80, 10.6, 1), (262, 9.6), (300, 8.8), (418, 8.2), (420, 7.4), (445, 7.2), (445, 4.2), (430, 3.8), (430, 0)], BARREL, 32, rnd=0.4, rsegs=1)
    # наваренная муфта
    p.lathe([(318, 8), (318, 12.6), (340, 13.2), (340, 8)], RUST, 24, rnd=0.8, shape=lambda a, x, r: r + (0.35 * math.sin(5 * a) if r > 10 else 0))
    for x in (317, 341):
        S.scales(p, ring(x, 9.9), 2.5, int(x), 3.6)
    p.props = dict(explode_dir=[1.0, 0.0, 0.0], explode_dist=0.205, explode_order=4)
    return p


def a_gas():
    """Открытая медная трубка, притянутая к стволу хомутами и изолентой."""
    p = Part('gas_tube', pivot=(100, 0, 23))
    m = T((180, 0, 23)) @ R(math.radians(-0.8), 4, 'Y') @ T((-180, 0, -23))
    p.lathe([(92, 0), (92, 10.6), (262, 10.4), (262, 0)], COPPER, 28, center=(0, 23), rnd=0.5, m=m,
            shape=lambda a, x, r: r - (1.3 * math.exp(-((a - 5.2) / 0.5) ** 2) if r > 5 else 0))
    p.lathe([(94, 10.4), (94, 12.6), (104, 12.6), (104, 10.4)], RUST, 24, center=(0, 23), rnd=0.6, m=m)
    for x, k in ((131, 6), (238, 20)):
        p.clamp(x, hull2(0, 10.8, 23, 11.2, 14), 10.0, 1.1, screw_at=k, zone=FAST)
    wrap(p, hull2(0, 10.8, 23, 11.2, 14), 150, 178, 16, TBLUE, 151, 0.9)
    wrap(p, hull2(0, 10.4, 23, 11.0, 14), 206, 227, 14, TBLACK, 152, 0.9)
    p.props = dict(explode_dir=[0.72, 1.0, 0.0], explode_dist=0.155, explode_order=4)
    return p


def a_block():
    p = Part('gas_block', pivot=(276, 0, 0))
    o = jag([(259, -11, 3), (292, -12, 3), (295, 8, 3), (284, 34, 4), (260, 35, 3)], 0.6, 12, 161)
    p.prism(o, -10.5, 10.5, RUST, bevel=2.0, segs=2)
    p.lathe([(262, 8), (262, 13.6), (296, 13.6), (296, 8)], SHEET, 26, rnd=1.2)
    p.lathe([(281, 0), (281, 8.6), (294, 8.6), (294, 0)], FAST, 6, center=(0, 23), rnd=0.6)
    for s in (-1, 1):
        bead(p, (262, s * 11, 11.5), (292, s * 10, 11.0), 2.8, 162 + s)
    S.scales(p, ring(259, 11.4, 23), 2.4, 165, 3.4)
    p.screw((276, -10.4, -4), (0, -1, 0), 4.0, 3.0, 'hex', roll=0.4)
    p.props = dict(explode_dir=[1.0, 0.0, 0.0], explode_dist=0.265, explode_order=3)
    return p


def front_post(p, zone, x=397, seed=1, wide=9.0):
    """Мушка: косынка из листа, гвоздь в гайке, два загнутых уха."""
    o = jag([(x - 21, 6, 2), (x + 18, 6, 2), (x + 11, 24, 6), (x + 9, 39, 2), (x - 9, 40, 2), (x - 10, 24, 6)], 0.5, 11, seed)
    p.prism(o, -3.2, 3.2, zone, bevel=0.8)
    ear = [(-wide - 1.4, 60, 0.8), (-wide - 3.6, 60, 0.8), (-wide - 3.0, 38.5, 3), (wide + 3.0, 38.0, 3), (wide + 2.6, 57.5, 0.8), (wide + 0.4, 57.5, 0.8), (wide + 0.6, 41, 2), (-wide - 0.6, 41.4, 2)]
    p.prism(fillet(ear, 0, 3), x - 8, x + 8, zone, plane='YZ', bevel=0.5)
    up = T((x, 0, 40.5)) @ R(-PI / 2, 4, 'Y')
    p.lathe([(0, 0), (0, 4.6), (4.6, 4.6), (4.6, 0)], FAST, 6, rnd=0.4, m=up)
    p.lathe([(4, 1.5), (13.4, 1.4), (13.8, 0.6), (13.8, 0)], BARE, 12, m=up)
    p.lathe([(x - 20, 7.6), (x - 20, 12.6), (x + 18, 12.6), (x + 18, 7.6)], zone, 24, rnd=1.0)
    for s in (-1, 1):
        bead(p, (x - 19, s * 4.6, 12.4), (x + 16, s * 4.6, 12.4), 2.3, seed + 3 + s)


def a_front():
    p = Part('front_sight', pivot=(398, 0, 0))
    front_post(p, SHEET, seed=171)
    p.props = dict(explode_dir=[1.0, 0.0, 0.0], explode_dist=0.325, explode_order=2)
    return p


def a_handguard():
    """Вместо цевья: тряпка на стволе и брусок снизу, примотанный лентой."""
    p = Part('handguard', pivot=(160, 0, 0))
    wrap(p, circle(0, 0, 11.4, 30), 80, 122, 17, CLOTH, 181, 1.3, 0.5, lump=0.9)
    o = jag([(98, -12, 3), (103, -26, 5), (122, -31, 5), (214, -30, 6), (229, -20, 5), (231, -9, 2), (98, -8, 2)], 0.9, 20, 182)
    p.solid(lambda q: q.prism(o, -18.5, 18.5, bevel=5.0, segs=2), [lambda c: c.lathe([(80, 0), (80, 11.5), (250, 11.5), (250, 0)], segs=24)], PINE, bevel=0.6, segs=1, angle=50)
    out = fillet([(-19.4, -25, 5), (-13, -32.0, 5), (13, -32.0, 5), (19.4, -25, 5), (19.0, -8, 4), (11.5, 2, 5), (11.5, 26, 9), (4, 34.6, 8), (-4, 34.6, 8), (-11.5, 26, 9), (-11.5, 2, 5), (-19.0, -8, 4)], 0, 3)
    wrap(p, out, 108, 126, 15, TBLACK, 183, 0.9)
    lo = fillet([(-19.2, -24, 5), (-13, -31.4, 5), (13, -31.4, 5), (19.2, -24, 5), (18.8, -8, 5), (9, 10.6, 6), (-9, 10.6, 6), (-18.8, -8, 5)], 0, 3)
    wire(p, lo, 196, 5, 1.1, FAST, 184, side=0.96)
    p.props = dict(explode_dir=[0.62, -1.0, 0.0], explode_dist=0.145, explode_order=5)
    return p


def a_muzzle():
    p = Part('muzzle_default', pivot=(432, 0, 0))
    p.lathe([(419, 7.4), (419, 13.0), (433, 13.0), (433, 7.4)], FAST, 6, rnd=0.8)

    def body(q):
        q.lathe([(432, 6), (432, 11.2), (457, 11.6), (457, 6.6)], RUST, 28, closed=True, rnd=0.5)
    p.solid(body, [lambda c, x=x: c.lathe([(-30, 0), (-30, 2.9), (30, 2.9), (30, 0)], segs=14, m=T((x, 0, 0)) @ R(PI / 2, 4, 'Z')) for x in (441, 449.5)], RUST, bevel=0.4, segs=1)
    S.scales(p, ring(433.4, 11.6), 2.5, 191, 3.6)
    p.props = dict(explode_dir=[1.0, 0.0, 0.0], explode_dist=0.41, explode_order=1)
    return p


def a_grip():
    p = Part('grip', pivot=(-132, 0, -56))
    ss = [-4, 0, 8, 22, 38, 54, 70, 84, 92, 95]
    ww = [48, 47, 43, 39, 41, 39, 42, 46, 46, 43]
    p.loft([[S.grip_pos(s + (a * -0.40 if s < 3 else 0), a + 0.5 * math.sin(i * 3), b) for a, b in S.cham(w, 29 + 2 * math.sin(s / 30), 7)] for i, (s, w) in enumerate(zip(ss, ww))], PINE)
    wrap(p, S.cham(41, 30.5, 8), 26, 74, 18, TBLACK, 201, 1.0, 0.5, pos=S.grip_pos)
    p.screw(S.grip_pos(94.5, 0, 0), (S.GA.x, 0, S.GA.y), 6, 2.6, 'hex', roll=0.5, washer=9)
    p.props = dict(explode_dir=[-0.35, -1.0, 0.0], explode_dist=0.10, explode_order=5)
    return p


GUARD = [(-60, -1), (-65, -2, 4), (-69, -25, 9), (-79, -37, 9), (-109, -36, 9), (-118, -25, 9), (-120, -2, 4), (-126, -1)]


def a_trigger():
    p = Part('trigger', pivot=(-94, 0, -47))
    S.trigger(p, GUARD, RUST)
    p.props = dict(explode_dir=[0.0, -1.0, 0.0], explode_dist=0.09, explode_order=6)
    return p


def selector(y, zone=BARE, **k):
    p = Part('selector', pivot=(-160, y, -4))
    S.lever(p, y, zone, **k)
    p.props = dict(explode_dir=[0.0, 0.0, 1.0], explode_dist=0.10, explode_order=2)
    return p


def a_mag():
    p = Part('magazine', pivot=(-21.5, 0, -45))
    S.mag_curved(p)
    for a in (-15, 8):
        for s in (-1, 1):
            S.arc_rib(p, a, s * 12.4, 34, 172, 11, 2.0, MAG)
    for a, w in ((-33.4, 1), (33.2, 1)):
        S.mag_weld(p, a * 0.93, -12.4, 30, 180, 2.1, int(200 + a))
    S.mag_floor(p, RUST)
    c = to3(LEN + 6, 0, 0)
    d = Vector(to3(LEN + 10, 0, 0)) - Vector(c)
    p.screw(c, tuple(d), 5, 2.6, 'slot', roll=0.5)
    p.box(-60, -54, -7, 7, -74, -60, BARE, bevel=1.0, r=1.4)
    p.props = dict(explode_dir=[0.18, -1.0, 0.0], explode_dist=0.105, explode_order=1)
    return p


def mag_tape(bands, seed):
    p = Part('mag_tape', pivot=(-21.5, 0, -45))
    o = section(68, 29.5, 6.0, 4)
    for j, (s0, s1, w, zone) in enumerate(bands):
        wrap(p, o, s0, s1, w, zone, seed + j, 1.0, 0.55, pos=lambda s, a, b: to3(s, a, b), skew=2.6)
    p.props = dict(explode_dir=[0.18, -1.0, 0.0], explode_dist=0.105, explode_order=1)
    return p


def butt_clip(p, xb, zt, zb, hy, zone, th=3.6, tab=20, seed=1, slant=0.0):
    """Затыльник: согнутый лист с ушами на щёках доски и шурупами."""
    m = T((xb, 0, (zt + zb) / 2)) @ R(slant, 4, 'Y') @ T((-xb, 0, -(zt + zb) / 2))
    p.prism(jag([(xb - th, zb - 1.5, 2), (xb + 0.6, zb - 1.5, 1), (xb + 0.6, zt + 1.5, 1), (xb - th, zt + 1.5, 2)], 0.4, 18, seed), -hy - 1.8, hy + 1.8, zone, bevel=0.9, m=m)
    for s in (-1, 1):
        o = jag([(xb - th + 0.4, zb + 3, 1), (xb + tab, zb + 9, 3), (xb + tab + 2, zt - 8, 3), (xb - th + 0.4, zt - 2, 1)], 1.0, 15, seed + 1)
        p.prism(o, s * (hy - 0.2), s * (hy + 1.9), zone, bevel=0.5, m=m)
        k = 3
        for i in range(k):
            z = zb + 18 + (zt - zb - 34) * i / (k - 1)
            p.screw(m @ Vector((xb + tab * 0.55, s * (hy + 1.7), z)), (0, s, 0), 4.2, 1.8, 'slot', roll=0.6 + i * 1.3)
    for z in (zt - 20, zb + 22):
        p.screw(m @ Vector((xb - th, 0, z)), (-1, 0, 0), 5, 2.0, 'slot', roll=z)


def a_stock():
    """Весло: тёсаная доска, V-вырез снизу, жестяной затыльник на шурупах."""
    p = Part('stock_wood', pivot=(-205, 0, -24))
    o = jag([(-201, 0, 3), (-232, -3), (-262, -6), (-283, -2, 10), (-304, 8, 14), (-350, 7), (-443, -3, 5), (-446, -130, 6), (-404, -128, 3), (-374, -76, 3), (-346, -121, 3),
             (-314, -112, 12), (-289, -68, 14), (-262, -47), (-201, -46, 3)], 1.3, 26, 211)
    chips = [lambda c: c.prism([(-420, 9), (-402, -1.5), (-396, 9)], -30, -6, bevel=0), lambda c: c.prism([(-326, -122), (-338, -106), (-312, -108)], 4, 30, bevel=0),
             lambda c: c.prism([(-446, -60), (-300, -52), (-300, -51.2), (-446, -58.6)], -30, -11.5, bevel=0)]
    p.solid(lambda q: q.prism(o, -15.5, 15.5, bevel=4.2, segs=2), chips, PINE, bevel=0.5, segs=1, angle=50)
    butt_clip(p, -446, -4, -127, 15.5, RUST, seed=212)
    # железная скоба на шейке
    for s in (-1, 1):
        p.prism(jag([(-203, -40, 2), (-248, -36, 5), (-250, -14, 5), (-203, -7, 2)], 0.7, 14, 214), s * 15.2, s * 18.0, BARE, bevel=0.6)
        for x, z, k in ((-214, -15, 'hex'), (-214, -34, 'slot'), (-240, -25, 'hex')):
            p.screw((x, s * 17.8, z), (0, s, 0), 4.4, 2.8, k, roll=x + z)
    wrap(p, rrect(0, -26.5, 34, 42, 6, 3), -276, -254, 17, TBLACK, 215, 1.0)
    wrap(p, rrect(0, -27, 33.5, 44, 6, 3), -282, -266, 13, TBLUE, 216, 1.7)
    # проволочная скоба на трещине
    for x in (-372, -340):
        p.sweep([(x, -14, -48), (x, -16.6, -48.4), (x - 1, -16.8, -56), (x, -16.6, -63.6), (x, -14, -64)], 1.5, FAST, segs=7)
    p.props = dict(explode_dir=[-1.0, 0.0, 0.0], explode_dist=0.13, explode_order=3)
    return p


def build_a():
    return [a_receiver(), a_cover(), a_rail(), a_rear(), a_trigger(), selector(-19.4), a_grip(), a_barrel(), a_gas(), a_block(), a_front(), a_handguard(), a_muzzle(),
            a_mag(), mag_tape(((92, 124, 20, TBLACK), (118, 134, 15, TBLUE)), 221), a_stock()] + inner()


# ================================================================ B

def b_receiver():
    p = Part('receiver')
    core = [(-206, -50, 3), (-124, -56, 2), (-62, -56, 2), (-60, -60), (22, -60), (24, -52, 2), (62, -50, 2), (64, 8), (-206, 8)]
    p.solid(lambda q: q.prism(fillet(core, 0, 2), -17, 17, bevel=0.8),
            [lambda c: c.box(-190, 34, -15, 15, -9, 40, r=0, bevel=0), lambda c: c.box(-84, 29, -30, -10, -5, 40, r=0, bevel=0)], SHEET, bevel=0.3, segs=1, angle=50)
    p.box(30, 68, -16.6, 16.6, -44, 12, BARE, bevel=1.2)
    # борта из толстых листов, рез горелкой
    side = [(-212, -44, 2), (-198, -60, 2), (-126, -62, 1), (-118, -56, 1), (-66, -56, 1), (-62, -67, 2), (26, -67, 2), (34, -56, 2), (70, -52, 3), (72, 6, 2), (56, 12, 2)]
    right = jag(side + [(31, 12, 1), (30, -7, 4), (-85, -7.6, 4), (-86, 12, 1), (-200, 12, 3), (-212, 2, 2)], 0.7, 6.5, 301)
    p.prism(right, -24.4, -16.8, PLATE, bevel=0.9)
    p.prism(jag(side + [(-200, 12, 3), (-212, 2, 2)], 0.7, 6.5, 302), 16.8, 24.4, PLATE, bevel=0.9)
    # вторая накладка над магазином
    p.prism(jag([(-66, -60, 2), (26, -60, 2), (30, -40, 2), (14, -17, 3), (-56, -17, 3), (-70, -40, 2)], 0.6, 7, 303), -29.6, -24.0, RUST, bevel=0.9)
    p.prism(jag([(-66, -60, 2), (26, -60, 2), (30, -40, 2), (14, -17, 3), (-56, -17, 3), (-70, -40, 2)], 0.6, 7, 304), 24.0, 29.6, RUST, bevel=0.9)
    for x, z, r in ((-198, -8, 7.4), (-196, -46, 7.4), (-134, -48, 6.6), (-104, -20, 6.2), (56, -38, 7.4), (56, -6, 7.4)):
        bolt(p, x, z, -24.2, r, 5.4, roll=x * 0.7, washer=r + 3.6)
    for x, z in ((-54, -50), (14, -50), (-20, -28)):
        bolt(p, x, z, -29.4, 6.2, 5.0, roll=x, washer=9.2)
    # уголок по низу и швы
    p.prism(fillet([(-26, -46), (-26, -64), (26, -64), (26, -46), (24, -46), (24, -61), (-24, -61), (-24, -46)], 0.8, 2), -196, -128, RUST, plane='YZ', bevel=0.6)
    bead(p, (-118, -24.6, -55), (-70, -24.6, -55), 3.2, 311)
    bead(p, (-70, -25.0, -38), (-56, -25.0, -15.6), 3.0, 312)
    bead(p, (14, -25.0, -15.6), (31, -25.0, -40), 3.0, 313)
    bead(p, (71.6, -21, -46), (71.6, -21, 4), 3.4, 314)
    bead(p, (-196, -24.8, 1), (-150, -24.8, 3), 3.0, 315, 1.0)
    p.box(-60, 22, -20, 20, -69, -66, RUST, bevel=0.8)
    p.props = dict(explode_dir=[0.0, 0.0, 0.0], explode_dist=0.0, explode_order=0)
    return p


def b_cover():
    """Крышка-гроб из гнутого листа 4 мм, рёбра проварены."""
    p = Part('dust_cover', pivot=(-196, 0, 6))
    o = [(-23, 8), (-23, 19, 1), (-13, 32.6, 1), (13, 32.6, 1), (23, 19, 1), (23, 8)]
    i = [(19, 8), (19, 17.6), (11, 28.8), (-11, 28.8), (-19, 17.6), (-19, 8)]
    port = jag([(-85, 0), (30, 0), (30, 19, 2), (-72, 20.5, 3), (-85, 10, 2)], 0.6, 8, 321)
    p.solid(lambda q: q.prism(fillet(o + i, 0, 1), -204, 64, plane='YZ', bevel=0), [lambda c: c.prism(port, -40, -8, bevel=0)], PLATE, bevel=0.7, segs=1, angle=40)
    p.prism(fillet([(-21, 8), (-21, 18), (-12, 30.6), (12, 30.6), (21, 18), (21, 8)], 0.5, 1), -206, -201, RUST, plane='YZ', bevel=0.8)
    p.prism(fillet([(-21, 8), (-21, 18), (-12, 30.6), (12, 30.6), (21, 18), (21, 8)], 0.5, 1), 61, 66, RUST, plane='YZ', bevel=0.8)
    for s in (-1, 1):
        bead(p, (-202, s * 13.4, 32.4), (-126, s * 13.2, 32.6), 2.9, 322 + s)
        bead(p, (38, s * 13.4, 32.4), (62, s * 13.2, 32.6), 2.9, 325 + s)
        bead(p, (-202, s * 23.2, 18.8), (-92, s * 23.2, 18.8), 2.9, 328 + s, 0.9)
    for x in (-186, -146):
        nrm = (0, -0.806, 0.592)
        p.screw((x, -18.2, 26), nrm, 5.0, 3.8, 'hex', roll=x, washer=7.4)
    p.props = dict(explode_dir=[-0.12, 1.0, 0.0], explode_dist=0.135, explode_order=3)
    return p


def b_rail():
    p = Part('rail', pivot=(-58, 0, 34))
    S.rail_bar(p, -122, 22, RUST, 331, 13.5)
    p.box(-118, 18, -11.5, 11.5, 32.2, 37.6, PLATE, bevel=0.8)
    for s in (-1, 1):
        bead(p, (-118, s * 11.8, 33.4), (-60, s * 11.8, 33.4), 2.9, 333 + s)
        bead(p, (-30, s * 11.8, 33.4), (17, s * 11.8, 33.4), 2.9, 336 + s)
    p.props = dict(explode_dir=[0.0, 1.0, 0.0], explode_dist=0.215, explode_order=1)
    return p


def b_rear():
    p = Part('rear_sight', pivot=(80, 0, 40))
    p.prism(jag([(66, 10, 2), (84, 10, 2), (84, 40, 3), (66, 44, 3)], 0.5, 9, 341), -12, 12, PLATE, bevel=1.0)
    p.prism([(-10, 40), (10, 40), (10, 51), (3.4, 51), (0, 46), (-3.4, 51), (-10, 51)], 70, 75, BARE, plane='YZ', bevel=0.5)
    bolt(p, 75, 28, -12, 4.6, 4.0, washer=7)
    p.props = dict(explode_dir=[0.15, 1.0, 0.0], explode_dist=0.15, explode_order=2)
    return p


def b_barrel():
    p = Part('barrel', pivot=(62, 0, 0))
    p.lathe([(58, 0), (58, 16), (76, 16, 1), (78, 12.6, 1), (300, 11.4), (360, 10.6), (418, 9.4), (420, 7.4), (445, 7.2), (445, 4.2), (430, 3.8), (430, 0)], BARREL, 32, rnd=0.4, rsegs=1)
    p.props = dict(explode_dir=[1.0, 0.0, 0.0], explode_dist=0.205, explode_order=4)
    return p


def b_gas():
    p = Part('gas_tube', pivot=(100, 0, 23))
    p.lathe([(84, 0), (84, 9.6), (334, 9.2), (334, 0)], COPPER, 24, center=(0, 22), rnd=0.5)
    p.props = dict(explode_dir=[0.72, 1.0, 0.0], explode_dist=0.155, explode_order=4)
    return p


SHZ, SHR = 9.5, 27.0


def b_block():
    p = Part('gas_block', pivot=(276, 0, 0))
    p.prism(circle(0, SHZ, SHR + 2.6, 36), 345, 357, RUST, plane='YZ', holes=[circle(0, 0, 9.0, 24)], bevel=1.4)
    p.lathe([(356, 9), (356, 15.5), (369, 14), (369, 9)], FAST, 6, rnd=0.8)
    S.scales(p, ring(344.4, SHR + 0.8, SHZ, 60), 2.8, 351, 4.0)
    for a in (0.5, 2.1, 3.7, 5.3):
        p.screw((356.6, 21.5 * math.cos(a), SHZ + 21.5 * math.sin(a)), (1, 0, 0), 4.0, 3.6, 'hex', roll=a)
    p.props = dict(explode_dir=[1.0, 0.0, 0.0], explode_dist=0.265, explode_order=3)
    return p


def b_shroud():
    """Дырявый кожух поверх ствола и трубки, стянут хомутами, задняя часть в мешковине."""
    p = Part('handguard', pivot=(160, 0, 0))

    def body(q):
        q.lathe([(72, SHR - 2.4), (346, SHR - 2.4), (346, SHR), (210, SHR + 0.5), (72, SHR)], RUST, 48, closed=True, center=(0, SHZ))
    cuts = []
    n = 8
    for k in range(n // 2):
        def f(c, k=k):
            for j in range(12):
                x = 88 + j * 21.5 + (10.75 if k % 2 else 0)
                if x < 338:
                    c.lathe([(-60, 0), (-60, 6.4), (60, 6.4), (60, 0)], segs=16, m=T((x, 0, SHZ)) @ R(PI * k / 4, 4, 'X') @ R(PI / 2, 4, 'Z'))
        cuts.append(f)
    p.solid(body, cuts, RUST, bevel=0.35, segs=1, angle=45)
    wrap(p, circle(0, SHZ, SHR + 0.8, 40), 84, 148, 24, CLOTH, 361, 1.5, 0.5, lump=1.3, n=52)
    wrap(p, circle(0, SHZ, SHR + 2.4, 40), 140, 154, 12, TBLACK, 362, 1.0, n=52)
    for x, k in ((80, 30), (322, 26)):
        p.clamp(x, circle(0, SHZ, SHR + 0.8, 40), 11.0, 1.3, screw_at=k, zone=FAST)
    # подушка под нижний обвес
    p.prism(jag([(156, -31, 1), (206, -31, 1), (212, -15, 2), (150, -15, 2)], 0.4, 10, 363), -13, 13, PLATE, bevel=1.0)
    for s in (-1, 1):
        bead(p, (154, s * 13.4, -17), (208, s * 13.4, -17), 2.8, 364 + s)
        p.screw((168, s * 12.8, -24), (0, s, 0), 4.6, 3.6, 'hex', roll=0.4)
        p.screw((194, s * 12.8, -24), (0, s, 0), 4.6, 3.6, 'hex', roll=0.9)
    p.props = dict(explode_dir=[0.62, -1.0, 0.0], explode_dist=0.145, explode_order=5)
    return p


def b_front():
    p = Part('front_sight', pivot=(398, 0, 0))
    front_post(p, PLATE, x=388, seed=371, wide=10)
    p.props = dict(explode_dir=[1.0, 0.0, 0.0], explode_dist=0.325, explode_order=2)
    return p


def b_muzzle():
    """Наружная оболочка дульника: сварной короб с косым срезом."""
    p = Part('muzzle_default', pivot=(432, 0, 0))
    o = [(404, -22, 2), (488, -22, 2), (447, 22, 2), (404, 22, 2)]
    slots = [[(x, -12), (x + 8, -12), (x - 2.5, 14), (x - 10.5, 14)] for x in (426, 441, 456)]
    p.solid(lambda q: q.prism(fillet(o, 0, 2), -20.5, 20.5, bevel=2.6, segs=1),
            [lambda c, q=q: c.prism(fillet(q, 1.5, 2), -40, 40, bevel=0) for q in slots] + [lambda c: c.lathe([(420, 0), (420, 11.0), (500, 11.0), (500, 0)], segs=24)],
            BARE, bevel=0.8, segs=1, angle=40)
    p.lathe([(410, 0), (410, 9), (424, 9), (424, 0)], BARE, 20)
    p.prism(rrect(0, 0, 50, 52, 3, 2), 399, 406, RUST, plane='YZ', bevel=1.2)
    for s in (-1, 1):
        bead(p, (407, s * 21.0, -20), (407, s * 21.0, 20), 3.0, 381 + s)
        for z in (-18, 18):
            p.screw((399.4, s * 18, z), (-1, 0, 0), 4.4, 3.6, 'hex', roll=z)
    p.props = dict(explode_dir=[1.0, 0.0, 0.0], explode_dist=0.41, explode_order=1)
    return p


def b_grip():
    """Труба в резиновом шланге."""
    p = Part('grip', pivot=(-132, 0, -56))
    ax = Vector((S.GA.x, 0, S.GA.y))
    m = T((S.TOP.x, 0, S.TOP.y)) @ ax.to_track_quat('X', 'Y').to_matrix().to_4x4() @ Matrix.Diagonal((1, 0.86, 1.18, 1))
    prof = [(-6, 0), (-6, 17)]
    for k in range(12):
        x = 2 + k * 7.0
        prof += [(x, 15.6), (x + 1.2, 18.2), (x + 4.4, 18.2), (x + 5.6, 15.6)]
    prof += [(88, 18.8), (95, 18.8), (95, 0)]
    p.lathe(prof, TBLACK, 28, rnd=0.5, rsegs=1, m=m)
    p.prism(jag([(-158, -62, 2), (-104, -62, 2), (-108, -72, 3), (-150, -74, 3)], 0.5, 9, 391), -15, 15, RUST, bevel=1.0)
    p.screw(S.grip_pos(94.5, 0, 0), (S.GA.x, 0, S.GA.y), 7, 4.0, 'hex', roll=0.5, washer=14)
    p.props = dict(explode_dir=[-0.35, -1.0, 0.0], explode_dist=0.10, explode_order=5)
    return p


def b_trigger():
    p = Part('trigger', pivot=(-94, 0, -47))
    S.trigger(p, [(-60, -4), (-64, -8, 3), (-66, -40, 5), (-116, -40, 5), (-124, -8, 3), (-128, -5)], RUST, 4.4, 15)
    p.props = dict(explode_dir=[0.0, -1.0, 0.0], explode_dist=0.09, explode_order=6)
    return p


def b_mag():
    """Гранёный короб из четырёх прямых кусков, стыки проварены."""
    p = Part('magazine', pivot=(-21.5, 0, -45))
    st = [0, 48, 94, 140, LEN]
    S.mag_curved(p, MAG, 72, 30, stops=st, r=3.0)
    for i, s in enumerate(st[1:4]):
        for y in (-15.2, 15.2):
            S.scales(p, [to3(s + 0.8 * math.sin(k * 1.7), -34 + 68 * k / 16, y) for k in range(17)], 2.8, 401 + i, 4.0)
        S.scales(p, [to3(s, 36.2, -13 + 26 * k / 8) for k in range(9)], 2.6, 404 + i, 3.8)
    # полосы жёсткости на болтах
    for y in (-15, 15):
        S.arc_rib(p, 0, y, 28, 180, 17, 3.2, RUST)
        for s in (36, 71, 117, 170):
            p.screw(to3(s, 0, y + math.copysign(3.0, y)), (0, math.copysign(1, y), 0), 4.8, 3.6, 'hex', roll=s, washer=0)
    S.mag_floor(p, PLATE, 82, 38, 8)
    p.box(-64, -56, -8, 8, -80, -62, BARE, bevel=1.0, r=1.4)
    p.props = dict(explode_dir=[0.18, -1.0, 0.0], explode_dist=0.105, explode_order=1)
    return p


def b_stock():
    """Лопата в железных полосах, у основания ржавая пружина."""
    p = Part('stock_wood', pivot=(-205, 0, -24))
    ang = math.radians(7)
    m = T((-206, 0, -22)) @ R(PI - ang, 4, 'Y')      # ось X уходит назад и вниз
    p.box(-219, -205, -21, 21, -54, 8, PLATE, bevel=1.4, r=2)
    for z in (-45, -1):
        p.screw((-218.6, -13, z), (-1, 0, 0), 5.4, 4.4, 'hex', roll=z)
        p.screw((-218.6, 13, z), (-1, 0, 0), 5.4, 4.4, 'hex', roll=z)
    p.lathe([(8, 0), (8, 11), (112, 11), (112, 0)], BARE, 24, m=m)
    p.lathe([(12, 0), (12, 21), (17, 21), (17, 0)], RUST, 28, rnd=0.7, m=m)
    p.lathe([(86, 0), (86, 22), (91, 22), (91, 0)], RUST, 28, rnd=0.7, m=m)
    coil(p, 19, 84.5, 17.0, 3.7, 7, RUST, segs=10, m=m)
    # распорка из арматуры снизу
    p.sweep(S.spline([(-207, 0, -52), (-232, 0, -66), (-268, 0, -78), (-312, 0, -88)], 6), 4.4, RUST, segs=10)
    bead(p, (-210, -5, -52), (-210, 5, -52), 3.4, 411, 0.3)
    o = jag([(-291, -8, 4), (-304, 9, 8), (-448, -2, 6), (-452, -122, 10), (-438, -138, 10), (-352, -122, 10), (-318, -100, 10), (-296, -62, 6)], 1.4, 24, 412)
    p.solid(lambda q: q.prism(o, -16.5, 16.5, bevel=4.0, segs=2),
            [lambda c: c.prism([(-452, -86), (-452, -72), (-430, -80)], -30, 30, bevel=0), lambda c: c.prism([(-330, 12), (-352, 1), (-360, 12)], -30, -7, bevel=0)], PINE, bevel=0.5, segs=1, angle=50)
    # накладные полосы
    for (x0, z0, x1, z1, w) in ((-282, -32, -452, -46, 12), (-300, -76, -452, -110, 10.5)):
        for s in (-1, 1):
            d = Vector((x1 - x0, z1 - z0)).normalized()
            q = Vector((-d.y, d.x)) * w
            a, b = Vector((x0, z0)), Vector((x1, z1))
            strip = jag([(*(a + q), 3), (*(b + q), 1), (*(b - q), 1), (*(a - q), 3)], 0.5, 20, int(-x0 + z0))
            p.prism(strip, s * 16.2, s * 20.4, RUST, bevel=0.7)
            for t in (0.12, 0.42, 0.72, 0.93):
                c = a.lerp(b, t)
                p.screw((c.x, s * 20.2, c.y), (0, s, 0), 5.6, 4.4, 'hex', roll=t * 9 + s, washer=8.4 if t in (0.12, 0.72) else 0)
    p.prism(jag([(-458, -132, 4), (-451, -138, 1), (-449, 4, 1), (-456, 5, 3)], 0.5, 16, 415), -20, 20, PLATE, bevel=1.4)
    for z in (-18, -112):
        p.screw((-457, 0, z), (-1, 0, 0), 6, 3.0, 'hex', roll=z)
    p.props = dict(explode_dir=[-1.0, 0.0, 0.0], explode_dist=0.13, explode_order=3)
    return p


def build_b():
    return [b_receiver(), b_cover(), b_rail(), b_rear(), b_trigger(), selector(-24.6, RUST, x0=-168, L=62, seed=9), b_grip(), b_barrel(), b_gas(), b_block(), b_front(), b_shroud(), b_muzzle(),
            b_mag(), mag_tape(((148, 166, 17, TBLACK),), 421), b_stock()] + inner()


# ================================================================ C

def c_receiver():
    """Рама из полосы: стенок почти нет, механизм открыт."""
    p = Part('receiver')
    out = [(-206, -44, 6), (-190, -52, 5), (-62, -54, 2), (-60, -58, 2), (20, -58, 2), (24, -48, 4), (60, -40, 6), (62, 4, 2), (34, 5, 2), (30, -9, 5), (-178, -10, 5), (-188, 4, 4), (-206, 4, 3)]
    outl = out[:7] + [(62, 4, 2), (-206, 4, 3)]
    wins = [[(-190, -42, 3), (-190, -18, 3), (-160, -18, 3), (-168, -42, 3)], [(-158, -44, 3), (-150, -18, 3), (-126, -18, 3), (-122, -45, 3)],
            [(-112, -45, 3), (-114, -18, 3), (-72, -18, 3), (-68, -45, 3)], [(-54, -48, 3), (-58, -18, 3), (-30, -18, 3), (-10, -49, 3)], [(2, -49, 3), (-18, -18, 3), (22, -18, 3), (14, -44, 3)],
            [(30, -36, 3), (32, -19, 3), (52, -16, 3), (52, -30, 3)]]
    holes = [jag(w, 0.6, 11, 500 + i, 2) for i, w in enumerate(wins)]
    p.prism(jag(out, 0.8, 13, 501), -17.6, -14.0, RUST, holes=holes, bevel=0.7)
    p.prism(jag(outl, 0.8, 13, 502), 14.0, 17.6, RUST, holes=holes, bevel=0.7)
    # дно, передний и задний вкладыши, распорки
    p.box(-200, -124, -14.4, 14.4, -52, -48, RUST, bevel=0.6)
    p.box(38, 62, -14.4, 14.4, -14, 10, BARE, bevel=1.0)
    p.box(-208, -192, -14.4, 14.4, -46, 6, RUST, bevel=1.0)
    for x, z in ((-176, -46), (-118, -48), (-64, -14), (26, -14), (56, -8), (-198, -8), (-198, -38), (18, -52), (-54, -52)):
        p.lathe([(-14, 0), (-14, 3.6), (14, 3.6), (14, 0)], FAST, 12, m=T((x, 0, z)) @ S.ROT_Y)
        bolt(p, x, z, -17.4, 4.4, 3.4, roll=x, washer=6.4 if int(x) % 3 == 0 else 0)
    # арматура по верху левого борта
    p.sweep([(-204, 16, 6), (-120, 16, 7), (-30, 16, 6), (58, 15, 7)], 3.2, RUST, segs=9)
    # условное нутро за окнами: кронштейн и пружинка
    p.prism(jag([(-140, -40, 2), (-106, -44, 3), (-100, -22, 4), (-128, -16, 4), (-146, -24, 3)], 0.4, 10, 503), -5, 5, BARE, bevel=0.9)
    coil(p, -168, -138, 5.0, 1.0, 7, FAST, center=(0, -30), segs=6)
    p.lathe([(-6.5, 0), (-6.5, 5), (6.5, 5), (6.5, 0)], FAST, 14, rnd=0.5, m=T((-118, 0, -30)) @ S.ROT_Y)
    bead(p, (61, -15.5, -36), (61, -15.5, 2), 2.8, 511)
    bead(p, (-60, -17.8, -20), (-56, -17.8, -46), 2.6, 512)
    bead(p, (-207, -15.5, -38), (-207, -15.5, 0), 2.6, 513)
    bead(p, (-60, -17.8, -57), (18, -17.8, -57), 2.5, 514, 0.5)
    p.box(-62, 21, -18, 18, -60.5, -57.6, RUST, bevel=0.6)
    p.props = dict(explode_dir=[0.0, 0.0, 0.0], explode_dist=0.0, explode_order=0)
    return p


def c_cover():
    """Крышки нет: узел остаётся, но это короткий хомут у задней стенки."""
    p = Part('dust_cover', pivot=(-196, 0, 6))
    o = [(-18.4, -2), (-18.4, 16, 8), (-8, 24, 6), (8, 24, 6), (18.4, 16, 8), (18.4, -2), (15.8, -2), (15.8, 15, 7), (7, 21.4, 5), (-7, 21.4, 5), (-15.8, 15, 7), (-15.8, -2)]
    p.prism(fillet(o, 0, 3), -204, -186, RUST, plane='YZ', bevel=0.6)
    bolt(p, -195, 2, -18.2, 4.0, 3.2, washer=6)
    p.props = dict(explode_dir=[-0.12, 1.0, 0.0], explode_dist=0.135, explode_order=3)
    return p


def c_rail():
    """Полоса на двух дугах из арматуры."""
    p = Part('rail', pivot=(-58, 0, 34))
    S.rail_bar(p, -108, -6, BARE, 521, 12.5)
    for x, dx in ((-98, -16), (-18, 52)):
        for s in (-1, 1):
            foot = x + dx
            p.sweep(S.spline([(foot, s * 19.6, -6), (foot, s * 19.8, 8), (x + dx * 0.45, s * 18.2, 25), (x, s * 9.6, 36.6), (x, 0, 38.2)], 5), 3.1, RUST, segs=9)
            bead(p, (foot, s * 19.4, -9), (foot, s * 19.4, 0), 2.6, 522 + s + x, 0.3)
            bead(p, (x - 5, s * 8.4, 37.0), (x + 6, s * 8.4, 37.0), 2.4, 530 + s + x, 0.3)
    p.props = dict(explode_dir=[0.0, 1.0, 0.0], explode_dist=0.215, explode_order=1)
    return p


def c_rear():
    p = Part('rear_sight', pivot=(80, 0, 40))
    p.lathe([(60, 8), (60, 13.4), (92, 13.4), (92, 8)], RUST, 22, rnd=1.0)
    p.prism(jag([(66, 11, 1), (84, 11, 1), (80, 36, 3), (70, 37, 3)], 0.5, 9, 541), -3, 3, RUST, bevel=0.7)
    p.prism(fillet([(-8, 34), (8, 34), (8, 48, 1), (3.4, 48), (0, 43.5), (-3.4, 48), (-8, 48, 1)], 0.4, 2), 73, 75.4, BARE, plane='YZ', bevel=0.4)
    bead(p, (67, -3.6, 13.4), (84, -3.6, 13.4), 2.2, 542, 0.3)
    p.props = dict(explode_dir=[0.15, 1.0, 0.0], explode_dist=0.15, explode_order=2)
    return p


def c_barrel():
    p = Part('barrel', pivot=(62, 0, 0))
    p.lathe([(58, 0), (58, 11.4), (72, 11.4, 1), (74, 9.0, 1), (300, 8.2), (418, 7.4), (420, 7.0), (452, 7.0), (452, 4.2), (430, 3.8), (430, 0)], RUST, 28, rnd=0.4, rsegs=1)
    p.lathe([(421, 7.05), (438, 7.05)], BARE, 32, relief=R_THREAD)
    p.props = dict(explode_dir=[1.0, 0.0, 0.0], explode_dist=0.205, explode_order=4)
    return p


def c_gas():
    p = Part('gas_tube', pivot=(100, 0, 23))
    path = S.spline([(88, 0, 22), (120, 0, 23), (160, 0.6, 24.6), (205, -0.4, 23.0), (262, 0, 22.4)], 8)
    p.sweep(path, 6.4, COPPER, segs=18)
    for x, sd in ((104, 0.62), (236, 0.66)):
        wire(p, hull2(0, 9.2, 23.2, 6.8, 12), x, 6, 1.1, FAST, int(x), side=sd)
    p.props = dict(explode_dir=[0.72, 1.0, 0.0], explode_dist=0.155, explode_order=4)
    return p


def c_block():
    p = Part('gas_block', pivot=(276, 0, 0))
    p.lathe([(262, 7.6), (262, 12.0), (282, 12.0), (282, 7.6)], RUST, 6, rnd=0.8)
    p.lathe([(258, 0), (258, 9.2), (276, 9.2), (276, 0)], FAST, 6, center=(0, 22.4), rnd=0.7)
    p.prism(jag([(262, 8), (280, 8), (274, 18), (262, 18)], 0.4, 8, 551), -5, 5, RUST, bevel=0.8)
    for s in (-1, 1):
        bead(p, (262, s * 6.4, 12.6), (279, s * 6.4, 11.6), 2.4, 552 + s, 0.3)
    p.props = dict(explode_dir=[1.0, 0.0, 0.0], explode_dist=0.265, explode_order=3)
    return p


def c_handguard():
    """Обрезок фанеры, прикрученный проволокой, и тряпка."""
    p = Part('handguard', pivot=(160, 0, 0))
    o = jag([(110, -30.5, 3), (218, -31, 4), (226, -20, 4), (214, -15.5, 2), (112, -15, 2), (106, -22, 3)], 0.8, 17, 561)
    p.prism(o, -14.4, 14.4, PLY, bevel=1.0, segs=1)
    p.box(118, 206, -7, 7, -16, -8, PINE, bevel=0.8)
    lo = fillet([(-15.0, -25, 2), (-14, -31.2, 2), (14, -31.2, 2), (15.0, -25, 2), (14.6, -15, 2), (7, 9, 5), (-7, 9, 5), (-14.6, -15, 2)], 0, 3)
    wire(p, lo, 124, 5, 1.1, FAST, 562, side=0.95)
    wire(p, lo, 200, 4, 1.1, FAST, 563, side=0.93)
    wrap(p, fillet([(-15.4, -25, 2), (-14, -32, 2), (14, -32, 2), (15.4, -25, 2), (14.8, -14, 3), (9, 9.5, 5), (-9, 9.5, 5), (-14.8, -14, 3)], 0, 3), 146, 188, 18, CLOTH, 564, 1.1, 0.5, lump=1.0)
    p.props = dict(explode_dir=[0.62, -1.0, 0.0], explode_dist=0.145, explode_order=5)
    return p


def c_front():
    """Петля из прутка с гвоздём внутри."""
    p = Part('front_sight', pivot=(398, 0, 0))
    loop = [(392, -7, 8), (393, -9.5, 26), (394, -11.5, 42), (394, -8.5, 56), (394, 0, 61.5), (394, 8.5, 56), (394, 11.5, 42), (393, 9.5, 26), (392, 7, 8)]
    p.sweep(S.spline(loop, 5), 2.3, RUST, segs=8)
    p.sweep([(394, -11, 40), (394, 0, 39.4), (394, 11, 40)], 2.2, RUST, segs=8)
    p.lathe([(0, 0), (0, 1.5), (14.4, 1.3), (15, 0)], BARE, 10, m=T((394, 0, 39)) @ R(-PI / 2, 4, 'Y'))
    p.sweep([(412, 0, 7), (396, 0, 39)], 2.4, RUST, segs=8)
    p.lathe([(384, 7), (384, 11.4), (416, 11.4), (416, 7)], RUST, 22, rnd=0.9)
    for s in (-1, 1):
        bead(p, (386, s * 7.2, 9.4), (398, s * 7.2, 9.4), 2.4, 571 + s, 0.4)
    p.props = dict(explode_dir=[1.0, 0.0, 0.0], explode_dist=0.325, explode_order=2)
    return p


def c_muzzle():
    p = Part('muzzle_default', pivot=(432, 0, 0))

    def body(q):
        q.lathe([(434, 7), (434, 10.4), (462, 13.4), (462, 11.6), (444, 8.6), (444, 7)], RUST, 24, closed=True)
    p.solid(body, [lambda c, a=a: c.box(448, 470, -1.4, 1.4, -30, 30, r=0, bevel=0, m=R(a, 4, 'X')) for a in (0.3, 0.3 + PI / 2)], RUST, bevel=0.3, segs=1)
    S.scales(p, ring(433.6, 10.0), 2.4, 581, 3.4)
    p.props = dict(explode_dir=[1.0, 0.0, 0.0], explode_dist=0.41, explode_order=1)
    return p


def c_grip():
    """Петля из полосы, середина обмотана тряпкой."""
    p = Part('grip', pivot=(-132, 0, -56))
    path = fillet([(-104, -53), (-116, -56, 6), (-146, -136, 9), (-176, -142, 9), (-184, -132, 7), (-156, -58, 6), (-166, -52)], 0, 4)
    p.sweep([(x, 0, z) for x, z in path], 1.0, RUST, prof=rrect(0, 0, 3.4, 19, 0.8, 2), up=(0, 0.0001, 1))
    wrap(p, fillet(S.cham(41, 24, 7), 2, 2), 24, 74, 19, CLOTH, 591, 1.2, 0.5, pos=S.grip_pos, lump=0.9)
    wrap(p, fillet(S.cham(41, 25, 7), 2, 2), 20, 32, 11, TBLACK, 592, 1.4, pos=S.grip_pos)
    wire(p, fillet(S.cham(43, 26, 7), 2, 2), 70, 4, 1.1, FAST, 593, pos=S.grip_pos, side=0.1)
    p.props = dict(explode_dir=[-0.35, -1.0, 0.0], explode_dist=0.10, explode_order=5)
    return p


def c_trigger():
    p = Part('trigger', pivot=(-94, 0, -47))
    S.trigger(p, GUARD, RUST, 2.7, rod=True)
    p.props = dict(explode_dir=[0.0, -1.0, 0.0], explode_dist=0.09, explode_order=6)
    return p


def c_stock():
    """Узкое фанерное весло с трещинами."""
    p = Part('stock_wood', pivot=(-205, 0, -24))
    o = jag([(-204, -8, 3), (-262, -14), (-300, -18, 10), (-330, -12, 12), (-446, -22, 7), (-452, -92, 9), (-440, -102, 9), (-352, -86, 12), (-318, -56, 14), (-286, -42, 10), (-204, -38, 3)], 0.9, 24, 601)

    def crack(pts, w):
        up = [(x, z + w * (1 - i / (len(pts) - 1)) + 0.15) for i, (x, z) in enumerate(pts)]
        dn = [(x, z - w * (1 - i / (len(pts) - 1)) - 0.15) for i, (x, z) in enumerate(pts)]
        return up + dn[::-1]
    c1 = crack([(-456, -49), (-432, -52), (-420, -47), (-396, -51), (-378, -46), (-352, -48)], 1.8)
    c2 = crack([(-456, -76), (-438, -73), (-424, -77), (-404, -73)], 1.1)
    win = fillet([(-414, -82, 5), (-352, -70, 6), (-352, -64, 4), (-412, -64, 5)], 0, 2)
    p.solid(lambda q: q.prism(o, -10.5, 10.5, bevel=1.4, segs=1), [lambda c: c.prism(c1, -30, 30, bevel=0), lambda c: c.prism(c2, -30, 30, bevel=0),
                                                                   lambda c: c.prism([(-452, -100), (-430, -106), (-456, -84)], -30, 30, bevel=0)], PLY, bevel=0.4, segs=1, angle=50)
    # две железные накладки к раме
    for s in (-1, 1):
        p.prism(jag([(-196, -34, 2), (-268, -36, 6), (-270, -20, 6), (-196, -12, 2)], 0.6, 14, 603), s * 10.3, s * 13.4, RUST, bevel=0.6)
        for x, z, k in ((-212, -23, 'hex'), (-236, -25, 'hex'), (-258, -28, 'slot')):
            p.screw((x, s * 13.2, z), (0, s, 0), 4.4, 3.2, k, roll=x)
    zz = lambda x: (-12 - (-x - 330) * 0.086, -86 - (-x - 352) * 0.182)

    def sect(x):
        t, b = zz(x)
        return rrect(0, (t + b) / 2, 21.6, t - b + 0.6, 2.4, 2)
    wire(p, sect(-436), -442, 5, 1.2, FAST, 604, side=0.55)
    wire(p, sect(-388), -394, 6, 1.2, FAST, 605, side=0.55)
    wrap(p, lambda x: rrect(0, -31.5, 23, 34 + 0.04 * (-x - 280), 5, 3), -304, -276, 17, TBLUE, 606, 1.0)
    wrap(p, sect, -374, -342, 20, TBLACK, 607, 1.0)
    p.prism(jag([(-455.5, -90, 2), (-452, -90), (-446.5, -24), (-450, -23, 2)], 0.3, 14, 608), -12, 12, RUST, bevel=0.7)
    p.props = dict(explode_dir=[-1.0, 0.0, 0.0], explode_dist=0.13, explode_order=3)
    return p


def c_mag():
    """Рабочий магазин с окнами: сквозь них видны патроны."""
    p = magazine.build_magazine()
    for f in p.bm.faces:
        if f[p.zl] == MAG:
            f[p.zl] = RUST
    S.mag_weld(p, -31, -12.6, 26, 98, 2.1, 611)
    return p


def build_c():
    tape = mag_tape(((112, 132, 18, TBLACK),), 621)
    o = section(68, 28.5, 6.0, 4)
    wire(tape, o, 144, 5, 1.1, FAST, 622, pos=lambda s, a, b: to3(s, a, b), side=0.2)
    return [c_receiver(), c_cover(), c_rail(), c_rear(), c_trigger(), selector(-17.8, RUST, L=56, seed=12), c_grip(), c_barrel(), c_gas(), c_block(), c_front(), c_handguard(), c_muzzle(),
            c_mag(), tape, c_stock()] + inner()


BUILD = {'A': build_a, 'B': build_b, 'C': build_c}
