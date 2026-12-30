"""Real heights and satellite picture of Toyama for the realistic reels -> <out dir>/peaks.npz (Tateyama, ~40 m), land.npz + land.jpg (mountains to the bay, ~60 m).
Terrain Tiles on AWS (GSI Japan and others); GSI Japan seamless photo (Landsat 8)."""
import sys, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import map_data as m
from scipy.ndimage import median_filter
def heights(z, box, step):
    a = np.asarray(m.mosaic(m.DEM, z, box), np.float32); h = a[..., 0]*256+a[..., 1]+a[..., 2]/256-32768; b = median_filter(h, 5); return np.where(np.abs(h-b) > 150, b, h)[::step, ::step].astype(np.int16)
out = sys.argv[1]; b1, b2 = (137.40, 36.30, 137.90, 36.95), (136.90, 36.38, 137.90, 37.05)
if not os.path.exists(out+'/peaks.npz'): np.savez_compressed(out+'/peaks.npz', h=heights(12, b1, 2), box=b1)
h = heights(12, b2, 1); np.savez_compressed(out+'/land.npz', h=h, box=b2); m.mosaic(m.GSI, 13, b2).save(out+'/land.jpg', quality=92); print(h.shape)
