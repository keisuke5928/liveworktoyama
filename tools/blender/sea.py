"""Under the sea: materials with water haze and caustic light, and render settings."""
import bpy, math
C = bpy.context
DEEP, MID, TOP = (.0006,.007,.017), (.004,.050,.082), (.030,.20,.26)
def reset(w, h, samples=16):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; r = s.render; r.engine = 'CYCLES'; r.resolution_x, r.resolution_y = w, h; r.resolution_percentage = 100
    c = s.cycles; c.device = 'CPU'; c.samples = samples; c.use_adaptive_sampling = True; c.adaptive_threshold = .04; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 4; c.diffuse_bounces = 1; c.glossy_bounces = 2; c.transparent_max_bounces = 8; c.caustics_reflective = c.caustics_refractive = False
    r.use_persistent_data = True; s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; r.image_settings.file_format = 'PNG'
    return s
class N:
    """tiny node helper"""
    def __init__(s, tree): s.t = tree
    def __call__(s, kind, inp=None, **kw):
        n = s.t.nodes.new(kind)
        for k, v in kw.items(): setattr(n, k, v)
        for k, v in (inp or {}).items():
            if isinstance(v, bpy.types.NodeSocket): s.t.links.new(v, n.inputs[k])
            else: n.inputs[k].default_value = v
        return n
    def math(s, op, a, b=0., c=0.): return s('ShaderNodeMath', {0: a, 1: b, 2: c}, operation=op).outputs[0]
    def mix(s, f, a, b, mode='MIX'):
        n = s('ShaderNodeMix', data_type='RGBA', blend_type=mode)
        for i, v in ((0, f), (6, a), (7, b)):
            if isinstance(v, bpy.types.NodeSocket): s.t.links.new(v, n.inputs[i])
            else: n.inputs[i].default_value = v if i == 0 else (*v, 1)
        return n.outputs[2]
def water_colour(n, dirz):
    """colour of far water by view direction: dark below, bright above"""
    r = n('ShaderNodeValToRGB', {0: n.math('MULTIPLY_ADD', dirz, .5, .5)}); e = r.color_ramp.elements
    e[0].position, e[0].color = .12, (*DEEP, 1); e[1].position, e[1].color = .95, (*TOP, 1); m = e.new(.52); m.color = (*MID, 1); m = e.new(.74); m.color = (.010,.105,.155,1)
    return r.outputs[0]
def world(strength=1.0):
    """open water; above, the moving surface: bright only where a wave leans enough to let the sky in (Snell's window), dark mirror elsewhere"""
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; w.node_tree.nodes.clear(); n = N(w.node_tree)
    g = n('ShaderNodeSeparateXYZ', {0: n('ShaderNodeTexCoord').outputs['Generated']}); d = g.outputs[2]; tm = n('ShaderNodeValue', label='time'); up = n.math('MAXIMUM', d, .03)
    xy = n('ShaderNodeCombineXYZ', {0: n.math('DIVIDE', g.outputs[0], up), 1: n.math('DIVIDE', g.outputs[1], up)}).outputs[0]
    wv = lambda sc, det, sp: n('ShaderNodeTexNoise', {'Vector': n('ShaderNodeVectorMath', {0: xy, 1: (1.0, 2.1, 1.)}, operation='MULTIPLY').outputs[0], 'W': n.math('MULTIPLY', tm.outputs[0], sp), 'Scale': sc, 'Detail': det, 'Roughness': .55, 'Distortion': .25}, noise_dimensions='4D').outputs[0]
    lean = n.math('ADD', n.math('MULTIPLY', n.math('SUBTRACT', wv(1.5, 2., .9), .5), 1.7), n.math('ADD', n.math('MULTIPLY', n.math('SUBTRACT', wv(5.5, 3., 1.8), .5), 2.0), n.math('MULTIPLY', n.math('SUBTRACT', wv(17., 3., 3.), .5), 1.3))); e = n.math('ADD', d, lean)
    win = n('ShaderNodeMapRange', {0: e, 1: .42, 2: 1.35}, interpolation_type='SMOOTHERSTEP').outputs[0]; far = n.math('EXPONENT', n.math('DIVIDE', -.34, up)); near = n('ShaderNodeMapRange', {0: d, 1: .10, 2: .34}).outputs[0]
    gl = n.math('MULTIPLY', n.math('MULTIPLY', n.math('ADD', win, n.math('MULTIPLY', n.math('POWER', win, 6.), .8)), far), near)
    c = n.mix(1., water_colour(n, d), n('ShaderNodeCombineColor', {0: n.math('MULTIPLY', gl, 1.0), 1: n.math('MULTIPLY', gl, 2.5), 2: n.math('MULTIPLY', gl, 2.9)}).outputs[0], 'ADD')
    n('ShaderNodeOutputWorld', {0: n('ShaderNodeBackground', {0: c, 1: strength}).outputs[0]})
def hdri(path, sun_u, sun_az, strength=1., haze=None):
    """a real sky or room (Poly Haven, CC0); sun_u = where the sun is in the picture (0-1), sun_az = where it should stand (radians)"""
    w = bpy.data.worlds.new('hdri'); bpy.context.scene.world = w; w.use_nodes = True; w.node_tree.nodes.clear(); n = N(w.node_tree)
    v = n('ShaderNodeMapping', {0: n('ShaderNodeTexCoord').outputs['Generated'], 'Rotation': (0, 0, -2*math.pi*(sun_u-.5)-sun_az)}).outputs[0]; im = bpy.data.images.load(path)
    c = n('ShaderNodeVectorMath', {0: n('ShaderNodeTexEnvironment', {0: v}, image=im).outputs[0], 'Scale': strength}, operation='SCALE').outputs[0]
    if haze: d = n('ShaderNodeSeparateXYZ', {0: n('ShaderNodeTexCoord').outputs['Generated']}).outputs[2]; c = n.mix(n('ShaderNodeMapRange', {0: d, 1: -.02, 2: .16}, interpolation_type='SMOOTHSTEP').outputs[0], haze, c)
    n('ShaderNodeOutputWorld', {0: n('ShaderNodeBackground', {0: c, 1: 1.}).outputs[0]})
def caustic(n):
    """moving net of light, seen from above (uses world position; the 'time' value is animated)"""
    g = n('ShaderNodeNewGeometry'); tm = n('ShaderNodeValue', label='time'); tm.outputs[0].default_value = 0; w = n('ShaderNodeVectorMath', {0: g.outputs['Position'], 1: (1, 1, .25)}, operation='MULTIPLY').outputs[0]
    warp = n('ShaderNodeTexNoise', {'Vector': w, 'W': tm.outputs[0], 'Scale': 1.6, 'Detail': 1.}, noise_dimensions='4D'); p = n('ShaderNodeVectorMath', {0: w, 1: n('ShaderNodeVectorMath', {0: warp.outputs['Color'], 'Scale': .5}, operation='SCALE').outputs[0]}, operation='ADD').outputs[0]
    v = n('ShaderNodeTexVoronoi', {'Vector': n('ShaderNodeVectorMath', {0: p, 1: n('ShaderNodeCombineXYZ', {2: n.math('MULTIPLY', tm.outputs[0], .5)}).outputs[0]}, operation='ADD').outputs[0], 'Scale': 3.2}, voronoi_dimensions='3D').outputs[0]
    up = n.math('MAXIMUM', n('ShaderNodeSeparateXYZ', {0: g.outputs['Normal']}).outputs[2], 0.)
    return n.math('MULTIPLY', n.math('POWER', n.math('MULTIPLY', v, 1.5), 3.0), up)
def material(name, build, haze=5.2, glow=1.1):
    """build(n) -> (colour socket or rgb, dict of Principled inputs); adds caustics and water haze"""
    m = bpy.data.materials.new(name); m.use_nodes = True; m.node_tree.nodes.clear(); n = N(m.node_tree); col, kw = build(n)
    if not isinstance(col, bpy.types.NodeSocket): col = n('ShaderNodeRGB'); 
    ca = n.math('MULTIPLY', caustic(n), glow); tint = n.mix(1., col, (.74,.93,1.), 'MULTIPLY')
    b = n('ShaderNodeBsdfPrincipled', {'Base Color': tint, 'Emission Color': tint, 'Emission Strength': ca, **kw})
    g = n('ShaderNodeNewGeometry'); dz = n.math('MULTIPLY', n('ShaderNodeSeparateXYZ', {0: g.outputs['Incoming']}).outputs[2], -1.)
    dist = n('ShaderNodeCameraData').outputs['View Distance']; f = n.math('SUBTRACT', 1., n.math('EXPONENT', n.math('DIVIDE', dist, -haze)))
    fog = n('ShaderNodeEmission', {0: water_colour(n, dz)}); mix = n('ShaderNodeMixShader', {0: f, 1: b.outputs[0], 2: fog.outputs[0]}); n('ShaderNodeOutputMaterial', {0: mix.outputs[0]}); m['haze'] = haze
    return m
def set_time(t):
    for m in [*bpy.data.materials, *bpy.data.worlds]:
        if m.node_tree:
            for x in m.node_tree.nodes:
                if x.label == 'time': x.outputs[0].default_value = t
def fish_mats(name, imgs, fin):
    def body(n):
        uv = n('ShaderNodeTexCoord').outputs['UV']; c = n('ShaderNodeTexImage', {0: uv}, image=imgs[0]).outputs[0]; h = n('ShaderNodeTexImage', {0: uv}, image=imgs[1]).outputs[0]
        bump = n('ShaderNodeBump', {'Height': h, 'Strength': .55, 'Distance': .004}); lum = n('ShaderNodeSeparateColor', {0: c}).outputs[1]; silver = n('ShaderNodeMapRange', {0: lum, 1: .08, 2: .5}).outputs[0]
        fleck = n('ShaderNodeTexNoise', {'Vector': n('ShaderNodeVectorMath', {0: uv, 1: (1., .5, 1.)}, operation='MULTIPLY').outputs[0], 'Scale': 70., 'Detail': 3.}).outputs[0]      # every scale shines a little differently
        return c, {'Roughness': n.math('ADD', .27, n.math('MULTIPLY', fleck, .30)), 'Metallic': n.math('MULTIPLY', silver, .55), 'Normal': bump.outputs[0], 'Coat Weight': .08, 'Coat Roughness': .2, 'Thin Film Thickness': n.math('MULTIPLY_ADD', fleck, 90., 40.), 'Thin Film IOR': 1.38}
    def fins(n):
        s = n('ShaderNodeSeparateXYZ', {0: n('ShaderNodeTexCoord').outputs['UV']}); ray = n.math('ABSOLUTE', n.math('SINE', n.math('MULTIPLY', s.outputs[0], math.pi)))
        c = n.mix(ray, tuple(x*.62 for x in fin), fin); return c, {'Roughness': .45, 'Alpha': n.math('SUBTRACT', .88, n.math('ADD', n.math('MULTIPLY', ray, .22), n.math('MULTIPLY', s.outputs[1], .42))), 'Transmission Weight': 0.}
    def eye(n):
        r = n('ShaderNodeSeparateXYZ', {0: n('ShaderNodeTexCoord').outputs['UV']}).outputs[0]; q = n('ShaderNodeValToRGB', {0: r}); e = q.color_ramp.elements
        e[0].position, e[0].color = .56, (.002,.003,.004,1); e[1].position, e[1].color = .64, (.17,.155,.085,1); x = e.new(.80); x.color = (.10,.11,.10,1); x = e.new(.92); x.color = (.02,.035,.045,1)
        return q.outputs[0], {'Roughness': .04, 'Coat Weight': 1.}
    return [material(name+'_body', body), material(name+'_fin', fins), material(name+'_eye', eye, glow=.1)]
def photo_mats(name, folder, info, gain=.55, gamma=1.8, dark=(.17,.29,.36), sat=1.3):
    """skin and fins of a real fish (photofish.py)"""
    im = bpy.data.images.load(folder+'/%s.png' % name); al = bpy.data.images.load(folder+'/%s_a.png' % name); al.colorspace_settings.name = 'Non-Color'
    T = info['top']; ramp = T[::max(1, len(T)//14)]
    def colour(n, uv):
        """the photo was taken on land in flat light: more contrast and colour, and the back dark as it looks in the sea"""
        c = n('ShaderNodeTexImage', {0: uv}, image=im).outputs[0]; c = n('ShaderNodeHueSaturation', {'Saturation': sat, 'Color': c}).outputs[0]; x = n('ShaderNodeSeparateXYZ', {0: uv})
        q = n('ShaderNodeValToRGB', {0: x.outputs[0]}); e = q.color_ramp.elements; e[0].position, e[0].color = (60+1600*T[0][0])/1840, (max(0, T[0][1])*4,)*3+(1,); e[1].position, e[1].color = 1., (.06, .06, .06, 1)
        for X, Z in ramp[1:]: k = e.new((60+1600*X)/1840); k.color = (max(0, Z)*4,)*3+(1,)
        up = n.math('MULTIPLY', n.math('SUBTRACT', x.outputs[1], .5), .475*4); rel = n.math('DIVIDE', up, n.math('MAXIMUM', n('ShaderNodeSeparateColor', {0: q.outputs[0]}).outputs[0], .05))   # 0 = middle, 1 = top of the back
        back = n('ShaderNodeMapRange', {0: rel, 1: .30, 2: .82}, interpolation_type='SMOOTHSTEP').outputs[0]; return n.mix(1., n('ShaderNodeGamma', {0: c, 1: gamma}).outputs[0], n.mix(back, (gain,)*3, tuple(gain*v for v in dark)), 'MULTIPLY')
    def body(n):
        uv = n('ShaderNodeTexCoord').outputs['UV']; c = colour(n, uv); lum = n('ShaderNodeRGBToBW', {0: c}).outputs[0]; bump = n('ShaderNodeBump', {'Height': lum, 'Strength': .12, 'Distance': .003}).outputs[0]
        x = n('ShaderNodeSeparateXYZ', {0: uv}); ex, ez, er = info['eye']; d = n.math('SQRT', n.math('ADD', n.math('POWER', n.math('MULTIPLY', n.math('SUBTRACT', x.outputs[0], (60+1600*ex)/1840), 1.15), 2.), n.math('POWER', n.math('MULTIPLY', n.math('SUBTRACT', x.outputs[1], .5+ez/.475), .475), 2.)))
        eye = n.math('LESS_THAN', d, er*.9); fl = n('ShaderNodeTexNoise', {'Vector': uv, 'Scale': 60., 'Detail': 3.}).outputs[0]
        return c, {'Roughness': n.math('MULTIPLY', n.math('MULTIPLY_ADD', fl, .35, .36), n.math('SUBTRACT', 1., n.math('MULTIPLY', eye, .85))), 'Metallic': n.math('MULTIPLY', n('ShaderNodeMapRange', {0: lum, 1: .08, 2: .4}).outputs[0], .15), 'Specular IOR Level': .35, 'Normal': bump, 'Coat Weight': eye, 'Coat Roughness': .06}
    def fins(n):
        uv = n('ShaderNodeTexCoord').outputs['UV']; return colour(n, uv), {'Roughness': .45, 'Alpha': n.math('MULTIPLY', n('ShaderNodeTexImage', {0: uv}, image=al).outputs[0], .93)}
    return [material(name+'_body', body), material(name+'_fin', fins)]
def look(cam, at):
    from mathutils import Vector; cam.rotation_euler = (Vector(at)-cam.location).to_track_quat('-Z', 'Y').to_euler()
def sun(energy=8., rot=(.75,.15,0), col=(.75,.95,1.)):
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = energy; l.angle = .3; l.color = col; o = bpy.data.objects.new('sun', l); o.rotation_euler = rot; bpy.context.scene.collection.objects.link(o); return o
def obj(name, mesh, loc=(0,0,0), rot=(0,0,0), scale=1.):
    o = bpy.data.objects.new(name, mesh); o.location = loc; o.rotation_euler = rot; o.scale = (scale,)*3; bpy.context.scene.collection.objects.link(o); return o
def camera(loc, at, lens=35, focus=None, fstop=2.8):
    c = bpy.data.cameras.new('cam'); c.lens = lens; c.sensor_fit = 'VERTICAL'; o = bpy.data.objects.new('cam', c); o.location = loc; bpy.context.scene.collection.objects.link(o); look(o, at); bpy.context.scene.camera = o
    if focus: c.dof.use_dof = True; c.dof.focus_distance = focus; c.dof.aperture_fstop = fstop
    return o
