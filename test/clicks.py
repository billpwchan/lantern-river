# what a click would choose, all over the picture, and who can be clicked: green rings are people it reaches, purple
# ones people it does not (hidden, one hopes), the letters are the building each spot belongs to (purple: a bridge).
# python3 clicks.py DRIVER_PORT URL OUT.jpg [x z yaw dist]
import json, shutil, sys, urllib.request
port, url, out = sys.argv[1:4]
x, z, yaw, dist = (list(map(float, sys.argv[4:8])) + [-14, -3, 1.4, 45][len(sys.argv[4:8]):])
JS = """(()=>{const Z=__river,V=Z.THREE.Vector3,put=(x,y,css,t='')=>{const e=document.createElement('div');e.textContent=t;e.style.cssText=`position:fixed;z-index:9999;left:${x}px;top:${y}px;`+css;document.body.append(e)};
for(let x=20;x<innerWidth;x+=30)for(let y=120;y<innerHeight-60;y+=30){const h=Z.game.pick(x,y);if(h?.kind==='building')put(x-8,y-7,`font:600 11px monospace;text-shadow:0 0 3px #000;color:${h.rec.type==='bridge'?'#f0f':'#ff0'}`,h.rec.id)}
for(const k of Z.flame.sites.keys())for(let i=0;i<6;i++){const p=Z.life.where(k+'.'+i);if(!p)continue;const e=new V(p.x,p.y-.45,p.z);if(e.distanceTo(Z.camera.position)>75)continue;e.project(Z.camera);if(e.z>1||Math.abs(e.x)>.95||Math.abs(e.y)>.9)continue;
const x=(e.x+1)/2*innerWidth,y=(1-e.y)/2*innerHeight;put(x-9,y-9,`width:18px;height:18px;border-radius:50%;border:2px solid ${Z.game.pick(x,y)?.kind==='person'?'#0f0':'#f0f'}`)}return 1})()"""
steps = [{'goto': url + '/?fresh=1&title=0&check=1&s=0&w=clear&h=10'}, {'until': 'window.__river && !document.getElementById("lr-load")', 'timeout': 80000},
         {'eval': f"(()=>{{__river.flame.load(null);const r=__river.rig;r.goal.x={x};r.goal.z={z};r.yawGoal={yaw};r.distGoal={dist};return 1}})()"}, {'wait': 6000},
         {'eval': JS}, {'wait': 80}, {'shot': 'clicks'}, {'goto': 'about:blank'}]
r = json.load(urllib.request.urlopen(urllib.request.Request(f'http://127.0.0.1:{port}/do', data=json.dumps({'steps': steps}).encode()), timeout=118))
shutil.copy(next(s for s in r if str(s).endswith('.png')), out)
