"""Экспорт GLB. Карты накладывает сайт, поэтому материалы в файл не пишем: одна сетка = один вызов отрисовки."""
import os

import bpy

from lib.core import log


def _export(objs, path):
    for o in bpy.data.objects:
        o.select_set(False)
        o.hide_set(False)
        o.hide_render = False
    for o in objs:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_extras=True, export_materials='NONE', export_yup=True,
                              export_normals=True, export_tangents=False, export_texcoords=True, export_animations=False, export_apply=False,
                              export_cameras=False, export_lights=False)
    log('exported', os.path.basename(path), os.path.getsize(path) // 1024, 'KB')


def run(root):
    out = os.path.join(root, 'blender', 'out')
    for me in bpy.data.meshes:
        for p in me.polygons:
            p.material_index = 0
        me.materials.clear()
        for a in ('zone', 'relief', 'along', 'material_index'):
            if a in me.attributes:
                me.attributes.remove(me.attributes[a])
    _export(list(bpy.data.collections['RIFLE'].objects), os.path.join(out, 'rifle.raw.glb'))
    _export(list(bpy.data.collections['ATT'].objects), os.path.join(out, 'attachments.raw.glb'))
