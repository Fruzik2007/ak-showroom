"""Материалы черновых концептов: ржавый металл, доска, фанера, изолента, ткань, медь, линза.

Только для рендеров концептов. В карты сайта и в rifle.blend не попадают: concepts.py подменяет lib.materials.get
функцией get() отсюда, поэтому обычная сборка (build_all.py) их не видит.
"""
import bpy

from lib import core, materials
from lib.core import (BARREL, BRASS, FAST, MAG, PAINT, POLY, R_CLOTH, R_TAPE, RUBBER, STEEL, WELD, WOOD)

(SHEET, PLATE, BARE, RUST, COPPER, PINE, PLY, TBLUE, TBLACK, CLOTH, LENS, RET, CABLE, GROUND, RUIN, PRIMER,
 DARK, DARK2, OLDWOOD, TAPE, TAPEN, OLDCOP, RAG) = range(20, 43)

# металл: краска, металличность, шероховатость, износ кромок, ржавчина, царапины, глубина вмятин (м)
METAL = {
    SHEET: ((0.050, 0.056, 0.060), 0.55, 0.50, 0.75, 0.22, 0.45, 0.0011),
    PLATE: ((0.085, 0.088, 0.062), 0.25, 0.58, 0.85, 0.34, 0.50, 0.0006),
    PRIMER: ((0.150, 0.045, 0.026), 0.10, 0.66, 0.80, 0.30, 0.40, 0.0009),
    BARE: ((0.300, 0.290, 0.270), 1.00, 0.44, 0.40, 0.36, 0.60, 0.0004),
    RUST: ((0.120, 0.095, 0.078), 0.80, 0.56, 0.75, 0.54, 0.45, 0.0007),
    MAG: ((0.045, 0.046, 0.044), 0.60, 0.48, 1.55, 0.24, 0.90, 0.0008),
    FAST: ((0.130, 0.120, 0.110), 1.00, 0.50, 0.40, 0.34, 0.20, 0.0001),
    WELD: ((0.110, 0.100, 0.090), 1.00, 0.52, 0.70, 0.30, 0.00, 0.0003),
    BARREL: ((0.070, 0.070, 0.075), 0.95, 0.40, 0.50, 0.14, 0.40, 0.0001),
    COPPER: ((0.300, 0.115, 0.055), 1.00, 0.36, 0.25, 0.00, 0.40, 0.0004),
}
# вариант D: одна тёмная сталь на всё оружие, ржавчина сидит в щелях, а не пятнами
METAL.update({
    DARK: ((0.074, 0.069, 0.063), 0.85, 0.50, 0.95, 0.20, 0.66, 0.00045),
    DARK2: ((0.115, 0.105, 0.094), 0.95, 0.47, 0.90, 0.24, 0.80, 0.00030),
    OLDCOP: ((0.110, 0.060, 0.040), 1.00, 0.42, 0.45, 0.12, 0.45, 0.00035),
})
CAVITY = {DARK: 0.30, DARK2: 0.32, OLDCOP: 0.25}
ALIAS = {PAINT: SHEET, STEEL: BARE, WOOD: PINE, RUBBER: TBLACK, POLY: TBLACK}


class N(materials.G):
    def mixc(self, f, a, b, blend='MIX'):
        nd = self.n('ShaderNodeMix', data_type='RGBA', blend_type=blend)
        for i, v in ((0, f), (6, a), (7, b)):
            if hasattr(v, 'links'):
                self.link(v, nd.inputs[i])
            else:
                nd.inputs[i].default_value = (*v, 1) if i else v
        return nd.outputs[2]

    def mixf(self, f, a, b):
        return self.math('ADD', self.math('MULTIPLY', a, self.math('SUBTRACT', 1.0, f)), self.math('MULTIPLY', b, f))

    def step(self, v, lo, hi):
        nd = self.n('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP')
        self.link(v, nd.inputs[0])
        nd.inputs[1].default_value, nd.inputs[2].default_value = lo, hi
        return nd.outputs[0]

    def ramp(self, v, stops):
        nd = self.n('ShaderNodeValToRGB')
        el = nd.color_ramp.elements
        while len(el) < len(stops):
            el.new(0.5)
        for e, (t, c) in zip(el, stops):
            e.position = t
            e.color = (*c, 1)
        self.link(v, nd.inputs[0])
        return nd.outputs[0]

    def pos(self):
        return self.n('ShaderNodeNewGeometry').outputs['Position']

    def axes(self, v):
        s = self.n('ShaderNodeSeparateXYZ')
        self.link(v, s.inputs[0])
        return s.outputs

    def vec(self, x, y, z):
        c = self.n('ShaderNodeCombineXYZ')
        for i, v in enumerate((x, y, z)):
            if hasattr(v, 'links'):
                self.link(v, c.inputs[i])
            else:
                c.inputs[i].default_value = v
        return c.outputs[0]

    def voronoi(self, v, scale, feature='F1', out='Distance'):
        nd = self.n('ShaderNodeTexVoronoi', feature=feature)
        self.link(v, nd.inputs['Vector'])
        nd.inputs['Scale'].default_value = scale
        return nd.outputs[out]

    def edge(self, radius=0.0016):
        """0 на плоскости, растёт к кромкам."""
        b = self.n('ShaderNodeBevel', samples=6)
        b.inputs['Radius'].default_value = radius
        d = self.n('ShaderNodeVectorMath', operation='DOT_PRODUCT')
        self.link(b.outputs[0], d.inputs[0])
        self.link(self.n('ShaderNodeNewGeometry').outputs['Normal'], d.inputs[1])
        return self.math('SUBTRACT', 1.0, d.outputs['Value'])

    def ao(self, dist=0.010):
        nd = self.n('ShaderNodeAmbientOcclusion', samples=4)
        nd.inputs['Distance'].default_value = dist
        return nd.outputs['AO']

    def bump(self, h, amp, normal=None, bevel=0.0010):
        if normal is None:
            b = self.n('ShaderNodeBevel', samples=6)
            b.inputs['Radius'].default_value = bevel
            normal = b.outputs[0]
        nd = self.n('ShaderNodeBump')
        nd.inputs['Strength'].default_value = 1.0
        nd.inputs['Distance'].default_value = amp
        self.link(h, nd.inputs['Height'])
        self.link(normal, nd.inputs['Normal'])
        return nd.outputs[0]


def _metal(g, b, zone):
    base, met, rough, wear, rust, scr, dent = METAL[zone]
    pos = g.pos()
    x, y, z = g.axes(pos)
    big = g.noise(pos, 30.0, 4.0, 0.62)
    mid = g.noise(pos, 130.0, 6.0, 0.66, None, 2.0)
    fine = g.noise(pos, 800.0, 3.0, 0.6, None, 4.0)
    if zone == BARREL:      # цвета побежалости к дульному срезу
        t = g.math('ADD', g.math('MULTIPLY', g.math('SUBTRACT', x, 0.27), 5.2), g.math('MULTIPLY', g.math('SUBTRACT', big, 0.5), 0.5))
        paint = g.ramp(t, [(0.0, base), (0.30, (0.20, 0.13, 0.055)), (0.48, (0.17, 0.060, 0.075)), (0.66, (0.055, 0.060, 0.17)), (0.90, (0.09, 0.09, 0.095))])
    elif zone == OLDCOP:
        t = g.math('ADD', g.math('MULTIPLY', g.math('SUBTRACT', x, 0.09), 5.4), g.math('MULTIPLY', g.math('SUBTRACT', big, 0.5), 1.6))
        paint = g.ramp(t, [(0.0, (0.070, 0.045, 0.034)), (0.45, (0.170, 0.082, 0.048)), (0.80, (0.105, 0.055, 0.045)), (1.0, (0.045, 0.042, 0.045))])
    elif zone == COPPER:    # потемневшая медь с окалиной у газового блока
        t = g.math('ADD', g.math('MULTIPLY', g.math('SUBTRACT', x, 0.09), 5.4), g.math('MULTIPLY', g.math('SUBTRACT', big, 0.5), 1.3))
        paint = g.ramp(t, [(0.0, (0.15, 0.060, 0.034)), (0.35, (0.42, 0.165, 0.075)), (0.60, (0.27, 0.075, 0.055)), (0.80, (0.10, 0.060, 0.13)), (1.0, (0.045, 0.050, 0.070))])
    else:
        k = g.math('ADD', 0.45, big)
        paint = g.mixc(1.0, base, g.vec(k, k, k), 'MULTIPLY')
        if zone in CAVITY:      # патина: бурые разводы и масляные пятна, чтобы сталь не была ровной
            pat = g.noise(pos, 1.0, 5.0, 0.68, (17, 24, 34), 11.0)
            paint = g.mixc(g.math('MULTIPLY', g.step(pat, 0.47, 0.66), 0.62), paint, (0.085, 0.050, 0.030))
            oil = g.step(g.noise(pos, 1.0, 4.0, 0.6, (26, 30, 52), 17.0), 0.52, 0.64)
            paint = g.mixc(g.math('MULTIPLY', oil, 0.70), paint, (0.020, 0.018, 0.016))
    steel = g.mixc(g.step(mid, 0.35, 0.65), (0.25, 0.24, 0.225), (0.50, 0.485, 0.455))
    e = g.math('MULTIPLY', g.edge(), g.math('ADD', 0.15, g.math('MULTIPLY', mid, 1.8)))
    em = g.step(e, 0.10 / max(0.1, wear), 0.34 / max(0.1, wear))
    s1 = g.noise(pos, 1.0, 2.0, 0.5, (22, 22, 2600))
    s2 = g.noise(g.vec(g.math('ADD', x, g.math('MULTIPLY', z, 0.7)), y, g.math('SUBTRACT', z, g.math('MULTIPLY', x, 0.55))), 1.0, 2.0, 0.5, (14, 14, 1900), 6.0)
    sm = g.math('MULTIPLY', g.step(g.math('MAXIMUM', s1, s2), 0.735 - 0.07 * scr, 0.79 - 0.07 * scr), g.step(big, 0.40, 0.58))
    cl = 0.678 if zone in CAVITY else 0.70 - 0.06 * wear
    chips = g.step(mid, cl, cl + 0.02)
    wm = g.math('MAXIMUM', g.math('MAXIMUM', em, g.math('MULTIPLY', sm, 0.85)), chips)
    rn = g.math('ADD', g.math('MULTIPLY', big, 0.62), g.math('MULTIPLY', mid, 0.38))
    occ0 = g.ao()
    if zone in CAVITY:
        rn = g.math('ADD', rn, g.math('MULTIPLY', g.math('SUBTRACT', 1.0, occ0), CAVITY[zone]))
    lo = 0.655 - 0.30 * rust
    rm = g.math('MULTIPLY', g.step(rn, lo, lo + 0.075), g.math('SUBTRACT', 1.0, g.math('MULTIPLY', em, 0.65)))
    if rust <= 0:
        rm = g.math('MULTIPLY', rm, 0.0)
    rc = g.ramp(g.math('ADD', g.math('MULTIPLY', fine, 0.6), g.math('MULTIPLY', mid, 0.4)), [(0.32, (0.050, 0.018, 0.009)), (0.50, (0.190, 0.066, 0.022)), (0.68, (0.270, 0.118, 0.044))])
    col = g.mixc(rm, g.mixc(wm, paint, steel), rc)
    occ = g.math('ADD', 0.30, g.math('MULTIPLY', occ0, 0.70))
    col = g.mixc(1.0, col, g.vec(occ, g.math('MULTIPLY', occ, 0.985), g.math('MULTIPLY', occ, 0.96)), 'MULTIPLY')
    g.link(col, b.inputs['Base Color'])
    g.link(g.mixf(rm, g.mixf(wm, met, 1.0), 0.05), b.inputs['Metallic'])
    g.link(g.math('ADD', g.mixf(rm, g.mixf(wm, rough, 0.34), 0.88), g.math('MULTIPLY', g.math('SUBTRACT', mid, 0.5), 0.35)), b.inputs['Roughness'])
    soft = g.noise(pos, 38.0, 1.2, 0.4, None, 5.0)
    h = g.math('ADD', g.math('MULTIPLY', soft, 1.0), g.math('MULTIPLY', g.math('ADD', g.math('MULTIPLY', rm, g.math('ADD', 0.6, fine)), g.math('MULTIPLY', wm, -0.5)), 0.22))
    return g.bump(h, dent)


def _wood(g, b, ply):
    pos = g.pos()
    x, y, z = g.axes(pos)
    v2 = g.vec(g.math('MULTIPLY', x, 10.0), 0.0, g.math('MULTIPLY', z, 17.0))
    kd = g.voronoi(v2, 1.0)                                                # редкие сучки
    knot = g.math('SUBTRACT', 1.0, g.step(kd, 0.07, 0.13))
    bend = g.math('MULTIPLY', g.math('SUBTRACT', 1.0, g.step(kd, 0.05, 0.42)), 0.012)
    gv = g.vec(x, y, g.math('ADD', z, bend))
    fib = g.noise(gv, 1.0, 5.0, 0.62, (13, 330, 330))
    ring = g.noise(gv, 1.0, 2.0, 0.5, (3.4, 75, 75), 3.0)
    f = g.math('ADD', g.math('MULTIPLY', fib, 0.45), g.math('MULTIPLY', g.math('ADD', 0.5, g.math('MULTIPLY', g.math('SINE', g.math('MULTIPLY', ring, 34.0)), 0.5)), 0.55))
    if ply:
        col = g.ramp(f, [(0.10, (0.235, 0.140, 0.066)), (0.55, (0.40, 0.265, 0.140)), (0.95, (0.52, 0.375, 0.215))])
        nz = g.axes(g.n('ShaderNodeNewGeometry').outputs['Normal'])
        band = g.step(g.math('SINE', g.math('MULTIPLY', y, 2 * 3.14159 / 0.0036)), -0.25, 0.25)
        side = g.math('SUBTRACT', 1.0, g.step(g.math('ABSOLUTE', nz[1]), 0.55, 0.80))
        layer = g.mixc(band, (0.105, 0.052, 0.024), (0.46, 0.32, 0.18))
        col = g.mixc(side, col, layer)
    else:
        col = g.ramp(f, [(0.08, (0.165, 0.078, 0.028)), (0.50, (0.345, 0.190, 0.078)), (0.95, (0.500, 0.310, 0.145))])
        col = g.mixc(knot, col, (0.050, 0.020, 0.009))
    dirt = g.noise(pos, 16.0, 5.0, 0.62, None, 9.0)
    stain = g.math('MULTIPLY', g.step(dirt, 0.44, 0.66), 0.72)
    col = g.mixc(stain, col, g.mixc(1.0, col, (0.34, 0.28, 0.24), 'MULTIPLY'))
    e = g.step(g.math('MULTIPLY', g.edge(0.0030), g.math('ADD', 0.2, dirt)), 0.05, 0.30)
    col = g.mixc(g.math('MULTIPLY', e, 0.45), col, (0.10, 0.055, 0.028))
    occ = g.math('ADD', 0.25, g.math('MULTIPLY', g.ao(0.014), 0.75))
    col = g.mixc(1.0, col, g.vec(occ, occ, occ), 'MULTIPLY')
    g.link(col, b.inputs['Base Color'])
    g.link(g.math('ADD', 0.52, g.math('MULTIPLY', fib, 0.34)), b.inputs['Roughness'])
    # тёсаные грани, следы рубанка, волокно
    hv = g.vec(g.math('MULTIPLY', x, 24.0), g.math('MULTIPLY', y, 30.0), g.math('MULTIPLY', z, 46.0))
    hew = g.voronoi(hv, 1.0, 'SMOOTH_F1')
    plane = g.math('SINE', g.math('ADD', g.math('MULTIPLY', x, 720.0), g.math('MULTIPLY', dirt, 16.0)))
    k = 0.25 if ply else 1.0
    n1 = g.bump(hew, 0.0024 * k, bevel=0.0016)
    n2 = g.bump(g.math('ADD', g.math('MULTIPLY', plane, 0.16), g.math('MULTIPLY', f, 0.9)), 0.00045, n1)
    return n2


def _oldwood(g, b):
    """Старая тёмная доска: мелкое волокно, поры, масло и грязь, светлые сколы на кромках."""
    pos = g.pos()
    big = g.noise(pos, 13.0, 4.0, 0.6, None, 9.0)
    warp = g.math('MULTIPLY', g.math('SUBTRACT', big, 0.5), 0.010)
    x, y, z = g.axes(pos)
    gv = g.vec(x, y, g.math('ADD', z, warp))
    fib = g.noise(gv, 1.0, 6.0, 0.62, (9, 300, 300))
    tone = g.noise(gv, 1.0, 3.0, 0.5, (3, 62, 62), 3.0)
    pore = g.step(g.noise(gv, 1.0, 2.0, 0.5, (20, 880, 880), 5.0), 0.60, 0.70)
    f = g.math('ADD', g.math('MULTIPLY', fib, 0.55), g.math('MULTIPLY', tone, 0.45))
    col = g.ramp(f, [(0.34, (0.028, 0.014, 0.008)), (0.50, (0.084, 0.041, 0.021)), (0.66, (0.155, 0.084, 0.045))])
    col = g.mixc(g.math('MULTIPLY', pore, 0.65), col, (0.022, 0.010, 0.005))
    grime = g.math('MULTIPLY', g.step(big, 0.46, 0.68), 0.75)
    col = g.mixc(grime, col, g.mixc(1.0, col, (0.26, 0.22, 0.20), 'MULTIPLY'))
    mid = g.noise(pos, 95.0, 5.0, 0.65, None, 2.0)
    e = g.step(g.math('MULTIPLY', g.edge(0.0026), g.math('ADD', 0.1, g.math('MULTIPLY', mid, 1.9))), 0.06, 0.26)
    ding = g.step(g.noise(pos, 1.0, 3.0, 0.55, (34, 34, 900), 7.0), 0.68, 0.72)
    raw = g.mixc(f, (0.150, 0.088, 0.050), (0.300, 0.200, 0.125))
    col = g.mixc(g.math('MULTIPLY', g.math('MAXIMUM', e, g.math('MULTIPLY', ding, 0.6)), 0.70), col, raw)
    ao = g.ao(0.012)
    occ = g.math('ADD', 0.18, g.math('MULTIPLY', ao, 0.82))
    col = g.mixc(1.0, col, g.vec(occ, occ, occ), 'MULTIPLY')
    g.link(col, b.inputs['Base Color'])
    g.link(g.math('ADD', 0.40, g.math('MULTIPLY', mid, 0.40)), b.inputs['Roughness'])
    hew = g.voronoi(g.vec(g.math('MULTIPLY', x, 17.0), g.math('MULTIPLY', y, 30.0), g.math('MULTIPLY', z, 34.0)), 1.0, 'SMOOTH_F1')
    n1 = g.bump(hew, 0.0013, bevel=0.0018)
    h = g.math('SUBTRACT', g.math('MULTIPLY', fib, 0.8), g.math('ADD', g.math('MULTIPLY', pore, 0.5), g.math('MULTIPLY', ding, 0.6)))
    return g.bump(h, 0.00045, n1)


def _soft(g, b, zone, relief):
    pos = g.pos()
    x, y, z = g.axes(pos)
    big = g.noise(pos, 45.0, 4.0, 0.6)
    wr = g.noise(pos, 260.0, 4.0, 0.6, (0.5, 1, 2.2))
    if zone in (CLOTH, RAG) or relief == R_CLOTH:
        col = g.ramp(big, [(0.30, (0.060, 0.044, 0.028)), (0.55, (0.185, 0.145, 0.092)), (0.75, (0.270, 0.220, 0.150))])
        s, amp, r = g.math('MULTIPLY', g.math('SINE', g.math('MULTIPLY', x, 3000.0)), g.math('SINE', g.math('MULTIPLY', g.math('ADD', y, z), 3000.0))), 0.0007, 0.95
        h = g.math('ADD', g.math('MULTIPLY', s, 0.30), wr)
        if zone == RAG:
            col = g.mixc(1.0, col, (0.42, 0.36, 0.32), 'MULTIPLY')
    else:
        c = {TAPEN: ((0.010, 0.022, 0.052), (0.022, 0.050, 0.105)), TAPE: ((0.008, 0.008, 0.008), (0.026, 0.024, 0.022)), TBLUE: ((0.012, 0.050, 0.225), (0.030, 0.115, 0.400)), CABLE: ((0.16, 0.010, 0.007), (0.28, 0.022, 0.013))}.get(zone, ((0.010, 0.010, 0.011), (0.034, 0.033, 0.032)))
        col = g.ramp(big, [(0.35, c[0]), (0.65, c[1])])
        dust = g.math('MULTIPLY', g.step(g.noise(pos, 90.0, 5.0, 0.6, None, 3.0), 0.52, 0.72), 0.40)
        col = g.mixc(dust, col, (0.16, 0.13, 0.10))
        h, amp, r = wr, 0.0006, 0.42
        if zone in (TAPE, TAPEN):      # тканевая лента: матовая, с мелкой сеткой
            w = g.math('MULTIPLY', g.math('SINE', g.math('MULTIPLY', x, 5200.0)), g.math('SINE', g.math('MULTIPLY', g.math('ADD', y, z), 5200.0)))
            h, amp, r = g.math('ADD', wr, g.math('MULTIPLY', w, 0.10)), 0.0005, 0.62
    occ = g.math('ADD', 0.35, g.math('MULTIPLY', g.ao(), 0.65))
    col = g.mixc(1.0, col, g.vec(occ, occ, occ), 'MULTIPLY')
    g.link(col, b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = r
    return g.bump(h, amp, bevel=0.0006)


def get(zone, relief=0):
    zone = ALIAS.get(zone, zone)
    name = f'C{zone:02d}_R{relief}'
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m = bpy.data.materials.new(name)
    if m.node_tree is None:
        m.use_nodes = True
    g = N(m)
    out = g.n('ShaderNodeOutputMaterial')
    if zone == RET:
        em = g.n('ShaderNodeEmission')
        em.inputs[0].default_value = (1.0, 0.085, 0.002, 1)
        em.inputs[1].default_value = 2.3
        g.link(em.outputs[0], out.inputs[0])
        return m
    if zone == LENS:        # тонкое стекло: сине-зелёный просвет и блик
        tr = g.n('ShaderNodeBsdfTransparent')
        tr.inputs[0].default_value = (0.87, 0.97, 0.965, 1)
        gl = g.n('ShaderNodeBsdfAnisotropic')
        gl.inputs['Color'].default_value = (0.30, 0.85, 0.90, 1)
        gl.inputs['Roughness'].default_value = 0.06
        lw = g.n('ShaderNodeLayerWeight')
        lw.inputs[0].default_value = 0.35
        mx = g.n('ShaderNodeMixShader')
        g.link(g.math('ADD', 0.05, g.math('MULTIPLY', lw.outputs['Fresnel'], 0.8)), mx.inputs[0])
        g.link(tr.outputs[0], mx.inputs[1])
        g.link(gl.outputs[0], mx.inputs[2])
        g.link(mx.outputs[0], out.inputs[0])
        return m
    b = g.n('ShaderNodeBsdfPrincipled')
    nrm = None
    if zone in METAL:
        nrm = _metal(g, b, zone)
    elif zone in (PINE, PLY):
        nrm = _wood(g, b, zone == PLY)
    elif zone == OLDWOOD:
        nrm = _oldwood(g, b)
    elif zone == BRASS:
        b.inputs['Base Color'].default_value = (0.55, 0.32, 0.10, 1)
        b.inputs['Metallic'].default_value = 1.0
        b.inputs['Roughness'].default_value = 0.34
    elif zone in (GROUND, RUIN):
        f = g.noise(g.pos(), 0.6 if zone == GROUND else 0.9, 8.0, 0.65)
        c = [(0.3, (0.060, 0.050, 0.038)), (0.7, (0.170, 0.145, 0.110))] if zone == GROUND else [(0.3, (0.090, 0.092, 0.092)), (0.7, (0.200, 0.196, 0.185))]
        g.link(g.ramp(f, c), b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = 0.95
    else:
        nrm = _soft(g, b, zone, relief)
    if nrm is not None:
        g.link(nrm, b.inputs['Normal'])
    g.link(b.outputs[0], out.inputs[0])
    return m


def install():
    """core.finish() берёт материалы через lib.materials.get: подменяем на время работы скрипта концептов."""
    materials.get = get
    core.log('материалы концептов подключены')
