"""Контрольные рендеры собранной винтовки с шейдерами сайта. Запускать через scripts/skinlab.mjs: он достаёт GLSL из исходников.

Видеокарта считает карты скина в пространстве атласа ровно тем же кодом, что и сайт, затем Cycles рисует кадр.
Геометрия берётся из out/rifle.blend, карты из public/textures (уже сжатые), поэтому видны и ошибки упаковки.
"""
import argparse
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
ROOT = os.path.dirname(HERE)

import bpy  # noqa: E402
import gpu  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402

from build_all import BLEND, SOCKETS  # noqa: E402
from lib import core  # noqa: E402
from lib.core import log  # noqa: E402
from lib.materials import G  # noqa: E402
from render_preview import area  # noqa: E402

LAB = os.path.join(HERE, 'out', 'lab')
N = 2048
C = Vector((0.004, 0, -0.038))
VIEWS = {'side': ((0, -1, 0.05), C, 1.02, 2.1), 'left': ((0, 1, 0.05), C, 1.02, 2.1), 'front34': ((0.80, -0.72, 0.30), Vector((0.02, 0, -0.035)), 0.84, 1.7),
         'detail': ((0.42, -1, 0.36), Vector((-0.035, 0, 0.004)), 0.40, 1.7), 'stock': ((-0.35, -1, 0.2), Vector((-0.30, 0, -0.05)), 0.40, 1.7),
         'front': ((0.55, -1, 0.25), Vector((0.30, 0, 0.0)), 0.40, 1.7), 'sight': ((0.55, -1, 0.35), Vector((-0.055, 0, 0.070)), 0.16, 1.5),
         'explode': ((0.18, -1, 0.10), Vector((0.125, 0, -0.02)), 1.72, 1.9), 'ads': None, 'fpv': None}


# ---------------------------------------------------------------- видеокарта

def texture(a, fmt='RGBA32F', size=None):
    a = np.ascontiguousarray(a, dtype=np.float32)
    t = gpu.types.GPUTexture(size or (a.shape[1], a.shape[0]), format=fmt, data=gpu.types.Buffer('FLOAT', a.size, a.ravel()))
    return t


def image(path):
    im = bpy.data.images.load(path)
    im.colorspace_settings.name = 'Non-Color'
    a = np.empty(im.size[0] * im.size[1] * 4, dtype=np.float32)
    im.pixels.foreach_get(a)
    a = a.reshape(im.size[1], im.size[0], 4)
    bpy.data.images.remove(im)
    return a


VERT = 'void main(){ vUv=position*0.5+0.5; gl_Position=vec4(position,0.0,1.0); }'


def program(frag, samplers, outs, vert=VERT, attrs=(('VEC2', 'position'),), vary=(('VEC2', 'vUv'),), funcs=''):
    info = gpu.types.GPUShaderCreateInfo()
    face = gpu.types.GPUStageInterfaceInfo('lab_iface')
    for t, n in vary:
        face.smooth(t, n)
    for i, (t, n) in enumerate(attrs):
        info.vertex_in(i, t, n)
    info.vertex_out(face)
    for i, (t, n) in enumerate(samplers):
        info.sampler(i, t, n)
    for i, n in enumerate(outs):
        info.fragment_out(i, 'VEC4', n)
    info.vertex_source(vert)
    info.fragment_source(frag)
    return gpu.shader.create_from_info(info)


def draw(sh, tex, outs, batch=None):
    from gpu_extras.batch import batch_for_shader
    targets = [gpu.types.GPUTexture((N, N), format='RGBA32F') for _ in range(outs)]
    fb = gpu.types.GPUFrameBuffer(color_slots=targets)
    with fb.bind():
        fb.clear(color=(0, 0, 0, 0))
        gpu.state.viewport_set(0, 0, N, N)
        gpu.state.blend_set('NONE')
        gpu.state.depth_test_set('NONE')
        gpu.state.face_culling_set('NONE')
        if batch is None:
            batch = batch_for_shader(sh, 'TRIS', {'position': [(-1, -1), (3, -1), (-1, 3)]})
        sh.bind()
        for n, t in tex.items():
            sh.uniform_sampler(n, t)
        batch.draw(sh)
        res = [np.array(fb.read_color(0, 0, N, N, 4, i, 'FLOAT'), dtype=np.float32).reshape(N, N, 4) for i in range(outs)]
    return targets, res


def gbuffer(objs):
    """Позиции и нормали покоя в осях glTF, как в SkinBaker.init."""
    from gpu_extras.batch import batch_for_shader
    P, NR, UV = [], [], []
    for o in objs:
        me = o.data
        me.calc_loop_triangles()
        nl, nt = len(me.loops), len(me.loop_triangles)
        vi, li = np.empty(nl, np.int32), np.empty(nt * 3, np.int32)
        me.loops.foreach_get('vertex_index', vi)
        me.loop_triangles.foreach_get('loops', li)
        co, no, uv = np.empty(len(me.vertices) * 3, np.float32), np.empty(nl * 3, np.float32), np.empty(nl * 2, np.float32)
        me.vertices.foreach_get('co', co)
        me.corner_normals.foreach_get('vector', no)
        me.uv_layers[0].data.foreach_get('uv', uv)
        rest = Vector((0, 0, 0)) if o.name.startswith('att_') else o.matrix_world.translation
        co = co.reshape(-1, 3) + np.array(rest, np.float32)
        P.append(co[vi][li])
        NR.append(no.reshape(-1, 3)[li])
        UV.append(uv.reshape(-1, 2)[li])
    swap = lambda a: np.stack((a[:, 0], a[:, 2], -a[:, 1]), 1)
    P, NR, UV = swap(np.concatenate(P)), swap(np.concatenate(NR)), np.concatenate(UV)
    sh = program('void main(){ a=vec4(vP*4.0,1.0); b=vec4(normalize(vN),1.0); }', (), ('a', 'b'), 'void main(){ vP=position; vN=normal; gl_Position=vec4(uv*2.0-1.0,0.0,1.0); }',
                 (('VEC3', 'position'), ('VEC3', 'normal'), ('VEC2', 'uv')), (('VEC3', 'vP'), ('VEC3', 'vN')))
    bt = batch_for_shader(sh, 'TRIS', {'position': P, 'normal': NR, 'uv': UV})
    _, (a, b) = draw(sh, {}, 2, bt)
    from lib.bake import dilate
    cov = a[..., 3] > 0.5
    a, b = dilate(a, cov, 6), dilate(b, cov, 6)
    return texture(a), texture(b)


def bake(pack, kind, gb, noise, detail):
    maps = {k: image(os.path.join(ROOT, 'public', 'textures', f'{kind}_{k}.{e}')) for k, e in (('normal', 'webp'), ('masks', 'webp'), ('id', 'png'))}
    black = texture(np.zeros((4, 4, 4), np.float32))
    ids = texture(maps['id'])
    tex = {'tPos': gb[0], 'tNrm': gb[1], 'tDelta': texture(maps['normal']), 'tMask': texture(maps['masks']), 'tId': ids, 'tGfx': black, 'tMark': black, 'tNoise': noise}
    kinds = [('FLOAT_3D' if n == 'tNoise' else 'FLOAT_2D', n) for n in tex]
    ts, _ = draw(program(pack['skin'], kinds, ('oAlb', 'oOrm', 'oNrm')), tex, 3)
    tw, _ = draw(program(pack['order'], kinds, ('o',)), tex, 1)
    wt = {'tAlbA': ts[0], 'tOrmA': ts[1], 'tNrmA': ts[2], 'tAlbB': ts[0], 'tOrmB': ts[1], 'tNrmB': ts[2], 'tWear': tw[0], 'tId': ids, 'tDetail': detail}
    _, res = draw(program(pack['wear'], [('FLOAT_2D', n) for n in wt], ('oAlb', 'oOrm', 'oNrm', 'oEm')), wt, 4)
    log(f'{kind}: шейдеры скина {pack["id"]} собраны, средний цвет', np.round(res[0][maps['id'][..., 3] > 0][:, :3].mean(0), 3))
    return res


# ---------------------------------------------------------------- материалы и сцена

def store(name, a):
    im = bpy.data.images.new(name, N, N, alpha=True, float_buffer=True, is_data=True)
    im.colorspace_settings.name = 'Non-Color'
    im.alpha_mode = 'CHANNEL_PACKED'
    im.pixels.foreach_set(a.ravel())
    im.update()
    return im


def material(name, res, pack):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    g = G(m)
    img = []
    for k, a in zip('acne', res):
        a = a.copy()
        t = g.n('ShaderNodeTexImage', image=store(f'{name}_{k}', a))
        img.append(t)
    b, out = g.n('ShaderNodeBsdfPrincipled'), g.n('ShaderNodeOutputMaterial')
    sep = g.n('ShaderNodeSeparateColor')
    g.link(img[1].outputs[0], sep.inputs[0])
    ao = g.n('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY')
    ao.inputs[0].default_value = 1.0
    k = g.math('ADD', 0.45, g.math('MULTIPLY', sep.outputs[0], 0.55))
    cc = g.n('ShaderNodeCombineColor')
    for i in range(3):
        g.link(k, cc.inputs[i])
    g.link(img[0].outputs[0], ao.inputs[6])
    g.link(cc.outputs[0], ao.inputs[7])
    g.link(ao.outputs[2], b.inputs['Base Color'])
    g.link(sep.outputs[1], b.inputs['Roughness'])
    g.link(sep.outputs[2], b.inputs['Metallic'])
    g.link(g.math('MULTIPLY', img[0].outputs[1], pack['coat']), b.inputs['Coat Weight'])
    b.inputs['Coat Roughness'].default_value = min(1, pack['coatRough'])
    g.link(img[3].outputs[0], b.inputs['Emission Color'])
    b.inputs['Emission Strength'].default_value = 1.0
    # дельта в осях glTF -> оси Blender: (x, -z, y)
    s2, cx, add = g.n('ShaderNodeSeparateColor'), g.n('ShaderNodeCombineXYZ'), g.n('ShaderNodeVectorMath', operation='ADD')
    g.link(img[2].outputs[0], s2.inputs[0])
    g.link(s2.outputs[0], cx.inputs[0])
    g.link(g.math('MULTIPLY', s2.outputs[2], -1.0), cx.inputs[1])
    g.link(s2.outputs[1], cx.inputs[2])
    nm = g.n('ShaderNodeVectorMath', operation='NORMALIZE')
    g.link(g.n('ShaderNodeNewGeometry').outputs['Normal'], add.inputs[0])
    g.link(cx.outputs[0], add.inputs[1])
    g.link(add.outputs[0], nm.inputs[0])
    g.link(nm.outputs[0], b.inputs['Normal'])
    g.link(b.outputs[0], out.inputs[0])
    return m


def holo_glass(col, tint):
    """Та же формула, что в src/weapon/glass.ts: метка живёт в направлении взгляда, а не на стекле."""
    m = bpy.data.materials.new('holo')
    m.use_nodes = True
    g = G(m)
    s = g.n('ShaderNodeSeparateXYZ')
    g.link(g.n('ShaderNodeNewGeometry').outputs['Incoming'], s.inputs[0])
    d = g.math('MULTIPLY', s.outputs[0], -1.0)
    y, z = (g.math('DIVIDE', g.math('MULTIPLY', s.outputs[i], -1000.0), d) for i in (1, 2))
    r = g.math('SQRT', g.math('ADD', g.math('MULTIPLY', y, y), g.math('MULTIPLY', z, z)))
    band = lambda v, w: g.math('LESS_THAN', v, w)
    ring = band(g.math('ABSOLUTE', g.math('SUBTRACT', r, 26.0)), 0.85)
    dot = band(r, 2.2)
    t = g.math('MULTIPLY', g.math('MULTIPLY', band(g.math('MINIMUM', g.math('ABSOLUTE', y), g.math('ABSOLUTE', z)), 0.8), g.math('GREATER_THAN', r, 20.0)), band(r, 34.0))
    mk = g.math('MULTIPLY', g.math('MINIMUM', g.math('ADD', g.math('ADD', ring, dot), t), 1.0), g.math('GREATER_THAN', d, 0.0))
    tr, em, gl, m1, m2, out = (g.n(f'ShaderNode{k}') for k in ('BsdfTransparent', 'Emission', 'BsdfAnisotropic', 'MixShader', 'MixShader', 'OutputMaterial'))
    tr.inputs[0].default_value = (*tint, 1)
    gl.inputs['Color'].default_value = (0.5, 0.9, 0.95, 1)
    gl.inputs['Roughness'].default_value = 0.05
    em.inputs[0].default_value = (*col, 1)
    em.inputs[1].default_value = 2.1
    m1.inputs[0].default_value = 0.06
    g.link(tr.outputs[0], m1.inputs[1])
    g.link(gl.outputs[0], m1.inputs[2])
    g.link(mk, m2.inputs[0])
    g.link(m1.outputs[0], m2.inputs[1])
    g.link(em.outputs[0], m2.inputs[2])
    g.link(m2.outputs[0], out.inputs[0])
    return m


def stage():
    sc = bpy.context.scene
    w = bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    t = w.node_tree
    t.nodes.clear()
    out, bg, lp, mx = (t.nodes.new(k) for k in ('ShaderNodeOutputWorld', 'ShaderNodeBackground', 'ShaderNodeLightPath', 'ShaderNodeMix'))
    mx.data_type = 'RGBA'
    mx.inputs[6].default_value = (0.075, 0.080, 0.088, 1)
    mx.inputs[7].default_value = (0.040, 0.041, 0.042, 1)
    t.links.new(lp.outputs['Is Camera Ray'], mx.inputs[0])
    t.links.new(mx.outputs[2], bg.inputs[0])
    t.links.new(bg.outputs[0], out.inputs[0])
    for n, loc, size, e, c in (('key', (0.25, -1.15, 1.25), (1.6, 0.6), 40, (1, 0.96, 0.90)), ('top', (0, 0.25, 1.5), (1.8, 0.35), 17, (1, 1, 1)), ('rimL', (-1.3, 1.0, 0.5), (0.3, 1.2), 30, (1, 0.82, 0.64)),
                               ('rimR', (1.4, 0.9, 0.5), (0.3, 1.2), 30, (0.70, 0.86, 1)), ('left', (0.0, 1.5, 0.9), (1.4, 0.4), 22, (1, 1, 1)), ('low', (0.5, -1.3, -0.5), (1.6, 0.4), 13, (1, 1, 1)),
                               ('front', (1.35, -0.85, 0.35), (0.7, 0.7), 16, (1, 0.95, 0.88)), ('flank', (-1.5, -1.15, 0.55), (0.8, 0.8), 20, (1, 0.93, 0.84))):
        area(n, loc, C, size, e, c)
    for o in sc.objects:
        if o.type == 'LIGHT':
            o.visible_camera = False
    return bg


def outdoors(bg):
    from concept import looks
    from concepts_bg import backdrop
    keep = core_get()
    looks.install()
    backdrop()
    from lib import materials
    materials.get = keep
    t = bg.id_data
    for l in list(t.links):
        if l.to_node == bg:
            t.links.remove(l)
    bg.inputs[0].default_value = (0.52, 0.55, 0.56, 1)
    bg.inputs[1].default_value = 0.75
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy, sun.data.angle, sun.data.color = 1.6, 0.05, (1, 0.93, 0.82)
    sun.rotation_euler = (math.radians(38), math.radians(-28), 0)
    bpy.context.scene.collection.objects.link(sun)


def core_get():
    from lib import materials
    return materials.get


HOST = {'sight': 'rail', 'muzzle': 'muzzle_default', 'flashlight': 'handguard', 'laser': 'handguard'}
SOCK = {'sight': 'socket_sight', 'muzzle': 'socket_muzzle', 'flashlight': 'socket_underbarrel', 'laser': 'socket_laser'}


def shift(o, k):
    """Сдвиг детали на взрыв-схеме, как offset() в Weapon.ts при полном раскрытии."""
    d = o.get('explode_dir')
    return Vector((d[0], -d[2], d[1])) * o['explode_dist'] * k if d else Vector()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--skin', default='classic')
    ap.add_argument('--wear', default='0')
    ap.add_argument('--views', default='side,front34,detail')
    ap.add_argument('--att', default='att_sight_holo')
    ap.add_argument('--stock', default='stock_wood')
    ap.add_argument('--samples', type=int, default=96)
    ap.add_argument('--scale', type=float, default=1.0)
    ap.add_argument('--out', default=os.path.join(ROOT, 'renders', 'final'))
    a, _ = ap.parse_known_args(sys.argv[sys.argv.index('--') + 1:])
    lab = json.load(open(os.path.join(LAB, 'lab.json'), encoding='utf8'))
    bpy.ops.wm.open_mainfile(filepath=BLEND)
    gpu.init()
    raw = np.fromfile(os.path.join(LAB, 'noise.bin'), np.uint8).astype(np.float32) / 255
    noise = texture(raw, size=(64, 64, 64))
    detail = texture(np.fromfile(os.path.join(LAB, 'detail.bin'), np.uint8).astype(np.float32).reshape(512, 512, 4) / 255)
    for t in (noise, detail):
        t.filter_mode(True)
        t.extend_mode('REPEAT')
    rifle = [o for o in bpy.data.collections['RIFLE'].objects if o.type == 'MESH']
    att = [o for o in bpy.data.collections['ATT'].objects if o.type == 'MESH']
    atlas = {'rifle': [o for o in rifle if not o.name.startswith('round_') or o.name == 'round_00'], 'att': [o for o in att if o.name.startswith('att_')]}
    gb = {k: gbuffer(v) for k, v in atlas.items()}
    ma = material('att', bake(lab['att'], 'att', gb['att'], noise, detail), lab['att'])
    on = [n for n in a.att.split(',') if n]
    for o in att:
        root = o.parent or o
        o.hide_render = root.name not in on
        o.data.materials.clear()
        o.data.materials.append(ma if o.name.startswith('att_') else holo_glass((1.0, 0.0232, 0.0), (0.82, 0.965, 0.96)))
    # остальное, как у концептов
    sc = bpy.context.scene
    bg = stage()
    log('render on', core.setup_cycles(a.samples))
    sc.cycles.max_bounces = 6
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    for q in dir(sc.render):                    # репозиторий публичный: без путей и имён в метаданных
        if q.startswith('use_stamp'):
            setattr(sc.render, q, False)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.clip_start, cam.data.clip_end = 0.005, 400
    sc.render.image_settings.file_format = 'JPEG'
    sc.render.image_settings.quality = 92
    os.makedirs(a.out, exist_ok=True)
    rest = {o.name: o.location.copy() for o in rifle}
    nut = any('muzzle' in n for n in on)
    first = False
    for v in sorted(a.views.split(','), key=lambda v: v in ('ads', 'fpv')):
        for pack in lab['skins']:
            mr = bpy.data.materials.get(f'rifle_{pack["id"]}') or material(f'rifle_{pack["id"]}', bake(pack, 'rifle', gb['rifle'], noise, detail), pack)
            k = 1.0 if v == 'explode' else 0.0
            for o in rifle:
                o.data.materials.clear()
                o.data.materials.append(mr)
                o.location = rest[o.name] + shift(o, k)
                o.hide_render = (o.name.startswith('stock_') and o.name != a.stock) or (o.name == 'muzzle_default' and nut)
            for o in att:
                if o.name in on:
                    slot = next(s for s in SOCK if s in o.name)
                    o.location = Vector(SOCKETS[SOCK[slot]]) * core.MM + shift(bpy.data.objects[HOST[slot]], k)
            sc.view_settings.look = 'None'
            sc.view_settings.view_transform = 'ACES 1.3' if VIEWS[v] is None else 'AgX'     # на сайте тоже ACES: цвет метки должен совпасть
            if VIEWS[v] is not None:
                sc.view_settings.look = 'AgX - Medium High Contrast'
            if VIEWS[v] is None:
                if not first:
                    first = True
                    outdoors(bg)
                holo = bpy.data.objects['att_sight_holo'].location if 'att_sight_holo' in on else None
                eye = (holo + Vector((-0.150, 0, 0.0285)) if holo else Vector(SOCKETS['cam_ads']) * core.MM) if v == 'ads' else Vector(SOCKETS['cam_fpv']) * core.MM
                cam.location = eye
                cam.rotation_euler = Vector((-1, 0, 0) if v == 'ads' else (-1, 0.035, 0.115)).to_track_quat('Z', 'Y').to_euler()
                cam.data.sensor_fit = 'VERTICAL'
                cam.data.angle_y = math.radians(46 if v == 'ads' else 62)
                asp = 16 / 9
            else:
                d, tgt, width, asp = VIEWS[v]
                dv = Vector(d).normalized()
                cam.data.lens, cam.data.sensor_width = 85, 36
                cam.location = tgt + dv * (width / (36 / 85))
                cam.rotation_euler = dv.to_track_quat('Z', 'Y').to_euler()
            sc.render.resolution_x, sc.render.resolution_y = int(1800 * a.scale), int(1800 * a.scale / asp)
            tag = '' if len(lab['skins']) == 1 and pack['id'] == 'classic' else f'_{pack["id"]}'
            tag += f'_wear{round(lab["wear"] * 100)}' if lab['wear'] else ''
            sc.render.filepath = os.path.join(a.out, f'{v}{tag}.jpg')
            bpy.ops.render.render(write_still=True)
            log('saved', f'{v}{tag}')


main()
