"""Материалы для контрольных рендеров и запекания. Рельеф (Bump + Bevel) уходит в карту нормалей."""
import bpy

from .core import (BARREL, BRASS, EMIT, FAST, GLASS, MAG, PAINT, POLY, R_CAST, R_CHECKER, R_CLOTH, R_KNURL, R_TAPE,
                   R_THREAD, RUBBER, STEEL, WELD, WOOD)

LOOK = {  # цвет, металличность, шероховатость: только для превью
    PAINT: ((0.035, 0.040, 0.048), 0.9, 0.38), STEEL: ((0.42, 0.42, 0.43), 1.0, 0.30), WOOD: ((0.20, 0.075, 0.025), 0.0, 0.42),
    POLY: ((0.022, 0.022, 0.024), 0.0, 0.55), RUBBER: ((0.012, 0.012, 0.013), 0.0, 0.80), BRASS: ((0.72, 0.43, 0.13), 1.0, 0.26),
    BARREL: ((0.05, 0.052, 0.058), 1.0, 0.33), MAG: ((0.050, 0.052, 0.050), 0.9, 0.45), WELD: ((0.15, 0.15, 0.155), 1.0, 0.40),
    FAST: ((0.30, 0.30, 0.31), 1.0, 0.34), GLASS: ((0.01, 0.02, 0.03), 0.0, 0.05), EMIT: ((0.8, 0.1, 0.05), 0.0, 0.4),
}


# сучки на досках: x, z, радиус в мм. Те же числа стоят в src/skins/glsl.ts (woodBase), цвет и рельеф должны совпадать
KNOTS = ((-394, -44, 7.5), (-312, -36, 5.5), (-427, -104, 5.0), (188, -14, 5.0), (-150, -92, 4.5))


class G:
    """Маленькая обёртка над node_tree."""

    def __init__(self, mat):
        self.t = mat.node_tree
        self.t.nodes.clear()

    def n(self, kind, **kw):
        nd = self.t.nodes.new(kind)
        for k, v in kw.items():
            setattr(nd, k, v)
        return nd

    def link(self, a, b):
        self.t.links.new(a, b)

    def math(self, op, a, b=0.0, c=None):
        nd = self.n('ShaderNodeMath', operation=op)
        for i, v in enumerate((a, b) if c is None else (a, b, c)):
            if hasattr(v, 'links'):
                self.link(v, nd.inputs[i])
            else:
                nd.inputs[i].default_value = v
        return nd.outputs[0]

    def noise(self, vec, scale, detail=3.0, rough=0.5, stretch=None, off=0.0):
        if stretch or off:
            mp = self.n('ShaderNodeMapping')
            mp.inputs['Scale'].default_value = stretch or (1, 1, 1)
            mp.inputs['Location'].default_value = (off, off * 1.7, off * 0.6)
            self.link(vec, mp.inputs['Vector'])
            vec = mp.outputs[0]
        nd = self.n('ShaderNodeTexNoise')
        nd.inputs['Scale'].default_value = scale
        nd.inputs['Detail'].default_value = detail
        nd.inputs['Roughness'].default_value = rough
        self.link(vec, nd.inputs['Vector'])
        return next(o for o in nd.outputs if o.name in ('Fac', 'Factor'))


def _height(g, zone, relief):
    """Высота 0..1 и амплитуда в метрах."""
    pos = g.n('ShaderNodeNewGeometry').outputs['Position']
    sep = g.n('ShaderNodeSeparateXYZ')
    g.link(pos, sep.inputs[0])
    x, y, z = sep.outputs
    if relief == R_CHECKER:
        k = 2850.0
        a = g.math('SINE', g.math('MULTIPLY', g.math('ADD', x, g.math('MULTIPLY', z, 0.55)), k))
        b = g.math('SINE', g.math('MULTIPLY', g.math('SUBTRACT', x, g.math('MULTIPLY', z, 0.55)), k))
        h = g.math('MULTIPLY', g.math('ADD', g.math('ABSOLUTE', a), g.math('ABSOLUTE', b)), 0.5)
        return g.math('SUBTRACT', 1.0, g.math('POWER', g.math('SUBTRACT', 1.0, h), 1.5)), 0.00042
    if relief == R_KNURL:
        an = g.math('MULTIPLY', g.math('ARCTAN2', z, y), 26.0)
        xx = g.math('MULTIPLY', x, 2100.0)
        a = g.math('ABSOLUTE', g.math('SINE', g.math('ADD', an, xx)))
        b = g.math('ABSOLUTE', g.math('SINE', g.math('SUBTRACT', an, xx)))
        return g.math('MULTIPLY', g.math('ADD', a, b), 0.5), 0.0005
    if relief == R_THREAD:
        return g.math('ADD', g.math('MULTIPLY', g.math('SINE', g.math('MULTIPLY', x, 3600.0)), 0.5), 0.5), 0.00035
    if relief == R_TAPE:
        w = g.noise(pos, 260.0, 4.0, 0.6, (0.5, 1, 2.2))
        f = g.noise(pos, 70.0, 2.0)
        return g.math('ADD', g.math('MULTIPLY', w, 0.6), g.math('MULTIPLY', f, 0.4)), 0.00042
    if relief == R_CLOTH:
        a = g.math('SINE', g.math('MULTIPLY', x, 3000.0))
        b = g.math('SINE', g.math('MULTIPLY', g.math('ADD', y, z), 3000.0))
        return g.math('ADD', g.math('MULTIPLY', g.math('MULTIPLY', a, b), 0.25), g.noise(pos, 180.0)), 0.0005
    if relief == R_CAST:
        return g.noise(pos, 520.0, 3.0, 0.6), 0.00022
    if zone == WOOD:  # грубая доска: тёсаные грани, следы рубанка, волокно, сучки
        # у рукоятки волокно идёт вдоль неё (та же область и ось, что у along() в glsl.ts)
        hand = g.math('MULTIPLY', g.math('MULTIPLY', g.math('GREATER_THAN', x, -0.190), g.math('LESS_THAN', x, -0.100)), g.math('LESS_THAN', z, -0.048))
        ax = g.math('ADD', g.math('MULTIPLY', x, -0.375), g.math('MULTIPLY', z, -0.927))
        az = g.math('ADD', g.math('MULTIPLY', x, 0.927), g.math('MULTIPLY', z, -0.375))
        wx, wz = x, z
        x = g.math('ADD', g.math('MULTIPLY', x, g.math('SUBTRACT', 1.0, hand)), g.math('MULTIPLY', ax, hand))
        z = g.math('ADD', g.math('MULTIPLY', z, g.math('SUBTRACT', 1.0, hand)), g.math('MULTIPLY', az, hand))
        cp = g.n('ShaderNodeCombineXYZ')
        for i, v in enumerate((x, y, z)):
            g.link(v, cp.inputs[i])
        pos = cp.outputs[0]
        big = g.noise(pos, 13.0, 4.0, 0.6, None, 9.0)
        fib = g.noise(pos, 1.0, 5.0, 0.62, (12, 300, 300))
        pore = g.noise(pos, 1.0, 2.0, 0.5, (22, 820, 820), 5.0)
        hew = g.n('ShaderNodeTexVoronoi', feature='SMOOTH_F1')
        cx = g.n('ShaderNodeCombineXYZ')
        for i, (v, k) in enumerate(((x, 17.0), (y, 30.0), (z, 34.0))):
            g.link(g.math('MULTIPLY', v, k), cx.inputs[i])
        g.link(cx.outputs[0], hew.inputs['Vector'])
        hew.inputs['Scale'].default_value = 1.0
        chat = g.math('SINE', g.math('ADD', g.math('MULTIPLY', x, 760.0), g.math('MULTIPLY', big, 18.0)))
        h = g.math('ADD', hew.outputs['Distance'], g.math('MULTIPLY', fib, 0.34))
        h = g.math('SUBTRACT', h, g.math('MULTIPLY', g.math('MAXIMUM', g.math('SUBTRACT', pore, 0.58), 0.0), 1.1))
        h = g.math('ADD', h, g.math('MULTIPLY', chat, 0.028))
        for kx, kz, kr in KNOTS:            # годичные кольца вокруг сучка: доска пилена насквозь, сучок идёт поперёк
            dx, dz = g.math('MULTIPLY', g.math('SUBTRACT', wx, kx * 0.001), 0.62), g.math('SUBTRACT', wz, kz * 0.001)
            d = g.math('DIVIDE', g.math('SQRT', g.math('ADD', g.math('MULTIPLY', dx, dx), g.math('MULTIPLY', dz, dz))), kr * 0.001)
            f = g.math('MAXIMUM', g.math('SUBTRACT', 1.0, g.math('MULTIPLY', d, 0.55)), 0.0)
            h = g.math('ADD', h, g.math('MULTIPLY', g.math('MULTIPLY', f, 0.42), g.math('ADD', 0.55, g.math('MULTIPLY', g.math('SINE', g.math('MULTIPLY', d, 9.0)), 0.45))))
        return h, 0.00115
    if zone in (PAINT, MAG):  # самодельная жесть: пологие вмятины от молотка
        a = g.noise(pos, 42.0, 1.5, 0.4, None, 5.0)
        b = g.noise(pos, 150.0, 2.0, 0.5)
        return g.math('ADD', g.math('MULTIPLY', a, 0.8), g.math('MULTIPLY', b, 0.2)), 0.00075
    if zone == WELD:  # чешуя вдоль валика, шаг около 2,6 мм, с дрожью руки
        at = g.n('ShaderNodeAttribute', attribute_name='along')
        s = g.math('ADD', g.math('DIVIDE', next(o for o in at.outputs if o.name in ('Fac', 'Factor')), 2.6), g.math('MULTIPLY', g.noise(pos, 210.0, 2.0, 0.5), 1.1))
        t = g.math('SUBTRACT', g.math('MULTIPLY', g.math('FRACT', s), 2.0), 1.0)
        sc = g.math('SUBTRACT', 1.0, g.math('MULTIPLY', t, t))
        return g.math('ADD', g.math('MULTIPLY', sc, 0.8), g.math('MULTIPLY', g.noise(pos, 520.0, 3.0, 0.6), 0.3)), 0.00095
    if zone == RUBBER:
        return g.noise(pos, 300.0, 3.0, 0.6), 0.00016
    if zone in (BARREL, STEEL, FAST):
        return g.noise(pos, 160.0, 2.0, 0.5), 0.00006
    return None, 0.0


def normal_chain(g, zone, relief):
    bev = g.n('ShaderNodeBevel', samples=8)
    bev.inputs['Radius'].default_value = 0.0009 if zone != WELD else 0.0004
    h, amp = _height(g, zone, relief)
    if h is None:
        return bev.outputs[0]
    bmp = g.n('ShaderNodeBump')
    bmp.inputs['Strength'].default_value = 1.0
    bmp.inputs['Distance'].default_value = amp
    g.link(h, bmp.inputs['Height'])
    g.link(bev.outputs[0], bmp.inputs['Normal'])
    return bmp.outputs[0]


def get(zone, relief=0):
    name = f'Z{zone:02d}_R{relief}'
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m = bpy.data.materials.new(name)
    if m.node_tree is None:
        m.use_nodes = True
    g = G(m)
    out = g.n('ShaderNodeOutputMaterial', name='OUT')
    b = g.n('ShaderNodeBsdfPrincipled', name='BSDF')
    col, met, rough = LOOK[zone]
    b.inputs['Base Color'].default_value = (*col, 1)
    b.inputs['Metallic'].default_value = met
    b.inputs['Roughness'].default_value = rough
    if zone == WOOD:
        b.inputs['Coat Weight'].default_value = 0.6
        b.inputs['Coat Roughness'].default_value = 0.18
        pos = g.n('ShaderNodeNewGeometry').outputs['Position']
        f = g.noise(pos, 1.0, 6.0, 0.6, (14, 190, 190))
        mix = g.n('ShaderNodeMix', data_type='RGBA')
        mix.inputs[6].default_value = (0.075, 0.022, 0.008, 1)
        mix.inputs[7].default_value = (0.34, 0.135, 0.045, 1)
        g.link(f, mix.inputs[0])
        g.link(mix.outputs[2], b.inputs['Base Color'])
    g.link(normal_chain(g, zone, relief), b.inputs['Normal'])
    g.link(b.outputs[0], out.inputs[0])
    m['zone'] = zone
    m['relief'] = relief
    return m
