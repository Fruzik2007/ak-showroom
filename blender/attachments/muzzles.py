"""Дульные устройства: только внешние оболочки. Начало координат: торец резьбы."""
import math

from mathutils import Matrix

from lib.core import (BARREL, FAST, PAINT, POLY, R_CLOTH, R_KNURL, R_TAPE, RUBBER, STEEL, Part, circle, fillet, slot)


def build_brake():
    p = Part('att_muzzle_brake')
    L = 66

    def body(q):
        q.lathe([(0, 7.0), (0, 11.4), (1, 12.4), (15, 12.4), (17, 14.2), (L - 3, 14.2), (L, 12.6), (L, 6.0)], PAINT, 48, closed=True)
    cuts = []
    for i, x in enumerate((24, 37.5, 51)):
        o = [(x, -9.5), (x + 6.4, -9.5), (x + 4.0, 9.5), (x - 2.4, 9.5)]
        cuts.append(lambda c, o=o: c.prism(fillet(o, 1.4, 3), -40, 40, bevel=0))
    cuts.append(lambda c: c.lathe([(17, 0), (17, 9.8), (L - 5.5, 9.8), (L - 5.5, 0)], segs=32))
    p.solid(body, cuts, PAINT, bevel=0.7, segs=2, angle=35)
    p.lathe([(3, 12.45), (3.4, 12.9), (12.6, 12.9), (13, 12.45)], PAINT, 48, relief=R_KNURL)
    for x in (22.5, 36, 49.5, 63):
        p.lathe([(x - 0.6, 14.1), (x - 0.4, 14.55), (x + 0.4, 14.55), (x + 0.6, 14.1)], STEEL, 48)
    p.screw((8, -12.6, 0), (0, -1, 0), 2.4, 1.6, 'socket')
    return p, [], {'fx_muzzle': (L + 2, 0, 0)}


def build_supp():
    p = Part('att_muzzle_supp')
    L = 168
    grooves = [(30 + 12 * k) for k in range(3)] + [(118 + 9 * k) for k in range(3)]
    prof = [(0, 7.0), (0, 14.5), (3, 16.5), (20, 16.5), (22, 19.4)]
    for g in grooves:
        prof += [(g - 1.8, 19.4), (g - 0.9, 18.2), (g + 0.9, 18.2), (g + 1.8, 19.4)]
    prof += [(L - 5, 19.4), (L, 16.8), (L, 8.2), (L - 2.5, 6.0), (L - 24, 5.6), (L - 24, 0)]
    p.lathe(prof, PAINT, 48, rnd=0.6, rsegs=1)
    p.lathe([(4, 16.55), (4.4, 17.1), (18.6, 17.1), (19, 16.55)], PAINT, 56, relief=R_KNURL)
    # грани под ключ
    for k in range(3):
        a = 2 * math.pi * k / 3 + 0.4
        p.box(L - 13, L - 7, -5, 5, 19.0, 19.75, STEEL, bevel=0.25, r=1.2, m=Matrix.Rotation(a, 4, 'X'))
    return p, [], {'fx_muzzle': (L + 2, 0, 0)}


def build_home():
    """Две рифлёные жестянки, стянутые хомутом и обмоткой."""
    p = Part('att_muzzle_home')

    def can(x0, x1, r, flip, zone):
        n = int((x1 - x0 - 16) / 5.2)
        prof = [(x0, 0), (x0, r - 2.4), (x0 - 1.2, r - 1.6), (x0 - 1.2, r + 0.9), (x0 + 0.9, r + 0.9), (x0 + 1.4, r)]
        for k in range(n):
            x = x0 + 8 + k * 5.2
            prof += [(x, r), (x + 1.4, r - 0.9), (x + 2.8, r)]
        prof += [(x1 - 1.4, r), (x1 - 0.9, r + 0.9), (x1 + 1.2, r + 0.9), (x1 + 1.2, r - 1.6), (x1, r - 2.4), (x1, 6.2 if flip else 0)]
        if flip:
            prof += [(x1 - 26, 5.6), (x1 - 26, 0)]
        p.lathe(prof, zone, 36,
                shape=lambda a, x, q: q - (0.9 * math.exp(-((a - 2.4) / 0.35) ** 2) * math.exp(-((x - x0 - 30) / 11) ** 2) if q > 12 else 0))
    p.lathe([(0, 7.0), (0, 11.0), (2, 12.0), (20, 12.0), (20, 0)], STEEL, 6, rnd=0.6)
    can(18, 84, 21.5, False, STEEL)
    can(86, 156, 20.4, True, PAINT)
    ring = [(17.4, 12.4 * math.cos(t), 12.4 * math.sin(t)) for t in [2 * math.pi * k / 40 for k in range(41)]]
    p.bead(ring, 2.1, 401, 0.2, lambda c: (0, c.y, c.z))
    for j, x in enumerate((72, 81, 90)):
        p.lathe([(x, 21.6), (x + 0.6, 23.0 + 0.2 * j), (x + 5.5, 23.5), (x + 10.4, 23.0 + 0.2 * j), (x + 11, 21.2)], RUBBER, 40, relief=R_TAPE,
                m=Matrix.Rotation(0.05 * (-1) ** j, 4, 'Z'))
    p.clamp(86.5, circle(0, 0, 23.7, 32), 8.0, 0.9, screw_at=21)
    p.clamp(136, circle(0, 0, 20.6, 32), 7.0, 0.9, screw_at=12)
    return p, [], {'fx_muzzle': (158, 0, 0)}
