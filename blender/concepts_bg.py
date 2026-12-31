"""Условное стрельбище для рендеров от первого лица: земля, туман, обломки стен."""
import bpy

from concept import looks, shared
from lib import core


def backdrop():
    """Стрельбище для вида через прицел: земля, туман, обломки стен."""
    coll = bpy.data.collections.new('BG')
    bpy.context.scene.collection.children.link(coll)
    p = core.Part('bg')
    k = 1000.0
    p.box(-20 * k, 160 * k, -90 * k, 90 * k, -1.75 * k, -1.55 * k, looks.GROUND, bevel=0)
    for x, y, w, h, d in ((34, -7.5, 5, 3.4, 1), (40, 9, 8, 5.2, 1), (62, -19, 9, 8, 3), (70, 3, 5, 2.2, 1), (85, 22, 14, 11, 3), (96, -9, 12, 6.5, 3)):
        o = shared.jag([(y * k - w * k / 2, -1.6 * k), (y * k + w * k / 2, -1.6 * k), (y * k + w * k / 2.1, (h - 1.6) * k * 0.8), (y * k - w * k / 5, (h - 1.6) * k), (y * k - w * k / 2, (h - 2.4) * k)], 260, 1100, int(x))
        p.prism(o, x * k, (x + d) * k, looks.RUIN, plane='YZ', bevel=0)
    p.finish(coll)
    return coll
