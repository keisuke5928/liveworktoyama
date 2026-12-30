"""Things out of the water: ice, box, tray, plate, sashimi, boat, sea and mountains. All shapes and patterns are made by code."""
import bpy, bmesh, math, os, numpy as np
from sea import N, obj
from fish import noise, grid_faces
def dry(name, build, disp=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; m.node_tree.nodes.clear(); n = N(m.node_tree); col, kw = build(n)
    b = n('ShaderNodeBsdfPrincipled', {'Base Color': col if isinstance(col, bpy.types.NodeSocket) else (*col, 1), **kw}); n('ShaderNodeOutputMaterial', {0: b.outputs[0]}); return m
def plain(name, col, rough=.5, **kw): return dry(name, lambda n: (col, {'Roughness': rough, **kw}))
def image(name, a, srgb=True):
    h, w = a.shape[:2]; im = bpy.data.images.new(name, w, h, float_buffer=not srgb); im.colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'
    im.pixels.foreach_set(np.dstack([a[::-1, :, :3], np.ones((h, w))]).astype(np.float32).ravel()); im.pack(); return im
def mesh(name, V, F, mats, uv=None, smooth=True, mi=None):
    m = bpy.data.meshes.new(name); m.from_pydata([tuple(v) for v in V], [], F)
    for x in mats: m.materials.append(x)
    m.polygons.foreach_set('use_smooth', [smooth]*len(F))
    if mi is not None: m.polygons.foreach_set('material_index', mi)
    if uv is not None:
        l = m.uv_layers.new(name='UVMap'); idx = np.zeros(len(m.loops), int); m.loops.foreach_get('vertex_index', idx); l.data.foreach_set('uv', np.asarray(uv, np.float32)[idx].ravel())
    m.update(); return m
def bev(o, w, seg=3):
    b = o.modifiers.new('b', 'BEVEL'); b.width = w; b.segments = seg; b.limit_method = 'ANGLE'; return o
def box(name, size, mat, loc=(0,0,0), rot=(0,0,0), r=.004):
    x, y, z = (s/2 for s in size); V = [(a*x, b*y, c*z) for a in (-1,1) for b in (-1,1) for c in (-1,1)]
    F = [(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]; return bev(obj(name, mesh(name, V, F, [mat], smooth=False), loc, rot), r)
def lathe(name, prof, mat, n=96, loc=(0,0,0)):
    """prof: [(radius, z)] turned around z"""
    P = np.array(prof, float); a = np.linspace(0, 2*np.pi, n, endpoint=False); V = [(r*math.cos(t), r*math.sin(t), z) for r, z in P for t in a]; return obj(name, mesh(name, V, grid_faces(len(P), n, 0, True), [mat]), loc)
def area(loc, at, size, power, col=(1,1,1)):
    from sea import look; l = bpy.data.lights.new('a', 'AREA'); l.energy = power; l.size = size; l.color = col; o = bpy.data.objects.new('a', l); o.location = loc; bpy.context.scene.collection.objects.link(o); look(o, loc if at is None else at); return o
def room(col=(.35,.36,.38), k=.6):
    w = bpy.data.worlds.new('r'); bpy.context.scene.world = w; w.use_nodes = True; b = w.node_tree.nodes['Background']; b.inputs[0].default_value = (*col, 1); b.inputs[1].default_value = k
# ---- ice
def ice_mat(): return dry('ice', lambda n: ((.80,.91,.97), {'Roughness': .09, 'Transmission Weight': .55, 'IOR': 1.31, 'Coat Weight': .6, 'Coat Roughness': .05}))
def ice_meshes(k=9, seed=2):
    """broken flakes: hulls of random points"""
    r = np.random.default_rng(seed); out = []; mat = ice_mat()
    for i in range(k):
        bm = bmesh.new(); s = np.array([1, .55+.45*r.random(), .3+.4*r.random()])
        for p in r.normal(0, 1, (13, 3)): bm.verts.new(p/np.linalg.norm(p)*s*(.75+.35*r.random()))
        h = bmesh.ops.convex_hull(bm, input=bm.verts[:]); bmesh.ops.delete(bm, geom=list({g for g in h['geom_interior']+h['geom_unused'] if isinstance(g, bmesh.types.BMVert)}), context='VERTS')
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=.05, segments=1, affect='EDGES'); m = bpy.data.meshes.new('ice%d'%i); bm.to_mesh(m); bm.free(); m.materials.append(mat); out.append(m)
    return out
# ---- sashimi of yellowtail
def flesh():
    """one slice: pale pink with fine white lines; dark red meat along one edge"""
    H, W = 256, 640; y, x = np.mgrid[0:H, 0:W]; u, v = x/W, 1-y/H; n = noise(H, W, 8, 4, 5); n2 = noise(H, W, 60, 24, 6, 3)
    c = np.array([.93,.74,.68])[None,None]*(.88+.2*n[...,None]); w = (u*7.5 + 1.3*np.abs(v-.45)**1.3*2 + .35*n) % 1; ln = np.exp(-((w-.5)/.055)**2)*(.45+.5*n2); c = c+(np.array([.97,.86,.80])-c)*np.clip(ln,0,1)[...,None]*.8
    e = v+.10*(n-.5)+.03*np.sin(u*9); d = 1/(1+np.exp(-(e-.83)/.035)); red = np.array([.46,.060,.055])[None,None]*(.75+.5*n2[...,None]); c = c*(1-d[...,None])+red*d[...,None]
    k = 1/(1+np.exp(-(v-.965)/.008)); c = c*(1-k[...,None])+np.array([.78,.80,.82])*k[...,None]; im = image('flesh', np.clip(c,0,1)); hi = image('fleshh', np.repeat((.5+.3*n2-.25*ln)[...,None],3,2), False)
    def b(n):
        uv = n('ShaderNodeTexCoord').outputs['UV']; t = n('ShaderNodeTexImage', {0: uv}, image=im).outputs[0]; bp = n('ShaderNodeBump', {'Height': n('ShaderNodeTexImage', {0: uv}, image=hi).outputs[0], 'Strength': .25, 'Distance': .002}).outputs[0]
        return t, {'Roughness': .26, 'Normal': bp, 'Coat Weight': .5, 'Coat Roughness': .12, 'Subsurface Weight': .25, 'Subsurface Radius': (.008,.005,.004), 'Subsurface Scale': .3}
    return dry('flesh', b)
def slice_mesh(mat, seed=0, L=.062, Wd=.030, T=.0065, bend=.010):
    """a soft slab: x = length, y = width"""
    r = np.random.default_rng(seed); nu, nv = 30, 28; V = []; UV = []; a = np.linspace(0, 2*np.pi, nv, endpoint=False); wob = r.normal(0, .0012, 4)
    for i in range(nu):
        q = i/(nu-1)*2-1; s = (1-abs(q)**5)**.35 if abs(q) < 1 else .02; w = Wd*(1-.18*q)*max(s,.02)
        for t in a:
            c, z = math.cos(t), math.sin(t); y = math.copysign(abs(c)**.45, c)*w/2; h = math.copysign(abs(z)**.6, z)*T/2*max(s,.05); x = q*L/2+.10*y
            V.append((x, y, h-bend*(q*q)+wob[0]*math.sin(q*3+wob[1]*900)+.12*y*q)); UV.append((.5+.5*q, .5+y/Wd*.98))
    F = grid_faces(nu, nv, 0, True)+[tuple(range(nv))[::-1], tuple(range((nu-1)*nv, nu*nv))]; return mesh('slice', V, F, [mat], UV)
def shiso(name='shiso', seed=0, size=.05):
    """a green leaf with saw teeth and veins"""
    H = W = 256; y, x = np.mgrid[0:H, 0:W]; u, v = x/W-.5, y/H; n = noise(H, W, 10, 10, 8+seed); vein = np.exp(-(u/.008)**2)
    for k in range(6): vein = np.maximum(vein, .8*np.exp(-(((v-.1-k*.14)-np.abs(u)*.75)/.009)**2)*(np.abs(u) < .42))
    c = np.array([.07,.20,.035])[None,None]*(.7+.7*n[...,None]); c = c+(np.array([.24,.42,.14])-c)*vein[...,None]*.7; im = image(name, np.clip(c,0,1)**(1/1.6))
    mat = dry(name, lambda n: (n('ShaderNodeTexImage', {0: n('ShaderNodeTexCoord').outputs['UV']}, image=im).outputs[0], {'Roughness': .42, 'Subsurface Weight': .1, 'Subsurface Scale': .01}))
    V, UV = [], []; nu, nv = 60, 17; r = np.random.default_rng(seed)
    for i in range(nu):
        q = i/(nu-1); w = .46*math.sin(math.pi*min(1, q**.72))**.8*(1+.07*(2*((q*17) % 1)-1)); 
        for j in range(nv):
            e = j/(nv-1)*2-1; V.append((e*w*size, (q-.5)*size*1.15-abs(e)*w*size*.12, .10*size*(abs(e)*w*2)**1.5+.04*size*math.sin(q*7+e*4+seed)+.07*size*(q-.5)**2)); UV.append((.5+e*w, q))
    return mesh(name, V, grid_faces(nu, nv, 0), [mat], UV)
def daikon(n, spread, height, seed=3):
    """a heap of thin white strips"""
    cu = bpy.data.curves.new('tsuma', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = .00048; cu.bevel_resolution = 1; r = np.random.default_rng(seed)
    for _ in range(n):
        s = cu.splines.new('NURBS'); s.points.add(6); p = r.normal(0, .42, 2)*spread; a = r.random()*7; z0 = height*max(0, 1-np.hypot(*p)/spread*.8)*r.random()
        for k, q in enumerate(s.points):
            a += r.normal(0, .6); p = p+np.array([math.cos(a), math.sin(a)])*.009; q.co = (p[0], p[1], max(.001, z0+r.normal(0, .003)), 1)
        s.use_endpoint_u = True
    cu.materials.append(plain('daikon', (.93,.94,.92), .18, **{'Transmission Weight': .45, 'IOR': 1.34, 'Coat Weight': .4})); return cu
def wood(name='wood', base=(.30,.155,.07), scale=1.):
    H, W = 1024, 1024; y, x = np.mgrid[0:H, 0:W]; u, v = x/W, y/H; n = noise(H, W, 3, 7, 12); f = noise(H, W, 6, 220, 13, 2); g = .5+.5*np.sin((v*15+2.2*n)*6.28); c = np.array(base)[None,None]*(.65+.35*g[...,None]*.7+.5*f[...,None]); pl = (v*4) % 1; c *= (1-.75*np.exp(-((np.minimum(pl,1-pl))/.004)**2))[...,None]
    im = image(name, np.clip(c,0,1)**(1/2.2)); hi = image(name+'h', np.repeat((.5*f+.2*g)[...,None],3,2), False)
    def b(n):
        uv = n('ShaderNodeTexCoord').outputs['UV']; return n('ShaderNodeTexImage', {0: uv}, image=im).outputs[0], {'Roughness': .36, 'Normal': n('ShaderNodeBump', {'Height': n('ShaderNodeTexImage', {0: uv}, image=hi).outputs[0], 'Strength': .25, 'Distance': .001}).outputs[0]}
    return dry(name, b)
def plane(name, w, h, mat, loc=(0,0,0), rot=(0,0,0), rep=1): return obj(name, mesh(name, [(-w/2,-h/2,0),(w/2,-h/2,0),(w/2,h/2,0),(-w/2,h/2,0)], [(0,1,2,3)], [mat], [(0,0),(rep,0),(rep,rep*h/w),(0,rep*h/w)]), loc, rot)

def photo_mat(name, base, dark=1.):
    """a photographed surface (Poly Haven, CC0): <base>_diff / _nor_gl / _rough .jpg"""
    def b(n):
        uv = n('ShaderNodeTexCoord').outputs['UV']; im = [bpy.data.images.load(os.path.abspath(f'{base}_{k}.jpg')) for k in ('diff', 'nor_gl', 'rough')]; im[1].colorspace_settings.name = im[2].colorspace_settings.name = 'Non-Color'; t = [n('ShaderNodeTexImage', {0: uv}, image=i).outputs[0] for i in im]
        return n('ShaderNodeHueSaturation', {'Color': t[0], 'Value': dark}).outputs[0], {'Normal': n('ShaderNodeNormalMap', {'Color': t[1]}).outputs[0], 'Roughness': t[2]}
    return dry(name, b)
