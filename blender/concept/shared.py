"""Общие узлы концептов: обмотки, проволока, хомуты, самодельный голограф, спуск, рукоятки, магазины.

Единицы: миллиметры. Ствол +X, верх +Z, правый борт -Y. Точки socket_*, fx_*, cam_* берутся из build_all.py и не меняются.
"""
import math
import random

from mathutils import Matrix, Vector

from lib.core import (BRASS, FAST, MAG, R_CLOTH, R_TAPE, WELD, Part, area2, ccw, circle, fillet, inset, rrect, slot)
from parts.magazine import LEN, section, subdiv, to3

from .looks import BARE, CABLE, CLOTH, LENS, PRIMER, RAG, RET, RUST, SHEET, TBLACK, TBLUE

PI = math.pi
ROT_Y = Matrix.Rotation(-PI / 2, 4, 'Z')        # ось X детали -> -Y (к зрителю, правый борт)


# ---------------------------------------------------------------- контуры

def jag(pts, amp=0.8, step=14.0, seed=1, segs=3):
    """Кривой край: делит стороны на куски около step и сдвигает точки поперёк на amp."""
    rnd = random.Random(seed)
    o = ccw(fillet(pts, 0, segs))
    out = []
    n = len(o)
    for i in range(n):
        a, b = Vector(o[i]), Vector(o[(i + 1) % n])
        d = b - a
        k = max(1, round(d.length / step))
        nrm = Vector((d.y, -d.x)).normalized() if d.length > 1e-6 else Vector((0, 0))
        for j in range(k):
            p = a.lerp(b, (j + (rnd.uniform(-0.25, 0.25) if j else 0)) / k)
            if d.length > step * 0.6:
                p = p + nrm * rnd.uniform(-amp, amp)
            out.append((p.x, p.y))
    return out


def resample(poly, n):
    o = ccw(poly)
    L = [0.0]
    for i in range(len(o)):
        a, b = o[i], o[(i + 1) % len(o)]
        L.append(L[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
    out, i = [], 0
    for k in range(n):
        s = L[-1] * k / n
        while L[i + 1] < s:
            i += 1
        t = (s - L[i]) / max(1e-9, L[i + 1] - L[i])
        a, b = o[i], o[(i + 1) % len(o)]
        out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    return out


def hull2(z0, r0, z1, r1, n=12):
    """Контур хомута вокруг двух труб, лежащих одна над другой."""
    f = math.asin((r0 - r1) / (z1 - z0))
    top = [f + (PI - 2 * f) * k / n for k in range(n + 1)]
    bot = [PI - f + (PI + 2 * f) * k / n for k in range(n + 1)]
    return [(r1 * math.cos(a), z1 + r1 * math.sin(a)) for a in top] + [(r0 * math.cos(a), z0 + r0 * math.sin(a)) for a in bot]


def wavy(a, b, amp=0.6, seed=1, k=9):
    """Неровная линия сварки между точками."""
    rnd = random.Random(seed)
    a, b = Vector(a), Vector(b)
    return [tuple(a.lerp(b, i / k) + (Vector((rnd.uniform(-amp, amp), rnd.uniform(-amp, amp) * 0.3, rnd.uniform(-amp, amp))) if 0 < i < k else Vector())) for i in range(k + 1)]


def bead(p, a, b, r=2.5, seed=1, amp=0.7):
    scales(p, wavy(a, b, amp, seed), r, seed, r * 1.05)


def scales(p, path, r=2.4, seed=1, pitch=3.4):
    """Грубый шов: крупные наползающие чешуйки, разные по ширине."""
    rnd = random.Random(seed)
    P = [Vector(q) for q in path]
    L = [0.0]
    for i in range(1, len(P)):
        L.append(L[-1] + (P[i] - P[i - 1]).length)
    n = max(3, round(L[-1] / (pitch * 0.8)))
    pts, rad = [], []
    i = 0
    for k in range(n):
        w = r * rnd.uniform(0.86, 1.14) * min(1.0, 0.55 + 0.35 * min(k, n - 1 - k))
        for f, q in ((0.02, 0.90), (0.30, 1.03), (0.62, 1.07), (0.90, 1.00)):
            s = (k + f) / n * L[-1]
            while i < len(L) - 2 and L[i + 1] < s:
                i += 1
            pts.append(P[i].lerp(P[i + 1], (s - L[i]) / max(1e-6, L[i + 1] - L[i])))
            rad.append(w * q)
    p.sweep(pts, lambda i, t: rad[i], WELD, segs=7)


STRAIGHT = lambda x, a, b: (x, a, b)


# ---------------------------------------------------------------- обмотки

def wrap(p, outline, x0, x1, w, zone=TBLACK, seed=1, grow=0.8, lap=0.55, pos=STRAIGHT, skew=2.0, n=44, lump=0.0):
    """Витки ленты внахлёст. outline: контур (a, b) или функция от x."""
    rnd = random.Random(seed)
    rel = R_CLOTH if zone in (CLOTH, RAG) else R_TAPE
    x, j = x0, 0
    while True:
        o = resample(outline(x + w / 2) if callable(outline) else outline, n)
        sk, ph, ph2 = rnd.uniform(-skew, skew), rnd.uniform(0, 6.28), rnd.uniform(0, 6.28)
        rows = []
        for ds, g in ((0.0, -1.2), (0.35, 0.45), (w * 0.5, 0.85), (w - 0.35, 0.45), (w, -1.2)):
            row = []
            for i in range(n):
                t = 2 * PI * i / n
                e = g * grow + 0.16 * (j % 3) + (lump * (0.5 + 0.5 * math.sin(3 * t + ph2 + x)) if g > 0 else 0)
                a, b, c = Vector(o[i]), Vector(o[i - 1]), Vector(o[(i + 1) % n])
                d = c - b
                q = a + Vector((d.y, -d.x)).normalized() * e
                row.append(pos(x + ds + sk * math.sin(t + ph) + 0.25 * math.sin(i * 2.3 + j), q.x, q.y))
            rows.append(row)
        p.loft(rows, zone, rel, caps=False)
        x += w * lap
        j += 1
        if x + w > x1 + 0.5:
            break


def wire(p, outline, x, turns=4, r=1.0, zone=FAST, seed=1, pos=STRAIGHT, tail=True, side=0.0):
    """Скрутка проволоки: витки и закрученный хвост. side: где по контуру торчит хвост (0..1)."""
    rnd = random.Random(seed)
    n = 32
    o = inset(ccw(resample(outline, n)), -r * 0.8)
    s = int(side * n)
    path = []
    for k in range(turns * n + 1):
        a, b = o[(k + s) % n]
        path.append(pos(x + k / n * r * 2.15 + 0.35 * r * math.sin(k * 0.7 + seed), a, b))
    p.sweep(path, r, zone, segs=6)
    if tail:
        a, b = o[s % n]
        c = Vector(pos(x + turns * r, a, b))
        out = (Vector(pos(x + turns * r, *inset(o, -1.0)[s % n])) - c).normalized()
        up = Vector((1, 0, 0))
        sd = out.cross(up).normalized()
        for ph in (0, PI):
            tw = []
            for k in range(15):
                t = ph + k * 0.95
                f = min(1, k / 3)
                tw.append(c + out * (k * 0.35 + 0.6) + (up * math.cos(t) + sd * math.sin(t)) * r * 0.9 * f - Vector((0, 0, 1)) * k * 0.55 + up * k * 0.15 * rnd.uniform(0.6, 1.4))
            p.sweep(tw, r * 0.95, zone, segs=6)


def coil(p, x0, x1, R, r, turns, zone, center=(0, 0), segs=8, m=None, squash=None):
    n = turns * 20
    path = []
    for i in range(n + 1):
        t = i / n
        a = 2 * PI * turns * t
        # поджатые крайние витки
        s = t + 0.012 * math.sin(2 * PI * t) * turns / 6
        path.append((x0 + (x1 - x0) * s, center[0] + R * math.cos(a), center[1] + R * math.sin(a)))
    if m is not None:
        path = [m @ Vector(q) for q in path]
    p.sweep(path, r, zone, segs=segs)


def bolt(p, x, z, y=-17.0, r=5.0, h=4.0, kind='hex', roll=0.3, washer=0.0, both=True, zone=FAST):
    """Болт на правом борту и такой же на левом."""
    p.screw((x, y, z), (0, -1, 0), r, h, kind, zone=zone, roll=roll, washer=washer)
    if both:
        p.screw((x, -y, z), (0, 1, 0), r, h, 'hex', zone=zone, roll=roll + 0.7, washer=washer)


def wing_nut(p, pos, roll=0.4, k=1.0, zone=FAST):
    """Большой барашек, ось смотрит на -Y."""
    m = Matrix.Translation(pos) @ Matrix.Rotation(roll, 4, 'Y') @ Matrix.Scale(k, 4)
    p.lathe([(0, 0), (0, 7.4), (3, 7.0), (11, 5.6), (12, 4.6), (12, 0)], zone, 18, rnd=0.8, m=m @ ROT_Y)
    p.lathe([(10, 0), (10, 2.7), (18, 2.7), (18.6, 2.2), (18.6, 0)], FAST, 12, rnd=0.3, m=m @ ROT_Y)
    ear = [(3.0, -2.0), (5.5, -10.0), (10.5, -21.0, 3), (17.5, -25.5, 4), (22.5, -22.0, 4), (21.0, -13.0, 4), (12.5, -4.0, 3), (7.0, -1.5)]
    for s in (1, -1):
        p.prism(fillet([(s * q[0], *q[1:]) for q in ear], 0.8, 3), -1.9, 1.9, zone, plane='XY', bevel=1.1, segs=2, m=m)


# ---------------------------------------------------------------- самодельный голограф

AXIS = 28.5         # высота оси над планкой: та же, что у точки att_sight_holo__cam_ads
EYE = (-150.0, 0.0, AXIS)


def build_sight():
    """Начало координат: верх планки (socket_sight). Возвращает корпус, линзу и марку."""
    p = Part('sight')
    # гнутый швеллер, обхватывающий планку
    o = [(-15.0, -10.5), (-15.0, 2.5, 3.2), (-11.5, 5.2, 2.5), (11.5, 5.2, 2.5), (15.0, 2.5, 3.2), (15.0, -10.5), (12.2, -10.5), (12.2, 0.2, 1.0), (-12.2, 0.2, 1.0), (-12.2, -10.5)]
    p.prism(fillet(o, 0, 3), -46, 36, RUST, plane='YZ', bevel=0.7)
    for s in (-1, 1):       # загнутые губки под планку
        p.prism(fillet([(s * 15.0, -10.8), (s * 15.0, -8.2), (s * 9.6, -7.2), (s * 9.6, -9.0)], 0.6, 2), -40, 30, RUST, plane='YZ', bevel=0.5)
    # барашек справа, болт слева
    p.lathe([(-20, 0), (-20, 3.0), (20, 3.0), (20, 0)], FAST, 12, m=Matrix.Translation((-24, 0, -4.0)) @ ROT_Y)
    p.lathe([(0, 3), (0, 9.4), (1.6, 9.4), (1.6, 3)], FAST, 22, rnd=0.4, m=Matrix.Translation((-24, -15.0, -4.0)) @ ROT_Y)
    wing_nut(p, (-24, -16.6, -4.0), roll=0.42, k=1.12, zone=BARE)
    p.screw((-24, 15.0, -4.0), (0, 1, 0), 5.2, 4.0, 'hex', roll=0.2, washer=8.0)
    p.screw((16, -15.0, -3.6), (0, -1, 0), 4.0, 3.0, 'hex', roll=0.8, washer=6.0)
    # рамка: согнута из полосы, углы неровные, шов сверху
    out = jag([(-26.5, 5.0, 2), (-27.2, 48.5, 4.0), (26.8, 50.2, 3.0), (26.2, 5.0, 2)], 0.45, 15, 11)
    win = [(-22.6, 11.0, 2.0), (-23.0, 45.6, 3.0), (22.8, 46.6, 2.6), (22.4, 11.0, 2.0)]
    p.prism(out, -9, 15, SHEET, plane='YZ', holes=[jag(win, 0.25, 15, 12)], bevel=0.8, segs=2)
    # вторая полоса поверх, со стыком внахлёст
    p.prism(jag([(-29.0, 14), (-29.0, 41), (-26.6, 41), (-26.6, 14)], 0.2, 12, 3), -5, 10, RUST, plane='YZ', bevel=0.4)
    # наклонный козырёк: лист, приваренный к щекам
    hood = Matrix.Translation((7, 0, 56.6)) @ Matrix.Rotation(math.radians(8), 4, 'Y')
    p.prism(jag([(-31, -30.5, 2), (28, -31.5, 4), (30, 30.5, 2), (-29, 31.5, 3)], 0.6, 18, 21), -1.3, 1.3, SHEET, plane='XY', bevel=0.5, m=hood)
    for s in (-1, 1):       # щёки козырька
        ck = [(-13, 22), (18, 22), (33, 53.0), (-21, 60.4), (-20, 50)]
        p.prism(jag(ck, 0.4, 16, 30 + s), s * 26.8, s * 29.2, SHEET, bevel=0.5)
        bead(p, (-20, s * 29.4, 59.6), (30, s * 29.6, 52.6), 1.7, 33 + s, 0.4)
        p.screw((-9, s * 29.0, 43), (0, s, 0), 3.4, 2.4, 'hex', roll=0.5 + s)
        p.screw((14, s * 29.0, 40), (0, s, 0), 3.0, 1.8, 'slot', roll=1.0)
        bead(p, (-9.6, s * 25.5, 6.2), (-9.6, s * 11, 5.8), 1.7, 35 + s, 0.3)
        bead(p, (15.4, s * 25.5, 6.2), (15.4, s * 11, 5.8), 1.9, 45 + s, 0.3)
        p.prism(fillet([(-9, 5), (15, 5), (12, 14), (-6, 14)], 1, 2), s * 25.6, s * 28.4, BARE, bevel=0.5)
    # излучатель за рамкой, ниже линии прицеливания
    p.box(-44, -24, -9, 9, 4.6, 12.4, SHEET, bevel=0.9, r=1.4)
    p.lathe([(-24.4, 0), (-24.4, 3.6), (-20.5, 3.6), (-20.0, 2.6), (-20.0, 0)], CABLE, 16, center=(0, 9.4), rnd=0.6)
    for y in (-5.4, 5.4):
        p.screw((-34, y, 12.2), (0, 0, 1), 2.0, 1.3, 'slot', roll=y)
    # батарейка в скобах справа, обмотана синей изолентой
    yb, zb = -37.5, 17.5
    p.lathe([(-20, 0), (-20, 7.6), (27, 7.6), (27.6, 7.0), (27.6, 3.0), (29.4, 2.8), (29.4, 0)], BRASS, 24, center=(yb, zb), rnd=0.5)
    wrap(p, circle(yb, zb, 7.7, 24), -13, 13, 14, TBLUE, 5, 0.7, n=30, skew=1.2)
    for x in (-19, 26):     # контактные скобы
        p.prism(fillet([(-28.2, 8, 1), (-46, 8, 4), (-46, 22, 1), (-44.6, 22, 1), (-44.6, 9.4, 3), (-28.2, 9.4, 1)], 0, 3), x - 2.4, x + 2.4, BARE, plane='YZ', bevel=0.3)
    # провода: от батарейки к излучателю
    for j, (z, zn, x0) in enumerate(((22, CABLE, -21), (15, TBLACK, -21.5))):
        pts = [(x0, yb, z - 4), (x0 - 6, yb - 1, z - 2), (x0 - 14, yb + 4, z + 5 - j * 6), (x0 - 20, yb + 14, z + 4 - j * 8), (x0 - 21, yb + 24, 11 - j * 2), (x0 - 18, -8, 9 - j * 1.2)]
        p.sweep(spline(pts, 5), 1.15, zn, segs=8)
    g = Part('lens')
    g.prism(inset(ccw(fillet(win, 1, 3)), -0.6), 2.0, 3.6, LENS, plane='YZ', bevel=0.3, segs=1, m=Matrix.Translation((2.8, 0, AXIS)) @ Matrix.Rotation(math.radians(-4), 4, 'Y') @ Matrix.Translation((-2.8, 0, -AXIS)))
    return p, g, reticle()


def reticle():
    """Марка: круг, точка, четыре риски."""
    r = Part('reticle')
    R = 7.4
    ring = [(5.5, R * math.cos(a), AXIS + R * math.sin(a)) for a in [2 * PI * k / 72 for k in range(72)]]
    r.sweep(ring, 0.24, RET, segs=6, closed=True)
    r.lathe([(5.3, 0), (5.3, 0.62), (5.6, 0.62), (5.6, 0)], RET, 20, center=(0, AXIS))
    for k in range(4):
        a = k * PI / 2
        c, s = math.cos(a), math.sin(a)
        r.sweep([(5.5, q * c, AXIS + q * s) for q in (R + 0.2, R + 3.4)], 0.24, RET, segs=6)
    return r


def spline(pts, k=5):
    """Сглаживание Кэтмулла-Рома."""
    P = [Vector(q) for q in pts]
    P = [P[0]] + P + [P[-1]]
    out = []
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1], P[i], P[i + 1], P[i + 2]
        for j in range(k):
            t = j / k
            out.append(0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    out.append(P[-2])
    return out


# ---------------------------------------------------------------- планка, рукоятка, спуск

def rail_bar(p, xa, xb, zone, seed=1, notch=11.5):
    """Самодельный «ласточкин хвост»: брусок с пропилами от ножовки. Верх на высоте socket_sight."""
    rnd = random.Random(seed)
    prof = [(-10.4, 41.6), (-10.4, 39.8), (-7.6, 36.8), (7.6, 36.8), (10.4, 39.8), (10.4, 41.6), (8.9, 43.2), (-8.9, 43.2)]
    cuts = []
    x = xa + 8
    while x < xb - 7:
        w, sk, d = rnd.uniform(1.5, 2.6), rnd.uniform(-0.05, 0.05), rnd.uniform(39.8, 41.0)
        cuts.append(lambda c, x=x, w=w, sk=sk, d=d: c.box(-w, w, -20, 20, d, 52, r=0, bevel=0, m=Matrix.Translation((x, 0, 0)) @ Matrix.Rotation(sk, 4, 'Z')))
        x += notch * rnd.uniform(0.85, 1.15)
    p.solid(lambda q: q.prism(prof, xa, xb, plane='YZ', bevel=0), cuts, zone, bevel=0.5, segs=1)


def leg(p, x, w, zone, foot=-6, hw=17.0, th=3.0, seed=1):
    """Гнутая полоса поперёк крышки, на ней лежит планка."""
    a = hw + 0.4
    o = [(-a - th, foot), (-a - th, 21, 11), (-9.0, 37.2, 2), (9.0, 37.2, 2), (a + th, 21, 11), (a + th, foot)]
    i = [(a, foot), (a, 20, 10), (8.0, 34.0, 2), (-8.0, 34.0, 2), (-a, 20, 10), (-a, foot)]
    p.prism(fillet(o + i, 0, 4), x - w / 2, x + w / 2, zone, plane='YZ', bevel=0.6)
    for s in (-1, 1):
        bead(p, (x - w / 2, s * 8.8, 37.0), (x + w / 2, s * 8.8, 37.0), 1.9, seed + s, 0.3)


def trigger(p, guard, zone=RUST, thick=2.4, width=13.0, zb=-54.0, rod=False):
    o = fillet([(-101, -46), (-87, -46), (-86, -55), (-85.0, -64), (-81.5, -74), (-79.0, -78.5, 1), (-82.6, -80, 1), (-88.5, -73), (-93, -62), (-96, -54)], 2.5, 3)
    p.prism(o, -3.4, 3.4, BARE, bevel=1.2, segs=2)
    path = fillet([(q[0], q[1] + zb, *q[2:]) for q in guard], 0, 4)
    if rod:
        p.sweep([(x, 0, z) for x, z in path], thick, zone, segs=8)
    else:
        p.sweep([(x, 0, z) for x, z in path], 1.0, zone, prof=rrect(0, 0, thick, width, 0.7, 2), up=(0, 0.0001, 1))


def lever(p, y, zone=BARE, x0=-162, z0=-6, L=66, seed=2):
    """Переводчик: полоса, согнутая в тисках."""
    o = jag([(x0 - 7, z0 - 1, 5), (x0, z0 + 7, 5), (x0 + 12, z0 + 5, 3), (x0 + L, z0 - 1, 2), (x0 + L + 1, z0 - 8, 2), (x0 + 10, z0 - 5, 3), (x0, z0 - 7, 5)], 0.3, 16, seed)
    p.prism(o, y - 2.4, y, zone, bevel=0.5)
    p.prism(fillet([(x0 + L - 9, z0 - 7.4), (x0 + L + 0.5, z0 - 8), (x0 + L, z0 - 0.8), (x0 + L - 9, z0 + 0.2)], 1.2, 2), y - 10, y - 1, zone, bevel=0.8)
    p.screw((x0, y - 2, z0), (0, -1, 0), 4.6, 3.2, 'slot', roll=0.6)


TOP, BOT = Vector((-132, -55)), Vector((-168, -144))
GL = (BOT - TOP).length
GA = (BOT - TOP) / GL
GF = Vector((-GA.y, GA.x))


def grip_pos(s, a, b):
    """s вдоль рукоятки, a вперёд-назад, b вбок."""
    c = TOP + GA * s + GF * a
    return (c.x, b, c.y)


def cham(L, W, c):
    return [(-L / 2 + c, -W / 2), (L / 2 - c, -W / 2), (L / 2, -W / 2 + c), (L / 2, W / 2 - c), (L / 2 - c, W / 2), (-L / 2 + c, W / 2), (-L / 2, W / 2 - c), (-L / 2, -W / 2 + c)]


# ---------------------------------------------------------------- магазины

def arc_rib(p, a, y, s0, s1, w, h, zone):
    """Продольное ребро на стенке магазина."""
    n = 14
    rows = []
    for k in range(n + 1):
        s = s0 + (s1 - s0) * k / n
        e = h if 0 < k < n else 0.2
        sg = math.copysign(1, y)
        rows.append([to3(s, a - w / 2, y), to3(s, a - w / 4, y + sg * e), to3(s, a + w / 4, y + sg * e), to3(s, a + w / 2, y), to3(s, a, y - sg * 1.0)])
    p.loft(rows, zone)


def mag_curved(p, zone=MAG, L=66.0, W=25.0, s0=0.0, stops=None, r=5.0):
    """Корпус по дуге. stops: немногие сечения дают гранёный сварной короб."""
    base = subdiv(section(L, W, r, 3), 9)
    ss = stops or [LEN * k / 22 for k in range(23)]
    p.loft([[to3(max(s, s0), a, y) for a, y in base] for s in ss], zone)


def mag_floor(p, zone, L=74.0, W=31.0, h=6.0, s=LEN):
    pl = subdiv(section(L, W, 5.0, 3), 60)
    p.loft([[to3(q, a * k, y * k) for a, y in pl] for q, k in ((s - 1, 0.98), (s, 1.0), (s + h - 1, 1.0), (s + h, 0.975))], zone)


def mag_weld(p, a, y, s0, s1, r, seed):
    rnd = random.Random(seed)
    scales(p, [to3(s0 + (s1 - s0) * k / 24, a + rnd.uniform(-0.6, 0.6), y) for k in range(25)], r, seed, r * 1.5)
