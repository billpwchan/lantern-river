# a town saved by the 12-19 code (old-save.json) must open whole in the page at PAGE_URL. oldsave.py DRIVER_PORT PAGE_URL
# (in the driver's own browser: it clears that browser's storage)
import json,os,sys,urllib.request
port,url=sys.argv[1],sys.argv[2].rstrip('/')
raw=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'old-save.json')).read()
def do(st,t=100): return json.load(urllib.request.urlopen(urllib.request.Request(f'http://127.0.0.1:{port}/do',data=json.dumps({'steps':st}).encode()),timeout=t))
ready={'until':"window.__river && !document.getElementById('lr-load')",'timeout':60000}
do([{'goto':url+'/?fresh=1&title=0'},ready,{'eval':"localStorage.clear(); localStorage.setItem('denghe.save',"+json.dumps(raw)+"); 1"},{'goto':url+'/?title=0'},ready])
r=json.loads(do([{'eval':"JSON.stringify([__river.game.day,__river.town.buildings.length,!!localStorage.getItem('denghe.save')])"}])[0])
bad=json.loads(do([{'eval':'JSON.stringify((() => { const r = window.__river.pipe.renderer, gl = r.getContext(); return r.info.programs.filter((p) => !gl.getProgramParameter(p.program, gl.LINK_STATUS)).map((p) => p.cacheKey.slice(-60)); })())'}])[0])
if bad: sys.exit(f'SHADERS THAT DO NOT COMPILE: {bad}')
print('OLD SAVE OK' if r==[8,37,True] else f'OLD SAVE BROKEN {r}'); sys.exit(0 if r==[8,37,True] else 1)
