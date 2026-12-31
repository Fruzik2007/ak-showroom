"""Кустарные приёмы: кривой край листа, обмотка лентой, барашек, сплайн провода, фаски «топором».

Единицы: миллиметры. Ствол +X, верх +Z, правый борт -Y.
"""
import math
import random

from mathutils import Matrix, Vector

from .core import FAST, R_TAPE, RUBBER, ccw, fillet

PI = math.pi
ROT_Y = Matrix.Rotation(-PI / 2, 4, 'Z')        # ось X детали -> -Y (к зрителю, правый борт)
STRAIGHT = lambda x, a, b: (x, a, b)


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
    """Контур с ровно n точками на равном расстоянии."""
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


def facet(poly, k=3):
    """Каждая грань сечения делится на k частей: у всех сечений одно число точек."""
    out = []
    for i in range(len(poly)):
        a, b = Vector(poly[i]), Vector(poly[(i + 1) % len(poly)])
        out += [tuple(a.lerp(b, j / k)) for j in range(k)]
    return out


def lerp_table(tab, x):
    """Линейная интерполяция по таблице {x: (значения)}."""
    ks = sorted(tab)
    x = max(ks[0], min(ks[-1], x))
    for a, b in zip(ks, ks[1:]):
        if a <= x <= b:
            t = (x - a) / (b - a)
            return [p + (q - p) * t for p, q in zip(tab[a], tab[b])]


def cham(L, W, c):
    """Прямоугольник со срезанными углами."""
    return [(-L / 2 + c, -W / 2), (L / 2 - c, -W / 2), (L / 2, -W / 2 + c), (L / 2, W / 2 - c), (L / 2 - c, W / 2), (-L / 2 + c, W / 2), (-L / 2, W / 2 - c), (-L / 2, -W / 2 + c)]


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


def wrap(p, outline, x0, x1, w, zone=RUBBER, seed=1, grow=0.8, lap=0.55, pos=STRAIGHT, skew=2.0, n=36, relief=R_TAPE):
    """Витки ленты внахлёст. outline: контур (a, b) или функция от x."""
    rnd = random.Random(seed)
    x, j = x0, 0
    while True:
        o = resample(outline(x + w / 2) if callable(outline) else outline, n)
        sk, ph = rnd.uniform(-skew, skew), rnd.uniform(0, 6.28)
        rows = []
        for ds, g in ((0.0, -1.2), (0.35, 0.45), (w * 0.5, 0.85), (w - 0.35, 0.45), (w, -1.2)):
            row = []
            for i in range(n):
                t = 2 * PI * i / n
                e = g * grow + 0.16 * (j % 3)
                a, b, c = Vector(o[i]), Vector(o[i - 1]), Vector(o[(i + 1) % n])
                d = c - b
                q = a + Vector((d.y, -d.x)).normalized() * e
                row.append(pos(x + ds + sk * math.sin(t + ph) + 0.25 * math.sin(i * 2.3 + j), q.x, q.y))
            rows.append(row)
        p.loft(rows, zone, relief, caps=False)
        x += w * lap
        j += 1
        if x + w > x1 + 0.5:
            break


def ring(x, r, cy=0.0, cz=0.0, n=40):
    """Окружность вокруг ствола: путь для кольцевого шва."""
    return [(x, cy + r * math.cos(a), cz + r * math.sin(a)) for a in [2 * PI * k / n for k in range(n + 1)]]


def away(cy=0.0, cz=0.0):
    """Наружу от оси ствола: направление для кольцевых швов."""
    return lambda c: (0, c.y - cy, c.z - cz)


def wing_nut(p, pos, roll=0.4, k=1.0, zone=FAST):
    """Большой барашек, ось смотрит на -Y."""
    m = Matrix.Translation(pos) @ Matrix.Rotation(roll, 4, 'Y') @ Matrix.Scale(k, 4)
    p.lathe([(0, 0), (0, 7.4), (3, 7.0), (11, 5.6), (12, 4.6), (12, 0)], zone, 18, rnd=0.8, m=m @ ROT_Y)
    p.lathe([(10, 0), (10, 2.7), (18, 2.7), (18.6, 2.2), (18.6, 0)], FAST, 10, rnd=0.3, rsegs=1, m=m @ ROT_Y)
    ear = [(3.0, -2.0), (5.5, -10.0), (10.5, -21.0, 3), (17.5, -25.5, 4), (22.5, -22.0, 4), (21.0, -13.0, 4), (12.5, -4.0, 3), (7.0, -1.5)]
    for s in (1, -1):
        p.prism(fillet([(s * q[0], *q[1:]) for q in ear], 0.8, 3), -1.9, 1.9, zone, plane='XY', bevel=1.1, segs=2, m=m)
