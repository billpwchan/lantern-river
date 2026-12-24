// While the town is made there is already a river to light. A picture of the title's own view, and one of nothing but
// the light its lamps would give (tools/pictures/opening.mjs): the flame is in the player's hand from the first second, and each lamp it passes
// catches. Left alone it goes along the quay by itself. When the town is up the river takes the picture's place, and
// its lamps are all out: that is where the game begins.
(function () {
  var host = document.getElementById('lr-load');
  if (!host || !host.getContext) return;
  var tall = innerWidth < innerHeight, name = tall ? 'tall' : 'wide', base = './assets/brand/open-' + name;
  var g = host.getContext('2d'), W = 0, H = 0, k = 1, dark = new Image(), lit = new Image(), lamps = [], over = document.createElement('canvas'), o = over.getContext('2d'), mask = document.createElement('canvas'), m = mask.getContext('2d');
  var hand = { x: 0, y: 0, seen: 0, touch: false, down: false }, f = { x: 0, y: 0, vx: 0, vy: 0, on: 0 }, start = performance.now(), last = start, shown = 0, stop = false, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  dark.src = base + '-dark.webp'; lit.src = base + '-lit.webp';
  fetch('./assets/brand/open.json').then(function (r) { return r.json(); }).then(function (d) { lamps = d[name].map(function (p) { return { u: p[0], v: p[1], t: 0 }; }); lamps.sort(function (a, b) { return b.v - a.v; }); }).catch(function () {});
  function size() {
    k = Math.min(devicePixelRatio || 1, 1.5); W = innerWidth; H = innerHeight;
    host.width = over.width = Math.round(W * k); host.height = over.height = Math.round(H * k);
    mask.width = Math.round(W / 3); mask.height = Math.round(H / 3);
  }
  // the picture stands as the view does: its height is the window's, its middle in the middle
  function put(c, i) { var h = c.canvas.height, w = (h * i.naturalWidth) / i.naturalHeight, s = Math.max(1, c.canvas.width / w); c.drawImage(i, (c.canvas.width - w * s) / 2, (h - h * s) / 2, w * s, h * s); }
  function at(p) { return [W / 2 + p.u * H, p.v * H]; }
  // every lamp within reach of the way from a to b
  function pass(ax, ay, bx, by, t) {
    var dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy, R = hand.touch ? 40 : 30;
    lamps.forEach(function (p) {
      if (p.t) return;
      var q = at(p), u = L ? Math.max(0, Math.min(1, ((q[0] - ax) * dx + (q[1] - ay) * dy) / L)) : 0;
      if (Math.hypot(ax + dx * u - q[0], ay + dy * u - q[1]) < R) p.t = t;
    });
  }
  function move(e) {
    if (stop) return;
    var t = performance.now(), L = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    if (!L.length) L = [e];
    hand.touch = e.pointerType === 'touch';
    L.forEach(function (q) { if (hand.seen && t - hand.seen < 400) pass(hand.x, hand.y, q.clientX, q.clientY, t); else pass(q.clientX, q.clientY, q.clientX, q.clientY, t); hand.x = q.clientX; hand.y = q.clientY; hand.seen = t; });
  }
  function spot(c, x, y, r, a) { var s = c.createRadialGradient(x, y, 0, x, y, r); s.addColorStop(0, 'rgba(255,255,255,' + a + ')'); s.addColorStop(0.45, 'rgba(255,255,255,' + a * 0.62 + ')'); s.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = s; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
  function draw(t) {
    if (!host.isConnected) return;
    requestAnimationFrame(draw);
    var dt = Math.max(0, Math.min(0.1, (t - last) / 1000)); last = t; // (a frame's own time can lie before the clock was read)
    if (W !== innerWidth || H !== innerHeight) size();
    if (!dark.complete || !dark.naturalWidth) return;
    shown = Math.min(1, shown + dt / 0.9);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.fillStyle = '#151b27'; g.fillRect(0, 0, host.width, host.height);
    // dusk, some way on: the river waits in the half-dark
    g.globalAlpha = 0.8 * shown; put(g, dark); g.globalAlpha = 1;
    // whose flame it is: the hand's while it moves, else its own, down the row of lamps nearest the eye
    var mine = hand.seen && (hand.down || t - hand.seen < 2600), tx, ty;
    if (mine) { tx = hand.x; ty = hand.y; } else if (!still && lamps.length && t - start > 700) {
      if (!f.on) { var q0 = at(lamps[0]); f.x = q0[0]; f.y = q0[1] + H * 0.05; }
      var next = null, d = 1e9;
      lamps.forEach(function (p) { if (p.t) return; var q = at(p), e = Math.hypot(q[0] - f.x, q[1] - f.y); if (e < d) { d = e; next = q; } });
      if (next) { var step = Math.min(1, (dt * Math.min(H * 0.16, 170)) / Math.max(d, 1)); tx = f.x + (next[0] - f.x) * step; ty = f.y + (next[1] - f.y) * step; } else { tx = f.x; ty = f.y; }
    }
    if (tx != null) {
      if (!f.on) { f.x = tx; f.y = ty; }
      var e = mine ? 1 - Math.exp(-dt * 26) : 1, x0 = f.x, y0 = f.y;
      f.x += (tx - f.x) * e; f.y += (ty - f.y) * e;
      if (!mine) pass(x0, y0, f.x, f.y, t);
      f.on = Math.min(1, f.on + dt * 3);
    }
    // what is lit: a pool round every lamp that has caught, and a smaller one that goes with the flame
    if (lit.complete && lit.naturalWidth) {
      m.globalCompositeOperation = 'source-over'; m.clearRect(0, 0, mask.width, mask.height); m.globalCompositeOperation = 'lighter';
      var z = mask.width / W;
      lamps.forEach(function (p) { if (!p.t) return; var q = at(p), a = Math.max(0, Math.min(1, (t - p.t) / 700)), b = a * (2 - a); spot(m, q[0] * z, q[1] * z, H * z * (0.03 + 0.12 * b) * (0.75 + 0.7 * p.v), 0.9 * b); });
      if (f.on) spot(m, f.x * z, f.y * z, H * z * 0.11, 0.42 * f.on);
      o.globalCompositeOperation = 'source-over'; o.clearRect(0, 0, over.width, over.height); put(o, lit);
      o.globalCompositeOperation = 'destination-in'; o.drawImage(mask, 0, 0, over.width, over.height);
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = shown; g.drawImage(over, 0, 0); g.globalAlpha = 1;
    }
    // (in the hand it is the pointer itself: the system moves that even while the card is busy and this picture waits)
    var held = mine && !hand.touch && lent; host.style.cursor = held ? lent : 'none';
    if (f.on) flame(g, f.x * k, f.y * k, t, Math.max(11, H * 0.018) * k * f.on, held);
  }
  function flame(g, x, y, t, s, bare) {
    g.save(); g.globalCompositeOperation = 'lighter'; g.translate(x, y);
    var w = 1 + 0.05 * Math.sin(t / 61) + 0.04 * Math.sin(t / 37), lean = 0.16 * Math.sin(t / 240);
    var h = g.createRadialGradient(0, 0, 0, 0, 0, s * 4.6 * w); h.addColorStop(0, 'rgba(255,176,84,.5)'); h.addColorStop(0.3, 'rgba(255,138,54,.16)'); h.addColorStop(1, 'rgba(255,120,40,0)');
    g.fillStyle = h; g.beginPath(); g.arc(0, 0, s * 4.6 * w, 0, 7); g.fill();
    if (!bare) [[1, 'rgba(255,128,38,.75)'], [0.7, 'rgba(255,190,92,.85)'], [0.4, 'rgba(255,240,205,.95)']].forEach(function (q) {
      var r = s * q[0]; g.fillStyle = q[1]; g.beginPath(); g.moveTo(lean * r * 2, -r * 1.75 * w);
      g.bezierCurveTo(r * 0.25, -r * 0.8, r * 0.62, -r * 0.35, r * 0.5, r * 0.18); g.bezierCurveTo(r * 0.4, r * 0.62, -r * 0.4, r * 0.62, -r * 0.5, r * 0.18); g.bezierCurveTo(-r * 0.62, -r * 0.35, -r * 0.2, -r * 0.8, lean * r * 2, -r * 1.75 * w); g.fill();
    });
    g.restore();
  }
  // the flame as a pointer
  var lent = '';
  (function () {
    var c = document.createElement('canvas'), z = Math.max(11, innerHeight * 0.018), d = Math.min(devicePixelRatio || 1, 2), w = Math.min(64, Math.ceil(z * 3.4)), mid = Math.round(w * 0.56);
    c.width = c.height = w * d; var q = c.getContext('2d'); q.scale(d, d); q.filter = 'blur(' + 0.7 * d + 'px)'; flame(q, w / 2, mid, 0, z);
    try { var u = c.toDataURL('image/png'), at = Math.round(w / 2) + ' ' + mid; lent = 'image-set(url(' + u + ') ' + d + 'x) ' + at + ', none'; if (!CSS.supports('cursor', lent)) lent = '-webkit-' + lent; if (!CSS.supports('cursor', lent)) lent = ''; } catch (e) { lent = ''; }
  })();
  addEventListener('pointermove', move, { passive: true });
  addEventListener('pointerdown', function (e) { hand.down = true; hand.seen = 0; move(e); }, { passive: true });
  addEventListener('pointerup', function () { hand.down = false; }, { passive: true });
  addEventListener('river:ready', function () { stop = true; }, { once: true });
  size(); requestAnimationFrame(draw);
  // main.js waits for the picture to be up: making the town holds the page
  window.__riverOpen = Promise.race([dark.decode().then(function () { return new Promise(function (r) { var n = 0; (function f() { if (++n < 5) requestAnimationFrame(f); else r(); })(); }); }), new Promise(function (r) { setTimeout(r, 1500); })]).catch(function () {});
})();
