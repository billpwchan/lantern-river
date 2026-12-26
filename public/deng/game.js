// 灯河站内版：同一帧的「全灭」和「全亮」两张图，按每盏灯离得多近来分光。手指划到哪盏，哪盏亮，倒影跟着亮。离线，不存档。
(() => {
const { W, H, LAMPS, WATER } = TOWN, N = LAMPS.length, $ = (id) => document.getElementById(id), cv = $('c'), say = $('say'), again = $('again');
const gl = cv.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
const GW = 72, GH = 128; // 光场：一格一格算每盏灯占多少，再放大
// 每一格里各盏灯的分量：自己照到的墙和檐，加上水里自己的倒影；加起来总是 1，所以全点亮就正好是那张全亮的图
const near = LAMPS.map(() => new Float32Array(GW * GH));
for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
  const u = (x + 0.5) / GW, v = (y + 0.5) / GH; let sum = 0; const g = [];
  for (let i = 0; i < N; i++) { const [lx, ly, d, ry] = LAMPS[i], s = 0.9 / d, a = W / H, dx = (u - lx) * a, dy = v - ly, my = v - ry, k = s * s * 0.5;
    const w = k / (dx * dx + dy * dy + 0.00004) ** 1.5 + (ry ? 0.8 * k / (dx * dx * 2.4 + my * my * 0.35 + 0.00006) ** 1.5 : 0); g.push(w); sum += w; }
  for (let i = 0; i < N; i++) near[i][y * GW + x] = g[i] / sum;
}
const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
const P = gl.createProgram();
gl.attachShader(P, sh(gl.VERTEX_SHADER, 'attribute vec2 p;varying vec2 q;void main(){q=p*.5+.5;gl_Position=vec4(p,0.,1.);}'));
gl.attachShader(P, sh(gl.FRAGMENT_SHADER, `precision highp float;varying vec2 q;uniform sampler2D dark,lit,field,mask;uniform vec4 view;uniform float t;uniform vec3 hand;uniform vec4 boat[12];uniform float asp;
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
void main(){
  vec2 u=view.xy+vec2(q.x,1.-q.y)*view.zw;
  float w=texture2D(mask,u).r, far=smoothstep(.42,1.,u.y);
  // 水面：远处细，近处宽
  vec2 k=vec2(0.); if(w>.01){ float f=mix(210.,46.,far); k=vec2(sin(u.y*f+t*1.3+sin(u.x*19.+t*.5)*1.4),sin(u.y*f*.63-t*.9+u.x*27.))*vec2(.0042,.0016)*mix(.4,1.25,far)*w; }
  vec3 d=lin(texture2D(dark,u+k*.5).rgb), l=lin(texture2D(lit,u+k).rgb); float g=texture2D(field,u+k).r;
  vec3 c=d+(max(l,d)-d)*g*1.06;
  // 手里的火
  vec2 h=(u-hand.xy)*vec2(asp,1.); float r=dot(h,h); c+=vec3(1.,.5,.17)*hand.z*(.00016/(r+.00016)*1.1+.0016/(r+.012)*.42);
  // 河灯：一点暖光，水里拖一道影
  for(int i=0;i<12;i++){ vec4 b=boat[i]; if(b.w<=0.) continue; vec2 m=(u-b.xy)*vec2(asp,1.)/b.z; float e=dot(m,m); vec2 n=m*vec2(1.,.28)-vec2(0.,.30); float s=dot(n,n)*step(0.,m.y);
    float an=atan(m.y*1.7,m.x), pr=.62+.13*abs(cos(an*3.5)), rr=length(m*vec2(1.,1.7)), cup=smoothstep(pr,pr-.14,rr); // 一圈花瓣，中间一点火
    vec3 pet=mix(vec3(1.,.80,.46),vec3(.86,.25,.13),smoothstep(.12,.62,rr))*(.72+.28*abs(sin(an*3.5)));
    c=mix(c,pet*b.w,cup*b.w*.94); c+=b.w*(vec3(1.,.86,.55)*smoothstep(.30,.0,length((m+vec2(0.,.12))*vec2(1.5,1.)))*1.3+vec3(1.,.45,.13)*(.16/(e+.35))*.5*(.35+.65*w)+vec3(1.,.42,.12)*w*step(0.,m.y)*.30/(1.+s*22.)*(.75+.25*sin(m.y*9.-t*4.))); }
  vec2 o=q-.5; c*=1.-dot(o,o)*.42;
  gl_FragColor=vec4(pow(max(c,0.),vec3(1./2.2))+(fract(sin(dot(gl_FragCoord.xy,vec2(12.99,78.23)))*43758.5)-.5)/255.,1.);
}`)); gl.linkProgram(P); gl.useProgram(P);
const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(P, 0, 'p'); gl.vertexAttribPointer(gl.getAttribLocation(P, 'p'), 2, gl.FLOAT, false, 0, 0);
const U = (n) => gl.getUniformLocation(P, n), tex = (i, n) => { const o = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, o); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.uniform1i(U(n), i); return o; };
['dark', 'lit', 'field', 'mask'].forEach((n, i) => tex(i, n)); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
const field = new Uint8Array(GW * GH), uView = U('view'), uT = U('t'), uHand = U('hand'), uBoat = U('boat'), uAsp = U('asp');

// ── 声音：每盏灯一个音，沿着屋檐一路往上走，走到头再落回来 ──
let ac, out; const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
function wake() { if (ac) { if (ac.state !== 'running') ac.resume(); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ac = new A(); out = ac.createGain(); out.gain.value = 0.5; const d = ac.createDelay(1), f = ac.createGain(), lp = ac.createBiquadFilter(); d.delayTime.value = 0.31; f.gain.value = 0.34; lp.frequency.value = 1900; out.connect(ac.destination); out.connect(d); d.connect(lp); lp.connect(f); f.connect(d); f.connect(ac.destination); }
function pluck(i, loud = 1) { if (!ac) return; const n = SCALE[i % SCALE.length], f = 293.66 * 2 ** (n / 12), t = ac.currentTime, g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16 * loud, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0006, t + 1.7); g.connect(out);
  for (const [m, a, ty] of [[1, 1, 'triangle'], [2.003, 0.28, 'sine'], [3.01, 0.1, 'sine']]) { const o = ac.createOscillator(), v = ac.createGain(); o.type = ty; o.frequency.value = f * m; v.gain.value = a; o.connect(v); v.connect(g); o.start(t); o.stop(t + 1.8); } }

// ── 点灯 ──
const on = new Float32Array(N), want = new Uint8Array(N), at = new Float32Array(N), seed = LAMPS.map((_, i) => (i * 7.13) % 6.28); let lit = 0, last = 0, run = 0, phase = 'dark', hand = [0.5, 0.6, 0], down = false, boats = [], sent = 0, zoom = 0;
const tell = (s, sub) => { say.classList.remove('on'); clearTimeout(tell.t); if (s) tell.t = setTimeout(() => { say.innerHTML = s + (sub ? `<small>${sub}</small>` : ''); say.classList.add('on'); }, say.textContent ? 900 : 60); };
const light = (i, t) => { if (want[i]) return; want[i] = 1; at[i] = t; lit++; run = t - last < 900 ? run + 1 : 0; last = t; pluck(run); if (navigator.vibrate) navigator.vibrate(8); if (lit === 3) tell('');
  // 大半亮了，剩下的自己一盏接一盏跟上；最后一盏是自己船头的
  if (phase === 'dark' && lit >= (N - 1) * 0.8 && i !== N - 1) { phase = 'run'; const rest = LAMPS.map((l, k) => [Math.hypot(l[0] - LAMPS[i][0], l[1] - LAMPS[i][1]), k]).filter(([, k]) => !want[k] && k !== N - 1).sort((a, b) => a[0] - b[0]); rest.forEach(([, k], n) => setTimeout(() => light(k, performance.now()), 220 + n * 70)); if (!want[N - 1]) setTimeout(() => tell('还差一盏', '你自己船头的'), 900 + rest.length * 70); }
  if (lit === N) { phase = 'full'; setTimeout(() => { tell('整条河都亮了', '点水面，放一盏河灯'); [0, 2, 4, 7, 9].forEach((n, k) => setTimeout(() => pluck(SCALE.indexOf(n), 0.8), k * 130)); again.classList.add('on'); }, 900); } };
// 屏幕外头的灯，跟着离它最近的那盏亮
const out_ = (i) => LAMPS[i][0] < V[0] + 0.008 || LAMPS[i][0] > V[0] + V[2] - 0.008;
let vw, vh, ox = 0, V = [0, 0, 1, 1];
const fit = () => { const dpr = Math.min(2, window.devicePixelRatio || 1); vh = innerHeight; vw = Math.min(innerWidth, Math.round(vh * 0.66)); ox = (innerWidth - vw) / 2; cv.style.width = `${vw}px`; cv.style.left = `${ox}px`; document.documentElement.style.setProperty('--ox', `${ox}px`); document.body.classList.toggle('wide', ox > 0); cv.width = vw * dpr; cv.height = vh * dpr; gl.viewport(0, 0, cv.width, cv.height); };
const frame = () => { const a = vw / vh, b = W / H; let w = 1, h = 1; if (a < b) w = a / b; else h = b / a; const k = 1 - 0.05 * zoom; w *= k; h *= k; const cx = Math.min(1 - w / 2, Math.max(w / 2, TOWN.LOOK[0])), cy = Math.min(1 - h / 2, Math.max(h / 2, TOWN.LOOK[1])); V = [cx - w / 2, cy - h / 2, w, h]; };
const spot = (e) => [V[0] + (e.clientX - ox) / vw * V[2], V[1] + e.clientY / vh * V[3]];
const wet = (x, y) => WATER.some(([y0, x0, y1, x1, a0, a1]) => { const k = (y - y0) / (y1 - y0); return k >= 0 && k <= 1 && x > x0 + (x1 - x0) * k && x < a0 + (a1 - a0) * k; });
const mid = (y) => TOWN.STREAM[0] + (TOWN.STREAM[1] - TOWN.STREAM[0]) * (y - TOWN.FAR) / (1 - TOWN.FAR); // 河的中线：河灯顺着它往桥洞里去
let was = null;
const go = (e) => { const p = spot(e), q = was || p, t = performance.now(), n = Math.max(1, Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1]) / 0.012)); hand[0] = p[0]; hand[1] = p[1];
  for (let s = 1; s <= n; s++) { const x = q[0] + (p[0] - q[0]) * s / n, y = q[1] + (p[1] - q[1]) * s / n; for (let i = 0; i < N; i++) { const r = Math.max(0.034, 0.75 / LAMPS[i][2]); if (!want[i] && Math.hypot((x - LAMPS[i][0]) * W / H, y - LAMPS[i][1]) < r) { light(i, t + s); for (let k = 0; k < N; k++) if (!want[k] && out_(k) && Math.hypot((LAMPS[k][0] - LAMPS[i][0]) * W / H, LAMPS[k][1] - LAMPS[i][1]) < 0.07) light(k, t + s); } } } was = p; };
cv.addEventListener('pointerdown', (e) => { wake(); down = true; was = null; const p = spot(e); if (phase === 'full' && wet(p[0], p[1])) { boats.push({ x: p[0], y: p[1], o: (p[0] - mid(p[1])) / (p[1] - TOWN.FAR), t: performance.now(), s: 0.5 + Math.random() }); if (boats.length > 12) boats.shift(); pluck(Math.floor(Math.random() * 6), 0.6); if (++sent === 3) { tell('灯河', '这样的水巷，镇上还有六条'); $('in')?.classList.add('on'); } else if (sent === 1) tell(''); return; } if (phase !== 'full' && phase !== 'blow') go(e); try { cv.setPointerCapture(e.pointerId); } catch {} });
cv.addEventListener('pointermove', (e) => { if (down && phase !== 'full' && phase !== 'blow') go(e); }); for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, () => { down = false; was = null; });
again.onclick = () => { again.classList.remove('on'); $('in')?.classList.remove('on'); say.classList.remove('on'); phase = 'blow'; const o = LAMPS.map((l, i) => [l[2], i]).sort((a, b) => a[0] - b[0]); o.forEach(([, i], k) => setTimeout(() => { want[i] = 0; }, k * 1400 / N)); boats.forEach((b) => { b.out = performance.now(); }); setTimeout(() => { lit = 0; sent = 0; phase = 'dark'; tell('天黑了', '沿着屋檐，划过去'); }, 2400); };
let t0 = performance.now(), prev = t0;
function draw(t) {
  requestAnimationFrame(draw); const dt = Math.min(0.05, (t - prev) / 1000); prev = t;
  for (let i = 0; i < N; i++) { const a = (t - at[i]) / 1000; on[i] += ((want[i] ? 1 + 0.5 * Math.exp(-a * 5) * Math.sin(a * 16) : 0) - on[i]) * Math.min(1, dt * (want[i] ? 7 : 5)); }
  for (let k = 0; k < GW * GH; k++) field[k] = 0; // 光场
  const S = new Float32Array(GW * GH); for (let i = 0; i < N; i++) { const a = on[i] * (1 + 0.045 * Math.sin(t / 170 + seed[i]) + 0.03 * Math.sin(t / 71 + seed[i] * 3)); if (a < 0.004) continue; const g = near[i]; for (let k = 0; k < S.length; k++) S[k] += g[k] * a; }
  for (let k = 0; k < S.length; k++) field[k] = Math.min(255, S[k] * 200);
  zoom += ((phase === 'full' ? 1 : 0) - zoom) * dt * 0.5; hand[2] += ((down && lit < N && phase !== 'blow' ? 1 : 0) - hand[2]) * Math.min(1, dt * 9); frame();
  gl.activeTexture(gl.TEXTURE2); gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, GW, GH, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, field);
  const B = new Float32Array(48); boats = boats.filter((b) => !(b.out && t - b.out > 1500) && b.y > TOWN.FAR + 0.004); boats.forEach((b, i) => { const a = (t - b.t) / 1000, deep = Math.max(0.02, b.y - TOWN.FAR); b.y -= dt * deep * 0.055; b.x = mid(b.y) + (b.o + 0.05 * Math.sin(t / 1900 + b.s * 9)) * deep; B.set([b.x, b.y + Math.sin(t / 700 + b.s * 7) * 0.0012 * deep * 3, 0.006 + deep * 0.034, Math.min(1, a * 1.6) * (b.out ? Math.max(0, 1 - (t - b.out) / 1400) : 1) * Math.min(1, deep * 9)], i * 4); });
  gl.uniform4fv(uBoat, B); gl.uniform4f(uView, ...V); gl.uniform1f(uT, (t - t0) / 1000); gl.uniform3f(uHand, hand[0], hand[1], hand[2]); gl.uniform1f(uAsp, W / H); gl.drawArrays(gl.TRIANGLES, 0, 3);
}
addEventListener('resize', fit); fit();
const pic = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = window.PIC?.[src] || src; });
Promise.all(['dark.jpg', 'lit.jpg', 'water.png'].map(pic)).then(([a, b, m]) => { [[0, a], [1, b], [3, m]].forEach(([i, p]) => { gl.activeTexture(gl.TEXTURE0 + i); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, p); }); requestAnimationFrame(draw); setTimeout(() => tell('天黑了', '沿着屋檐，划过去'), 500); });
window.__dh = { on, want, light, LAMPS };
})();
