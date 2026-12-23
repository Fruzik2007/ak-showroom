"""Точка входа. blender --background --factory-startup --python-exit-code 1 --python blender/build_all.py -- [этапы]

Этапы: model (геометрия, UV, .blend), bake (карты), export (GLB), preview (рендеры), cube (проверка окружения).
Флаги: --res 2048, --only имя1,имя2 (для preview), --fast.
"""
import argparse
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
ROOT = os.path.dirname(HERE)

import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402

from lib import core  # noqa: E402

BLEND = os.path.join(HERE, 'out', 'rifle.blend')

SOCKETS = {
    'socket_sight': (-58, 0, 43.2), 'socket_muzzle': (420, 0, 0), 'socket_underbarrel': (164, 0, -31.2), 'socket_laser': (228, -22.4, -4),
    'fx_muzzle': (453, 0, 0), 'fx_eject': (-10, -18, 13), 'cam_fpv': (-330, 40, 92), 'cam_ads': (-250, 0, 51.6),
}


def build_model():
    from attachments import lights, muzzles, sights
    from lib import uvpack
    from parts import barrel, bolt, magazine, receiver, stocks
    core.reset_scene()
    sc = bpy.context.scene
    rifle = bpy.data.collections.new('RIFLE')
    att = bpy.data.collections.new('ATT')
    sc.collection.children.link(rifle)
    sc.collection.children.link(att)
    builders = [receiver.build_receiver, receiver.build_dust_cover, receiver.build_rail, receiver.build_rear_sight, receiver.build_trigger,
                receiver.build_selector, receiver.build_grip, barrel.build_barrel, barrel.build_gas_tube, barrel.build_gas_block,
                barrel.build_front_sight, barrel.build_handguard, barrel.build_muzzle, bolt.build_carrier, bolt.build_bolt, bolt.build_spring,
                bolt.build_guide, magazine.build_magazine, magazine.build_tape, magazine.build_mag_spring, stocks.build_wood,
                stocks.build_shovel, stocks.build_tactical]
    total = 0
    for b in builders:
        ob = b().finish(rifle)
        t = core.tri_count(ob)
        total += t
        core.log(f'{ob.name:16s} {t:6d} tris')
    rd = magazine.rounds(rifle)
    t = core.tri_count(rd[0])
    total += t * len(rd)
    core.log(f'rounds x{len(rd)}        {t * len(rd):6d} tris')
    core.log(f'RIFLE TOTAL {total}')
    for n, pos in SOCKETS.items():
        core.empty(n, pos, rifle)
    for b in (sights.build_holo, sights.build_wire, sights.build_scope, muzzles.build_brake, muzzles.build_supp, muzzles.build_home,
              lights.build_flashlight, lights.build_laser):
        p, extra, pts = b()
        ob = p.finish(att)
        kids = [e.finish(att) for e in extra]
        for k in kids:
            k.parent = ob
        for n, pos in pts.items():
            e = core.empty(f'{ob.name}__{n}', pos, att)
            e.parent = ob
        core.log(f'{ob.name:18s} {core.tri_count(ob) + sum(core.tri_count(k) for k in kids):6d} tris')
    sh = magazine.build_shell().finish(att)
    core.log(f'shell {core.tri_count(sh)} tris')
    uvpack.pack([o for o in rifle.objects if o.type == 'MESH' and (not o.name.startswith('round_') or o.name == 'round_00')], 'rifle')
    uvpack.pack([o for o in att.objects if o.type == 'MESH' and o.name.startswith('att_')], 'att')
    os.makedirs(os.path.dirname(BLEND), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=BLEND, compress=False)


def cube():
    core.reset_scene()
    core.log('device', core.setup_cycles(32), 'eevee', core.eevee_name())
    me = bpy.data.meshes.new('c')
    import bmesh
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bm.to_mesh(me)
    sc = bpy.context.scene
    sc.collection.objects.link(bpy.data.objects.new('c', me))
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.location = (3, -3, 2)
    cam.rotation_euler = (Vector((3, -3, 2))).to_track_quat('Z', 'Y').to_euler()
    sc.collection.objects.link(cam)
    l = bpy.data.objects.new('l', bpy.data.lights.new('l', 'SUN'))
    l.rotation_euler = (0.6, 0.3, 0)
    l.data.energy = 3
    sc.collection.objects.link(l)
    sc.camera = cam
    sc.render.resolution_x = sc.render.resolution_y = 256
    sc.render.filepath = os.path.join(HERE, 'out', 'cube.png')
    bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument('stages', nargs='*', default=['model', 'bake', 'export'])
    ap.add_argument('--res', type=int, default=2048)
    ap.add_argument('--only', default='')
    ap.add_argument('--samples', type=int, default=72)
    ap.add_argument('--out', default=os.path.join(ROOT, 'previews'))
    a = ap.parse_args(argv)
    for st in a.stages:
        if st == 'cube':
            cube()
        elif st == 'model':
            build_model()
        else:
            bpy.ops.wm.open_mainfile(filepath=BLEND)
            if st == 'bake':
                from lib import bake
                bake.run(ROOT, a.res)
            elif st == 'export':
                import export
                export.run(ROOT)
            elif st == 'preview':
                import render_preview
                render_preview.run(a.out, [s for s in a.only.split(',') if s], a.samples)
            else:
                raise SystemExit(f'неизвестный этап {st}')
