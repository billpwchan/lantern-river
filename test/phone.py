# real fingers on a phone: two strokes one after the other both light, and a drag low on the picture still moves the view.
# phone.py DRIVER_PORT PAGE_URL WIDTH (the driver's page is 390 or 844 wide). `drag` in drive.mjs is a mouse, `touch` a finger
import json,urllib.request,sys
P=sys.argv[1]; U=sys.argv[2].rstrip('/'); up=sys.argv[3]=='390'; w,h=(390,844) if up else (844,390); go=[195,571] if up else [333,171]
def do(steps,t=118): return [x for x in json.load(urllib.request.urlopen(urllib.request.Request(f'http://127.0.0.1:{P}/do',data=json.dumps({'steps':steps}).encode()),timeout=t)) if not str(x).startswith('long')]
st="(()=>{const Z=__river;return JSON.stringify(['E',Z.rig.goal.toArray().map(v=>+v.toFixed(1)),Z.game.lamps,Z.flame.eye.on])})()"
T=lambda a,b,ms=900:{'touch':[[int(w*a[0]),int(h*a[1])],[int(w*b[0]),int(h*b[1])]],'ms':ms}
r=do([{'goto':U+'/?fresh=1'},{'until':'window.__river && __river.pipe.warmed && !document.getElementById("lr-load")','timeout':90000},{'wait':1500},{'tap':go},{'wait':5000},{'eval':st},T([.2,.45],[.85,.5]),{'wait':2500},{'eval':st},T([.2,.5],[.8,.45]),{'wait':7000},{'eval':st},T([.3,.93],[.75,.9]),{'wait':600},{'eval':st},{'wait':2500},T([.7,.93],[.25,.9]),{'wait':600},{'eval':st},{'goto':'about:blank'}])
print(P,'\n'.join(x for x in r if str(x).startswith('["E')))
