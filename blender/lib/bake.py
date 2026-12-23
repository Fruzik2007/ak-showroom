"""Запекание в Cycles: дельта нормалей (объектное пространство), маски, ID материалов.

Дельта = нормаль с рельефом и мягкими рёбрами минус гладкая нормаль сетки. На ровных местах она строго нулевая,
поэтому 8 бит не дают полос на хроме, а швы развёртки не видны: пространство объектное, а не касательное.
"""
import os

import bpy
import numpy as np

from . import core
from .core import log
from .materials import G, normal_chain

INTERNAL = {'bolt_carrier', 'bolt', 'recoil_spring', 'spring_guide', 'mag_spring', 'round_00', 'barrel', 'trigger'}


def _image(name, res):
    im = bpy.data.images.new(name, res, res, alpha=True, float_buffer=True)
    im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(np.zeros(res * res * 4, dtype=np.float32))
    return im


def _pixels(im, res):
    a = np.empty(res * res * 4, dtype=np.float32)
    im.pixels.foreach_get(a)
    return a.reshape(res, res, 4)


def _save(arr, path, res):
    """arr: (res, res, 3|1) uint8, строка 0 внизу (как в Blender)."""
    im = bpy.data.images.new('save', res, res, alpha=False, float_buffer=False)
    im.colorspace_settings.name = 'Non-Color'
    out = np.ones((res, res, 4), dtype=np.float32)
    out[..., :3] = arr.astype(np.float32) / 255.0
    im.pixels.foreach_set(out.ravel())
    im.filepath_raw = path
    im.file_format = 'PNG'
    im.save()
    bpy.data.images.remove(im)
    log('saved', os.path.basename(path), os.path.getsize(path) // 1024, 'KB')


def dilate(arr, cov, n=14):
    """Растягивает края островов на отступы: без этого мипмапы дают швы."""
    a, c = arr.copy(), cov.copy()
    for _ in range(n):
        acc = np.zeros_like(a)
        cnt = np.zeros(c.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            m = np.roll(np.roll(c, dy, 0), dx, 1)
            v = np.roll(np.roll(a, dy, 0), dx, 1)
            new = m & ~c
            acc[new] += v[new]
            cnt[new] += 1
        f = cnt > 0
        a[f] = acc[f] / cnt[f][:, None]
        c |= f
    return a


def dilate_id(ids, cov, n=14):
    a, c = ids.copy(), cov.copy()
    for _ in range(n):
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            m = np.roll(np.roll(c, dy, 0), dx, 1) & ~c
            v = np.roll(np.roll(a, dy, 0), dx, 1)
            a[m] = v[m]
            c = c | m
    return a


def _rewire(mode):
    """Переключает все материалы в режим запекания."""
    for m in bpy.data.materials:
        if 'zone' not in m:
            continue
        t = m.node_tree
        g = G.__new__(G)
        g.t = t
        out = t.nodes['OUT']
        for l in list(out.inputs[0].links):
            t.links.remove(l)
        if mode in ('normal', 'flat'):
            b = t.nodes['BSDF']
            for l in list(b.inputs['Normal'].links):
                t.links.remove(l)
            if mode == 'normal':
                g.link(normal_chain(g, m['zone'], m['relief']), b.inputs['Normal'])
            g.link(b.outputs[0], out.inputs[0])
            continue
        em = g.n('ShaderNodeEmission')
        if mode == 'id':
            em.inputs[0].default_value = (m['zone'] * 20 / 255.0, m['relief'] * 20 / 255.0, 1.0, 1)
        else:
            geo = g.n('ShaderNodeNewGeometry')

            def ao(dist, inside=False):
                n = g.n('ShaderNodeAmbientOcclusion', samples=12, inside=inside)
                n.inputs['Distance'].default_value = dist
                return n.outputs['AO']
            bev = g.n('ShaderNodeBevel', samples=12)
            bev.inputs['Radius'].default_value = 0.0021
            dt = g.n('ShaderNodeVectorMath', operation='DOT_PRODUCT')
            g.link(bev.outputs[0], dt.inputs[0])
            g.link(geo.outputs['Normal'], dt.inputs[1])
            near = ao(0.0035)
            conv = g.math('GREATER_THAN', near, 0.86)
            e1 = g.math('MULTIPLY', g.math('SUBTRACT', 1.0, dt.outputs['Value']), 5.0)
            e2 = g.math('MULTIPLY', g.math('SUBTRACT', 0.93, ao(0.0011, True)), 2.6)
            edge = g.math('MULTIPLY', g.math('MINIMUM', g.math('MAXIMUM', g.math('MAXIMUM', e1, e2), 0.0), 1.0), conv)
            cav = g.math('SUBTRACT', 1.0, g.math('MINIMUM', near, g.math('ADD', g.math('MULTIPLY', ao(0.010), 0.8), 0.2)))
            cx = g.n('ShaderNodeCombineXYZ')
            g.link(edge, cx.inputs[0])
            g.link(ao(0.055), cx.inputs[1])
            g.link(g.math('MINIMUM', g.math('MULTIPLY', cav, 1.6), 1.0), cx.inputs[2])
            g.link(cx.outputs[0], em.inputs[0])
        g.link(em.outputs[0], out.inputs[0])


def _target(im):
    for m in bpy.data.materials:
        if 'zone' not in m:
            continue
        t = m.node_tree
        n = t.nodes.get('BAKE') or t.nodes.new('ShaderNodeTexImage')
        n.name = 'BAKE'
        n.image = im
        for q in t.nodes:
            q.select = False
        n.select = True
        t.nodes.active = n


def _groups(objs, kind):
    """(что запекаем, что видно вокруг)"""
    if kind == 'att':
        return [([o], [o]) for o in objs]
    common = [o for o in objs if not o.name.startswith('stock_') and o.name not in INTERNAL]
    inner = [o for o in objs if o.name in INTERNAL]
    stocks = [o for o in objs if o.name.startswith('stock_')]
    movable = {'magazine', 'mag_tape', 'dust_cover', 'rail'}
    fixed = [o for o in common if o.name not in movable]
    rec = [o for o in objs if o.name in ('receiver', 'dust_cover')]
    return [(fixed, common + inner)] + [([o for o in common if o.name in movable], common)] + [([o], [o]) for o in inner] + [([o], rec + [o]) for o in stocks]


def _bake(objs, kind, res, mode, samples):
    sc = bpy.context.scene
    im = _image(f'bk_{mode}', res)
    _rewire(mode)
    _target(im)
    sc.cycles.samples = samples
    args = dict(use_clear=False, margin=0, save_mode='INTERNAL', target='IMAGE_TEXTURES')
    if mode in ('normal', 'flat'):
        args.update(type='NORMAL', normal_space='OBJECT', normal_r='POS_X', normal_g='POS_Z', normal_b='NEG_Y')
    else:
        args.update(type='EMIT')
    gr = _groups(objs, kind) if mode in ('normal', 'masks') else [(objs, objs)]
    for what, vis in gr:
        vs = set(vis) | set(what)
        for o in bpy.data.objects:
            o.hide_render = o not in vs
            o.select_set(False)
        for o in what:
            o.select_set(True)
        bpy.context.view_layer.objects.active = what[0]
        bpy.ops.object.bake(**args)
    a = _pixels(im, res)
    bpy.data.images.remove(im)
    log('baked', kind, mode)
    return a


def run(root, res):
    out = os.path.join(root, 'blender', 'out')
    log('bake on', core.setup_cycles(64, denoise=False))
    bpy.context.scene.render.bake.use_selected_to_active = False
    sets = {
        'rifle': [o for o in bpy.data.collections['RIFLE'].objects if o.type == 'MESH' and (not o.name.startswith('round_') or o.name == 'round_00')],
        'att': [o for o in bpy.data.collections['ATT'].objects if o.type == 'MESH' and o.name.startswith('att_')],
    }
    for kind, objs in sets.items():
        idp = _bake(objs, kind, res, 'id', 1)
        cov = idp[..., 2] > 0.5
        n1 = _bake(objs, kind, res, 'normal', 96)[..., :3] * 2 - 1
        n0 = _bake(objs, kind, res, 'flat', 4)[..., :3] * 2 - 1
        ms = _bake(objs, kind, res, 'masks', 96)[..., :3]
        d = np.clip(n1 - n0, -1, 1)
        d[np.abs(d) < 0.004] = 0
        d[~cov] = 0
        log(f'{kind}: покрытие {cov.mean() * 100:.1f}%, средняя дельта {np.abs(d[cov]).mean():.4f}')
        d = dilate(d, cov)
        ms = dilate(ms, cov)
        zid = dilate_id(np.rint(idp[..., 0] * 255).astype(np.uint8), cov, 20)
        _save(np.rint(128 + d * 127).clip(0, 255).astype(np.uint8), os.path.join(out, f'{kind}_normal.png'), res)
        _save(np.rint(np.clip(ms, 0, 1) * 255).astype(np.uint8), os.path.join(out, f'{kind}_masks.png'), res)
        _save(np.repeat(zid[..., None], 3, 2), os.path.join(out, f'{kind}_id.png'), res)
