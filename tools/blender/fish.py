"""Fish for the realistic reels, made only with code (no downloaded models, no AI pictures).
A fish is a lofted body + fins + eyes in (s, side, up) coordinates; swim() bends it along its spine each frame."""
import bpy, numpy as np, math

def curve(pts, x):
    """smooth curve through points (monotone cubic)"""
    p = np.array(pts, float); X, Y = p[:, 0], p[:, 1]; h = np.diff(X); d = np.diff(Y) / h
    m = np.zeros_like(Y); m[1:-1] = np.where(d[:-1] * d[1:] > 0, 2 * d[:-1] * d[1:] / (d[:-1] + d[1:] + 1e-12), 0); m[0], m[-1] = d[0] * 1.6, d[-1]
    i = np.clip(np.searchsorted(X, x) - 1, 0, len(h) - 1); t = (x - X[i]) / h[i]
    return (2*t**3-3*t**2+1)*Y[i] + (t**3-2*t**2+t)*h[i]*m[i] + (-2*t**3+3*t**2)*Y[i+1] + (t**3-t**2)*h[i]*m[i+1]

def noise(h, w, fx, fy, seed, octv=4):
    r = np.random.default_rng(seed); out = np.zeros((h, w)); amp = 1
    for _ in range(octv):
        g = r.random((fy + 2, fx + 2)); y = np.linspace(0, fy, h); x = np.linspace(0, fx, w); yi, xi = y.astype(int), x.astype(int)
        ty, tx = (y - yi)[:, None], (x - xi)[None]; ty = ty*ty*(3-2*ty); tx = tx*tx*(3-2*tx)
        a = g[yi][:, xi]; b = g[yi][:, xi+1]; c = g[yi+1][:, xi]; d = g[yi+1][:, xi+1]
        out += amp * ((a*(1-tx)+b*tx)*(1-ty) + (c*(1-tx)+d*tx)*ty); amp *= .5; fx *= 2; fy *= 2
    return out / out.max()

BURI = dict(
    top=[(0,.010),(.02,.036),(.06,.061),(.12,.084),(.2,.1),(.34,.118),(.5,.112),(.66,.082),(.8,.044),(.89,.02),(.94,.019),(1,.022)],
    bot=[(0,.010),(.02,.030),(.06,.052),(.12,.074),(.2,.092),(.34,.118),(.5,.116),(.66,.084),(.8,.042),(.89,.018),(.94,.017),(1,.02)],
    wid=[(0,.005),(.02,.024),(.06,.04),(.12,.055),(.2,.071),(.34,.082),(.5,.077),(.66,.055),(.8,.028),(.89,.014),(.94,.009),(1,.004)],
    back=(.010,.026,.036), flank=(.62,.68,.68), belly=(.90,.90,.88), stripe=(.62,.47,.13), fin=(.17,.155,.085), eye=(.080,.013,.0150), scale=150, amp=.075)
IWASHI = dict(
    top=[(0,.004),(.05,.03),(.15,.058),(.35,.078),(.55,.07),(.75,.042),(.88,.02),(1,.024)],
    bot=[(0,.004),(.05,.03),(.15,.066),(.35,.092),(.55,.082),(.75,.045),(.88,.02),(1,.022)],
    wid=[(0,.003),(.05,.022),(.15,.04),(.35,.05),(.55,.044),(.75,.026),(.88,.012),(1,.004)],
    back=(.012,.05,.10), flank=(.62,.70,.74), belly=(.88,.9,.9), stripe=None, fin=(.35,.42,.45), eye=(.075,.016,.016), scale=70, amp=.09)

ANCHOVY = dict(IWASHI, bot=[(0,.004),(.05,.02),(.15,.05),(.35,.072),(.55,.066),(.75,.04),(.88,.02),(1,.022)], back=(.015,.06,.10), flank=(.66,.72,.74), eye=(.055,.02,.017), dots=False)
AJI = dict(
    top=[(0,.005),(.03,.034),(.1,.085),(.2,.125),(.36,.146),(.55,.115),(.72,.060),(.86,.022),(.94,.018),(1,.02)],
    bot=[(0,.005),(.03,.03),(.1,.078),(.2,.115),(.36,.138),(.55,.112),(.72,.057),(.86,.02),(.94,.017),(1,.02)],
    wid=[(0,.004),(.03,.02),(.1,.042),(.2,.058),(.36,.064),(.55,.05),(.72,.03),(.86,.02),(.94,.012),(1,.004)],
    back=(.035,.055,.042), flank=(.66,.66,.60), belly=(.88,.88,.87), stripe=None, fin=(.42,.38,.18), eye=(.10,.028,.024), scale=110, amp=.08, dots=False, scute=True)

def skin(name, k, W=2048, H=1024):
    """painted skin: u = nose to tail, v = belly (0) to back (1); returns colour and height images"""
    v, u = np.mgrid[0:H, 0:W]; v = v / (H-1); u = u / (W-1); n = noise(H, W, 14, 6, 3); n2 = noise(H, W, 90, 40, 4, 3)
    sm = lambda a, b, x: (lambda t: t*t*(3-2*t))(np.clip((x-a)/(b-a), 0, 1))
    line = .56 + .05*(u-.3)                                    # where the side turns to the back
    c = np.array(k['belly'])[None,None] + (np.array(k['flank'])-np.array(k['belly']))[None,None]*sm(.18,.5,v+.06*(n-.5))[...,None]
    b = sm(line-.02, line+.13, v+.05*(n-.5))[...,None]; c = c*(1-b) + np.array(k['back'])[None,None]*(.75+.6*n[...,None])*b
    if k['stripe']:
        st = np.exp(-((v-line+.005)/.021)**2) * sm(.02,.12,u); c = c*(1-.72*st[...,None]) + np.array(k['stripe'])[None,None]*.72*st[...,None]
    elif k.get('dots', True):                                   # sardine: a row of dark spots
        for i in range(8):
            c *= 1 - .75*np.exp(-(((u-.27-i*.062)/.009)**2 + ((v-.52)/.028)**2))[...,None]
    if k.get('scute'):                                          # horse mackerel: a row of hard plates along the side, a dark spot behind the gill
        ln = .56+.07*(1-sm(.38,.55,u))-.0*u; q = np.exp(-((v-ln)/.022)**2)*sm(.24,.3,u); c = c*(1-.5*(q*(.5+.5*np.sin(u*900)))[...,None])+np.array([.75,.74,.62])*.25*q[...,None]; c *= 1-.8*np.exp(-(((u-.245)/.012)**2+((v-.62)/.035)**2))[...,None]
    N = k['scale']; row = v*N*.42; off = (np.floor(row) % 2)*.5; fx = (u*N+off) % 1 - .5; fy = row % 1 - .5
    sc = np.clip(1-(fx**2+fy**2)*2.6, 0, 1); body = sm(.23,.27,u); c *= (1 - .16*(1-sc)*body)[...,None]; c *= (.9+.2*n2)[...,None]
    cell = np.random.default_rng(9).random((1024, 1024))[(np.floor(row) % 1024).astype(int), (np.floor(u*N+off) % 1024).astype(int)]; c *= (1+.22*(cell-.5)*body)[...,None]; height = .5 + .22*sc*body + .12*n2 + .10*cell*sc*body
    if k['stripe']:                                             # soft clouds of grey on the side, darker cheek and jaw lines
        m = noise(H, W, 26, 12, 21); c *= (1-.22*np.clip(m-.45, 0, 1)*2.*sm(.25,.6,v))[...,None]; hd = 1-sm(.19,.24,u); c *= (1-.20*hd*np.clip(noise(H, W, 40, 14, 22)-.35, 0, 1)*2)[...,None]
        jaw = np.exp(-((u-.115-.10*(v-.40)**2)/.0028)**2)*sm(.22,.30,v)*(1-sm(.44,.50,v)); c *= (1-.45*jaw)[...,None]
    gill = u - (.225 - .055*((v-.47)/.34)**2); g = np.exp(-(gill/.0035)**2)*sm(.12,.24,v)*(1-sm(.60,.74,v)); g2 = np.exp(-((gill+.035)/.002)**2)*sm(.2,.3,v)*(1-sm(.62,.7,v))*.6
    c *= (1-.72*np.clip(g+g2,0,1))[...,None]; height -= .4*g+.15*g2
    mouth = np.exp(-((v-(.47-1.5*u))/.014)**2)*(1-sm(.070,.082,u)); c *= (1-.8*mouth)[...,None]; height -= .4*mouth
    c = np.clip(c, 0, 1)
    out = []
    for nm, a, cs in ((name+'_c', c, 'sRGB'), (name+'_h', np.repeat(height[...,None],3,2), 'Non-Color')):
        im = bpy.data.images.new(nm, W, H, float_buffer=(cs != 'sRGB')); im.colorspace_settings.name = cs
        a = np.where(a <= .0031308, a*12.92, 1.055*np.maximum(a,1e-6)**(1/2.4)-.055) if cs == 'sRGB' else a
        im.pixels.foreach_set(np.dstack([a, np.ones((H,W))]).astype(np.float32).ravel()); im.pack(); out.append(im)
    return out

def grid_faces(nu, nv, base, wrap=False):
    f = []
    for i in range(nu-1):
        for j in range(nv if wrap else nv-1):
            f.append((base+i*nv+j, base+(i+1)*nv+j, base+(i+1)*nv+(j+1)%nv, base+i*nv+(j+1)%nv))
    return f

class Fish:
    """kind: BURI / IWASHI; build once, then mesh.swim(phase, turn)"""
    def __init__(s, name, k, mats, nu=150, nv=56, fin=16):
        s.k = k; V = []; F = []; UV = []; M = []
        u = np.linspace(0,1,nu)**1.25*.965; u[-1] = .965; t, b, w = (curve(k[q], u) for q in ('top','bot','wid'))
        a = np.linspace(0, 2*np.pi, nv, endpoint=False)
        for i in range(nu):
            z = np.sin(a); y = np.cos(a); zz = np.where(z > 0, t[i]*np.abs(z)**1.0, -b[i]*np.abs(z)**.95); yy = np.sign(y)*w[i]*np.abs(y)**.86
            V += [(u[i], yy[j], zz[j]) for j in range(nv)]; UV += [(u[i], .5+.5*np.sin(a[j])) for j in range(nv)]
        F += grid_faces(nu, nv, 0, True); M += [0]*len(F)
        def fin_sheet(root, tip, n=fin, m=8, side=0., spread=0., jag=0.):
            """root, tip: functions 0..1 -> (s, up); side: distance from the middle"""
            base = len(V)
            for i in range(n*3):
                q = i/(n*3-1); r0, r1 = np.array(root(q)), np.array(tip(q)); r1 = r1 - jag*abs(math.sin(q*n*math.pi))*(r1-r0)*.12
                for j in range(m):
                    e = j/(m-1); p = r0+(r1-r0)*e; V.append((p[0], side+math.copysign(spread*e**.8, side) if side else 0., p[1])); UV.append((q*n, e))
            f = grid_faces(n*3, m, base); F.extend(f); M.extend([1]*len(f))
        T = lambda x: float(curve(k['top'], np.array([x]))[0]); B = lambda x: float(curve(k['bot'], np.array([x]))[0]); Wd = lambda x: float(curve(k['wid'], np.array([x]))[0])
        big = k['stripe'] is not None
        # tail: two swept lobes
        for sg in (1, -1):
            fin_sheet(lambda q, sg=sg: (.935+.03*q, sg*.018*(1-q)), lambda q, sg=sg: (1.10-.095*q**.55 , sg*(.135*(1-q)**1.25+.002)), jag=.25)
        if big:
            fin_sheet(lambda q: (.40+.47*q, T(.40+.47*q)*.97), lambda q: (.45+.45*q, T(.40+.47*q)+.034*(1-q)**2.2*min(1,q*9+.25)+.012), n=30, jag=.4)
            fin_sheet(lambda q: (.31+.07*q, T(.31+.07*q)*.97), lambda q: (.335+.07*q, T(.31+.07*q)+.018*math.sin(math.pi*min(1,q+.15))), n=6, jag=.6)
            fin_sheet(lambda q: (.60+.27*q, -B(.60+.27*q)*.97), lambda q: (.64+.26*q, -B(.60+.27*q)-.032*(1-q)**2.2*min(1,q*9+.25)-.01), n=20, jag=.4)
        else:
            fin_sheet(lambda q: (.42+.12*q, T(.42+.12*q)*.97), lambda q: (.47+.10*q, T(.42+.12*q)+.055*(1-q)+.008), n=10, jag=.3)
            fin_sheet(lambda q: (.74+.10*q, -B(.74+.10*q)*.97), lambda q: (.76+.10*q, -B(.74+.10*q)-.016), n=8, jag=.3)
        for sd in (1, -1):
            fin_sheet(lambda q: (.245+.012*q, -.018-.022*q), lambda q: (.245+.118*(1-q*.62), -.028-.055*q), n=12, side=sd*Wd(.25)*.97, spread=.022, jag=.3)
            fin_sheet(lambda q: (.30+.02*q, -B(.31)*.9), lambda q: (.385-.03*q, -B(.31)-.034*(1-q*.5)), n=8, side=sd*.02, spread=.012, jag=.3)
        # eyes
        ex, ez, er = k['eye']
        for sd in (1, -1):
            base = len(V); n = 28; y0 = Wd(ex)*.90
            for i in range(n):
                th = i/(n-1)*math.pi*.5
                for j in range(n):
                    p = j/n*2*math.pi; r = er*math.sin(th); V.append((ex+r*math.cos(p), sd*(y0+er*.42*math.cos(th)), ez+r*math.sin(p))); UV.append((math.sin(th), 0))
            f = grid_faces(n, n, base, True); F.extend(f); M.extend([2]*len(f))
        s.V = np.array(V, float); s.mesh = bpy.data.meshes.new(name); s.mesh.from_pydata(s.V.tolist(), [], F)
        for m in mats: s.mesh.materials.append(m)
        s.mesh.polygons.foreach_set('material_index', M); s.mesh.polygons.foreach_set('use_smooth', [True]*len(F))
        l = s.mesh.uv_layers.new(name='UVMap'); idx = np.zeros(len(s.mesh.loops), int); s.mesh.loops.foreach_get('vertex_index', idx); l.data.foreach_set('uv', np.array(UV, np.float32)[idx].ravel())
        s.swim(0, 0)
    def swim(s, phase, turn=0., amp=1.):
        """phase in tail beats; turn = body bend (+ left). The nose looks along -X."""
        q = np.linspace(0, 1.15, 200); A = s.k['amp']*amp*(.12 + .1*q + .95*q**2.2); y = A*np.sin(2*np.pi*(q*1.05-phase)) + turn*(q-.3)**2
        y -= np.interp(.3, q, y); x = np.cumsum(np.r_[0, np.sqrt(np.maximum(1e-9, np.diff(q)**2-np.diff(y)**2))]); dx, dy = np.gradient(x), np.gradient(y); L = np.hypot(dx, dy); nx, ny = -dy/L, dx/L
        S, Y, Z = s.V.T; f = lambda a: np.interp(S, q, a); P = np.stack([f(x)-.4+Y*f(nx), f(y)+Y*f(ny), Z], 1)
        s.mesh.vertices.foreach_set('co', P.astype(np.float32).ravel()); s.mesh.update()

class PhotoFish(Fish):
    """a real fish (photofish.py) on a body: the side view is the photo, the thickness comes from the coded fish"""
    def __init__(s, name, k, info, mats, nu=150, nv=56, fin=16):
        s.k = k; V = []; F = []; UV = []; M = []; uv = lambda x, z: ((60+1600*x)/1840, 1-(380-1600*z)/760)
        T, B = np.array(info['top']), np.array(info['bot']); x0 = max(T[0, 0], B[0, 0]); x1 = min(T[-1, 0], B[-1, 0]); u = x0+(x1-x0)*np.linspace(0, 1, nu)**1.25
        t, b = np.interp(u, T[:, 0], T[:, 1]), np.interp(u, B[:, 0], B[:, 1]); w = .85*curve(k['wid'], np.clip(u, 0, 1)); w = w*np.clip((x1-u)/.16, .02, 1)**.8; a = np.linspace(0, 2*np.pi, nv, endpoint=False); e = np.clip((u-x0)/.012, 0, 1)**.5; mid = (t+b)/2; h = (t-b)/2*(.35+.65*e)
        for i in range(nu):
            z = mid[i]+h[i]*np.sin(a); y = np.sign(np.cos(a))*w[i]*np.abs(np.cos(a))**.86; V += [(u[i], y[j], z[j]) for j in range(nv)]; UV += [uv(u[i], mid[i]+(z[j]-mid[i])*.985) for j in range(nv)]
        F += grid_faces(nu, nv, 0, True); M += [0]*len(F); n0 = len(V); X = np.linspace(-.02, 1.10, nu); Z = np.linspace(-.2, .2, 14)
        for x in X:
            for z in Z: V.append((x, 0, z)); UV.append(uv(x, z))
        f = grid_faces(nu, 14, n0); F += f; M += [1]*len(f)                                                     # fins and tail: a flat sheet with the cut-out
        s.V = np.array(V, float); s.mesh = bpy.data.meshes.new(name); s.mesh.from_pydata(s.V.tolist(), [], F)
        for m in mats: s.mesh.materials.append(m)
        s.mesh.polygons.foreach_set('material_index', M); s.mesh.polygons.foreach_set('use_smooth', [True]*len(F)); l = s.mesh.uv_layers.new(name='UVMap'); idx = np.zeros(len(s.mesh.loops), int); s.mesh.loops.foreach_get('vertex_index', idx)
        l.data.foreach_set('uv', np.array(UV, np.float32)[idx].ravel()); s.swim(0, 0)
