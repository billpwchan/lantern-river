# every house in town, asked for by a wish in turn: are its lamps in sight when the eye has come; which ones took the
# shut-in view. views.py DRIVER_PORT PAGE_URL
import json,urllib.request,sys
def do(steps,t=118): return [x for x in json.load(urllib.request.urlopen(urllib.request.Request(f'http://127.0.0.1:{sys.argv[1]}/do',data=json.dumps({'steps':steps}).encode()),timeout=t)) if not str(x).startswith('long')]
js='''(async()=>{const Z=__river,f=Z.flame,out=[],ids=[...f.sites.keys()];Z.setTool(null);await new Promise(r=>setTimeout(r,800));for(const id of ids){const S=f.sites.get(id);if(!S.nodes.some(n=>!n.post))continue;f.look([id]);await new Promise(r=>setTimeout(r,2500));const [a,b]=f.seen(id);out.push([id,S.kind,a,b,f.eye.peek?.S===S?1:0])}return JSON.stringify(out)})()'''
r=do([{'goto':sys.argv[2].rstrip('/')+'/?fresh=1&title=0&check=1&s=0&w=clear&h=20.5'},{'until':'window.__river && __river.pipe.warmed && !document.getElementById("lr-load")','timeout':90000},{'eval':'1'},{'wait':1000},{'eval':js},{'goto':'about:blank'}])
o=[json.loads(x) for x in r if str(x).startswith('[[')][0]; print(len(o),'houses; none of their lamps seen:',[q for q in o if q[2]==0]); print('shut-in view:',[q for q in o if q[4]]); print('fewest seen:',sorted(o,key=lambda q:q[2]/q[3])[:6])
