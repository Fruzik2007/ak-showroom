"""Упаковка островов в общий атлас.

UV приходят в миллиметрах. Перед упаковкой каждый остров получает вес по видимости: закрытые внутренние
поверхности ужимаются, видимые сбоку получают больше места.
"""
import math
import random

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from .core import log


def _tree(objs):
    vs, fs = [], []
    for o in objs:
        base = len(vs)
        vs += [o.matrix_world @ v.co for v in o.data.vertices]
        fs += [[base + i for i in p.vertices] for p in o.data.polygons]
    return BVHTree.FromPolygons(vs, fs)


def _islands(bm, uv):
    seen, out = set(), []
    for f in bm.faces:
        if f in seen:
            continue
        seen.add(f)
        st, isl = [f], []
        while st:
            g = st.pop()
            isl.append(g)
            for l in g.loops:
                o = l.link_loop_radial_next
                if o is l or o.face in seen:
                    continue
                if (o[uv].uv - l.link_loop_next[uv].uv).length_squared < 1e-6 and (o.link_loop_next[uv].uv - l[uv].uv).length_squared < 1e-6:
                    seen.add(o.face)
                    st.append(o.face)
        out.append(isl)
    return out


def _weights(o, tree, rnd):
    bm = bmesh.new()
    bm.from_mesh(o.data)
    uv = bm.loops.layers.uv.active
    n = 0
    for isl in _islands(bm, uv):
        n += 1
        faces = isl if len(isl) <= 5 else rnd.sample(isl, 5)
        free = tot = 0
        side = 0.0
        for f in faces:
            c = o.matrix_world @ f.calc_center_median() + f.normal * 0.0004
            side += abs(f.normal.y)
            for _ in range(12):
                d = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))).normalized()
                if d.dot(f.normal) < 0:
                    d = -d
                tot += 1
                if tree.ray_cast(c, d, 0.25)[0] is None:
                    free += 1
        vis = free / max(1, tot)
        side /= len(faces)
        k = 0.42 if vis < 0.05 else (0.62 if vis < 0.18 else 1.0)
        if vis > 0.3 and side > 0.55:
            k *= 1.22
        us = [l[uv].uv for f in isl for l in f.loops]
        cx, cy = sum(u.x for u in us) / len(us), sum(u.y for u in us) / len(us)
        # острова перенумерованы сеткой: после масштабирования они не должны случайно слиться
        ox, oy = (n % 97) * 1500.0, (n // 97) * 1500.0
        for f in isl:
            for l in f.loops:
                q = l[uv].uv
                l[uv].uv = ((q.x - cx) * k + ox, (q.y - cy) * k + oy)
    bm.to_mesh(o.data)
    bm.free()
    return n


def pack(objs, name, margin_px=7, res=2048):
    rnd = random.Random(5)
    common = [o for o in objs if not o.name.startswith('stock_')]
    n = 0
    tree = _tree(common)
    for o in objs:
        solo = o.name.startswith(('stock_', 'att_', 'bolt', 'recoil', 'spring_', 'round_', 'mag_spring'))
        n += _weights(o, _tree([o]) if solo else tree, rnd)
    vl = bpy.context.view_layer
    for o in bpy.data.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
        o.data.uv_layers.active_index = 0
    vl.objects.active = objs[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    # предварительно ужимаем в [0,1], иначе точности float не хватает на отступы
    bpy.ops.uv.pack_islands(rotate=True, rotate_method='ANY', scale=True, margin_method='FRACTION', margin=margin_px / res, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')
    a3 = auv = 0.0
    for o in objs:
        uv = o.data.uv_layers[0].data
        o.data.calc_loop_triangles()
        for t in o.data.loop_triangles:
            a3 += t.area
            p = [uv[i].uv for i in t.loops]
            auv += abs((p[1] - p[0]).cross(p[2] - p[0])) / 2
    log(f'UV {name}: островов {n}, площадь {a3 * 1e4:.0f} см2, заполнение {auv * 100:.1f}%, {math.sqrt(auv / max(a3, 1e-9)) * res / 1000:.2f} px/мм')
