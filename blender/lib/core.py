"""Ядро построения деталей: Part копит геометрию в bmesh (миллиметры) и превращает её в объект.

Все UV задаются сразу в метрических единицах (мм), поэтому плотность текселей одинакова по всей модели,
а упаковщик потом только раскладывает острова.
"""
import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.geometry import tessellate_polygon

MM = 0.001

# Зоны материалов. Порядок совпадает с src/config/zones.ts и картой ID (R = zone * 20).
PAINT, STEEL, WOOD, POLY, RUBBER, BRASS, BARREL, MAG, WELD, FAST, GLASS, EMIT = range(12)
ZONE_NAMES = ['paint', 'steel', 'wood', 'poly', 'rubber', 'brass', 'barrel', 'mag', 'weld', 'fast', 'glass', 'emit']

# Рельеф, который уходит в карту нормалей
R_NONE, R_CHECKER, R_KNURL, R_TAPE, R_CAST, R_THREAD, R_CLOTH = range(7)


def log(*a):
    print('[k]', *a, flush=True)


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    random.seed(47)
    sc = bpy.context.scene
    sc.unit_settings.system = 'METRIC'
    sc.unit_settings.scale_length = 1.0


def eevee_name():
    ids = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items]
    return next((i for i in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT') if i in ids), ids[0])


def setup_cycles(samples=96, denoise=True):
    """OptiX -> CUDA -> HIP -> CPU."""
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = denoise
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for t in ('OPTIX', 'CUDA', 'HIP'):
        try:
            prefs.compute_device_type = t
            prefs.get_devices()
        except Exception:
            continue
        devs = [d for d in prefs.devices if d.type == t]
        if devs:
            for d in prefs.devices:
                d.use = d.type == t
            sc.cycles.device = 'GPU'
            return t
    sc.cycles.device = 'CPU'
    return 'CPU'


# ---------------------------------------------------------------- 2D-помощники

def fillet(pts, r=0.0, segs=3):
    """Скругляет углы замкнутого контура. Точка: (x, y) или (x, y, r)."""
    out = []
    n = len(pts)
    for i in range(n):
        p = Vector(pts[i][:2])
        rad = pts[i][2] if len(pts[i]) > 2 else r
        a, b = Vector(pts[i - 1][:2]), Vector(pts[(i + 1) % n][:2])
        u, v = a - p, b - p
        lu, lv = u.length, v.length
        if rad <= 1e-6 or lu < 1e-6 or lv < 1e-6:
            out.append((p.x, p.y))
            continue
        u, v = u / lu, v / lv
        ang = math.acos(max(-1, min(1, u.dot(v))))
        if ang > math.pi - 0.02:
            out.append((p.x, p.y))
            continue
        t = min(rad / math.tan(ang / 2), lu * 0.49, lv * 0.49)
        rr = t * math.tan(ang / 2)
        bis = (u + v).normalized()
        c = p + bis * (rr / math.sin(ang / 2))
        s, e = p + u * t - c, p + v * t - c
        a0, a1 = math.atan2(s.y, s.x), math.atan2(e.y, e.x)
        d = (a1 - a0 + math.pi) % (2 * math.pi) - math.pi
        k = max(1, round(segs * abs(d) / (math.pi / 2)))
        for j in range(k + 1):
            t2 = a0 + d * j / k
            out.append((c.x + rr * math.cos(t2), c.y + rr * math.sin(t2)))
    return out


def area2(poly):
    return sum(poly[i - 1][0] * poly[i][1] - poly[i][0] * poly[i - 1][1] for i in range(len(poly))) / 2


def ccw(poly):
    return list(poly) if area2(poly) > 0 else list(reversed(poly))


def inset(poly, d):
    """Сдвиг контура внутрь (для CCW) на d по биссектрисам."""
    n = len(poly)
    out = []
    for i in range(n):
        p, a, b = Vector(poly[i]), Vector(poly[i - 1]), Vector(poly[(i + 1) % n])
        e0, e1 = (p - a), (b - p)
        if e0.length < 1e-7:
            e0 = e1
        if e1.length < 1e-7:
            e1 = e0
        e0, e1 = e0.normalized(), e1.normalized()
        n0, n1 = Vector((-e0.y, e0.x)), Vector((-e1.y, e1.x))
        m = (n0 + n1) / max(0.35, 1 + n0.dot(n1))
        out.append((p.x + m.x * d, p.y + m.y * d))
    return out


def rrect(cx, cy, w, h, r, segs=3):
    x0, x1, y0, y1 = cx - w / 2, cx + w / 2, cy - h / 2, cy + h / 2
    return fillet([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], r, segs)


def slot(cx, cy, length, width, ang=0.0, segs=5):
    """Овальная прорезь."""
    pts = []
    r, h = width / 2, (length - width) / 2
    for k in range(segs + 1):
        t = -math.pi / 2 + math.pi * k / segs
        pts.append((h + r * math.cos(t), r * math.sin(t)))
    for k in range(segs + 1):
        t = math.pi / 2 + math.pi * k / segs
        pts.append((-h + r * math.cos(t), r * math.sin(t)))
    c, s = math.cos(ang), math.sin(ang)
    return [(cx + x * c - y * s, cy + x * s + y * c) for x, y in pts]


def circle(cx, cy, r, n=16, a0=0.0):
    return [(cx + r * math.cos(a0 + 2 * math.pi * k / n), cy + r * math.sin(a0 + 2 * math.pi * k / n)) for k in range(n)]


def smooth(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


PLANES = {
    'XZ': lambda a, b, c: Vector((a, c, b)),
    'XY': lambda a, b, c: Vector((a, b, c)),
    'YZ': lambda a, b, c: Vector((c, a, b)),
}


# ---------------------------------------------------------------- деталь

def is_simple(q):
    """Контур без самопересечений и вывернутых рёбер. Проверяет результат inset на тонких местах."""
    n = len(q)

    def side(a, b, c):
        return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    for i in range(n):
        a, b = q[i], q[(i + 1) % n]
        for j in range(i + 2, n):
            if i == 0 and j == n - 1:
                continue
            c, d = q[j], q[(j + 1) % n]
            if max(a[0], b[0]) < min(c[0], d[0]) or max(c[0], d[0]) < min(a[0], b[0]) or max(a[1], b[1]) < min(c[1], d[1]) or max(c[1], d[1]) < min(a[1], b[1]):
                continue
            if side(a, b, c) * side(a, b, d) < 0 and side(c, d, a) * side(c, d, b) < 0:
                return False
    return True


def flipped(p, q):
    """Есть ли рёбра, которые после сдвига смотрят в обратную сторону."""
    n = len(p)
    for i in range(n):
        j = (i + 1) % n
        if (p[j][0] - p[i][0]) * (q[j][0] - q[i][0]) + (p[j][1] - p[i][1]) * (q[j][1] - q[i][1]) < -1e-9:
            return True
    return False


class Part:
    def __init__(self, name, pivot=(0, 0, 0)):
        self.name = name
        self.pivot = Vector(pivot)
        self.bm = bmesh.new()
        self.uv = self.bm.loops.layers.uv.new('UVMap')
        self.zl = self.bm.faces.layers.int.new('zone')
        self.rl = self.bm.faces.layers.int.new('relief')
        self.al = self.bm.verts.layers.float.new('along')      # мм вдоль шва: по ним запекается чешуя сварки
        self.props = {}

    # -- служебное
    def _tag(self, faces, zone, relief):
        for f in faces:
            f[self.zl] = zone
            f[self.rl] = relief
            f.smooth = True

    def _face(self, vs, uvs):
        try:
            f = self.bm.faces.new(vs)
        except ValueError:
            return None
        for l, uv in zip(f.loops, uvs):
            l[self.uv].uv = uv
        return f

    def _close(self, faces, zone, relief, m):
        faces = [f for f in faces if f]
        if m is not None:
            vs = {v for f in faces for v in f.verts}
            bmesh.ops.transform(self.bm, matrix=m, verts=list(vs))
        bmesh.ops.recalc_face_normals(self.bm, faces=faces)
        # на П-образных контурах recalc ошибается со стороной: замкнутое тело с отрицательным объёмом выворачиваем обратно
        if all(len(e.link_faces) == 2 for f in faces for e in f.edges):
            vol = 0.0
            for f in faces:
                v = [q.co for q in f.verts]
                for i in range(1, len(v) - 1):
                    vol += v[0].dot(v[i].cross(v[i + 1]))
            if vol < 0:
                bmesh.ops.reverse_faces(self.bm, faces=faces)
        self._tag(faces, zone, relief)
        return faces

    # -- выдавленный контур с фаской
    def prism(self, outline, c0, c1, zone=PAINT, holes=(), bevel=0.5, segs=2, plane='XZ', relief=0, dens=1.0, m=None, maxstrip=260):
        P = PLANES[plane]
        bm = self.bm
        if c0 > c1:
            c0, c1 = c1, c0
        bevel = min(bevel, (c1 - c0) * 0.49)
        loops = [ccw(outline)] + [ccw(h) for h in holes]
        # на тонких местах и малых скруглениях полная фаска выворачивает торец: берём наибольшую, при которой контур цел
        want = bevel
        while bevel > 0.06 and any(flipped(p, inset(p, s * bevel)) or not is_simple(inset(p, s * bevel)) for p, s in zip(loops, [1] + [-1] * len(holes))):
            bevel *= 0.85
        if bevel < want * 0.5:
            print(f'[k] {self.name}: фаска {want:.2f} -> {bevel:.2f}')
        faces = []
        caps = {0: [], 1: []}
        for li, poly in enumerate(loops):
            sgn = 1 if li == 0 else -1
            rings = []
            steps = []
            if bevel > 0:
                for k in range(segs, 0, -1):
                    t = math.pi / 2 * k / segs
                    steps.append((bevel * (1 - math.cos(t)), c0 + bevel * (1 - math.sin(t))))
                steps.append((0, c0 + bevel))
                steps.append((0, c1 - bevel))
                for k in range(1, segs + 1):
                    t = math.pi / 2 * k / segs
                    steps.append((bevel * (1 - math.cos(t)), c1 - bevel * (1 - math.sin(t))))
            else:
                steps = [(0, c0), (0, c1)]
            for d, c in steps:
                q = inset(poly, sgn * d) if d > 0 else poly
                rings.append(([bm.verts.new(P(a, b, c)) for a, b in q], q))
            n = len(poly)
            u = [0.0]
            for i in range(n):
                a, b = poly[i], poly[(i + 1) % n]
                u.append(u[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
            vv = [0.0]
            for k in range(1, len(steps)):
                vv.append(vv[-1] + math.hypot(steps[k][0] - steps[k - 1][0], steps[k][1] - steps[k - 1][1]))
            base, off = 0.0, 0.0
            for i in range(n):
                if u[i + 1] - base > maxstrip:
                    base = u[i]
                    off += 1000.0
                j = (i + 1) % n
                for k in range(len(rings) - 1):
                    r0, r1 = rings[k][0], rings[k + 1][0]
                    ua, ub = (u[i] + off) * dens, (u[i + 1] + off) * dens
                    faces.append(self._face([r0[i], r0[j], r1[j], r1[i]],
                                            [(ua, vv[k] * dens), (ub, vv[k] * dens), (ub, vv[k + 1] * dens), (ua, vv[k + 1] * dens)]))
            caps[0].append(rings[0])
            caps[1].append(rings[-1])
        for side in (0, 1):
            offs = -5000.0 if side == 0 else 5000.0
            if len(caps[side]) == 1:
                vs, q = caps[side][0]
                faces.append(self._face(vs, [(a * dens, b * dens + offs) for a, b in q]))
            else:
                polys = [[Vector((a, b, 0)) for a, b in q] for _, q in caps[side]]
                allv = [v for vs, _ in caps[side] for v in vs]
                allq = [p for _, q in caps[side] for p in q]
                for tri in tessellate_polygon(polys):
                    faces.append(self._face([allv[i] for i in tri], [(allq[i][0] * dens, allq[i][1] * dens + offs) for i in tri]))
        return self._close(faces, zone, relief, m)

    def box(self, x0, x1, y0, y1, z0, z1, zone=PAINT, bevel=0.6, segs=2, r=0.6, relief=0, dens=1.0, m=None):
        """Брусок. Рёбра вдоль всех осей скруглены (контур XZ с радиусом r)."""
        o = rrect((x0 + x1) / 2, (z0 + z1) / 2, abs(x1 - x0), abs(z1 - z0), r, 2)
        return self.prism(o, y0, y1, zone, bevel=bevel, segs=segs, relief=relief, dens=dens, m=m)

    # -- тело вращения вокруг оси X
    def lathe(self, prof, zone=BARREL, segs=32, closed=False, center=(0, 0), rnd=0.0, relief=0, dens=1.0, m=None, rsegs=2, shape=None):
        """prof: [(x, r)] или [(x, r, скругление)]. shape(angle, x, r) -> r может гранить или рифлить профиль."""
        bm = self.bm
        cy, cz = center
        pts = fillet(prof, rnd, rsegs) if closed else self._round_open(prof, rnd, rsegs)
        rings = []
        for x, r in pts:
            if r < 1e-5:
                rings.append([bm.verts.new((x, cy, cz))])
            else:
                ring = []
                for k in range(segs):
                    a = 2 * math.pi * (k + 0.5) / segs
                    rr = shape(a, x, r) if shape else r
                    ring.append(bm.verts.new((x, cy + rr * math.cos(a), cz + rr * math.sin(a))))
                rings.append(ring)
        idx = list(range(len(pts)))
        pairs = list(zip(idx, idx[1:] + idx[:1])) if closed else list(zip(idx, idx[1:]))
        runs, cur, kind = [], [], None
        for a, b in pairs:
            (xa, ra), (xb, rb) = pts[a], pts[b]
            k = 'disc' if abs(rb - ra) > 1.6 * abs(xb - xa) else 'cyl'
            if k != kind and cur:
                runs.append((kind, cur))
                cur = []
            kind = k
            cur.append((a, b))
        if cur:
            runs.append((kind, cur))
        faces = []
        for ri, (kind, prs) in enumerate(runs):
            off = 3000.0 * (ri + 1)
            rmax = max(max(pts[a][1], pts[b][1]) for a, b in prs)
            v = 0.0
            for a, b in prs:
                (xa, ra), (xb, rb) = pts[a], pts[b]
                dv = math.hypot(xb - xa, rb - ra)
                A, B = rings[a], rings[b]
                if len(A) == 1 and len(B) == 1:
                    continue
                for k in range(segs):
                    j = (k + 1) % segs
                    if kind == 'disc':
                        def uvd(r, q):
                            t = 2 * math.pi * (q + 0.5) / segs
                            return (r * math.cos(t) * dens + off, r * math.sin(t) * dens)
                        ca = [(A[0], uvd(0, 0))] if len(A) == 1 else [(A[k], uvd(ra, k)), (A[j], uvd(ra, k + 1))]
                        cb = [(B[0], uvd(0, 0))] if len(B) == 1 else [(B[j], uvd(rb, k + 1)), (B[k], uvd(rb, k))]
                    else:
                        w = 2 * math.pi * rmax / segs
                        ca = [(A[0], (off + (k + .5) * w * dens, v * dens))] if len(A) == 1 else [(A[k], (off + k * w * dens, v * dens)), (A[j], (off + (k + 1) * w * dens, v * dens))]
                        cb = [(B[0], (off + (k + .5) * w * dens, (v + dv) * dens))] if len(B) == 1 else [(B[j], (off + (k + 1) * w * dens, (v + dv) * dens)), (B[k], (off + k * w * dens, (v + dv) * dens))]
                    c = ca + cb
                    faces.append(self._face([q[0] for q in c], [q[1] for q in c]))
                v += dv
        return self._close(faces, zone, relief, m)

    @staticmethod
    def _round_open(prof, r, segs):
        if r <= 0 and all(len(p) < 3 for p in prof):
            return [tuple(p[:2]) for p in prof]
        out = [tuple(prof[0][:2])]
        for i in range(1, len(prof) - 1):
            rr = prof[i][2] if len(prof[i]) > 2 else r
            tri = fillet([(*prof[i - 1][:2], 0), (*prof[i][:2], rr), (*prof[i + 1][:2], 0)], 0, segs)
            out += tri[1:-1]
        out.append(tuple(prof[-1][:2]))
        return out

    def tube(self, x0, x1, ro, ri, zone=BARREL, segs=32, rnd=0.5, **k):
        return self.lathe([(x0, ri), (x1, ri), (x1, ro), (x0, ro)], zone, segs, closed=True, rnd=rnd, **k)

    # -- протяжка профиля вдоль ломаной
    def sweep(self, path, radius, zone=STEEL, segs=8, closed=False, relief=0, prof=None, up=None, dens=1.0, m=None, taper=None):
        """radius: число или f(i, t). prof: список (a, b) вместо круга. up: фиксированный вектор для плоских лент."""
        bm = self.bm
        pts = [Vector(p) for p in path]
        n = len(pts)
        tang = []
        for i in range(n):
            a = pts[i - 1] if (i > 0 or closed) else pts[i]
            b = pts[(i + 1) % n] if (i < n - 1 or closed) else pts[i]
            tang.append((b - a).normalized())
        if up is None:
            t0 = tang[0]
            ref = Vector((0, 0, 1)) if abs(t0.z) < 0.9 else Vector((0, 1, 0))
            nrm = (ref - t0 * ref.dot(t0)).normalized()
        base = prof or circle(0, 0, 1, segs)
        k = len(base)
        rings = []
        dist = [0.0]
        for i in range(n):
            t = tang[i]
            if up is not None:
                u = Vector(up)
                nrm = (u - t * u.dot(t)).normalized()
            else:
                nrm = (nrm - t * nrm.dot(t)).normalized()
            bi = t.cross(nrm)
            r = radius(i, i / max(1, n - 1)) if callable(radius) else radius
            rings.append([bm.verts.new(pts[i] + (nrm * a + bi * b) * r) for a, b in base])
            if i:
                dist.append(dist[-1] + (pts[i] - pts[i - 1]).length)
        if closed:
            dist.append(dist[-1] + (pts[0] - pts[-1]).length)
        r0 = radius(0, 0.5) if callable(radius) else radius
        per = [0.0]
        for q in range(k):
            a, b = base[q], base[(q + 1) % k]
            per.append(per[-1] + math.hypot(a[0] - b[0], a[1] - b[1]) * r0)
        faces = []
        rng = n if closed else n - 1
        base_v, col = 0.0, 0.0
        for i in range(rng):
            A, B = rings[i], rings[(i + 1) % n]
            if dist[i + 1] - base_v > 110:                       # длинные ленты режем, иначе они диктуют масштаб атласа
                base_v = dist[i]
                col += 400.0
            for q in range(k):
                j = (q + 1) % k
                faces.append(self._face([A[q], A[j], B[j], B[q]],
                                        [(per[q] * dens + col, dist[i] * dens), (per[q + 1] * dens + col, dist[i] * dens),
                                         (per[q + 1] * dens + col, dist[i + 1] * dens), (per[q] * dens + col, dist[i + 1] * dens)]))
        if not closed:
            for ring, o in ((rings[0], -900), (rings[-1], -1200)):
                faces.append(self._face(ring, [(a * r0 * dens + o, b * r0 * dens) for a, b in base]))
        return self._close(faces, zone, relief, m)

    # -- лофт по сечениям
    def loft(self, rings, zone=WOOD, relief=0, caps=True, dens=1.0, m=None, inner=None, tag=None):
        """rings: сечения с равным числом точек. inner: внутренние сечения, тогда получится оболочка со стенкой.
        tag(i, q) -> (зона, рельеф) для грани между сечениями i и i+1."""
        bm = self.bm
        faces = []
        marks = []
        k = len(rings[0])

        def skin(rs, off):
            V = [[bm.verts.new(p) for p in r] for r in rs]
            pr = []
            for r in rs:
                acc = [0.0]
                for q in range(k):
                    acc.append(acc[-1] + (Vector(r[(q + 1) % k]) - Vector(r[q])).length)
                pr.append(acc)
            mean = [sum(p[q] for p in pr) / len(pr) for q in range(k + 1)]
            s = 0.0
            half = mean[-1] / 2
            for i in range(len(rs) - 1):
                ds = (sum((Vector(p) for p in rs[i + 1]), Vector()) / k - sum((Vector(p) for p in rs[i]), Vector()) / k).length
                step = [(Vector(rs[i + 1][q]) - Vector(rs[i][q])).length for q in range(k)]
                ds = max(ds, sum(step) / k)
                for q in range(k):
                    j = (q + 1) % k
                    # своя ширина у каждого сечения, чтобы не растягивать текстуру на конусах
                    sa, sb = pr[i], pr[i + 1]
                    ua0, ua1 = sa[q] - sa[-1] / 2 + half, sa[q + 1] - sa[-1] / 2 + half
                    ub0, ub1 = sb[q] - sb[-1] / 2 + half, sb[q + 1] - sb[-1] / 2 + half
                    faces.append(self._face([V[i][q], V[i][j], V[i + 1][j], V[i + 1][q]],
                                            [(ua0 * dens + off, s * dens), (ua1 * dens + off, s * dens), (ub1 * dens + off, (s + ds) * dens), (ub0 * dens + off, (s + ds) * dens)]))
                    if tag and off == 0.0:
                        marks.append((faces[-1], tag(i, q)))
                s += ds
            return V

        out = skin(rings, 0.0)

        def flat(ring):
            c = sum((Vector(p) for p in ring), Vector()) / k
            nrm = Vector()
            for q in range(k):
                nrm += (Vector(ring[q]) - c).cross(Vector(ring[(q + 1) % k]) - c)
            nrm.normalize()
            ax = Vector((0, 1, 0)) if abs(nrm.y) < 0.8 else Vector((1, 0, 0))
            ax = (ax - nrm * ax.dot(nrm)).normalized()
            ay = nrm.cross(ax)
            return [((Vector(p) - c).dot(ax), (Vector(p) - c).dot(ay)) for p in ring]

        if inner:
            inn = skin(inner, 6000.0)
            for oi, (e, rs) in enumerate(((0, 0), (-1, -1))):
                fo, fi = flat(rings[e]), flat(inner[e])
                for q in range(k):
                    j = (q + 1) % k
                    o = 9000.0 + 1500 * oi
                    faces.append(self._face([out[e][q], out[e][j], inn[e][j], inn[e][q]],
                                            [(fo[q][0] * dens + o, fo[q][1] * dens), (fo[j][0] * dens + o, fo[j][1] * dens),
                                             (fi[j][0] * dens + o, fi[j][1] * dens), (fi[q][0] * dens + o, fi[q][1] * dens)]))
        elif caps:
            for oi, e in enumerate((0, -1)):
                f2 = flat(rings[e])
                faces.append(self._face(out[e], [(a * dens + 9000 + 1500 * oi, b * dens) for a, b in f2]))
        faces = self._close(faces, zone, relief, m)
        for f, (z, r) in marks:
            if f:
                f[self.zl] = z
                f[self.rl] = r
        return faces

    # -- крепёж и мелочи
    def rivet(self, pos, axis, r=3.0, h=1.6, zone=FAST, segs=10):
        a = Vector(axis).normalized()
        m = Matrix.Translation(Vector(pos)) @ a.to_track_quat('X', 'Z').to_matrix().to_4x4()
        prof = [(-0.4, r)] + [(h * math.sin(t), r * math.cos(t)) for t in (0.12, 0.6, 1.1)] + [(h, 0)]
        return self.lathe(prof, zone, segs, m=m)

    def screw(self, pos, axis, r=4.0, h=3.0, kind='hex', zone=FAST, roll=0.0, washer=0.0):
        a = Vector(axis).normalized()
        m = Matrix.Translation(Vector(pos)) @ a.to_track_quat('X', 'Z').to_matrix().to_4x4() @ Matrix.Rotation(roll, 4, 'X')
        base = 0.0
        if washer > 0:
            self.lathe([(-0.3, washer), (0.9, washer, 0.3), (0.9, r * 0.5)], zone, 20, m=m)
            base = 0.9
        if kind == 'hex':
            self.prism(fillet(circle(0, 0, r / math.cos(math.pi / 6), 6), 0.25, 1), base - 0.3, base + h, zone, bevel=0.45, segs=2, plane='YZ', m=m)
        elif kind == 'slot':
            pts = [(-0.3, r), (h * 0.55, r, 0.5), (h, r * 0.72, 0.6), (h, 0)]
            self.lathe([(x + base if i else x, *q) for i, (x, *q) in enumerate(pts)], zone, 20, m=m)
            self.box(base + h - 0.35, base + h + 0.02, -r * 0.62, r * 0.62, -0.55, 0.55, STEEL, bevel=0.05, segs=1, r=0.05, m=m)
        elif kind == 'socket':
            self.lathe([(base - 0.3, r), (base + h, r, 0.45), (base + h, r * 0.55), (base + h * 0.4, r * 0.5), (base + h * 0.4, 0)], zone, 20, m=m,
                       shape=lambda a, x, q: q if q > r * 0.6 else q * 0.98)

    def weld(self, path, r=1.7, seed=1, pitch=2.3, zone=WELD, flat=0.62):
        """Неровный сварной шов: «чешуя» из наплывов вдоль ломаной."""
        rnd = random.Random(seed)
        pts = [Vector(p) for p in path]
        L = [0.0]
        for i in range(1, len(pts)):
            L.append(L[-1] + (pts[i] - pts[i - 1]).length)
        total = L[-1]
        n = max(3, int(total / pitch))
        dense, rad = [], []

        def at(s):
            s = max(0, min(total, s))
            for i in range(1, len(L)):
                if s <= L[i] + 1e-6:
                    t = (s - L[i - 1]) / max(1e-6, L[i] - L[i - 1])
                    return pts[i - 1].lerp(pts[i], t)
            return pts[-1]
        for i in range(n):
            j = rnd.uniform(0.82, 1.18)
            for frac, k in ((0.05, 0.84), (0.52, 1.07)):
                s = (i + frac) / n * total
                p = at(s) + Vector((rnd.uniform(-.18, .18), rnd.uniform(-.1, .1), rnd.uniform(-.18, .18)))
                dense.append(p)
                end = min(1.0, 0.45 + 0.55 * min(i + frac, n - i - frac) / 1.2)
                rad.append(r * k * j * end)
        return self.sweep(dense, lambda i, t: rad[i], zone, segs=6)

    def bead(self, path, r=1.8, seed=1, amp=0.3, out=None, step=6.0, zone=WELD, flat=0.8):
        """Шов для запекания: простой неровный валик, чешуя приходит из карты нормалей (атрибут along).
        out: наружу от металла, вектор или f(точка). По нему чешуйки выгибаются дугой."""
        rnd = random.Random(seed)
        P = [Vector(q) for q in path]
        L = [0.0]
        for a, b in zip(P, P[1:]):
            L.append(L[-1] + (b - a).length)
        n = max(3, round(L[-1] / step))
        pts, i = [], 0
        for k in range(n + 1):
            s = L[-1] * k / n
            while i < len(L) - 2 and L[i + 1] < s:
                i += 1
            pts.append(P[i].lerp(P[i + 1], (s - L[i]) / max(1e-6, L[i + 1] - L[i])))
        m, K = len(pts), 6
        rings, start = [], seed * 97.3 % 1000
        for k, c in enumerate(pts):
            a = pts[max(0, k - 1)]
            b = pts[min(m - 1, k + 1)]
            t = (b - a).normalized()
            u = Vector(out(c) if callable(out) else (out or ((0, 0, 1) if abs(t.z) < 0.9 else (0, 1, 0))))
            u = (u - t * u.dot(t)).normalized()
            w = t.cross(u)
            q = r * rnd.uniform(0.88, 1.14) * (1.0 if 0 < k < m - 1 else 0.62)
            c = c + w * rnd.uniform(-amp, amp)
            ring = []
            for j in range(K):
                f = 2 * math.pi * (j + 0.5) / K
                v = self.bm.verts.new(c + u * math.cos(f) * q * flat + w * math.sin(f) * q)
                v[self.al] = start + L[-1] * k / n - 1.5 * (1 - math.cos(f))
                ring.append(v)
            rings.append(ring)
        faces = []
        per = 2 * math.pi * r / K
        for k in range(m - 1):
            A, B = rings[k], rings[k + 1]
            va, vb = L[-1] * k / n, L[-1] * (k + 1) / n
            col = int(va / 110) * 400.0
            for j in range(K):
                q = (j + 1) % K
                faces.append(self._face([A[j], A[q], B[q], B[j]], [(j * per + col, va), ((j + 1) * per + col, va), ((j + 1) * per + col, vb), (j * per + col, vb)]))
        for ring, o in ((rings[0], -900), (rings[-1], -1200)):
            faces.append(self._face(ring, [(r * math.cos(2 * math.pi * j / K) + o, r * math.sin(2 * math.pi * j / K)) for j in range(K)]))
        return self._close(faces, zone, 0, None)

    def clamp(self, x, outline, width=8.0, thick=0.9, screw_at=0, zone=FAST, dirsign=1):
        """Червячный хомут: лента по контуру YZ и замок с винтом."""
        o = ccw(outline)
        out = inset(o, -thick)
        self.prism(out, x - width / 2, x + width / 2, zone, holes=[inset(o, 0.4)], bevel=0.25, segs=1, plane='YZ', relief=0, dens=0.8)
        i = screw_at % len(out)
        p, q = Vector(out[i]), Vector(out[(i + 1) % len(out)])
        d = (q - p).normalized()
        nrm = Vector((d.y, -d.x))
        c = (p + q) / 2 + nrm * 3.4
        ang = math.atan2(d.y, d.x)
        m = Matrix.Translation((x, c.x, c.y)) @ Matrix.Rotation(ang, 4, 'X')
        self.box(-width / 2 - 0.6, width / 2 + 0.6, -6.5, 6.5, -3.4, 2.6, zone, bevel=0.7, r=1.0, m=m)
        ms = m @ Matrix.Rotation(math.pi / 2, 4, 'Z')
        self.lathe([(-9.0, 0), (-9.0, 2.2), (6.6, 2.2), (6.6, 3.6), (7.0, 3.9), (10.6, 3.9, 0.5), (10.6, 0)], zone, 14, m=ms)

    # -- объёмы с вырезами
    def solid(self, builder, cutters, zone=PAINT, bevel=0.5, segs=2, relief=0, angle=32, dens=1.0, uv='box', m=None, dissolve=True):
        """builder(Part) строит тело, cutters: список функций-вычитателей. Затем Bevel по углу и коробчатая развёртка."""
        base = Part('tmp_a')
        builder(base)
        ob = base._raw_object()
        cobs = []
        for i, c in enumerate(cutters):
            cp = Part(f'tmp_c{i}')
            c(cp)
            co = cp._raw_object()
            cobs.append(co)
            md = ob.modifiers.new(f'b{i}', 'BOOLEAN')
            md.operation = 'DIFFERENCE'
            md.solver = 'EXACT'
            md.object = co
        me = _evaluated(ob)
        for o in cobs + [ob]:
            bpy.data.objects.remove(o)
        tb = bmesh.new()
        tb.from_mesh(me)
        bpy.data.meshes.remove(me)
        bmesh.ops.remove_doubles(tb, verts=tb.verts, dist=0.004)
        if dissolve:
            bmesh.ops.dissolve_limit(tb, angle_limit=math.radians(0.6), verts=tb.verts, edges=tb.edges, delimit=set())
        if bevel > 0:
            me2 = bpy.data.meshes.new('tmp')
            tb.to_mesh(me2)
            tb.free()
            o2 = bpy.data.objects.new('tmp', me2)
            bpy.context.scene.collection.objects.link(o2)
            md = o2.modifiers.new('bv', 'BEVEL')
            md.width = bevel
            md.segments = segs
            md.limit_method = 'ANGLE'
            md.angle_limit = math.radians(angle)
            md.miter_outer = 'MITER_ARC'
            md.use_clamp_overlap = True
            me3 = _evaluated(o2)
            bpy.data.objects.remove(o2)
            tb = bmesh.new()
            tb.from_mesh(me3)
            bpy.data.meshes.remove(me3)
        faces = self._merge(tb)
        tb.free()
        self._close(faces, zone, relief, m)
        if uv == 'box':
            self.box_uv(faces, dens)
        return faces

    def _merge(self, tb):
        vmap = {v: self.bm.verts.new(v.co) for v in tb.verts}
        src = tb.loops.layers.uv.active
        out = []
        for f in tb.faces:
            uvs = [l[src].uv.copy() if src else (0, 0) for l in f.loops]
            out.append(self._face([vmap[v] for v in f.verts], uvs))
        return [f for f in out if f]

    def _raw_object(self):
        me = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(me)
        self.bm.free()
        ob = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(ob)
        return ob

    def box_uv(self, faces, dens=1.0):
        """Проекция по доминирующей оси с заливкой. Мелкие острова (фаски) прирастают к соседям."""
        axes = [Vector(a) for a in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1))]
        for f in faces:
            f.normal_update()
        fs = set(faces)
        lab = {f: max(range(6), key=lambda i: f.normal.dot(axes[i]) + (0.02 if i in (2, 3) else 0)) for f in faces}
        nb = {f: [g for e in f.edges for g in e.link_faces if g is not f and g in fs] for f in faces}
        for _ in range(3):
            seen = set()
            for f in faces:
                if f in seen:
                    continue
                isl, st = [], [f]
                seen.add(f)
                while st:
                    g = st.pop()
                    isl.append(g)
                    for h in nb[g]:
                        if h not in seen and lab[h] == lab[g]:
                            seen.add(h)
                            st.append(h)
                if sum(g.calc_area() for g in isl) < 60:
                    score = {}
                    for g in isl:
                        for h in nb[g]:
                            if lab[h] != lab[f]:
                                score[lab[h]] = score.get(lab[h], 0) + h.calc_area()
                    for l, _ in sorted(score.items(), key=lambda q: -q[1]):
                        if all(g.normal.dot(axes[l]) > 0.3 for g in isl):
                            for g in isl:
                                lab[g] = l
                            break
        comp, c = {}, 0
        for f in faces:
            if f in comp:
                continue
            st = [f]
            comp[f] = c
            while st:
                g = st.pop()
                for h in nb[g]:
                    if h not in comp and lab[h] == lab[g]:
                        comp[h] = c
                        st.append(h)
            c += 1
        for f in faces:
            a = lab[f] // 2
            o = comp[f] * 2000.0
            for l in f.loops:
                p = l.vert.co
                uv = (p.y, p.z) if a == 0 else ((p.x, p.z) if a == 1 else (p.x, p.y))
                if lab[f] in (1, 2, 5):
                    uv = (-uv[0], uv[1])
                l[self.uv].uv = (uv[0] * dens + o, uv[1] * dens)

    # -- итог
    def finish(self, collection, sharp=38.0):
        bm = self.bm
        soft = {WELD, RUBBER}
        for e in bm.edges:
            lf = e.link_faces
            if len(lf) == 2 and lf[0][self.zl] in soft and lf[1][self.zl] in soft:
                e.smooth = e.calc_face_angle(0) < math.radians(75)
            else:
                e.smooth = len(lf) == 2 and e.calc_face_angle(0) <= math.radians(sharp)
        for v in bm.verts:
            v.co = (v.co - self.pivot) * MM
        bm.normal_update()
        me = bpy.data.meshes.new(self.name)
        keys = sorted({(f[self.zl], f[self.rl]) for f in bm.faces})
        from . import materials
        for k in keys:
            me.materials.append(materials.get(*k))
        ix = {k: i for i, k in enumerate(keys)}
        for f in bm.faces:
            f.material_index = ix[(f[self.zl], f[self.rl])]
        bm.to_mesh(me)
        bm.free()
        ob = bpy.data.objects.new(self.name, me)
        ob.location = self.pivot * MM
        collection.objects.link(ob)
        md = ob.modifiers.new('wn', 'WEIGHTED_NORMAL')
        md.keep_sharp = True
        md.weight = 80
        me2 = _evaluated(ob)
        ob.modifiers.clear()
        ob.data = me2
        bpy.data.meshes.remove(me)
        me2.name = self.name
        for k, v in self.props.items():
            ob[k] = v
        return ob


def _evaluated(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    dg.update()
    return bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)


def empty(name, pos, collection, props=None):
    ob = bpy.data.objects.new(name, None)
    ob.empty_display_size = 0.01
    ob.location = Vector(pos) * MM
    collection.objects.link(ob)
    for k, v in (props or {}).items():
        ob[k] = v
    return ob


def tri_count(ob):
    ob.data.calc_loop_triangles()
    return len(ob.data.loop_triangles)
