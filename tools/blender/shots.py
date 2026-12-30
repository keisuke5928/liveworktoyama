"""Shots of the realistic reels. usage: python shots.py <shot> <seconds> <first> <end> <step> <out dir>   (W, H, S = size and samples; DATA = folder made by peaks.py)"""
import sys, os, time, math, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np, fish, sea, shoal, food as fd
from mathutils import Vector
W, H, SMP = int(os.environ.get('W', 720)), int(os.environ.get('H', 1280)), int(os.environ.get('S', 14)); DATA = os.environ.get('DATA', '.'); FPS = 24; FST = float(os.environ.get('FST', 4)); SHUT = float(os.environ.get('SHUT', .25))
ease = lambda x: (lambda t: t*t*(3-2*t))(min(1, max(0, x)))
KIND = dict(buri=fish.BURI, aji=fish.AJI, anchovy=fish.ANCHOVY, iwashi=fish.IWASHI)
def aim(o, v, roll=0.): o.rotation_euler = (roll, math.atan2(v[2], math.hypot(v[0], v[1])), math.atan2(-v[1], -v[0]))

def chase(dur, small, n, sscale, hunters, cam, box, centre, speed=.55, haze=8., K=12, seed=1, beat=3.6, focus=2.2):
    """a shoal and the bigger fish that hunt it. hunters: [(kind, scale, path(t), beat)], cam(t) -> (place, look at)"""
    sea.reset(W, H, SMP); sea.world(); sea.sun(); sea.sun(1.1, (math.pi-.5, .2, 0), (.45, .8, .9)); FR = int(dur*FPS)+4; mats = {}
    FD = DATA+'/fishphoto'; info = json.load(open(FD+'/photofish.json'))
    for k in {small, *(h[0] for h in hunters)}: mats[k] = sea.photo_mats(k, FD, info[k], sat=dict(buri=1.35, aji=.85, anchovy=.55)[k])
    make = lambda nm, k, *a: fish.PhotoFish(nm, KIND[k], info[k], mats[k], *a)
    big = [(make('b%d' % i, k, 130, 48), p, b, s) for i, (k, s, p, b) in enumerate(hunters)]; bo = [sea.obj('bo%d' % i, f.mesh, scale=s) for i, (f, p, b, s) in enumerate(big)]
    P, V, ph = shoal.simulate(n, FR, FPS, lambda t: [h[2](t) for h in hunters], box=box, centre=centre, speed=speed, seed=seed); r = np.random.default_rng(seed)
    I = [make('i%d' % k, small, 44, 20) for k in range(K)]; io = [sea.obj('io%d' % i, I[int(ph[i]*K)].mesh, scale=sscale*(.85+.3*r.random())) for i in range(n)]; c = sea.camera((0, -2, 0), (0, 0, 0), 32, focus, FST)
    def go(f, t):
        for i, (F, p, b, s) in enumerate(big):
            F.swim(t*b+i*.37, .12*math.sin(t*1.1+i*2)); a = np.array(p(t)); bo[i].location = a; aim(bo[i], np.array(p(t+.05))-a, .06*math.sin(t+i))
        for k, F in enumerate(I): F.swim(t*beat+k/K, 0)
        j = min(int(t*FPS), FR-2); q = t*FPS-j; Q = P[j]*(1-q)+P[j+1]*q
        for i, o in enumerate(io): o.location = Q[i]; aim(o, V[j, i])
        a, b = cam(t); c.location = a; sea.look(c, b); sea.set_time(t*.55)
    return go

def anchovy(dur):
    return chase(dur, 'anchovy', 900, .19, [], lambda t: ((-.62*t-.1, -.75, -.25), (-.62*t-.35, 1.2, .22)), (4.2, 1.1, 1.25), (-1.4, .95, .05), speed=.62)
def aji(dur):
    def path(i): 
        r = np.random.default_rng(i+30); a, b, c, d = r.random(4); return lambda t: (2.0+2.6*(a-.3)+.25*(i % 3)-1.45*t, .15+1.15*b, -.62+1.15*c+.10*t*(d-.4)+.06*math.sin(t*2+i))
    return chase(dur, 'anchovy', 620, .17, [('aji', .46+.05*(i % 3), path(i), 2.5) for i in range(17)], lambda t: ((1.40-1.14*t, -1.05, -.18), (1.15-1.14*t, .9, .05)), (4.6, 1.15, 1.3), (-2.3, 1.0, .05), speed=.6)
def buri(dur):
    R = [(1.35, .30, -.02, 1.0), (2.5, 1.0, .55, .95), (2.3, .95, -.62, .92), (3.6, 1.7, .12, .95), (3.5, .7, .38, .9)]
    path = lambda x, y, z, s: (lambda t: (x-1.75*t, y-.05*t+.05*math.sin(t*1.3+x), z+.05*t+.05*math.sin(t+x)))
    return chase(dur, 'aji', 420, .30, [('buri', s, path(x, y, z, s), 1.7) for x, y, z, s in R], lambda t: ((1.05-1.52*t, -1.75, -.25), (.92-1.52*t, .6, .06)), (4.0, 1.2, 1.35), (-1.3, 1.25, .0), speed=1.0, beat=3.)

def hero(dur):
    """the opening: one buri close to the camera, two behind it, through a shoal of sardines"""
    R = [(0, 1.9, .25, -.12), (-.25, 3.1, 1.5, .50), (.1, 2.9, 1.15, -.62)]; path = lambda o, x, y, z: (lambda t: (x-1.2*(t+o), y-.10*(t+o)+.06*math.sin(t*1.1+x), z+.10*(t+o)+.05*math.sin(t*.9+x)))
    def cam(t): x = (1.9-1.2*t)*.86-.12; return (x-.25+.12*t, -1.95+.05*t, -.22+.03*math.sin(t)), (x+.02, .25, .02+.01*t)
    return chase(dur, 'anchovy', 850, .175, [('buri', 1-.06*i, path(*r), 1.55) for i, r in enumerate(R)], cam, (5.2, 1.35, 1.5), (-2.6, 1.75, .1), beat=3.6)

def plankton(dur):
    """seen as under a dark-field microscope: diatoms (tiny plants), then a copepod (tiny animal)"""
    s = sea.reset(W, H, SMP); w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.002, .014, .040, 1); s.view_settings.exposure = .3
    def glow(name, col, rim, img=None, body=.10, haze=9.):
        m = bpy.data.materials.new(name); m.use_nodes = True; m.node_tree.nodes.clear(); n = sea.N(m.node_tree); f = n('ShaderNodeLayerWeight', {'Blend': .35}).outputs['Facing']; k = n.math('ADD', n.math('MULTIPLY', n.math('POWER', f, 2.2), 1.5), n.math('MULTIPLY', body, .55)); c = n.mix(f, col, rim)
        nz = n('ShaderNodeTexNoise', {'Vector': n('ShaderNodeTexCoord').outputs['Object'], 'Scale': 14., 'Detail': 3.}).outputs[0]; k = n.math('MULTIPLY', k, n.math('ADD', n.math('MULTIPLY', nz, 1.3), .35))
        if img: t = n('ShaderNodeTexImage', {0: n('ShaderNodeTexCoord').outputs['UV']}, image=img).outputs[0]; k = n.math('ADD', n.math('MULTIPLY', k, .5), n('ShaderNodeSeparateColor', {0: t}).outputs[0])
        d = n.math('EXPONENT', n.math('DIVIDE', n('ShaderNodeCameraData').outputs['View Distance'], -haze)); k = n.math('MULTIPLY', n.math('MULTIPLY', k, d), 1.7)
        e = n('ShaderNodeEmission', {0: c, 1: 1.}); mx = n('ShaderNodeMixShader', {0: n.math('MINIMUM', k, .94), 1: n('ShaderNodeBsdfTransparent').outputs[0], 2: e.outputs[0]}); n('ShaderNodeOutputMaterial', {0: mx.outputs[0]}); return m
    s.cycles.transparent_max_bounces = 24; y, x = np.mgrid[-1:1:512j, -1:1:512j]; R = np.hypot(x, y); A = np.arctan2(y, x)
    ring = np.clip((.5+.5*np.sin(R*95))*(.5+.5*np.cos(A*np.round(R*26)*3)), 0, 1)**2*.75*(R < .86)+.9*np.exp(-((R-.93)/.03)**2)+.35*np.exp(-((R-.86)/.012)**2)+.5*np.exp(-(R/.12)**2); im = fd.image('disc', np.repeat(ring[..., None], 3, 2), False)
    disc_m = [glow('d1', (.95, .62, .18), (1., .86, .5), im), glow('d2', (.55, .75, .25), (.9, 1., .6), im)]; cell = [glow('c1', (.75, .55, .12), (1., .85, .45)), glow('c2', (.35, .65, .28), (.8, 1., .65))]; a = np.linspace(0, 2*np.pi, 72, endpoint=False); r = np.random.default_rng(5); O = []
    def disc(m):
        V = [(q*math.cos(t), q*math.sin(t), z) for q, z in ((.001, .07), (.9, .07), (1, .03), (1, -.03), (.9, -.07), (.001, -.07)) for t in a]; return fd.mesh('disc', V, fish.grid_faces(6, 72, 0, True), [m], [(.5+.5*v[0], .5+.5*v[1]) for v in V])
    def tube(p, rad, n=20): V = [(q*math.cos(t), q*math.sin(t), z) for q, z in zip(rad, p) for t in np.linspace(0, 2*np.pi, n, endpoint=False)]; return V, fish.grid_faces(len(p), n, 0, True)
    def chain(m, k):
        V, F = [], []
        for i in range(k):
            v, f = tube(np.array([-.40, -.38, -.3, .3, .38, .40]), [.01, .2, .26, .26, .2, .01]); o = len(V); V += [(x+.10*math.sin(i*.5), y, z+(i-k/2)*.95) for x, y, z in v]; F += [tuple(q+o for q in g) for g in f]
            for sg in (1, -1):                        # long thin hairs
                v, f = tube(np.linspace(0, 1.9, 12), np.linspace(.018, .004, 12), 5); o = len(V); V += [(sg*(.24+z)+.10*math.sin(i*.5), y+.02*z, x+(i-k/2)*.95+.42+.13*z*z) for x, y, z in v]; F += [tuple(q+o for q in g) for g in f]
        return fd.mesh('chain', V, F, [m])
    def needle(m): v, f = tube(np.linspace(-1, 1, 24), .055*(1-np.linspace(-1, 1, 24)**2)**.6+.004, 12); return fd.mesh('needle', v, f, [m])
    kinds = [disc(disc_m[0]), disc(disc_m[1]), chain(cell[0], 7), chain(cell[1], 5), needle(cell[1]), disc(disc_m[0])]; size = [.20, .15, .10, .085, .30, .11]
    for i in range(130):
        k = int(r.integers(0, 6)); d = r.uniform(.6, 9.); sp = 1.1+d*.42; o = sea.obj('p%d' % i, kinds[k], (r.uniform(-sp, sp)*.75, d, r.uniform(-sp, sp)*1.25), tuple(r.uniform(0, 6.3, 3)), size[k]*r.uniform(.7, 1.25)); O.append((o, r.normal(0, .06, 3), r.normal(0, .45, 3), Vector(o.location), Vector(o.rotation_euler)))
    # copepod: body in rings, two long feelers, legs, tail hairs, one red eye
    cm = glow('cope', (.95, .42, .14), (1., .72, .45), body=.14); gut = glow('gut', (.55, .75, .15), (.8, .9, .3), body=.25); red = glow('eye', (1., .05, .03), (1., .2, .1), body=1.); hair = glow('hair', (1., .70, .45), (1., .9, .75), body=.5)
    q = np.linspace(0, 1, 60); rad = .30*np.sin(np.pi*np.clip(q/.86, 0, 1))**.62*(1-.25*q)+.008; rad = np.where(q > .70, .075*(1-.35*(q-.70)/.3), rad)*(1-.10*np.exp(-((((q*8) % 1)-.5)/.10)**2)); v, f = tube(q*1.7-.85, rad, 40); par = sea.obj('cope', fd.mesh('cope', [(x*.8, y, z) for x, y, z in v], f, [cm]))
    v, f = tube(np.linspace(-.45, .5, 20), .10*np.sin(np.linspace(.1, 3.1, 20)), 16); g = sea.obj('gut', fd.mesh('gut', v, f, [gut])); g.parent = par; e = fd.lathe('e', [(.001, .035), (.025, .025), (.035, 0), (.025, -.025), (.001, -.035)], red, 16, (.0, -.10, -.70)); e.parent = par; limbs = []
    def limb(pts, w):
        c = bpy.data.curves.new('l', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = w; c.bevel_resolution = 2; sp = c.splines.new('NURBS'); sp.points.add(len(pts)-1); sp.use_endpoint_u = True
        for i, p in enumerate(pts): sp.points[i].co = (*p, 1); sp.points[i].radius = 1-.75*i/(len(pts)-1)
        c.materials.append(hair); o = bpy.data.objects.new('l', c); s.collection.objects.link(o); o.parent = par; return o
    for sg in (1, -1):
        limbs.append((limb([(sg*.08, 0, -.72), (sg*.45, -.04, -.80), (sg*.95, -.05, -.62), (sg*1.35, 0, -.22), (sg*1.55, .05, .15)], .020), sg, .10, 1.3))
        for k in range(16): x = .25+k*.075; z = -.80+.32*max(0, x-.5)**1.6; l = limb([(sg*x, -.03, z), (sg*(x+.02), -.10, z-.10), (sg*(x+.05), -.14, z-.17)], .005); limbs.append((l, sg, .10, 1.3))
        for k in range(5): limbs.append((limb([(sg*.10, -.16, -.45+k*.17), (sg*.20, -.34, -.38+k*.17), (sg*.16, -.48, -.22+k*.17)], .013), sg, .35, 14.+k))
        for k in range(4): limb([(sg*.03, 0, .82), (sg*(.05+.05*k), .02, 1.05), (sg*(.07+.12*k), .03, 1.45-.06*k)], .008)
    cam = sea.camera((0, -3.2, 0), (0, 1, 0), 40, focus=2.9, fstop=1.6)
    def go(f, t):
        for o, v, w, p, a in O: o.location = p+Vector(v)*t+Vector((.05*math.sin(t*.8+p.x*3), 0, .05*math.cos(t*.7+p.z*2))); o.rotation_euler = [a[i]+w[i]*t for i in range(3)]
        j = t/dur; hop = sum(ease((t-h)/.22) for h in (dur*.52, dur*.72, dur*.9)); par.scale = (.46,)*3; par.location = (1.75-1.48*ease((j-.22)/.36)-.09*hop, -.35-.25*j, -.62+.42*j+.12*hop); par.rotation_euler = (.35+.12*math.sin(t*2), .85+.15*math.sin(t*1.3), 1.9+.25*j)
        for l, sg, k, w in limbs: l.rotation_euler = (k*math.sin(t*w), 0, sg*k*.6*math.sin(t*w+.6))
        cam.location = (.12*math.sin(t*.5), -3.5+.55*j, .05*t*.3); sea.look(cam, (.05*math.sin(t*.4), 1, 0))
    return go

def terrain(npz, key, mat, unit, origin, curve=False, uv=True):
    z = np.load(npz); h = z['h'].astype(float); w, so, e, no = z['box']; R, C = h.shape; my = lambda la: math.asinh(math.tan(math.radians(la))); lon = np.linspace(w, e, C); lat = np.degrees(np.arctan(np.sinh(np.linspace(my(no), my(so), R))))
    X = (lon-origin[0])*111.32*math.cos(math.radians(origin[1]))*unit; Y = (lat-origin[1])*110.95*unit; XX, YY = np.meshgrid(X, Y); Z = h/1000*unit
    if curve: Z = Z-((XX/unit)**2+(YY/unit)**2)/(2*6371*1.15)*unit
    me = bpy.data.meshes.new(key); nv = R*C; me.vertices.add(nv); me.vertices.foreach_set('co', np.stack([XX, YY, Z], -1).astype(np.float32).ravel()); i = (np.arange(R-1)[:, None]*C+np.arange(C-1)[None]).ravel(); q = np.stack([i+C, i+C+1, i+1, i], 1)
    me.loops.add(q.size); me.loops.foreach_set('vertex_index', q.ravel().astype(np.int32)); me.polygons.add(len(q)); me.polygons.foreach_set('loop_start', np.arange(0, q.size, 4, dtype=np.int32)); me.polygons.foreach_set('use_smooth', np.ones(len(q), bool)); me.update(calc_edges=True); me.materials.append(mat)
    if uv: l = me.uv_layers.new(name='UVMap'); u, v = np.meshgrid(np.linspace(0, 1, C), np.linspace(1, 0, R)); l.data.foreach_set('uv', np.stack([u, v], -1).reshape(-1, 2)[q.ravel()].astype(np.float32).ravel())
    return sea.obj(key, me)
def sky(stops, strength=1., blend=6.):
    w = bpy.data.worlds.new('sky'); bpy.context.scene.world = w; w.use_nodes = True; w.node_tree.nodes.clear(); n = sea.N(w.node_tree); d = n('ShaderNodeSeparateXYZ', {0: n('ShaderNodeTexCoord').outputs['Generated']}).outputs[2]; r = n('ShaderNodeValToRGB', {0: n.math('MULTIPLY', d, blend)}); e = r.color_ramp.elements
    e[0].position, e[0].color = stops[0][0], (*stops[0][1], 1); e[1].position, e[1].color = stops[-1][0], (*stops[-1][1], 1)
    for p, c in stops[1:-1]: x = e.new(p); x.color = (*c, 1)
    n('ShaderNodeOutputWorld', {0: n('ShaderNodeBackground', {0: r.outputs[0], 1: strength}).outputs[0]}); return n, r
def hazed(m, n, bsdf, col, far, top=None):
    d = n('ShaderNodeCameraData').outputs['View Distance']; f = n.math('SUBTRACT', 1., n.math('EXPONENT', n.math('DIVIDE', d, -far))); n('ShaderNodeOutputMaterial', {0: n('ShaderNodeMixShader', {0: f, 1: bsdf.outputs[0], 2: n('ShaderNodeEmission', {0: (*col, 1)}).outputs[0]}).outputs[0]})
def new(name): m = bpy.data.materials.new(name); m.use_nodes = True; m.node_tree.nodes.clear(); return m, sea.N(m.node_tree)

def mountain(dur):
    """fly over the real Tateyama mountains, down the river valley, to Toyama Bay (1 unit = 1 km, true heights)"""
    s = sea.reset(W, H, SMP); haze = (.36, .47, .62); sea.hdri(DATA+'/ph/kloofendal_48d_partly_cloudy_puresky.hdr', .595, math.radians(215), 1., haze); s.cycles.max_bounces = 2; m, n = new('land'); img = bpy.data.images.load(os.path.abspath(DATA+'/land.jpg'))
    c = n('ShaderNodeTexImage', {0: n('ShaderNodeTexCoord').outputs['UV']}, image=img, interpolation='Cubic').outputs[0]; g = n('ShaderNodeNewGeometry'); hz = n('ShaderNodeSeparateXYZ', {0: g.outputs['Position']}).outputs[2]; up = n('ShaderNodeSeparateXYZ', {0: g.outputs['Normal']}).outputs[2]
    nz = n('ShaderNodeTexNoise', {'Vector': g.outputs['Position'], 'Scale': 5., 'Detail': 9., 'Roughness': .75}).outputs[0]; k = n.math('ADD', n.math('MULTIPLY', n('ShaderNodeTexNoise', {'Vector': n('ShaderNodeVectorMath', {0: g.outputs['Position'], 1: (1., 1., .12)}, operation='MULTIPLY').outputs[0], 'Scale': 7., 'Detail': 14., 'Roughness': .72}).outputs[0], .30), n.math('MULTIPLY', up, 1.))
    sn = n.math('MULTIPLY', n('ShaderNodeMapRange', {0: n.math('ADD', hz, n.math('MULTIPLY', nz, .8)), 1: .95, 2: 1.35}).outputs[0], n('ShaderNodeMapRange', {0: k, 1: .60, 2: .60+.26}).outputs[0]); rock = n('ShaderNodeMapRange', {0: hz, 1: 1.3, 2: 2.0}).outputs[0]
    c = n('ShaderNodeHueSaturation', {'Color': c, 'Saturation': .9, 'Value': .62, 'Hue': .47}).outputs[0]; tree = n('ShaderNodeTexNoise', {'Vector': g.outputs['Position'], 'Scale': 55., 'Detail': 4.}).outputs[0]; c = n.mix(n('ShaderNodeMapRange', {0: hz, 1: .35, 2: .8}).outputs[0], c, n.mix(n('ShaderNodeMapRange', {0: tree, 1: .52, 2: .66}).outputs[0], (.018, .028, .020), (.13, .15, .16))); c = n.mix(rock, c, n.mix(nz, (.10, .11, .135), (.26, .27, .30))); col = n.mix(sn, c, (.74, .79, .86)); wat = n.math('LESS_THAN', hz, .0015)
    fine = n('ShaderNodeBump', {'Height': n('ShaderNodeTexNoise', {'Vector': n('ShaderNodeVectorMath', {0: g.outputs['Position'], 1: (1., 1., .15)}, operation='MULTIPLY').outputs[0], 'Scale': 6., 'Detail': 12., 'Roughness': .72}).outputs[0], 'Strength': 1., 'Distance': .5}).outputs[0]; land = n('ShaderNodeBsdfPrincipled', {'Base Color': col, 'Roughness': .85, 'Normal': fine, 'Specular IOR Level': .15})
    wn = n('ShaderNodeBump', {'Height': n('ShaderNodeTexNoise', {'Vector': g.outputs['Position'], 'Scale': 9., 'Detail': 6.}).outputs[0], 'Strength': .12, 'Distance': .02}).outputs[0]; w = n('ShaderNodeBsdfPrincipled', {'Base Color': (.006, .055, .12, 1), 'Roughness': .22, 'Normal': wn}); mx = n('ShaderNodeMixShader', {0: wat, 1: land.outputs[0], 2: w.outputs[0]}); hazed(m, n, mx, haze, 190.)
    o = terrain(DATA+'/land.npz', 'land', m, 1., (137.3, 36.7)); me = o.data; v = np.zeros(len(me.vertices)*3, np.float32); me.vertices.foreach_get('co', v); v[2::3] = np.where(v[2::3] < -.0009, 0, np.maximum(v[2::3], .004)); me.vertices.foreach_set('co', v); me.update()
    sm, sn2 = new('far sea'); hazed(sm, sn2, sn2('ShaderNodeBsdfPrincipled', {'Base Color': (.006, .055, .12, 1), 'Roughness': .3}), haze, 190.); fd.plane('sea', 900, 900, sm, (0, 465+(37.05-36.7)*110.95-15, -.004)); sea.sun(9., (math.radians(71), 0, math.radians(325)), (1., .84, .66)); cam = sea.camera((0, 0, 5), (0, 0, 0), 27); bpy.data.cameras['cam'].clip_end = 900
    ll = lambda lo, la, z: Vector(((lo-137.3)*111.32*math.cos(math.radians(36.7)), (la-36.7)*110.95, z))
    P = [ll(137.690, 36.545, 3.9), ll(137.665, 36.580, 3.75), ll(137.60, 36.615, 3.7), ll(137.50, 36.65, 3.5), ll(137.40, 36.68, 3.3)]; A = [ll(137.617, 36.623, 2.35), ll(137.590, 36.645, 2.0), ll(137.52, 36.69, 1.2), ll(137.41, 36.735, .3), ll(137.30, 36.80, 0.)]
    def cr(Q, u): u = min(max(u, 0), .9999)*(len(Q)-1); i = int(u); f = u-i; p = [Q[max(0, min(len(Q)-1, i+k))] for k in (-1, 0, 1, 2)]; return .5*((2*p[1])+(p[2]-p[0])*f+(2*p[0]-5*p[1]+4*p[2]-p[3])*f*f+(3*p[1]-p[0]-3*p[2]+p[3])*f**3)
    def go(f, t): u = .06+.94*(t/dur*.75+.25*ease(t/dur)); cam.location = cr(P, u); sea.look(cam, cr(A, u))
    return go

def boat_model():
    white = fd.plain('white', (.80, .81, .80), .35, **{'Coat Weight': .4}); blue = fd.plain('blue', (.02, .10, .28), .35); dark = fd.plain('dark', (.02, .025, .03), .5); glass = fd.plain('glass', (.03, .05, .07), .05, **{'Coat Weight': 1.}); steel = fd.plain('steel', (.5, .5, .48), .35, Metallic=.7); org = fd.plain('orange', (.85, .22, .03), .5); skin = fd.plain('hood', (.09, .10, .12), .7); buoy = fd.plain('buoy', (.95, .40, .05), .4)
    root = bpy.data.objects.new('boat', None); bpy.context.scene.collection.objects.link(root); L = 13.; nu, prof = 60, [(0, -.6), (.55, -.5), (.86, 0), (.95, .55), (1., 1.), (.965, 1.0), (.94, .72), (0, .70)]; V, F, MI = [], [], []; full = prof+[(-y, z) for y, z in prof[-2:0:-1]]; k = len(full)
    for i in range(nu):
        q = i/(nu-1); x = (q-.5)*L; w = 1.75*(1-max(0, (.42-q)/.42)**2.4)*(1-.12*q); sheer = .85*max(0, .5-q)**2*4*.55+.10*q
        for y, z in full: V.append((x-(.75*max(0, z)*max(0, .3-q)/.3), y*max(w, .03), z*(1. if z < .1 else 1.)+(sheer if z > .3 else sheer*max(0, z)*1.)))
    for i in range(nu-1):
        for j in range(k): F.append((i*k+j, (i+1)*k+j, (i+1)*k+(j+1) % k, i*k+(j+1) % k)); MI.append(1 if j in (0, 1, k-1, k-2) else 0)
    F += [tuple(range((nu-1)*k, nu*k))]; MI += [0]; h = sea.obj('hull', fd.mesh('hull', V, F, [white, blue], mi=MI)); h.parent = root
    def add(o): o.parent = root; return o
    add(fd.box('cab', (2.9, 2.1, 1.75), white, (.9, 0, 1.75), r=.12)); add(fd.box('roof', (3.3, 2.4, .12), white, (.8, 0, 2.70), r=.05)); add(fd.box('win', (2.4, 2.13, .55), glass, (.75, 0, 2.15), r=.05)); add(fd.box('win2', (2.93, 1.7, .55), glass, (.9, 0, 2.15), r=.05)); add(fd.box('stripe', (10.4, 3.62, .13), blue, (1.1, 0, .82), r=.02))
    def pole(a, b, r=.045, m=steel): a, b = Vector(a), Vector(b); d = b-a; o = fd.lathe('pole', [(r, 0), (r, d.length)], m, 10, a); o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); return add(o)
    pole((1.4, 0, 2.7), (1.4, 0, 5.3), .06); pole((1.4, -.7, 4.4), (1.4, .7, 4.4), .035); pole((1.4, 0, 5.2), (-5.6, 0, 2.0), .012); pole((1.4, 0, 5.2), (6., 0, 1.6), .012); pole((4.4, .3, .8), (4.0, .3, 4.0), .09); pole((4.0, .3, 4.0), (6.4, -.9, 4.6), .08); pole((6.4, -.9, 4.6), (6.4, -.9, 2.6), .012)
    for x in np.linspace(-5.4, -1.2, 6): pole((x, -1.35, 1.1+.5*max(0, -x-3)/2.5), (x, -1.35, 1.75+.5*max(0, -x-3)/2.5), .02)
    for x in (-3.4, .2, 3.6): b = fd.lathe('fender', [(.02, .22), (.2, .18), (.26, 0), (.2, -.18), (.02, -.22)], buoy, 20, (x, -1.86, .55)); add(b)
    men = []
    for x, y, tw, ln in ((2.95, -.55, .3, .25), (4.9, -.95, -.4, .45), (-2.6, -.4, .2, .1)):          # crew: seen from far, hooded, no faces
        g = bpy.data.objects.new('man', None); bpy.context.scene.collection.objects.link(g); g.parent = root; g.location = (x, y, .72); g.rotation_euler = (ln, 0, tw); men.append((g, ln))
        for o in (fd.lathe('legs', [(.02, 0), (.17, .02), (.19, .5), (.21, .85), (.2, 1.0)], org, 16), fd.lathe('body', [(.20, .85), (.24, 1.1), (.25, 1.32), (.16, 1.48), (.06, 1.52)], org, 16), fd.lathe('head', [(.02, 1.46), (.11, 1.50), (.135, 1.62), (.11, 1.74), (.02, 1.79)], skin, 16)): o.parent = g
        for sd in (1, -1):
            a = fd.lathe('arm', [(.075, 0), (.065, .32), (.05, .60)], org, 10, (sd*.23, 0, 1.38)); a.rotation_euler = (math.radians(118), 0, sd*.15); a.parent = g
    return root, men
def boat(dur):
    """a fishing boat at dawn off Himi; behind it the real Tateyama mountains as seen from there (61 km away, true angle and height; metres, mountains at 1/10 scale)"""
    s = sea.reset(W, H, SMP); s.view_settings.look = 'AgX - Medium High Contrast'; himi = (137.05, 36.88); az = math.atan2((36.576-himi[1])*110.95, (137.62-himi[0])*111.32*math.cos(math.radians(himi[1]))); sea.hdri(DATA+'/ph/belfast_sunset_puresky.hdr', .604, az-math.radians(9), .22)
    m, n = new('mt'); g = n('ShaderNodeNewGeometry'); hz = n('ShaderNodeSeparateXYZ', {0: g.outputs['Position']}).outputs[2]; up = n('ShaderNodeSeparateXYZ', {0: g.outputs['Normal']}).outputs[2]; nz = n('ShaderNodeTexNoise', {'Vector': g.outputs['Position'], 'Scale': .02, 'Detail': 9., 'Roughness': .7}).outputs[0]
    sn = n('ShaderNodeMapRange', {0: n.math('ADD', n.math('ADD', n.math('MULTIPLY', hz, .01), n.math('MULTIPLY', nz, .8)), n.math('MULTIPLY', up, .9)), 1: 1.7, 2: 2.5}).outputs[0]; b = n('ShaderNodeBsdfPrincipled', {'Base Color': n.mix(sn, (.035, .055, .09), (.82, .86, .95)), 'Roughness': .9, 'Specular IOR Level': .1})
    low = n('ShaderNodeMapRange', {0: hz, 1: -10., 2: 190., 3: .97, 4: .80}).outputs[0]; n('ShaderNodeOutputMaterial', {0: n('ShaderNodeMixShader', {0: low, 1: b.outputs[0], 2: n('ShaderNodeEmission', {0: n.mix(n('ShaderNodeMapRange', {0: hz, 1: 0., 2: 240.}).outputs[0], (.34, .20, .19), (.075, .075, .13))}).outputs[0]}).outputs[0]}); terrain(DATA+'/peaks.npz', 'mt', m, 100., himi, True, False)
    wm, k = new('water'); p = k('ShaderNodeNewGeometry').outputs['Position']; bp = k('ShaderNodeBump', {'Height': k('ShaderNodeTexNoise', {'Vector': k('ShaderNodeVectorMath', {0: p, 1: (1, .6, 1)}, operation='MULTIPLY').outputs[0], 'Scale': 1.3, 'Detail': 7., 'Roughness': .62}).outputs[0], 'Strength': .35, 'Distance': .16}).outputs[0]
    k('ShaderNodeOutputMaterial', {0: k('ShaderNodeBsdfPrincipled', {'Base Color': (.008, .035, .055, 1), 'Roughness': .10, 'IOR': 1.33, 'Normal': bp}).outputs[0]}); d = Vector(((137.62-himi[0])*111.32*math.cos(math.radians(himi[1])), (36.576-himi[1])*110.95, 0)).normalized(); side = Vector((d.y, -d.x, 0)); yaw = math.atan2(d.y, d.x)-math.pi/2
    fd.plane('far', 30000, 30000, wm, (0, 0, -.35)); oc = sea.obj('ocean', fd.mesh('oc', [(0, 0, 0), (1, 0, 0), (0, 1, 0)], [(0, 1, 2)], [wm])); md = oc.modifiers.new('o', 'OCEAN'); md.geometry_mode = 'GENERATE'; md.spatial_size = 60; md.resolution = md.viewport_resolution = 11; md.repeat_x, md.repeat_y = 3, 8; md.wave_scale = .55; md.wind_velocity = 7; md.choppiness = 1.1; md.wave_scale_min = .1; md.random_seed = 3
    oc.rotation_euler = (0, 0, yaw); oc.location = d*15-side*90 if False else d*20; root, men = boat_model(); lp = bpy.data.lights.new('deck', 'POINT'); lp.energy = 900; lp.color = (1., .82, .58); lp.shadow_soft_size = .12; lo = bpy.data.objects.new('deck', lp); s.collection.objects.link(lo); lo.parent = root; lo.location = (1.4, -.16, 4.62); lb = fd.lathe('bulb', [(.01, .12), (.11, .06), (.11, -.06), (.01, -.12)], fd.dry('bulb', lambda n: ((1, .9, .7), {'Emission Color': (1., .82, .55, 1), 'Emission Strength': 40.})), 14, (1.4, -.16, 4.62)); lb.parent = root; cam = sea.camera((0, 0, 4), (0, 0, 0), 52); bpy.data.cameras['cam'].clip_end = 40000; ob = bpy.data.objects
    def go(f, t):
        md.time = 2+t*1.05; j = t/dur; c = d*62+side*(3.2-6.0*j); root.location = c+Vector((0, 0, -.12+.13*math.sin(t*1.5))); root.rotation_euler = (.030*math.sin(t*1.2+1), .022*math.sin(t*1.5), yaw+.10)
        for i, (g, ln) in enumerate(men): g.rotation_euler[0] = ln+.16*math.sin(t*2.1+i*1.7)
        cam.location = Vector((0, 0, 3.4+.25*j))+d*2.5*j; sea.look(cam, d*62+side*(.4-.8*j)+Vector((0, 0, 3.0)))
    return go

def sashimi(dur):
    s = sea.reset(W, H, SMP); s.view_settings.look = 'AgX - Medium High Contrast'; sea.hdri(DATA+'/ph/brown_photostudio_02.hdr', .619, math.radians(118), .85); s.cycles.max_bounces = 6; s.cycles.diffuse_bounces = 2; fd.plane('table', 2.7, 2.7, fd.photo_mat('table', DATA+'/ph/dark_wood', 1.1), rep=3); r = np.random.default_rng(2)
    cer = fd.dry('plate', lambda n: (n.mix(n('ShaderNodeTexNoise', {'Vector': n('ShaderNodeTexCoord').outputs['Object'], 'Scale': 60., 'Detail': 6.}).outputs[0], (.012, .022, .045), (.055, .085, .13)), {'Roughness': .48, 'Coat Weight': .22, 'Coat Roughness': .2})); fd.lathe('plate', [(.001, .006), (.055, .006), (.092, .0085), (.118, .017), (.1195, .0185), (.118, .0165), (.09, .003), (.05, 0), (.001, 0)], cer)
    dk = bpy.data.objects.new('dk', fd.daikon(950, .036, .030)); dk.location = (.004, .046, .009); s.collection.objects.link(dk)
    for i, (x, y, a, z) in enumerate(((-.040, .032, .7, .024), (.030, .036, -.55, .026), (-.004, .058, .05, .034))): sea.obj('sh%d' % i, fd.shiso('shiso%d' % i, i, .062), (x, y, z), (.62, .1*(i-1), a))
    fl = fd.flesh(); N = 7
    for i in range(N): q = i-(N-1)/2; sea.obj('sl%d' % i, fd.slice_mesh(fl, i), (q*.0215, -.020+.0016*q*q, .021+.0006*i), (math.radians(34)+r.normal(0, .03), math.radians(-17), math.radians(82)-q*.055+r.normal(0, .03)))
    wn = fd.dry('wasabi', lambda n: ((.36, .50, .16), {'Roughness': .6, 'Subsurface Weight': .3, 'Subsurface Scale': .004, 'Normal': n('ShaderNodeBump', {'Height': n('ShaderNodeTexNoise', {'Vector': n('ShaderNodeTexCoord').outputs['Object'], 'Scale': 420., 'Detail': 3.}).outputs[0], 'Strength': .7, 'Distance': .002}).outputs[0]})); fd.lathe('wasabi', [(.0135, 0), (.0135, .004), (.010, .010), (.005, .015), (.0008, .017)], wn, 40, (.074, -.036, .010))
    pale = fd.plain('dish', (.80, .80, .77), .15, **{'Coat Weight': .6}); fd.lathe('dish', [(.001, .003), (.028, .004), (.043, .014), (.0455, .0165), (.044, .0175), (.040, .0125), (.026, .0065), (.001, .006)], pale, 80, (.135, -.120, 0)); fd.lathe('soy', [(.001, .0108), (.0375, .0108)], fd.plain('soy', (.018, .005, .002), .02, **{'Coat Weight': 1.}), 80, (.135, -.120, 0))
    lac = fd.plain('chop', (.20, .018, .015), .18, **{'Coat Weight': 1., 'Coat Roughness': .04}); hold = bpy.data.objects.new('hold', None); s.collection.objects.link(hold)
    for sd in (1, -1): c = fd.lathe('chop', [(.0008, 0), (.0014, .001), (.0036, .22)], lac, 20, (0, sd*.0040, -.004)); c.rotation_euler = (sd*-.028, .98, 0); c.parent = hold
    lift = sea.obj('lift', fd.slice_mesh(fl, 11, bend=.017), (-.004, 0, -.012), (math.radians(90), .10, 0)); lift.parent = hold
    fd.area((-.55, .45, .60), (0, 0, 0), .5, 9, (1., .95, .88)); fd.area((.55, .15, .45), (0, 0, 0), .35, .8, (.85, .92, 1.)); fd.area((0, -.7, .5), (0, 0, 0), .5, .5, (1, .9, .8)); cam = sea.camera((0, -.4, .3), (0, 0, 0), 58, .4, 3.2); cd = bpy.data.cameras['cam']; cd.clip_start = .01
    def go(f, t):
        j = t/dur; u = ease((t-.4)/max(1.5, dur*.55)); hold.location = (.040+.032*u, -.030-.040*u, .040+.052*u); hold.rotation_euler = (0, 0, .35+.02*math.sin(t*2)); a = -.30+.34*j; R = .60-.08*j; cam.location = (math.sin(a)*R, -math.cos(a)*R, .335-.045*j); at = Vector((.030, -.022, .030+.012*u)); sea.look(cam, at); cd.dof.focus_distance = (cam.location-Vector((.02, -.03, .03+.02*u))).length
    return go

if __name__ == '__main__':
    name, dur, a, b, st, out = sys.argv[1], float(sys.argv[2]), *map(int, sys.argv[3:6]), sys.argv[6]; os.makedirs(out, exist_ok=True); go = globals()[name](dur)
    if name not in ('plankton', 'mountain'):                       # motion blur: Cycles asks for the moments around the frame, and the handler moves everything there
        r = bpy.context.scene.render; r.use_motion_blur = True; r.motion_blur_shutter = SHUT; bpy.context.scene.render.fps = FPS
    sc = bpy.context.scene; FC = lambda s, *_: go(int(s.frame_current), max(0., (s.frame_current+s.frame_subframe)/FPS)); bpy.app.handlers.frame_change_pre.append(FC)
    for f in range(a, b, st):
        p = os.path.abspath('%s/%04d.png' % (out, f))
        if os.path.exists(p): continue
        t0 = time.time(); sc.frame_set(f); sc.render.filepath = p; bpy.ops.render.render(write_still=True); print('SEC', name, f, round(time.time()-t0, 1), flush=True)
