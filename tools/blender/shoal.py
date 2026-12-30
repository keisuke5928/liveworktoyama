"""Shoal of small fish: each frame every fish follows its neighbours, keeps a distance and flees from the big fish."""
import numpy as np
from scipy.spatial import cKDTree
def simulate(n, frames, fps, hunters, box=(3.2,1.6,1.5), centre=(0,1.0,.1), speed=.55, seed=1, warm=60):
    """hunters(t) -> list of positions; returns positions and headings [frame, n, 3]"""
    r = np.random.default_rng(seed); P = np.array(centre)+ (r.random((n,3))-.5)*2*np.array(box); V = np.tile([-speed,0,0],(n,1))+r.normal(0,.06,(n,3)); out = []; dt = 1/fps; ph = r.random(n)
    for k in range(-warm, frames):
        t = max(k,0)/fps; d, j = cKDTree(P).query(P, 9); d, j = d[:,1:], j[:,1:]; w = (d < .38)/np.maximum((d < .38).sum(1,keepdims=True),1); has = w.any(1)[:,None]; D = P[:,None]-P[j]
        F = 1.8*((w[...,None]*V[j]).sum(1)-V)*has + .5*((w[...,None]*P[j]).sum(1)-P)*has + ((D/np.maximum(d,.01)[...,None])*np.clip(.21-d,0,1)[...,None]).sum(1)*30
        F += .9*(np.array([-speed,0,0])-V) - .5*np.sign(P-np.array(centre))*np.maximum(np.abs(P-np.array(centre))-np.array(box),0)*np.array([0,3,3]) + .25*np.stack([0*ph,np.sin(P[:,0]*2+t*1.3),np.cos(P[:,0]*1.7+t)],1)
        for h in hunters(t):
            e = P-np.array(h); L = np.linalg.norm(e,axis=1); F += (e/L[:,None])*(np.clip(.85-L,0,1)**1.2*22)[:,None]
        F += r.normal(0,.9,(n,3)); V += F*dt; s = np.linalg.norm(V,axis=1); V *= (np.clip(s,.35,2.2)/s)[:,None]; P = P+V*dt
        if k >= 0: out.append((P.copy(), V.copy()))
    return np.array([o[0] for o in out]), np.array([o[1] for o in out]), ph
