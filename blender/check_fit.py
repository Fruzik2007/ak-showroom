"""Проверка посадки: взрыв-схема (в конце и по дороге), ход затвора, обвесы на своих точках. Запуск: node scripts/blender.mjs blender/check_fit.py"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import bpy  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402

from build_all import BLEND, SOCKETS  # noqa: E402
from lib.core import MM, log  # noqa: E402

bpy.ops.wm.open_mainfile(filepath=BLEND)
parts = {o.name: o for o in bpy.data.collections['RIFLE'].objects if o.type == 'MESH'}
atts = {o.name: o for o in bpy.data.collections['ATT'].objects if o.type == 'MESH' and o.name.startswith('att_')}
TOP = max(o.get('explode_order', 0) for o in parts.values())
SOCK = {'sight': 'socket_sight', 'muzzle': 'socket_muzzle', 'flashlight': 'socket_underbarrel', 'laser': 'socket_laser'}


def tree(o, at):
    return BVHTree.FromPolygons([v.co + at for v in o.data.vertices], [tuple(p.vertices) for p in o.data.polygons])


def shift(o, explode):
    """Та же формула, что offset() и partProgress() в Weapon.ts."""
    d = o.get('explode_dir')
    if not d or not o.get('explode_dist'):
        return Vector()
    t = min(1, max(0, (explode - max(0, o['explode_order'] - 1) * 0.10) / (1 - 0.10 * (TOP - 1))))
    t = 4 * t ** 3 if t < 0.5 else 1 - (-2 * t + 2) ** 3 / 2
    return Vector((d[0], -d[2], d[1])) * o['explode_dist'] * t


def hits(state, names=None):
    out = {}
    keys = sorted(state)
    for i, a in enumerate(keys):
        for b in keys[i + 1:]:
            if names and a not in names and b not in names:
                continue
            n = len(state[a].overlap(state[b]))
            if n:
                out[(a, b)] = n
    return out


for stock in ('stock_wood', 'stock_shovel', 'stock_tactical'):
    live = {n: o for n, o in parts.items() if not n.startswith('stock_') or n == stock}
    solo = {n: o for n, o in live.items() if not n.startswith('round_') or n in ('round_01', 'round_30')}
    rest = hits({n: tree(o, o.location) for n, o in solo.items()})
    for e in (0.25, 0.5, 0.75, 1.0):
        now = hits({n: tree(o, o.location + shift(o, e)) for n, o in solo.items()})
        bad = now if e == 1 else {k: v for k, v in now.items() if k not in rest}
        log(f'{stock}: разборка {e:.2f}:', 'пересечений нет' if not bad else bad)

moving = ('bolt_carrier', 'bolt')
solo = {n: o for n, o in parts.items() if not n.startswith(('stock_', 'round_')) or n == 'stock_wood'}
still = {n: tree(o, o.location) for n, o in solo.items() if n not in moving + ('recoil_spring', 'spring_guide')}
for a in ('att_sight_holo', 'att_sight_wire', 'att_sight_8x', 'att_laser'):
    still[a] = tree(atts[a], Vector(SOCKETS[SOCK['laser' if 'laser' in a else 'sight']]) * MM)
base = None
for b in (0, 0.25, 0.5, 0.75, 1):
    st = dict(still)
    for n in moving:
        st[n] = tree(parts[n], parts[n].location + Vector((-0.072 * b, 0, 0)))
    now = {k: v for k, v in hits(st, moving).items() if k != ('bolt', 'bolt_carrier')}
    base = base or now
    log(f'затвор {b:.2f}:', now)

for n, o in atts.items():
    at = Vector(SOCKETS[SOCK[next(s for s in SOCK if s in n)]]) * MM
    t = tree(o, at)
    skip = {'muzzle_default'} if 'muzzle' in n else set()
    log(f'{n} касается:', {p: len(t.overlap(tree(q, q.location))) for p, q in solo.items() if p not in skip and t.overlap(tree(q, q.location))})
