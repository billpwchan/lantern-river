// Fig ivy and ferns in the joints of the bridges.
import * as THREE from 'three';
import { patch } from '../../engine/patch.js';
import { BU } from '../../town/kit/state.js';
import { nearestCanal, seeded } from '../../land/site.js';
import { BRIDGE_MARK, bridgeFromAnchor, flatFromAnchor } from '../../town/bridge.js';

// ------------------------------------------------------------------ fig ivy and ferns on the bridges
const LEAF_HEAD = /* glsl */ `
attribute vec4 aLeaf; // birth (build clock), colour seed (its whole part the curtain's), kind (0 fig ivy, 1 Boston ivy, 2 fern, 3 and 4 their stems), hang (sway weight)
uniform float uBuildT;
varying vec4 vLeaf; varying vec2 vLUv;
`;
function leafMaterial() {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0, side: THREE.DoubleSide, alphaToCoverage: true });
  patch(mat, {
    key: 'bridge-leaf', snow: 0.7, wet: 0.5, wrap: 0.5,
    uniforms: { uBuildT: BU.uBuildT },
    vertexHead: LEAF_HEAD,
    fragHead: 'varying vec4 vLeaf; varying vec2 vLUv; float lvCov = 1.0;',
    hooks: {
      vertex: /* glsl */ `
      {
        vLeaf = aLeaf; vLUv = uv;
        float g = clamp((uBuildT - aLeaf.x) / 0.9, 0.0, 1.0);
        g = g * g * (3.0 - 2.0 * g);
        // Boston ivy drops its leaves in winter, the first fifth of them already in autumn, baring its stems; ferns die back a little
        if (aLeaf.z > 0.5 && aLeaf.z < 1.5) g *= (1.0 - smoothstep(0.3, 0.9, uSeason.w)) * step(fract(aLeaf.y * 5.37), 1.0 - 0.2 * uSeason.z);
        if (aLeaf.z > 1.5 && aLeaf.z < 2.5) g *= 1.0 - 0.35 * uSeason.w;
        transformed *= g;
      }`,
      vertexPost: /* glsl */ `
      {
        // hanging tips sway; the wind gusts through them
        float w = aLeaf.w;
        vec3 sw = vec3(sin(uTime * 1.6 + aLeaf.y * 40.0), 0.0, cos(uTime * 1.1 + aLeaf.y * 23.0)) * (0.012 + 0.03 * uWind.z) * w;
        vLrWP += sw;
        if (aLeaf.z > 2.5) {
          // a stem narrower than a pixel is drawn a pixel wide and fainter by as much (vLeaf.x carries the share)
          vec3 ax = (modelMatrix * instanceMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz;
          float wpx = length(ax) * projectionMatrix[1][1] * 540.0 / max(-(viewMatrix * vec4(vLrWP, 1.0)).z, 0.1);
          vLeaf.x = min(wpx, 1.0);
          if (wpx < 1.0) vLrWP += ax * position.x * (1.0 / max(wpx, 0.05) - 1.0);
        }
        gl_Position = projectionMatrix * viewMatrix * vec4(vLrWP, 1.0);
      }`,
      map: /* glsl */ `
      {
        vec2 q = vLUv * 2.0 - 1.0; // x across, y from the stalk (-1) to the tip (1)
        float kind = vLeaf.z;
        float d, cov;
        vec3 col;
        float h = fract(vLeaf.y * 17.3);
        float sp = uSeason.x, su = uSeason.y, au = uSeason.z, wi = uSeason.w;
        if (kind > 2.5) {
          // a stem: Boston ivy's reddish brown, fig ivy's grey brown
          cov = vLeaf.x;
          col = kind < 3.5 ? vec3(0.16, 0.075, 0.045) : vec3(0.1, 0.085, 0.06);
          col *= 0.8 + 0.4 * smoothstep(-1.0, 1.0, q.x);
        } else {
        // fig ivy: egg-shaped, broad and round at the stalk, drawn out to a point
        if (kind < 0.5) d = max(abs(q.y), abs(q.x) / max(0.8 * pow(max(1.0 - q.y * q.y, 0.0), 0.62) * (1.0 - 0.45 * q.y), 1e-3));
        else if (kind < 1.5) {
          // Boston ivy: three pointed lobes, the middle one longest, a toothed margin, a notch at the stalk
          vec2 c = q - vec2(0.0, -0.15);
          float a = atan(c.x, c.y), aa = abs(a);
          float R = 0.42 + 0.45 * pow(max(cos(a), 0.0), 6.0) + 0.32 * pow(max(cos(aa - 1.25), 0.0), 10.0) + 0.1 * pow(max(cos(aa - 2.2), 0.0), 4.0) - 0.2 * smoothstep(2.6, 3.14, aa);
          d = length(c) / (R * (1.0 - 0.05 * abs(sin(a * 13.0))));
        }
        else d = length(vec2(q.x / (0.32 * (1.0 - q.y * q.y * 0.4) * (0.85 + 0.15 * sin(q.y * 26.0))), q.y));
        float aa = fwidth(d) + 1e-4;
        cov = smoothstep(1.0 + aa, 1.0 - aa, d);
        // the stalk
        cov = max(cov, smoothstep(0.07 + aa, 0.07 - aa, abs(q.x)) * step(q.y, kind > 0.5 && kind < 1.5 ? -0.3 : -0.7) * step(-1.0, q.y));
        float px = fwidth(vLUv.x);
        cov = mix(cov, 0.62, smoothstep(0.25, 0.6, px));
        if (kind < 0.5) {
          // fig ivy (薜荔): evergreen, glossy dark leaves with fresh light ones at the tips in spring
          col = mix(vec3(0.035, 0.075, 0.025), vec3(0.09, 0.15, 0.04), h);
          col = mix(col, vec3(0.17, 0.26, 0.065), sp * smoothstep(0.7, 0.95, h) * 0.7);
          // folded a little along the rib, so one half takes more light; pale side veins sweeping up to the margin
          col *= 1.0 + 0.16 * clamp(q.x * 8.0, -1.0, 1.0);
          float vn = abs(fract((q.y - abs(q.x) * 0.8) * 2.6 + 0.2) - 0.5);
          col *= 1.0 + 0.22 * smoothstep(0.09, 0.02, vn) * (1.0 - smoothstep(0.02, 0.08, fwidth(vLUv.x)));
          col *= 1.0 - 0.25 * smoothstep(0.75, 1.0, d);
          col *= 1.0 - wi * 0.28;
        } else if (kind < 1.5) {
          // Boston ivy (爬山虎): green, then in autumn each leaf at its own pace through amber to its own colour, from
          // wine and crimson through scarlet to orange; some stay green, more up under the band, and each curtain leans
          // its own way
          vec3 g = mix(vec3(0.07, 0.14, 0.04), vec3(0.16, 0.24, 0.06), h);
          float h2 = fract(vLeaf.y * 7.77), h3 = fract(vLeaf.y * 3.37), h4 = fract(vLeaf.y * 11.13);
          float cb = fract(floor(vLeaf.y) * 0.618034);
          float t = clamp(h3 * 0.75 + cb * 0.3 - 0.05, 0.0, 1.0);
          vec3 tgt = t < 0.3 ? mix(vec3(0.26, 0.025, 0.045), vec3(0.48, 0.04, 0.035), t / 0.3)
                   : t < 0.75 ? mix(vec3(0.48, 0.04, 0.035), vec3(0.62, 0.09, 0.03), (t - 0.3) / 0.45)
                   : mix(vec3(0.62, 0.09, 0.03), vec3(0.68, 0.26, 0.045), (t - 0.75) / 0.25);
          float keep = step(h4, 0.06 + 0.16 * fract(cb * 7.3) + 0.12 * (1.0 - vLeaf.w));
          float turn = smoothstep(h2 * 0.6 - 0.1, h2 * 0.6 + 0.3, au);
          vec3 amber = vec3(0.5, 0.3, 0.05);
          vec3 r = turn < 0.5 ? mix(g, amber, turn * 2.0) : mix(amber, tgt, turn * 2.0 - 1.0);
          col = mix(g, mix(r, mix(g, vec3(0.2, 0.24, 0.05), 0.6 * h), keep), smoothstep(0.0, 0.15, au));
          // the margins turn deeper first
          col *= 1.0 - 0.22 * smoothstep(0.7, 1.0, d) * au;
        } else {
          col = mix(vec3(0.09, 0.17, 0.04), vec3(0.2, 0.3, 0.08), h);
          col = mix(col, vec3(0.3, 0.22, 0.1), au * 0.5 + wi * 0.6);
        }
        // a midrib, a little lighter
        col *= 1.0 + 0.25 * smoothstep(0.08, 0.0, abs(q.x)) * step(-0.7, q.y);
        // leaves deeper in the mat are in their own shade
        col *= (kind < 0.5 ? 0.76 : 0.65) + (kind < 0.5 ? 0.24 : 0.35) * fract(vLeaf.y * 3.1);
        }
        diffuseColor.rgb = col;
        diffuseColor.a = cov;
        lvCov = cov;
      }`,
      light: /* glsl */ `
      {
        // light through the leaf from behind
        float back = max(dot(-lrNW, uSunDir), 0.0);
        reflectedLight.indirectDiffuse += diffuseColor.rgb * uSunCol * back * 0.18;
      }`,
    },
  });
  return mat;
}

// Finds the town's bridges by the invisible anchors in their stonework and grows the ivy from them. onBridge: told of
// each one found.
export function createBridgeGreen({ group, onBridge }) {
  const _m = new THREE.Matrix4();
  // fig ivy and ferns: leaves grown from the bridges' anchors
  const LEAF_CAP = 60000;
  const leafGeo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const leafAttr = new THREE.InstancedBufferAttribute(new Float32Array(LEAF_CAP * 4), 4);
  leafGeo.setAttribute('aLeaf', leafAttr);
  const leaves = new THREE.InstancedMesh(leafGeo, leafMaterial(), LEAF_CAP);
  leaves.name = 'leaves';
  leaves.count = 0; leaves.frustumCulled = false; leaves.receiveShadow = true; leaves.castShadow = false;
  group.add(leaves);
  const bridges = [];
  let granite = null, scanned = 0;
  const _bm = new THREE.Matrix4(), _bi = new THREE.Matrix4();
  const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _ax = new THREE.Vector3(), _w = new THREE.Vector3();
  const addLeaf = (px, py, pz, nx, ny, nz, upx, upy, upz, size, birth, seed, kind, hang, wide = 1) => {
    if (leaves.count >= LEAF_CAP) return;
    // leaf frame: its blade along `up`, its face toward n
    _n.set(nx, ny, nz).normalize();
    _w.set(upx, upy, upz);
    _w.addScaledVector(_n, -_w.dot(_n)).normalize();
    _ax.crossVectors(_w, _n);
    _m.makeBasis(_ax.multiplyScalar(size * wide), _w.multiplyScalar(size), _n);
    _m.setPosition(px, py, pz);
    const i = leaves.count++;
    leaves.setMatrixAt(i, _m);
    leafAttr.setXYZW(i, birth, seed, kind, hang);
  };
  const growAnchor = (br, wx, wy, wz, ox, oz, kind, a, b, t0) => {
    // (ox, oz): the face's outward normal in the world; along the face is (-oz, ox)
    const rr = seeded(Math.floor(wx * 73.1 + wz * 19.7 + wy * 5.3) + 99);
    const lx = -oz, lz = ox;
    // the bridge's own frame, to know where the arch and its ring are
    const local = (x, y, z) => { _v.set(x, y, z).applyMatrix4(br.inv); return _v; };
    if (kind === 0) {
      const width = b, Lc = a;
      // only fig ivy (薜荔), evergreen: the draw that once chose Boston ivy kept so the rest of the growth is unchanged
      rr();
      const cid = 1 + Math.floor(rr() * 60);
      // hanging shoots in bunches, bare stone between the bunches; each shoot a stem with a leaf on its stalk at
      // every node, the leaves smaller and further apart toward its tip, where the stem shows
      const node = 0.045;
      let lat = -width / 2 + rr() * 0.06;
      while (lat < width / 2) {
        const nb = 2 + Math.floor(rr() * 3.5);
        const sp = 0.04 + rr() * 0.04;
        for (let j = 0; j < nb && lat < width / 2; j++, lat += sp * (0.7 + rr() * 0.6)) {
          const u = lat / width;
          const edge = 1 - Math.pow(Math.min(1, Math.abs(u) * 2), 1.6);
          const hang = Lc * (0.12 + 0.88 * Math.pow(edge, 0.7) * (0.25 + rr() * 0.75));
          const ph = rr() * 6.28;
          let free = 0, side = rr() < 0.5 ? -1 : 1, has = false, sx0 = 0, sy0 = 0, sz0 = 0;
          for (let d = rr() * (0.04 + 0.2 * (1 - edge)), st = node; d < hang; d += st) {
            const tt = d / Math.max(hang, 0.1);
            st = node * (0.8 + rr() * 0.4) * (1 + 0.7 * tt);
            const lt = lat + Math.sin(d * 2.7 + ph) * 0.04;
            const px = wx + lx * lt, pz = wz + lz * lt, py = wy - d;
            if (py < 0.1) break;
            const L0 = local(px, py, pz);
            const rad = Math.hypot(L0.z, L0.y - br.arch.cy);
            // over the ring and its eyebrow the mat stands out further; inside the opening it hangs free, not far
            let off = 0.03 + rr() * 0.02;
            if (L0.y > br.arch.cy && rad > br.arch.R - 0.05 && rad < br.arch.Re + 0.2) off += 0.11;
            if (L0.y > br.arch.cy - 0.05 && rad < br.arch.R - 0.05) { off += 0.12; free += st; if (free > 0.6 + rr() * 0.6) break; }
            const sx = px + ox * off, sy = py, sz = pz + oz * off;
            const birth = t0 + d * 0.9 + Math.abs(u) * 1.0 + rr() * 0.4, w = Math.min(1, tt * 1.2 + free);
            if (has && tt > 0.4) {
              // the stem from the last node, its face turned out from the wall (fig ivy's shows only where its mat thins)
              const ex = sx - sx0, ey = sy - sy0, ez = sz - sz0, el = Math.hypot(ex, ey, ez);
              const od = (ox * ex + oz * ez) / (el * el);
              const sw = 0.004 * (1 - 0.45 * tt);
              addLeaf(sx0, sy0, sz0, ox - ex * od, -ey * od, oz - ez * od, ex, ey, ez, el, birth - 0.2, cid + rr() * 0.999, 4, w, sw / el);
            }
            has = true; sx0 = sx; sy0 = sy; sz0 = sz;
            if (rr() < 0.45 * tt * tt) continue;
            const nl = rr() < 0.6 - 0.5 * tt ? 2 : 1;
            for (let k = 0; k < nl; k++) {
              side = -side;
              const size = (0.064 + rr() * 0.042) * (1 - 0.5 * Math.pow(tt, 1.3));
              const stalk = 0.008 + k * 0.02;
              const jl = side * (0.012 + rr() * 0.02);
              const tilt = side * (0.2 + rr() * 0.5), dn = 0.35 + rr() * 0.5;
              addLeaf(sx + lx * jl + ox * stalk, sy + (rr() - 0.5) * 0.02, sz + lz * jl + oz * stalk,
                ox + lx * tilt, 0.15 + (rr() - 0.5) * 0.7 - dn * 0.2, oz + lz * tilt,
                lx * (side * 0.4 + (rr() - 0.5) * 1.2), -1, lz * (side * 0.4 + (rr() - 0.5) * 1.2),
                size, birth, cid + rr() * 0.999, 0, w);
            }
          }
        }
        lat += 0.07 + rr() * 0.18;
      }
    } else if (kind === 1) {
      // a fern: fronds out of a joint, arching away from the wall and drooping, leaflets in pairs along each
      const fronds = 5 + Math.floor(rr() * 5);
      const Lf = a;
      for (let f = 0; f < fronds; f++) {
        const yaw = (rr() - 0.5) * 2.2;
        const c = Math.cos(yaw), sn = Math.sin(yaw);
        const dx = ox * c + lx * sn, dz = oz * c + lz * sn; // horizontal heading of the frond
        let th = 0.75 + rr() * 0.6; // up from horizontal
        let px = wx, py = wy, pz = wz;
        const n = 14;
        const step = Lf / n;
        for (let i = 0; i < n; i++) {
          th -= (1.25 / n) * (0.7 + rr() * 0.6);
          const cx = Math.cos(th), sy = Math.sin(th);
          px += dx * cx * step; py += sy * step; pz += dz * cx * step;
          const t = i / n;
          const pl = Lf * 0.22 * (Math.sin(Math.PI * Math.min(1, t * 1.15 + 0.08)) * 0.85 + 0.15);
          for (const sd of [-1, 1]) {
            // a leaflet: out sideways from the rachis, tipped toward the frond's end
            const sx = -dz * sd, sz = dx * sd;
            addLeaf(px, py, pz, -sx * 0.2 + dx * sy * 0.5, cx * 0.9 + 0.3, -sz * 0.2 + dz * sy * 0.5,
              sx + dx * cx * 0.5, sy * 0.5 - 0.15, sz + dz * cx * 0.5,
              pl, t0 + i * 0.12 + f * 0.15 + rr() * 0.2, rr(), 2, t);
          }
        }
      }
    }
    leaves.instanceMatrix.needsUpdate = true;
    leafAttr.needsUpdate = true;
  };
  const scanBridges = () => {
    if (!granite) { granite = group.parent?.getObjectByName('pool:granite'); if (!granite) return; }
    const n = granite.count;
    if (n <= scanned) { scanned = Math.min(scanned, n); return; }
    const va = granite.geometry.attributes.aVar.array, ba = granite.geometry.attributes.aBuild.array, ma = granite.instanceMatrix.array;
    let cur = null;
    for (let i = scanned; i < n; i++) {
      if (va[i * 4] !== BRIDGE_MARK) continue;
      const kind = va[i * 4 + 1];
      _bm.fromArray(ma, i * 16);
      const ex = _bm.elements;
      const t0 = ba[i * 4];
      if (kind === 9) {
        // the bridge's frame (its tiny scale taken out)
        const sx = Math.hypot(ex[0], ex[1], ex[2]);
        const m = new THREE.Matrix4().set(ex[0] / sx, ex[4] / sx, ex[8] / sx, ex[12], ex[1] / sx, ex[5] / sx, ex[9] / sx, ex[13], ex[2] / sx, ex[6] / sx, ex[10] / sx, ex[14], 0, 0, 0, 1);
        const h = nearestCanal(ex[12], ex[14], { d: 0 }, null, 1e9);
        cur = { idx: i, m, inv: m.clone().invert(), x: ex[12], z: ex[14], ax: m.elements[8], az: m.elements[10], reach: va[i * 4 + 2], W: va[i * 4 + 3], canal: h.canal, s: h.s, arch: null, t: t0 };
        bridges.push(cur);
        onBridge(cur);
      } else if (kind === 10 && cur) {
        cur.arch = bridgeFromAnchor(va[i * 4 + 2], va[i * 4 + 3]);
      } else if (kind === 11 && cur) {
        cur.arch = flatFromAnchor(va[i * 4 + 2], va[i * 4 + 3]);
      } else if (cur && cur.arch) {
        const sx = Math.hypot(ex[8], ex[9], ex[10]);
        growAnchor(cur, ex[12], ex[13], ex[14], ex[8] / sx, ex[10] / sx, kind, va[i * 4 + 2], va[i * 4 + 3], t0);
      }
    }
    scanned = n;
  };
  // A bridge taken down frees its parts, and a later one may take those slots below where the scan has reached: once
  // a second the frame anchors in the pool are checked against the bridges known, and on any difference the bridges
  // and their ivy are found again from the start (the ivy grows back the same, from the same seeds and birth times)
  let checkT = 0;
  const checkBridges = (dt) => {
    checkT -= dt;
    if (checkT > 0 || !granite) return;
    checkT = 1;
    const n = granite.count, va = granite.geometry.attributes.aVar.array;
    let cnt = 0, same = true;
    for (let i = 0; i < n; i++) if (va[i * 4] === BRIDGE_MARK && va[i * 4 + 1] === 9) { cnt++; if (same && !bridges.some((b) => b.idx === i)) same = false; }
    if (same && cnt === bridges.length) return;
    bridges.length = 0; leaves.count = 0; scanned = 0;
    scanBridges();
    leaves.instanceMatrix.needsUpdate = true; leafAttr.needsUpdate = true;
  };
  return { bridges, scan: scanBridges, check: checkBridges };
}
