"""Under the sea: materials with water haze and caustic light, and render settings."""
import bpy, math
C = bpy.context
DEEP, MID, TOP = (.001,.010,.030), (.004,.058,.115), (.07,.34,.44)
def reset(w, h, samples=16):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; r = s.render; r.engine = 'CYCLES'; r.resolution_x, r.resolution_y = w, h; r.resolution_percentage = 100
    c = s.cycles; c.device = 'CPU'; c.samples = samples; c.use_adaptive_sampling = True; c.adaptive_threshold = .04; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 4; c.diffuse_bounces = 1; c.glossy_bounces = 2; c.transparent_max_bounces = 8; c.caustics_reflective = c.caustics_refractive = False
    r.use_persistent_data = True; s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - High Contrast'; r.image_settings.file_format = 'PNG'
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
    e[0].position, e[0].color = .12, (*DEEP, 1); e[1].position, e[1].color = .95, (*TOP, 1); m = e.new(.52); m.color = (*MID, 1); m = e.new(.74); m.color = (.012,.14,.23,1)
    return r.outputs[0]
def world(strength=1.0):
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; w.node_tree.nodes.clear(); n = N(w.node_tree)
    g = n('ShaderNodeSeparateXYZ', {0: n('ShaderNodeTexCoord').outputs['Generated']}); d = g.outputs[2]; tm = n('ShaderNodeValue', label='time')
    up = n.math('MAXIMUM', d, .02); xy = n('ShaderNodeCombineXYZ', {0: n.math('DIVIDE', g.outputs[0], up), 1: n.math('DIVIDE', g.outputs[1], up)}).outputs[0]
    wp = n('ShaderNodeTexNoise', {'Vector': xy, 'W': tm.outputs[0], 'Scale': 3., 'Detail': 1.}, noise_dimensions='4D').outputs['Color']; q = n('ShaderNodeVectorMath', {0: xy, 1: n('ShaderNodeVectorMath', {0: wp, 'Scale': .55}, operation='SCALE').outputs[0]}, operation='ADD').outputs[0]
    wv = n('ShaderNodeTexVoronoi', {'Vector': n('ShaderNodeVectorMath', {0: q, 1: n('ShaderNodeCombineXYZ', {2: n.math('MULTIPLY', tm.outputs[0], .5)}).outputs[0]}, operation='ADD').outputs[0], 'Scale': 3.4}, voronoi_dimensions='3D').outputs[0]
    gl = n.math('MULTIPLY', n.math('ADD', n.math('POWER', n.math('MULTIPLY', wv, 1.7), 5.), .12), n.math('SMOOTH_MIN', n.math('MULTIPLY', n.math('MAXIMUM', n.math('SUBTRACT', d, .22), 0.), 2.2), 1., .2))
    c = n.mix(1., water_colour(n, d), n('ShaderNodeCombineColor', {0: n.math('MULTIPLY', gl, .5), 1: n.math('MULTIPLY', gl, .85), 2: n.math('MULTIPLY', gl, .9)}).outputs[0], 'ADD')
    bg = n('ShaderNodeBackground', {0: c, 1: strength}); out = n('ShaderNodeOutputWorld', {0: bg.outputs[0]})
def caustic(n):
    """moving net of light, seen from above (uses world position; the 'time' value is animated)"""
    g = n('ShaderNodeNewGeometry'); tm = n('ShaderNodeValue', label='time'); tm.outputs[0].default_value = 0; w = n('ShaderNodeVectorMath', {0: g.outputs['Position'], 1: (1, 1, .25)}, operation='MULTIPLY').outputs[0]
    warp = n('ShaderNodeTexNoise', {'Vector': w, 'W': tm.outputs[0], 'Scale': 1.6, 'Detail': 1.}, noise_dimensions='4D'); p = n('ShaderNodeVectorMath', {0: w, 1: n('ShaderNodeVectorMath', {0: warp.outputs['Color'], 'Scale': .5}, operation='SCALE').outputs[0]}, operation='ADD').outputs[0]
    v = n('ShaderNodeTexVoronoi', {'Vector': n('ShaderNodeVectorMath', {0: p, 1: n('ShaderNodeCombineXYZ', {2: n.math('MULTIPLY', tm.outputs[0], .5)}).outputs[0]}, operation='ADD').outputs[0], 'Scale': 3.2}, voronoi_dimensions='3D').outputs[0]
    up = n.math('MAXIMUM', n('ShaderNodeSeparateXYZ', {0: g.outputs['Normal']}).outputs[2], 0.)
    return n.math('MULTIPLY', n.math('POWER', n.math('MULTIPLY', v, 1.5), 5.0), up)
def material(name, build, haze=8., glow=3.2):
    """build(n) -> (colour socket or rgb, dict of Principled inputs); adds caustics and water haze"""
    m = bpy.data.materials.new(name); m.use_nodes = True; m.node_tree.nodes.clear(); n = N(m.node_tree); col, kw = build(n)
    if not isinstance(col, bpy.types.NodeSocket): col = n('ShaderNodeRGB'); 
    ca = n.math('MULTIPLY', caustic(n), glow); tint = n.mix(1., col, (.62,.92,1.), 'MULTIPLY')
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
        bump = n('ShaderNodeBump', {'Height': h, 'Strength': .35, 'Distance': .004}); return c, {'Roughness': .3, 'Metallic': .35, 'Normal': bump.outputs[0], 'Coat Weight': .35, 'Coat Roughness': .15}
    def fins(n):
        s = n('ShaderNodeSeparateXYZ', {0: n('ShaderNodeTexCoord').outputs['UV']}); ray = n.math('ABSOLUTE', n.math('SINE', n.math('MULTIPLY', s.outputs[0], math.pi)))
        c = n.mix(ray, tuple(x*.62 for x in fin), fin); return c, {'Roughness': .45, 'Alpha': n.math('SUBTRACT', .95, n.math('MULTIPLY', n.math('MULTIPLY', ray, s.outputs[1]), .55)), 'Transmission Weight': 0.}
    def eye(n):
        r = n('ShaderNodeSeparateXYZ', {0: n('ShaderNodeTexCoord').outputs['UV']}).outputs[0]; q = n('ShaderNodeValToRGB', {0: r}); e = q.color_ramp.elements
        e[0].position, e[0].color = .50, (.002,.003,.004,1); e[1].position, e[1].color = .60, (.42,.38,.22,1); x = e.new(.80); x.color = (.30,.31,.27,1); x = e.new(.92); x.color = (.02,.035,.045,1)
        return q.outputs[0], {'Roughness': .04, 'Coat Weight': 1.}
    return [material(name+'_body', body), material(name+'_fin', fins), material(name+'_eye', eye, glow=.1)]
def look(cam, at):
    from mathutils import Vector; cam.rotation_euler = (Vector(at)-cam.location).to_track_quat('-Z', 'Y').to_euler()
def sun(energy=7., rot=(.5,.25,0), col=(.75,.95,1.)):
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = energy; l.angle = .3; l.color = col; o = bpy.data.objects.new('sun', l); o.rotation_euler = rot; bpy.context.scene.collection.objects.link(o); return o
def obj(name, mesh, loc=(0,0,0), rot=(0,0,0), scale=1.):
    o = bpy.data.objects.new(name, mesh); o.location = loc; o.rotation_euler = rot; o.scale = (scale,)*3; bpy.context.scene.collection.objects.link(o); return o
def camera(loc, at, lens=35, focus=None, fstop=2.8):
    c = bpy.data.cameras.new('cam'); c.lens = lens; c.sensor_fit = 'VERTICAL'; o = bpy.data.objects.new('cam', c); o.location = loc; bpy.context.scene.collection.objects.link(o); look(o, at); bpy.context.scene.camera = o
    if focus: c.dof.use_dof = True; c.dof.focus_distance = focus; c.dof.aperture_fstop = fstop
    return o
