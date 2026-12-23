"""Контрольные рендеры: 6 обязательных ракурсов плюс приклады и обвесы."""
import math
import os

import bpy
from mathutils import Vector

from lib import core

C = Vector((0.0, 0, -0.045))
# имя: (направление на камеру, цель, ширина кадра в метрах, приклад, обвесы, соотношение)
W = 'stock_wood'
VIEWS = {
    'right': ((0, -1, 0.05), C, 0.98, W, '', 2.1),
    'left': ((0, 1, 0.05), C, 0.98, W, '', 2.1),
    'front34': ((0.80, -0.72, 0.30), C, 0.80, W, '', 1.7),
    'rear34': ((-0.78, -0.66, 0.34), C, 0.86, W, '', 1.7),
    'top': ((0.0, -0.25, 1), C, 0.98, W, '', 2.1),
    'bolt': ((0.12, -1, 0.34), Vector((-0.03, 0, -0.008)), 0.24, W, '', 1.6),
    'mag': ((0.25, -1, 0.05), Vector((-0.02, 0, -0.10)), 0.27, W, '', 1.4),
    'muzzle': ((0.75, -0.8, 0.28), Vector((0.36, 0, 0.012)), 0.22, W, '', 1.6),
    'leftrear': ((-0.5, 0.85, 0.3), Vector((-0.13, 0, -0.03)), 0.34, W, '', 1.6),
    'shovel': ((-0.25, -1, 0.12), Vector((-0.24, 0, -0.05)), 0.52, 'stock_shovel', '', 1.7),
    'tactical': ((-0.25, -1, 0.12), Vector((-0.24, 0, -0.05)), 0.52, 'stock_tactical', '', 1.7),
    'att_a': ((0.45, -1, 0.22), Vector((0.12, 0, 0.0)), 0.74, 'stock_tactical', 'att_sight_8x,att_muzzle_supp,att_flashlight,att_laser', 1.8),
    'att_b': ((0.5, -1, 0.25), Vector((0.12, 0, 0.0)), 0.74, 'stock_shovel', 'att_sight_wire,att_muzzle_home,att_laser', 1.8),
    'att_c': ((0.5, -1, 0.25), Vector((0.12, 0, 0.0)), 0.74, W, 'att_sight_holo,att_muzzle_brake,att_flashlight', 1.8),
    'internals': ((0.1, -1, 0.3), Vector((-0.03, 0, -0.02)), 0.5, W, '!dust_cover,!rail,!selector', 1.8),
}
SOCK = {'sight': 'socket_sight', 'muzzle': 'socket_muzzle', 'flashlight': 'socket_underbarrel', 'laser': 'socket_laser'}


def area(name, loc, target, size, energy, color=(1, 1, 1)):
    l = bpy.data.lights.new(name, 'AREA')
    l.shape = 'RECTANGLE'
    l.size, l.size_y = size
    l.energy = energy
    l.color = color
    o = bpy.data.objects.new(name, l)
    o.location = loc
    o.rotation_euler = (Vector(loc) - Vector(target)).to_track_quat('Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(o)


def run(out, only, samples):
    sc = bpy.context.scene
    core.log('render on', core.setup_cycles(samples))
    w = bpy.data.worlds.new('w')
    sc.world = w
    if w.node_tree is None:
        w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs[0].default_value = (0.045, 0.048, 0.055, 1)
    area('key', (0.2, -1.1, 1.3), C, (1.6, 0.5), 30)
    area('top', (0, 0.1, 1.5), C, (1.8, 0.35), 22)
    area('rimL', (-1.3, 1.0, 0.5), C, (0.3, 1.2), 22, (1, 0.86, 0.72))
    area('rimR', (1.4, 0.9, 0.5), C, (0.3, 1.2), 24, (0.72, 0.86, 1))
    area('left', (0.0, 1.5, 0.9), C, (1.4, 0.4), 16)
    area('low', (0.5, -1.2, -0.6), C, (1.2, 0.2), 5)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.lens = 85
    cam.data.sensor_width = 36
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    os.makedirs(out, exist_ok=True)
    for name, (d, tgt, width, stock, atts, asp) in VIEWS.items():
        if only and name not in only:
            continue
        hidden = {a[1:] for a in atts.split(',') if a.startswith('!')}
        on = {a for a in atts.split(',') if a and not a.startswith('!')}
        for o in bpy.data.objects:
            if o.name.startswith('stock_'):
                o.hide_render = o.name != stock
            elif o.name in hidden:
                o.hide_render = True
            elif o.type == 'MESH':
                root = o.parent or o
                if root.name.startswith('att_') or o.name == 'shell':
                    o.hide_render = root.name not in on
                    if root.name in on and root is o:
                        o.location = bpy.data.objects[next(s for k, s in SOCK.items() if k in root.name)].location
                elif o.name == 'muzzle_default':
                    o.hide_render = any('muzzle' in a for a in on)
                else:
                    o.hide_render = False
        dv = Vector(d).normalized()
        dist = width / (36 / 85)
        cam.location = tgt + dv * dist
        cam.rotation_euler = dv.to_track_quat('Z', 'Y').to_euler()
        sc.render.resolution_x = 1500
        sc.render.resolution_y = int(1500 / asp)
        sc.render.image_settings.file_format = 'JPEG'
        sc.render.image_settings.quality = 90
        sc.render.filepath = os.path.join(out, f'blender_{name}.jpg')
        bpy.ops.render.render(write_still=True)
        core.log('saved', name)
