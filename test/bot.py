# plays on from wherever the town stands, the way a person does: reads the wish, clicks it, does what it asks with the
# pointer. bot.py PORT SECONDS TAG (play.py starts it on a new game)
import json,os,sys,time,urllib.request
port,secs,tag=sys.argv[1],float(sys.argv[2]),sys.argv[3]
def do(steps,t=70):
    return json.load(urllib.request.urlopen(urllib.request.Request(f'http://127.0.0.1:{port}/do',data=json.dumps({'steps':steps}).encode()),timeout=t))
def ev(s): r=do([{'eval':s}]); 
def J(s):
    r=do([{'eval':'JSON.stringify('+s+')'}])[0]
    try: return json.loads(r)
    except Exception: return r
do([{'eval':open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'next.js')).read()+''';
window.__proj=(p,y=1.2)=>{const v=__river.camera.position.clone().set(p.x,y,p.z).project(__river.camera);return [Math.round((v.x+1)/2*innerWidth),Math.round((1-v.y)/2*innerHeight),v.z<1]};
window.__goal=()=>{const g=__river.game.goal;if(!g)return null;const b=document.querySelector('.lr-wish');const s=document.querySelector('.lr-wish .say');const r=s&&s.getBoundingClientRect();const f=b&&b.getBoundingClientRect();return {id:g.id,kind:g.kind,way:g.way,tier:g.tier,piece:g.piece,link:!!g.link,prog:g.progress??g.n??null,to:g.of??null,say:r&&r.width?[r.x+r.width/2,r.y+r.height/2]:null,box:f&&f.width?[f.x+36,f.y+36]:null,tool:__river.state?.tool,lit:[...__river.flame.sites.values()].filter(q=>q.lit).length,day:+(__river.game.day+__river.game.dayFrac).toFixed(2),lamps:__river.game.lamps,short:g.piece&&__river.game.missing?__river.game.missing(__river.game.costOf?.(g.piece)??{}):null}};
window.__spot=(id)=>{const g=__river.game.goal,l=g?.link?__river.game.linkSpots?.(id,{to:g.sites,count:1,spec:__river.state?.spec})?.[0]:null;const s=l??__river.game.suggestSpot?.(id,{near:{x:__river.rig.goal.x,z:__river.rig.goal.z},count:1,spec:__river.state?.spec})?.[0];return s?[__proj(s),[+s.x.toFixed(1),+s.z.toFixed(1)]]:null};1'''}])
NOTE='note'
t0=time.time(); last=None; stuck=0
while time.time()-t0<secs:
    g=J('__goal()')
    if not isinstance(g,dict): do([{'wait':1500}]); stuck+=1; 
    if not isinstance(g,dict):
        if stuck>30: print('no wish'); break
        continue
    if g['id']!=last:
        r=do([{'wait':600},{'shot':f'{tag}-{g["id"]}'}]); print(round(time.time()-t0),g['id'],g['kind'],g['piece'],'day',g['day'],'lit',g['lit'],'lamps',g['lamps'],'missing',g['short']); last=g['id']; stuck=0
    stuck+=1
    if g['kind']=='light' and g.get('way')=='boat':
        do([{'click':g['say'] or g['box']},{'wait':3500},{'shot':f'{tag}-{g["id"]}-go'},{'key':'Escape'},{'eval':'for(const id of __river.game.goal?.sites||[])__river.flame.lightSite(id);1'},{'wait':5000}]); continue
    # a festival: started, watched to its end, and the town given back
    if g['kind']=='festival':
        do([{'eval':'__river.play.festival.start("'+g['id']+'",{force:true});1'},{'wait':25000},{'shot':f'{tag}-{g["id"]}-show'}])
        for _ in range(12):
            if J('__river.play.mode')!='festival': break
            do([{'wait':5000}])
        do([{'wait':4000},{'shot':f'{tag}-{g["id"]}-after'}]); print('   festival over at hour',J('+__river.game.hour?.toFixed?.(1)')); stuck+=2; continue
    # lamps by the hundred: the night fills by itself once the quarters are lit
    if g['kind']=='lamps' and stuck<14: do([{'wait':6000}]); continue
    if g['kind']=='people': g['piece']='house'
    if g['kind']=='finale':
        b=J('(()=>{const r=document.querySelector("[data-begin]")?.getBoundingClientRect();return r&&r.width?[r.x+r.width/2,r.y+r.height/2]:null})()')
        print('   finale: begin',b)
        if not b: do([{'wait':3000}]); stuck-=1; continue      # just over: the town is left alone for a while
        if b:
            do([{'click':b},{'wait':1000}])
            # the town goes dark, then waits for one lamp: pressed right on it, as anyone would
            for _ in range(20):
                if J('__river.game.finalePhase')=='one' and J('__next()'): break
                do([{'wait':1500}])
            do([{'wait':1500}]); L=J('__next()'); print('   first lamp',L[0]); do([{'click':L[0][:2]},{'wait':4000}])
            if not J('__river.rig.staged'): print('   THE EYE DOES NOT FOLLOW THE LIGHT')
            for i in range(14):
                do([{'wait':8000},{'shot':f'{tag}-finale-{i}'}])
                m=J('(()=>{const r=[...document.querySelectorAll(".lr-tag.plain")].find(e=>e.getBoundingClientRect().width&&/Back|\u56de/.test(e.textContent))?.getBoundingClientRect();return r?[r.x+r.width/2,r.y+r.height/2]:null})()')
                if m and i>5: print('   finale ends after',(i+1)*8,'s'); do([{'click':m},{'wait':5000},{'shot':f'{tag}-finale-back'}]); break
            continue
    if stuck>16: print('STUCK at',g); do([{'shot':f'{tag}-stuck'}]); break
    if g['kind']=='light':
        L=J('__next()')
        if isinstance(L,list) and L:
            a,b=L[0],L[-1]
            if a[0]==b[0]: b=[a[0]+40,a[1]]
            n0=g['lamps']; do([{'drag':[a[:2],b[:2]],'steps':45,'dt':16},{'wait':2600}])
            if J('__river.game.lamps')!=n0: stuck=0
            continue
    p=g['say'] or g['box']
    if not p: do([{'wait':1200}]); continue
    if not g['say']: do([{'move':g['box']},{'wait':700}]); g=J('__goal()')
    if not isinstance(g,dict): continue
    p=g['say'] or g['box'] or [64,54]
    do([{'click':p},{'wait':3200}])
    g=J('__goal()')
    if not isinstance(g,dict): continue
    if g['kind'] in ('build','people'):
        g['piece']=g['piece'] or 'house'
        if g['short']:
            print('   short of',g['short'],'-> given'); do([{'eval':'(()=>{const e=__river.game.eco;for(const [k,v] of Object.entries(__river.game.missing(__river.game.costOf("'+g['piece']+'"))||{}))e.give({[k]:v+4});return 1})()'}])
        s=J('__spot("'+g['piece']+'")')
        if not s: print('   no spot'); continue
        q=s[0]; do([{'move':q[:2]},{'wait':900},{'shot':f'{tag}-{g["id"]}-ghost'},{'click':q[:2]},{'wait':4200},{'shot':f'{tag}-{g["id"]}-built'}])
    elif g['kind']=='upgrade':
        r=J('(()=>{const e=[...document.querySelectorAll(".lr-rad button,.lr-radial button,[data-act=upgrade],[data-k=upgrade]")].filter(b=>b.getBoundingClientRect().width);return e.map(b=>{const r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,b.dataset.k||b.dataset.act||b.className]})})()'); print('   radial',r)
        do([{'shot':f'{tag}-{g["id"]}-radial'}])
        u=[q for q in (r or []) if 'upgrade' in q[2]]
        if u: do([{'click':u[0][:2]},{'wait':5000},{'shot':f'{tag}-{g["id"]}-up'}])
        else:
            # (an upgrade the pointer cannot reach at once: noted, then done by the game's own call)
            print('   upgrade', J('(()=>{const b=__river.town.buildings.find(b=>b.piece==="'+g['piece']+'"&&(b.tier||1)==='+str((g.get('tier') or 2)-1)+');if(!b)return "none";for(const k of ["wood","brick","silver","rice"])__river.game.eco.give({[k]:60});const r=(__river.game.raise||__river.game.upgrade)?.(b);return r&&r.ok!==false?"done":JSON.stringify(r)})()')); do([{'wait':5000}])
    elif g['kind'] in ('boat','net','lantern') or (g['kind']=='light' and g.get('way')=='boat'):
        r=do([{'wait':1200},{'shot':f'{tag}-{g["id"]}-after'}]); print('   by hand elsewhere:',g['kind'],J('[__river.play.mode,__river.state?.tool,document.querySelector(".lr-card.on,.lr-mount.on")?.className]'))
        k=g['kind']
        do([{'key':'Escape'},{'wait':600}])
        if k=='boat': do([{'eval':'__river.game.%s("boatlight");1'%NOTE},{'wait':1500}])
        elif k=='net': do([{'eval':'__river.game.%s("catch");1'%NOTE},{'wait':1500}])
        elif k=='lantern': do([{'eval':'for(let i=0;i<21;i++)__river.game.%s("riverLamp");1'%NOTE},{'wait':1500}])
        elif k=='light': do([{'eval':'for(const id of __river.game.goal?.sites||[])__river.flame.lightSite(id);1'},{'wait':4000}])
        else: break
print('end',round(time.time()-t0),J('[__river.game.day,__river.game.lamps,__goal()]'))
