"""Real fish for the realistic reels: a free photo (CC BY 4.0, iNaturalist) of the right species is cut out and wrapped on a body that swims.
  python photofish.py <folder with buri1.jpg, aji2.jpg, anchovy1.jpg>   writes <kind>.png (colour), <kind>_a.png (cut-out) and photofish.json
Outlines were traced by hand on the photos: body top and bottom from the nose to the tail base, then the fins."""
import sys, json, os
PHOTOS = {   # kind: photo, outline scale (points / scale + origin = pixels of the photo), author and page for the credit
 'buri': dict(file='buri1.jpg', o=(200, 820), k=1500/1300, by='りなべる (iNaturalist), CC BY 4.0', url='https://www.inaturalist.org/observations/413273375', axis=((34, 294), (1178, 275)), eye=(160, 293, 23), trim=11, spots=[(399,363,8),(713,351,6),(735,390,5),(172,380,17),(200,389,17),(228,400,12),(285,420,14),(50,296,15),(40,290,12),(60,304,9),(585,337,4),(655,325,4)],
  top=[(33,283),(70,250),(115,224),(170,197),(230,178),(310,157),(400,137),(500,122),(600,115),(700,117),(800,133),(870,150),(950,175),(1020,202),(1090,228),(1140,245),(1180,250)],
  bot=[(31,312),(70,342),(120,367),(180,392),(240,410),(320,428),(400,438),(500,449),(570,451),(660,444),(760,432),(860,413),(930,393),(1000,368),(1070,338),(1130,315),(1178,300)],
  fins=[[(645,117),(690,78),(740,45),(755,36),(768,46),(780,75),(810,105),(850,135),(930,157),(1000,183),(1060,210),(1120,235),(1150,242),(1140,255),(870,165),(700,130)],
        [(860,405),(900,438),(940,457),(955,454),(965,425),(985,400),(1030,372),(1090,338),(1150,311),(1130,305),(1000,355)],
        [(1165,250),(1205,243),(1240,220),(1290,180),(1340,153),(1400,138),(1441,137),(1445,147),(1410,175),(1370,205),(1330,240),(1310,265),(1303,280),(1312,305),(1340,335),(1380,375),(1410,410),(1439,445),(1425,449),(1380,439),(1330,409),(1285,377),(1240,334),(1205,307),(1165,300)]]),
 'aji': dict(file='aji2.jpg', o=(350, 600), k=1500/1400, by='りなべる (iNaturalist), CC BY 4.0', url='https://www.inaturalist.org/observations/67896750', axis=((50, 262), (1165, 172)), eye=(157, 247, 27),
  top=[(55,250),(80,223),(110,205),(150,180),(200,155),(260,130),(330,110),(420,95),(520,85),(620,78),(720,78),(820,87),(900,101),(960,116),(1020,136),(1080,152),(1130,155),(1165,149)],
  bot=[(48,272),(65,290),(110,322),(170,350),(230,371),(320,386),(420,395),(500,395),(560,390),(640,377),(720,361),(800,339),(870,314),(940,284),(1000,250),(1060,215),(1120,196),(1165,195)],
  fins=[[(430,96),(600,71),(750,51),(850,59),(950,81),(1020,109),(1090,143),(1120,154),(1000,135),(800,92),(620,84)],
        [(700,358),(730,368),(780,357),(850,351),(862,340),(930,312),(1000,277),(985,262),(1040,238),(1075,212),(1000,243),(870,305)],
        [(1140,154),(1200,125),(1270,90),(1340,59),(1400,46),(1418,51),(1390,90),(1340,130),(1290,155),(1270,172),(1290,195),(1350,230),(1410,261),(1428,271),(1390,269),(1310,249),(1240,224),(1180,201),(1140,195)]]),
 'anchovy': dict(file='anchovy1.jpg', o=(50, 800), k=1.2, by='りなべる (iNaturalist), CC BY 4.0', url='https://www.inaturalist.org/observations/69132005', axis=((80, 168), (1212, 815)), eye=(172, 184, 24), flip=True,
  bot=[(82,152),(120,146),(180,147),(300,154),(430,192),(530,237),(640,302),(700,350),(820,430),(920,500),(1000,560),(1070,640),(1130,692),(1190,746),(1228,790)],
  top=[(84,172),(100,188),(130,223),(190,277),(260,326),(340,367),(430,426),(520,476),(600,517),(700,577),(800,631),(900,686),(1000,736),(1080,786),(1150,826),(1195,848)],
  fins=[[(1215,770),(1300,830),(1380,891),(1423,933),(1400,920),(1340,890),(1305,880),(1330,920),(1376,973),(1330,949),(1260,899),(1185,845)]]),
}
def cut(folder):
    import cv2, numpy as np
    out = {}
    for kind, d in PHOTOS.items():
        im = cv2.imread(os.path.join(folder, d['file'])).astype(np.float32); P = lambda pts: np.array(pts, float)/d['k']+np.array(d['o'])
        a, b = P(d['axis']); v = b-a; ang = np.arctan2(v[1], v[0]); c, s = np.cos(-ang), np.sin(-ang); R = np.array([[c, -s], [s, c]]); F = np.diag([1., -1. if d.get('flip') else 1.])
        tail = max((F@R@(p-a))[0] for f in d['fins'] for p in P(f)); L = tail/1.09                              # total length = 1.09, as the coded fish
        W, H = 1840, 760; px = 1600.                                                                             # picture: s = (x-60)/1600, up = (380-y)/1600
        M = F@R*(px/L); M = np.c_[M, np.array([60, 380.])-M@a]; q = lambda pts: (P(pts)@M[:, :2].T+M[:, 2])
        col = cv2.warpAffine(im, M, (W, H), flags=cv2.INTER_CUBIC if px/L < 1.6 else cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REPLICATE)
        def smooth(pts, n=400):
            t = np.r_[0, np.cumsum(np.hypot(*np.diff(pts, axis=0).T))]; u = np.linspace(0, t[-1], n); from scipy.interpolate import PchipInterpolator as I
            return np.stack([I(t, pts[:, 0])(u), I(t, pts[:, 1])(u)], 1)
        T, B = smooth(q(d['top'])), smooth(q(d['bot'])); body = np.zeros((H, W), np.uint8); cv2.fillPoly(body, [np.r_[T, B[::-1]].round().astype(int)], 255); al = body.copy()
        for f in d['fins']: cv2.fillPoly(al, [np.round(q(f)*16).astype(int)], 255, cv2.LINE_AA, 4)
        fm = np.zeros((H, W), np.uint8)
        for f in d['fins']: cv2.fillPoly(fm, [q(f).round().astype(int)], 255)
        E = lambda m, r: cv2.erode(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2*r+1, 2*r+1)))
        inner = (E(al, d.get('trim', 8)) > 200) | ((E(al, 2) > 200) & (fm > 0))
        for x, y, r in d.get('spots', []):                                                                         # specks of sand, the fishing line in the mouth: filled from around
            c0 = (q([(x, y)])[0]).round().astype(int); cv2.circle(sp := np.zeros((H, W), np.uint8), tuple(int(z) for z in c0), int(r), 255, -1); col = cv2.inpaint(np.clip(col, 0, 255).astype(np.uint8), sp, 5, cv2.INPAINT_TELEA).astype(np.float32)
        fill = np.where(inner[..., None], col, 0); w = inner.astype(np.float32)  # push the fish colours outwards: no stones on the edge
        for r in (3, 5, 9, 17, 33, 65):
            k = (r*2+1, r*2+1); ww = cv2.GaussianBlur(w, k, 0); cc = cv2.GaussianBlur(fill*w[..., None], k, 0)/np.maximum(ww, 1e-4)[..., None]; new = (w < .5) & (ww > .02); fill[new] = cc[new]; w = np.where(new, 1, w).astype(np.float32)
        ex, ey = q([d['eye'][:2]])[0]; er = d['eye'][2]/d['k']*px/L
        cv2.imwrite(os.path.join(folder, kind+'.png'), np.clip(fill, 0, 255).astype(np.uint8)); cv2.imwrite(os.path.join(folder, kind+'_a.png'), cv2.GaussianBlur(al, (3, 3), 0))
        f = lambda C: [[round((x-60)/px, 4), round((380-y)/px, 4)] for x, y in C[::8]]
        out[kind] = dict(top=f(T), bot=f(B), eye=[(ex-60)/px, (380-ey)/px, er/px], scale=float(px/L), by=d['by'], url=d['url']); print(kind, 'px in photo per texture px', round(L/px, 2))
    json.dump(out, open(os.path.join(folder, 'photofish.json'), 'w'), indent=1, ensure_ascii=False)
if __name__ == '__main__': cut(sys.argv[1])
