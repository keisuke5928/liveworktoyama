"""Shot: a yellowtail (buri) swims through a shoal of sardines. usage: python scene_buri.py <first> <end> <step> <out dir> (W, H, S = size and samples)"""
import sys,time,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import bpy, math, numpy as np, fish, sea, shoal
W,H,SMP=int(os.environ.get('W',540)),int(os.environ.get('H',960)),int(os.environ.get('S',12)); a,b,step=(int(x) for x in sys.argv[1:4]); OUT=sys.argv[4]
sea.reset(W,H,SMP); sea.world(); sea.sun(); FPS=24; FR=132; r=np.random.default_rng(4)
bi=fish.skin('buri',fish.BURI); bm=sea.fish_mats('buri',bi,fish.BURI['fin']); im=sea.fish_mats('iwa',fish.skin('iwa',fish.IWASHI,1024,512),fish.IWASHI['fin'])
# buri: hero passes close to the camera, two more follow
ROUTE=[(0,1.9,.25,-.12,.6),(-.25,3.1,1.5,.50,.6),(.1,2.9,1.15,-.62,.6)]
def pos(i,t):
    o,x,y,z,sp=ROUTE[i]; t=t+o; return np.array([x-sp*2.0*t, y-.10*t+.06*math.sin(t*1.1+i), z+.10*t+.05*math.sin(t*.9+i)])
B=[fish.Fish('b%d'%i,fish.BURI,bm,150 if i==0 else 90,56 if i==0 else 32) for i in range(3)]; BO=[sea.obj('bo%d'%i,f.mesh,scale=1.0-.06*i) for i,f in enumerate(B)]
P,V,ph=shoal.simulate(850,FR,FPS,lambda t:[pos(i,t) for i in range(3)]+[pos(i,t)+np.array([.45,0,0]) for i in range(3)],box=(5.2,1.35,1.5),centre=(-2.6,1.75,.1))
K=12; I=[fish.Fish('i%d'%k,fish.IWASHI,im,34,16,4) for k in range(K)]; IO=[sea.obj('io%d'%i,I[int(ph[i]*K)].mesh,scale=.15+.05*r.random()) for i in range(len(ph))]
cam=sea.camera((0,-2.2,-.35),(0,0,.1),32)
for f in range(a,b,step):
    t=f/FPS
    for i,F in enumerate(B):
        F.swim(t*1.55+i*.37, .10*math.sin(t*.8+i)); p=pos(i,t); q=pos(i,t+.05)-p; BO[i].location=p; BO[i].rotation_euler=(.05*math.sin(t+i), math.atan2(q[2],-q[0]) , math.atan2(-q[1],-q[0]))
    for k,F in enumerate(I): F.swim(t*3.6+k/K,0)
    for i,o in enumerate(IO):
        v=V[f,i]; o.location=P[f,i]; o.rotation_euler=(0, math.atan2(v[2],math.hypot(v[0],v[1])), math.atan2(-v[1],-v[0]))
    h=pos(0,t); cx=h[0]*.86-.12; cam.location=(cx-.25+.12*t, -1.95+.05*t, -.22+.03*math.sin(t)); sea.look(cam,(cx+.02, .25, .02+.01*t)); sea.set_time(t*.55)
    s=time.time(); bpy.context.scene.render.filepath='%s/%04d.png'%(OUT,f); bpy.ops.render.render(write_still=True); print('SEC',f,round(time.time()-s,1),flush=True)
