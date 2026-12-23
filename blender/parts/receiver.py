"""Ствольная коробка, крышка, планка, целик, спуск, переводчик."""
import math

from mathutils import Matrix, Vector

from lib.core import (BARREL, FAST, PAINT, POLY, R_CAST, R_CHECKER, RUBBER, STEEL, WELD, Part, circle, fillet, inset, rrect,
                      slot, smooth)

HW = 17.0          # полуширина коробки
X0, X1 = -205.0, 62.0
ZB, ZT = -54.0, 6.0


def u_profile():
    o = [(-HW, ZT), (-HW, ZB, 4.5), (HW, ZB, 4.5), (HW, ZT)]
    i = [(HW - 1.8, ZT), (HW - 1.8, ZB + 1.8, 3), (-HW + 1.8, ZB + 1.8, 3), (-HW + 1.8, ZT)]
    return fillet(o + i, 0, 3)


def build_receiver():
    p = Part('receiver')

    def body(q):
        q.prism(u_profile(), X0, X1, plane='YZ', bevel=0)

    cuts = [
        lambda c: c.box(-60, 18, -14.6, 14.6, -70, -40, r=0, bevel=0),                       # окно магазина
        lambda c: c.box(-116, -76, -4.5, 4.5, -70, -40, r=0, bevel=0),                       # щель спуска
        lambda c: c.prism(fillet([(-82, -3, 3), (28, -3, 3), (28, 20), (-82, 20)], 0, 3), -30, -8, bevel=0),  # нижняя кромка окна выброса
        lambda c: c.prism(slot(-150, -33, 26, 7), -30, 30, bevel=0),                         # облегчающие прорези
        lambda c: c.prism(slot(-182, -33, 20, 7), -30, 30, bevel=0),
    ]
    p.solid(body, cuts, PAINT, bevel=0.45, segs=2)

    # передний и задний вкладыши
    p.box(33, 63.5, -15.4, 15.4, -51, 13, STEEL, bevel=1.0, dens=0.6)
    p.box(X0 - 3, -190, -15.4, 15.4, -51, 8, STEEL, bevel=1.0, dens=0.6)
    p.box(-186, 30, 11.6, 15.3, 1.5, 3.4, STEEL, bevel=0.3, r=0.3, dens=0.6)                  # направляющие рамы
    p.box(-186, 30, -15.3, -11.6, -7.0, -5.0, STEEL, bevel=0.3, r=0.3, dens=0.6)

    for s in (-1, 1):                                                                        # s=-1: правая сторона
        y0, y1 = (HW - 0.4, HW + 1.0) if s > 0 else (-HW - 1.0, -HW + 0.4)
        # штампованные рёбра жёсткости
        p.prism(fillet([(-196, -14.5), (-90, -14.5), (-80, -10.5), (-196, -10.5)], 1.6, 3), y0, y1, PAINT, bevel=0.9, segs=3)
        p.prism(fillet([(-64, -44), (22, -44), (22, -39.5), (-64, -39.5)], 2.0, 3), y0, y1, PAINT, bevel=0.9, segs=3)
        # усиление над магазином
        o = fillet([(-50, -34), (8, -34), (14, -28), (14, -17), (8, -11), (-50, -11), (-56, -17), (-56, -28)], 3, 3)
        yy = (y0, y1 + 0.5) if s > 0 else (y0 - 0.5, y1)
        p.prism(o, *yy, PAINT, holes=[inset(fillet([(-50, -34), (8, -34), (14, -28), (14, -17), (8, -11), (-50, -11), (-56, -17), (-56, -28)], 3, 3), 4.2)],
                bevel=0.7, segs=2)
        for x, z, r in ((54, -3, 3.4), (54, -44, 3.4), (40, -25, 3.4), (-198, 0, 3.2), (-198, -46, 3.2), (-70, -48, 2.6), (-70, -25, 2.8), (26, -48, 2.6)):
            p.rivet((x, s * HW, z), (0, s, 0), r, 1.7)

    # правая сторона: приваренная заплата с разнокалиберным крепежом
    pl = fillet([(-134, -50), (-94, -50), (-91, -46), (-91, -24), (-97, -19), (-131, -20), (-138, -26), (-138, -46)], 1.2, 2)
    p.prism(pl, -HW - 1.9, -HW + 0.2, STEEL, bevel=0.45)
    p.weld([(-138.3, -HW - 0.7, -45), (-138.3, -HW - 0.7, -26), (-131, -HW - 0.7, -19.6), (-112, -HW - 0.7, -19.4)], 1.7, 3)
    p.weld([(-90.6, -HW - 0.7, -30), (-90.6, -HW - 0.7, -46), (-94.5, -HW - 0.7, -50.2), (-116, -HW - 0.7, -50.2)], 1.6, 4)
    p.screw((-131, -HW - 1.7, -43), (0, -1, 0), 3.6, 2.6, 'hex', roll=0.3, washer=5.2)
    p.screw((-98.5, -HW - 1.7, -28), (0, -1, 0), 3.0, 1.9, 'slot', roll=0.9)

    # левая сторона: две полосы и шов
    p.prism(fillet([(-150, -52), (-92, -52), (-92, -40), (-150, -40)], 1.5, 2), HW - 0.2, HW + 1.8, STEEL, bevel=0.45)
    p.weld([(-149, HW + 0.8, -39.6), (-93, HW + 0.8, -39.6)], 1.7, 5)
    for x, k, r in ((-143, 'hex', 3.2), (-121, 'slot', 3.4), (-99, 'hex', 3.9)):
        p.screw((x, HW + 1.6, -46.3), (0, 1, 0), r, 2.3, k, roll=x)

    # швы на стыке с передним вкладышем
    for s in (-1, 1):
        p.weld([(X1 + 0.6, s * (HW - 0.6), -48), (X1 + 0.6, s * (HW - 0.6), 3)], 1.9, 7 + s)
        p.weld([(X0 - 0.4, s * (HW - 0.8), -49), (X0 - 0.4, s * (HW - 0.8), -12)], 1.7, 17 + s)
    p.weld([(X1 + 0.6, -HW + 3, ZB + 0.8), (X1 + 0.6, HW - 3, ZB + 0.8)], 1.8, 23)

    # спусковая скоба: гнутая полоса
    path = fillet([(-60, ZB - 0.6, 0), (-64, ZB - 1.5, 4), (-69, ZB - 24, 9), (-78, ZB - 35, 9), (-108, ZB - 35, 9), (-118, ZB - 25, 9), (-119.5, ZB - 1.5, 4), (-124, ZB - 0.6, 0)], 0, 5)
    p.sweep([(x, 0, z) for x, z in path], 1.0, PAINT, prof=rrect(0, 0, 2.2, 14, 0.9, 2), up=(0, 0.0001, 1))
    p.box(-140, -58, -8, 8, ZB - 1.9, ZB + 0.3, PAINT, bevel=0.6)
    for x in (-134, -64):
        p.rivet((x, 4.2, ZB - 1.8), (0, 0, -1), 2.2, 1.2)
        p.rivet((x, -4.2, ZB - 1.8), (0, 0, -1), 2.2, 1.2)

    # защёлка магазина и горловина
    p.prism(fillet([(-63, ZB - 1), (-58, ZB - 1), (-57, ZB - 15), (-60, ZB - 27), (-65, ZB - 28), (-63, ZB - 14)], 1.4, 3), -5.5, 5.5, STEEL, bevel=0.8)
    for s in (-1, 1):
        p.box(-61, 19, s * 14.4, s * 16.6, ZB - 5, ZB + 1, PAINT, bevel=0.6, r=1.2)
    p.box(17.5, 20, -16.6, 16.6, ZB - 5, ZB + 1, PAINT, bevel=0.6, r=0.6)
    # антабка
    ring = [(-207 + 7 * math.cos(a), 17.5 + 0.0, -30 + 10 * math.sin(a)) for a in [2 * math.pi * k / 20 for k in range(20)]]
    p.sweep(ring, 1.5, STEEL, segs=7, closed=True)
    p.box(-203, -193, HW - 0.3, HW + 2.2, -34, -26, STEEL, bevel=0.6)
    p.props = dict(explode_dir=[0.0, 0.0, 0.0], explode_dist=0.0, explode_order=0)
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


def build_dust_cover():
    p = Part('dust_cover', pivot=(-196, 0, 6))
    x0, x1 = -197.0, 63.0
    ribs = [-176, -154, -132, -110, -88, -66, -44, -22, 0]

    def rib(x):
        return max(math.exp(-((x - c) / 4.1) ** 4) for c in ribs)
    xs = [x0]
    for c in ribs:
        xs += [c + d for d in (-5.6, -4.2, -2.9, 2.9, 4.2, 5.6)]
    xs += [14, 26, 30, 32, 60, x1]
    xs = sorted(set(xs))

    def shell(q):
        O, I = [], []
        for x in xs:
            h = 1.25 * rib(x) + 0.9 * smooth(27, 31, x)
            tail = 1 - 0.35 * smooth(-186, -198, x) if x < -186 else 1
            zt = 6 + (24.5 + h) * (1 if tail == 1 else tail)
            o = arch(16.6 + h * 0.55, 4.6, zt, 11.5)
            i = arch(15.4 + h * 0.4, 4.6, zt - 1.3, 10.6)
            O.append([(x, a, b) for a, b in o] + [(x, a, b) for a, b in reversed(i)])
        q.loft(O, caps=True)

    port = fillet([(-60, 6.4, 0), (26, 6.4, 0), (26, 21), (-52, 21), (-58, 14.5), (-60, 14.5)], 2.6, 3)
    slotp = [(-80, 0), (27, 0), (27, 12.5), (-80, 12.5)]
    p.solid(shell, [lambda c: c.prism(port, -30, -6, bevel=0), lambda c: c.prism(fillet(slotp, 2.5, 3), -30, -6, bevel=0)],
            PAINT, bevel=0.28, segs=1, angle=50)
    # кнопка фиксации сзади
    p.box(-203, -195.5, -5, 5, 10, 18, STEEL, bevel=1.0, r=2.2)
    p.props = dict(explode_dir=[-0.12, 1.0, 0.0], explode_dist=0.135, explode_order=3)
    return p


def build_rail():
    p = Part('rail', pivot=(-58, 0, 34))
    # планка: трапеция с пазами
    prof = [(-10.6, 41.5), (-10.6, 40), (-8.2, 37.4), (-8.2, 34.6), (8.2, 34.6), (8.2, 37.4), (10.6, 40), (10.6, 41.5), (8.8, 43.2), (-8.8, 43.2)]
    xa, xb = -160, 56
    cuts = []
    x = xa + 9
    while x < xb - 6:
        cuts.append(lambda c, x=x: c.box(x - 2.7, x + 2.7, -20, 20, 40.2, 50, r=0, bevel=0))
        x += 10.4
    p.solid(lambda q: q.prism(fillet(prof, 0.0, 1), xa, xb, plane='YZ', bevel=0), cuts, PAINT, bevel=0.38, segs=1)
    # гнутые хомуты-опоры поверх крышки
    for x, foot, sd in ((-150, -8, 31), (47, -8, 32)):
        o = [(-HW - 2.6, foot), (-HW - 2.6, 20, 11), (-9.5, 34.8, 2), (9.5, 34.8, 2), (HW + 2.6, 20, 11), (HW + 2.6, foot)]
        i = [(HW + 0.5, foot), (HW + 0.5, 19.5, 10), (8.8, 32.4, 2), (-8.8, 32.4, 2), (-HW - 0.5, 19.5, 10), (-HW - 0.5, foot)]
        p.prism(fillet(o + i, 0, 4), x - 6, x + 6, PAINT, plane='YZ', bevel=0.5)
        for s in (-1, 1):
            if x < 0 or s > 0:
                p.screw((x, s * (HW + 2.4), -1), (0, s, 0), 3.4, 2.6, 'hex', roll=0.4 * s + x, washer=4.9)
            else:
                p.screw((x, s * (HW + 2.4), -1), (0, s, 0), 3.7, 2.0, 'slot', roll=0.7)
            p.weld([(x - 5.5, s * 8.7, 35.2), (x + 5.5, s * 8.7, 35.2)], 1.5, sd + s)
    p.props = dict(explode_dir=[0.0, 1.0, 0.0], explode_dist=0.215, explode_order=1)
    return p


def build_rear_sight():
    p = Part('rear_sight', pivot=(80, 0, 40))
    o = fillet([(64, 9), (118, 9), (118, 28), (110, 36), (72, 38), (64, 33)], 2.2, 3)
    p.prism(o, -13, 13, PAINT, bevel=1.4, segs=3)
    # прицельная планка и щиток из уголка
    p.prism(fillet([(66, 38.5), (112, 35.6), (112, 37.8), (68, 44)], 0.8, 2), -7, 7, STEEL, bevel=0.5)
    leaf = fillet([(-11, 40), (11, 40), (11, 55.5, 2.2), (2.4, 55.5, 0.4), (1.7, 50.2, 1.4), (-1.7, 50.2, 1.4), (-2.4, 55.5, 0.4), (-11, 55.5, 2.2)], 0.3, 3)
    p.prism(leaf, 65.5, 68.3, PAINT, plane='YZ', bevel=0.45)
    p.box(80, 92, -9.6, 9.6, 37.5, 42.2, FAST, bevel=0.9, r=1.2)
    p.screw((86, -9.2, 39.8), (0, -1, 0), 3.0, 2.6, 'socket')
    p.screw((86, 9.2, 39.8), (0, 1, 0), 3.0, 2.6, 'socket')
    p.weld([(66, -12.4, 35), (66, 12.4, 35)], 1.4, 41)
    p.weld([(70, -13.2, 9.6), (114, -13.2, 9.6)], 1.7, 42)
    p.weld([(70, 13.2, 9.6), (114, 13.2, 9.6)], 1.7, 43)
    p.props = dict(explode_dir=[0.15, 1.0, 0.0], explode_dist=0.15, explode_order=2)
    return p


def build_trigger():
    p = Part('trigger', pivot=(-94, 0, -47))
    o = fillet([(-100, -45), (-88, -45), (-86.5, -54), (-85.5, -64), (-82.5, -73), (-80.5, -77.5, 1), (-83.6, -78.4, 1), (-88.5, -72), (-92.5, -62), (-95, -54)], 3.0, 4)
    p.prism(o, -3.6, 3.6, STEEL, bevel=1.5, segs=3)
    p.lathe([(-6, 0), (-6, 4), (6, 4), (6, 0)], STEEL, 14, rnd=0.6, m=Matrix.Translation((-94, 0, -47)) @ Matrix.Rotation(math.pi / 2, 4, 'Z'))
    p.props = dict(explode_dir=[0.0, -1.0, 0.0], explode_dist=0.09, explode_order=6)
    return p


def build_selector():
    p = Part('selector', pivot=(-160, -HW - 1.5, -4))
    y1 = -HW - 0.7
    # рычаг: гнутая пластина с загнутой полкой
    o = fillet([(-167, -5, 6), (-160, 3.4, 6), (-150, 2.6, 5), (-98, -2.4, 2), (-90, -4.4, 2.5), (-90, -9.6, 2.5), (-99, -9.0, 3), (-150, -8.4, 5), (-160, -11.4, 6)], 0, 4)
    p.prism(o, y1 - 1.9, y1, PAINT, bevel=0.5)
    p.prism(fillet([(-99, -9.3), (-90.6, -9.6), (-90.6, -3.8), (-99, -2.4)], 1.4, 3), y1 - 7.6, y1 - 1.4, PAINT, bevel=0.8)
    p.lathe([(0, 0), (0, 5.4), (2.0, 5.4, 0.5), (3.0, 4.2, 0.4), (3.0, 0)], STEEL, 20, m=Matrix.Translation((-160, y1 - 1.6, -4)) @ Matrix.Rotation(-math.pi / 2, 4, 'Z'))
    p.box(-163.4, -156.6, y1 - 4.75, y1 - 4.3, -4.7, -3.3, STEEL, bevel=0.1, r=0.1)
    p.props = dict(explode_dir=[0.0, 0.0, 1.0], explode_dist=0.10, explode_order=2)
    return p


def build_grip():
    """Рукоятка: полимер с насечкой, низ обмотан изолентой."""
    p = Part('grip', pivot=(-132, 0, -56))
    top, bot = Vector((-133, -56)), Vector((-168, -143))
    N = 24
    rings = []
    tape = []
    ax = (bot - top).normalized()
    fw = Vector((-ax.y, ax.x))
    for i in range(N + 1):
        t = i / N
        c = top.lerp(bot, t)
        wx = 50 - 8 * smooth(0, 0.35, t) + 7 * smooth(0.70, 1.0, t)
        wy = 30 - 3.0 * smooth(0, 0.25, t) + 3.5 * math.sin(math.pi * min(1, max(0, (t - 0.15) / 0.75)))
        front = sum(2.6 * math.exp(-((t - k) / 0.06) ** 2) for k in (0.22, 0.44, 0.66))
        sec = []
        for k in range(28):
            a = 2 * math.pi * k / 28 + math.pi
            e = 0.62
            cx = math.copysign(abs(math.cos(a)) ** e, math.cos(a)) * wx / 2
            cy = math.copysign(abs(math.sin(a)) ** e, math.sin(a)) * wy / 2
            if cx > 0:
                cx -= front * (cx / (wx / 2)) * 0.9
            sec.append((cx, cy))
        tilt = 0.0 if t > 0.12 else (0.12 - t) / 0.12
        ring = []
        for cx, cy in sec:
            q = c + fw * cx + ax * (cx * -0.42 * tilt)
            ring.append((q.x, cy, q.y))
        rings.append(ring)
    lo = int(N * 0.70)
    p.loft(rings, POLY, tag=lambda i, q: (POLY, R_CHECKER if 4 <= i < lo else 0))
    # пята
    e = [Vector(v) for v in rings[-1]]
    c = sum(e, Vector()) / len(e)
    dn = Vector((ax.x, 0, ax.y))
    for a, b, s0, s1 in ((0, 1.6, 1.03, 1.06), (1.6, 4.0, 1.06, 0.98)):
        p.loft([[tuple(c + (v - c) * s0 + dn * a) for v in e], [tuple(c + (v - c) * s1 + dn * b) for v in e]], POLY, 0, caps=True)
    p.screw(tuple(c + dn * 3.6), tuple(dn), 4.4, 2.2, 'slot', roll=0.5)
    # изолента внахлёст
    for j, t0 in enumerate((0.705, 0.775, 0.85)):
        rr = []
        for tt, g in ((0, 0.15), (0.008, 0.85), (0.04, 1.0), (0.075, 0.95), (0.083, 0.2)):
            t = (t0 + tt) * N
            i = min(N - 1, int(t))
            f = t - i
            A, B = rings[i], rings[i + 1]
            cc = top.lerp(bot, t / N)
            ring = []
            for q in range(28):
                v = Vector(A[q]).lerp(Vector(B[q]), f)
                d = (v - Vector((cc.x, 0, cc.y)))
                sk = 1.9 * math.sin(2 * math.pi * q / 28 + j * 2.1)
                ring.append(tuple(v + d.normalized() * g + dn * sk))
            rr.append(ring)
        p.loft(rr, RUBBER, 3, caps=False)
    p.props = dict(explode_dir=[-0.35, -1.0, 0.0], explode_dist=0.10, explode_order=5)
    return p
