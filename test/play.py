# a new game from the title, played to the end by bot.py with real clicks. play.py DRIVER_PORT PAGE_URL [SECONDS]
# (leave the source alone while it runs: a reload starts the town over)
import json,os,subprocess,sys,urllib.request
port,url=sys.argv[1],sys.argv[2].rstrip('/'); secs=sys.argv[3] if len(sys.argv)>3 else '900'
def do(steps,t=110): return json.load(urllib.request.urlopen(urllib.request.Request(f'http://127.0.0.1:{port}/do',data=json.dumps({'steps':steps}).encode()),timeout=t))
do([{'goto':url+'/?fresh=1&s=0&w=clear&check=1'},{'until':'window.__river && !document.getElementById("lr-load")','timeout':60000},{'wait':3500}])
r=do([{'eval':'''JSON.stringify([...document.querySelectorAll('#lr-title button, #lr-title [role=button], .lr-title button, .lamp')].map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.x+r.width/2),Math.round(r.y+r.height/2)]}).filter(a=>a[0]>0))'''}])[0]
b=json.loads(r); print(b[:2]); do([{'click':b[0]},{'wait':7000}])
print(subprocess.run([sys.executable,'-u',os.path.join(os.path.dirname(os.path.abspath(__file__)),'bot.py'),port,secs,'run'],text=True))
print('shaders that do not compile:',do([{'eval':'JSON.stringify((() => { const r = window.__river.pipe.renderer, gl = r.getContext(); return r.info.programs.filter((p) => !gl.getProgramParameter(p.program, gl.LINK_STATUS)).map((p) => p.cacheKey.slice(-60)); })())'}])[0])
print('what the page complained of:',do([{'errors':True}])[0])
