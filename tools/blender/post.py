"""Film look for sea frames: light shafts, drifting specks, soft glow, vignette, grain. usage: post.py <in dir> <out dir>"""
import sys, glob, os, numpy as np
from PIL import Image, ImageFilter
from multiprocessing import Pool
def one(a):
    f, out = a; k = int(os.path.basename(f)[:-4]); t = k/24; im = Image.open(f).convert('RGB'); W, H = im.size; x = np.asarray(im, np.float32)/255; yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); sx, sy = .62*W, -.35*H
    an = np.arctan2(xx-sx, yy-sy); R = np.hypot(xx-sx, yy-sy)/H; s = sum(a*np.sin(an*w+p+t*v) for a, w, p, v in ((1,17,0,.5),(.8,29,2,-.4),(.6,47,4,.7),(.4,83,1,-.9))); s = np.clip(s/2.8*.5+.42, 0, 1)**2.6*np.clip(1.25-R, 0, 1)**1.5
    x = 1-(1-x)*(1-s[...,None]*np.array([.20,.42,.46])*.62)
    r = np.random.default_rng(7); sp = Image.new('L', (W, H)); px = np.zeros((H, W), np.float32)
    for i in range(150):
        a, b, z, p = r.random(4); u = int((a+.05*np.sin(t*.7+p*9)+t*.035*(1+z))%1*W); v = int((b+t*.012*(1+z)+.01*np.sin(t+p*7))%1*H); q = 1+int(z**5*4*W/540); px[max(0,v-q):v+q, max(0,u-q):u+q] += (.22 if q > 2 else .45)*(.4+.6*p)
    px = np.asarray(Image.fromarray((np.clip(px,0,1)*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.6*W/540)), np.float32)/255; x = 1-(1-x)*(1-px[...,None]*np.array([.7,.95,1.])*.8)
    gl = np.asarray(Image.fromarray((np.clip(x-.55,0,1)*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(W/40)), np.float32)/255; x = x+gl*.6
    vg = 1-.34*(((xx/W-.5)/.62)**2+((yy/H-.5)/.75)**2)**1.2; x = x*vg[...,None]+np.random.default_rng(k).normal(0,.011,(H,W,1)); Image.fromarray((np.clip(x,0,1)*255).astype(np.uint8)).save(os.path.join(out, os.path.basename(f)))
if __name__ == '__main__':
    i, o = sys.argv[1:3]; os.makedirs(o, exist_ok=True); fs = [f for f in sorted(glob.glob(i+'/*.png')) if not os.path.exists(o+'/'+os.path.basename(f))]
    with Pool(4) as p: p.map(one, [(f, o) for f in fs], 4)
