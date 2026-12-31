"""Bring one still picture to life for a realistic reel, for $0: moving water, a rocking boat, a lifted slice, a slow camera.
  python living.py <shot> <picture> <frames> <out dir>      shots: boat, sashimi, tateyama"""
import sys, os, math, numpy as np, cv2
from multiprocessing import Pool
W, H, FPS = 1080, 1920, 24
ease = lambda x: (lambda t: t*t*(3-2*t))(min(1., max(0., x)))
def poly(pts, soft, size):
    m = np.zeros((size[1], size[0]), np.uint8); cv2.fillPoly(m, [(np.array(pts)*np.array(size)).round().astype(int)], 255); return cv2.GaussianBlur(m, (0, 0), soft).astype(np.float32)/255
def waves(X, D, t, seed, k=1.):
    """sum of travelling ripples; D = 0 at the horizon, 1 at the bottom: near waves are long and slow"""
    r = np.random.default_rng(seed); z = 1/(D+.06); out = 0
    for i in range(9):
        a, b, p, q = r.normal(0, 1), r.uniform(.6, 2.2), r.uniform(0, 6.3), r.uniform(.8, 1.9); f = 2.2+1.1*i; out = out+np.sin((X-.5)*z*f*(.35+.3*a)*k+z*f*1.7*b*k+t*(1.3+.45*i)*q+p)/(1+.35*i)
    return out/3.2
def zoom(X, Y, z, cx, cy): return (X-cx)/z+cx, (Y-cy)/z+cy
def frame(a):
    shot, path, n, out, f = a; p = os.path.join(out, '%04d.png' % f)
    if os.path.exists(p): return
    im = cv2.imread(path).astype(np.float32); h, w = im.shape[:2]; t = f/FPS; j = f/max(1, n-1); Y, X = np.mgrid[0:H, 0:W].astype(np.float32); X = (X+.5)/W; Y = (Y+.5)/H; gain = 1.
    if w/h > W/H: X0, wx = .5, h*W/H/w                                                     # crop to 9:16
    else: X0, wx = .5, 1.
    if shot == 'boat':
        hz = .479; X, Y = zoom(X, Y, 1.03+.07*j, .5, hz); X = X+.012*(j-.5); D = np.clip((Y-hz)/(1-hz), 0, 1)
        B = cv2.remap(poly([(-.05, .575), (.02, .55), (.10, .52), (.40, .47), (.52, .37), (.56, .37), (.66, .44), (.80, .425), (.88, .43), (.90, .55), (.89, .605), (.70, .617), (.05, .617), (-.05, .60)], 14, (540, 960)), X*540, Y*960, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        rk = .0065*math.sin(t*1.25); by = .0016*math.sin(t*1.7+1); dx = (Y-.60)*-rk*1.77; dy = (X-.45)*rk*.5625+by
        A = D**.8*(1-B); wy, wx2 = waves(X, D, t, 3), waves(X, D, t, 8, 1.4); hl = (Y < hz)
        for cx in (.287, .652, .75): k = np.exp(-(((X-cx)/.022)**2+((Y-.533)/.022)**2)); dx = dx+k*.0030*math.sin(t*1.9+cx*20); dy = dy+k*.0014*math.sin(t*2.3+cx*31)      # the crew shift their weight
        X = X+B*dx+A*(.0105*wx2)+hl*(1-B)*np.clip((hz-.10-Y)*5, 0, 1)*.006*(j-.5); Y = Y+B*dy+A*.0085*wy; gain = 1+A*.16*np.clip(waves(X, D, t*1.5, 21, 2.3), -1, 1)
    elif shot == 'sashimi':
        X, Y = zoom(X, Y, 1.02+.13*ease(j*1.05), .60, .46); u = ease((t-.3)/3.2)
        S = cv2.remap(poly([(.56, .50), (.555, .43), (.59, .37), (.70, .37), (.84, .36), (.97, .27), (1.06, .27), (1.06, .36), (.96, .42), (.95, .50), (.75, .515)], 13, (540, 960)), X*540, Y*960, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        rot = .05*u+.006*math.sin(t*2.1); cx, cy = 1.0, .33; X, Y = X+S*(-.010*u-(Y-cy)*rot*1.77), Y+S*(.024*u+.0012*math.sin(t*2.7)+(X-cx)*rot*.5625)
    elif shot == 'tateyama':                                                                # the owner's own photo of Uchikawa and Tateyama
        hz = .735; X, Y = zoom(X, Y, 1.16+.55*ease(j*.9+.05), .54, .60); D = np.clip((Y-hz)/(1-hz), 0, 1); edge = np.clip((X-(.30-.27*D))*14, 0, 1)*np.clip((.80+.25*D-X)*14, 0, 1); A = D**.7*edge*(Y > hz)
        wy = waves(X, D, t, 5); X, Y = X+A*.006*waves(X, D, t, 9, 1.3), Y+A*.006*wy; gain = 1+A*.07*np.clip(wy, -1, 1)
    else:                                                                                   # any other picture: a slow push in with a hand-held drift
        k = sum(map(ord, shot)); d = 1 if k % 2 else -1; X, Y = zoom(X, Y, 1.05+.10*ease(j), .5+.12*d, .42) if not shot.startswith('card') else zoom(X, Y, 1.0+.03*j, .5, .5);  # card… = whole photos in frames, nothing may be cut
        X = X+d*.010*(j-.5)+.0016*math.sin(t*1.1+k); Y = Y+.0013*math.sin(t*1.5+k*2)
    o = cv2.remap(im, ((X-.5)*wx+X0)*w-.5, Y*h-.5, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    if not np.isscalar(gain): o = o*gain[..., None]
    o += np.random.default_rng(f).normal(0, 2.2, (H, W, 1)); cv2.imwrite(p, np.clip(o, 0, 255).astype(np.uint8))
if __name__ == '__main__':
    shot, path, n, out = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4]; fs = range(n) if len(sys.argv) < 6 else map(int, sys.argv[5].split(',')); os.makedirs(out, exist_ok=True); cv2.setNumThreads(1)
    with Pool(2) as p: p.map(frame, [(shot, path, n, out, f) for f in fs], 1)
