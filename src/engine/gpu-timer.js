// How long the graphics card took over a frame, read some frames later.


// GPU time per pass from EXT_disjoint_timer_query_webgl2, for diagnosis: off until `pipe.profiling = true` (or ?gpu in
// the URL). Under ANGLE's Metal backend a query reads the GPU start-to-end span of the command buffers it covers, and
// buffers queued behind earlier work start early and wait, so in a normal frame every pass reads as most of the frame.
// Each pass therefore ends in a readback that waits for it, which makes the spans exact but costs the frame its
// CPU/GPU overlap: frame times are meaningless while profiling, and the governor holds still. Another process sharing
// the GPU still stretches the spans, so p10 is the better estimate of a pass's own cost.
export class GpuTimer {
  constructor(gl, sync) {
    this.gl = gl;
    this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    this.sync = sync;
    this.enabled = false;
    this.stack = [];
    this.open = null;
    this.cur = [];
    this.pending = [];
    this.pool = [];
    this.N = 90;
    this.hist = {};
    this.count = 0;
    this.median = {};
    this.p10 = {};
    this.tag = null;
    this.onFrame = null;
  }
  push(name) {
    if (!this.enabled) return;
    this._stop();
    this.stack.push(name);
    this._start(name);
  }
  pop() {
    if (!this.enabled) return;
    this._stop();
    this.stack.pop();
    if (this.stack.length) this._start(this.stack[this.stack.length - 1]);
  }
  _start(name) {
    const q = this.pool.pop() || this.gl.createQuery();
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q);
    this.open = q;
    this.cur.push(name, q);
  }
  _stop() {
    if (!this.open) return;
    this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
    this.open = null;
    this.sync();
  }
  reset() {
    this.hist = {};
    this.count = 0;
  }
  endFrame() {
    if (!this.enabled) return;
    this._stop();
    this.stack.length = 0;
    if (this.cur.length) { this.cur.tag = this.tag; this.pending.push(this.cur); }
    this.cur = [];
    const gl = this.gl;
    const ready = [];
    while (this.pending.length) {
      const f = this.pending[0];
      if (!gl.getQueryParameter(f[f.length - 1], gl.QUERY_RESULT_AVAILABLE)) break;
      ready.push(this.pending.shift());
    }
    // results that never arrive (a lost context, a driver that drops them) must not pile up
    while (this.pending.length > 12) ready.push(this.pending.shift());
    if (!ready.length) return;
    const disjoint = gl.getParameter(this.ext.GPU_DISJOINT_EXT);
    for (const f of ready) {
      const sums = {};
      let total = 0, ok = !disjoint;
      for (let i = 0; i < f.length; i += 2) {
        const q = f[i + 1];
        if (ok && gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) {
          const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
          sums[f[i]] = (sums[f[i]] || 0) + ms;
          total += ms;
        } else ok = false;
        this.pool.push(q);
      }
      if (!ok) continue;
      sums.gpu = total;
      for (const k in sums) (this.hist[k] ||= []).push(sums[k]);
      this.count++;
      if (this.onFrame) this.onFrame(f.tag, sums);
    }
    for (const k in this.hist) if (this.hist[k].length > this.N) this.hist[k].splice(0, this.hist[k].length - this.N);
    if (this.count % 10 === 0 || this.count < 10) this.summarise();
  }
  summarise() {
    const med = {}, low = {};
    for (const k in this.hist) {
      const a = this.hist[k].slice().sort((x, y) => x - y);
      med[k] = +a[a.length >> 1].toFixed(2);
      low[k] = +a[Math.floor((a.length - 1) * 0.1)].toFixed(2);
    }
    this.median = med;
    this.p10 = low;
  }
}
