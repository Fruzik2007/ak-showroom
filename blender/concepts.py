"""Черновые концепты винтовки: три силуэта с самодельным голографом, по три ракурса.

node scripts/blender.mjs blender/concepts.py [--only A,B,C,D] [--views side,front34,ads] [--samples 128] [--scale 1.0]

Рабочую модель, .blend и public/ не трогает. Точки крепления берёт из build_all.SOCKETS.
"""
import argparse
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
ROOT = os.path.dirname(HERE)

import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402

from build_all import SOCKETS  # noqa: E402
from concept import looks, shared, solid, variants  # noqa: E402
from concepts_bg import backdrop  # noqa: E402
from lib import core  # noqa: E402
from parts import magazine  # noqa: E402
from render_preview import area  # noqa: E402

C = Vector((0.004, 0, -0.038))
# направление на камеру, цель, ширина кадра (м), соотношение сторон
VIEWS = {'side': ((0, -1, 0.05), C, 1.02, 2.1), 'front34': ((0.80, -0.72, 0.30), Vector((0.02, 0, -0.035)), 0.84, 1.7), 'detail': ((0.42, -1, 0.36), Vector((-0.035, 0, 0.004)), 0.40, 1.7), 'ads': None, 'fpv': None}


def world(sc):
    w = bpy.data.worlds.new('w')
    sc.world = w
    if w.node_tree is None:
        w.use_nodes = True
    t = w.node_tree
    t.nodes.clear()
    out, bg = t.nodes.new('ShaderNodeOutputWorld'), t.nodes.new('ShaderNodeBackground')
    t.links.new(bg.outputs[0], out.inputs[0])
    return bg


def studio(sc, bg):
    """Студия: фон светлее деталей, чтобы читался силуэт."""
    t = bg.id_data
    lp, mx = t.nodes.new('ShaderNodeLightPath'), t.nodes.new('ShaderNodeMix')
    mx.data_type = 'RGBA'
    mx.inputs[6].default_value = (0.060, 0.064, 0.070, 1)
    mx.inputs[7].default_value = (0.040, 0.041, 0.042, 1)
    t.links.new(lp.outputs['Is Camera Ray'], mx.inputs[0])
    t.links.new(mx.outputs[2], bg.inputs[0])


def fog(sc, bg):
    t = bg.id_data
    for l in list(t.links):
        if l.to_node == bg:
            t.links.remove(l)
    bg.inputs[0].default_value = (0.52, 0.55, 0.56, 1)
    bg.inputs[1].default_value = 0.75


FIRST = ('ads', 'fpv')


def outdoors(sc, bg):
    backdrop()
    fog(sc, bg)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy, sun.data.angle, sun.data.color = 1.6, 0.05, (1, 0.93, 0.82)
    sun.rotation_euler = (math.radians(38), math.radians(-28), 0)
    sc.collection.objects.link(sun)


def lights():
    area('key', (0.25, -1.15, 1.25), C, (1.6, 0.6), 40, (1, 0.96, 0.90))
    area('top', (0, 0.25, 1.5), C, (1.8, 0.35), 17)
    area('rimL', (-1.3, 1.0, 0.5), C, (0.3, 1.2), 30, (1, 0.82, 0.64))
    area('rimR', (1.4, 0.9, 0.5), C, (0.3, 1.2), 30, (0.70, 0.86, 1))
    area('left', (0.0, 1.5, 0.9), C, (1.4, 0.4), 16)
    area('low', (0.5, -1.3, -0.5), C, (1.6, 0.4), 13)
    area('front', (1.35, -0.85, 0.35), C, (0.7, 0.7), 16, (1, 0.95, 0.88))
    area('flank', (-1.5, -1.15, 0.55), C, (0.8, 0.8), 20, (1, 0.93, 0.84))
    for o in bpy.context.scene.objects:
        if o.type == 'LIGHT':
            o.visible_camera = False


def build(key):
    core.reset_scene()
    sc = bpy.context.scene
    coll = bpy.data.collections.new('RIFLE')
    sc.collection.children.link(coll)
    total = 0
    for p in (solid.build() if key == 'D' else variants.BUILD[key]()):
        total += core.tri_count(p.finish(coll))
    if key == 'C':
        magazine.rounds(coll)
    for n, pos in SOCKETS.items():
        core.empty(n, pos, coll)
    sight = [q.finish(coll) for q in (solid.build_sight() if key == 'D' else shared.build_sight())]
    for o in sight:
        o.location = Vector(SOCKETS['socket_sight']) * core.MM
    core.log(f'вариант {key}: {total} треугольников без прицела, прицел {sum(core.tri_count(o) for o in sight)}')
    names = {o.name for o in coll.objects}
    need = {'receiver', 'dust_cover', 'rail', 'rear_sight', 'trigger', 'selector', 'grip', 'barrel', 'gas_tube', 'gas_block', 'front_sight', 'handguard', 'muzzle_default',
            'bolt_carrier', 'bolt', 'recoil_spring', 'spring_guide', 'magazine', 'mag_tape', 'stock_wood'} | set(SOCKETS)
    core.log('нет узлов:', sorted(need - names) or 'все на месте')


def shoot(key, views, samples, scale, out):
    sc = bpy.context.scene
    core.log('render on', core.setup_cycles(samples))
    sc.cycles.max_bounces = 6
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    for a in dir(sc.render):                    # репозиторий публичный: без путей и имён в метаданных
        if a.startswith('use_stamp'):
            setattr(sc.render, a, False)
    bg = world(sc)
    lights()
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.clip_start = 0.005
    cam.data.clip_end = 400
    sc.render.image_settings.file_format = 'JPEG'
    sc.render.image_settings.quality = 92
    for v in views:
        bpy.data.objects['reticle'].hide_render = v != 'ads'        # коллимированную марку сбоку не видно
        if v in FIRST:
            if 'BG' not in bpy.data.collections:
                outdoors(sc, bg)
            eye = (Vector(SOCKETS['socket_sight']) + Vector(shared.EYE)) if v == 'ads' else Vector(SOCKETS['cam_fpv'])
            cam.location = eye * core.MM
            cam.rotation_euler = Vector((-1, 0, 0) if v == 'ads' else (-1, 0.035, 0.115)).to_track_quat('Z', 'Y').to_euler()
            cam.data.sensor_fit = 'VERTICAL'
            cam.data.angle_y = math.radians(46)     # как fovAds в src/config/fire.ts
            cam.data.dof.use_dof = v == 'ads'
            cam.data.dof.focus_distance = 0.155
            cam.data.dof.aperture_fstop = 16
            asp = 16 / 9
        else:
            d, tgt, width, asp = VIEWS[v]
            if v == 'side':
                studio(sc, bg)
            elif not bg.inputs[0].links:
                studio(sc, bg)
            dv = Vector(d).normalized()
            cam.data.lens, cam.data.sensor_width = 85, 36
            cam.location = tgt + dv * (width / (36 / 85))
            cam.rotation_euler = dv.to_track_quat('Z', 'Y').to_euler()
        w = 1800 * scale
        sc.render.resolution_x, sc.render.resolution_y = int(w), int(w / asp)
        sc.render.filepath = os.path.join(out, f'{key}_{v}.jpg')
        bpy.ops.render.render(write_still=True)
        core.log('saved', f'{key}_{v}')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--only', default='D')
    ap.add_argument('--views', default='side,front34,detail,ads,fpv')
    ap.add_argument('--samples', type=int, default=128)
    ap.add_argument('--scale', type=float, default=1.0)
    ap.add_argument('--out', default=os.path.join(ROOT, 'renders', 'concepts'))
    a = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
    looks.install()
    os.makedirs(a.out, exist_ok=True)
    for key in a.only.split(','):
        build(key)
        shoot(key, sorted(a.views.split(','), key=lambda v: v in FIRST), a.samples, a.scale, a.out)


main()
