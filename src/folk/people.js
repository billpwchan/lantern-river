// Townspeople made as people are: a body under clothes that were cut flat, sewn and hung on it (tools/people), painted
// skin, eyes, hair. life.js decides who is where and how the joints stand (lfPose); here is what is drawn there: the
// levels, the skinning that bends cloth and flesh over a joint instead of at it, feet that stay where they are put, and
// the surface. One mesh table an archetype and two textures a cut of clothes, loaded once; until they are in, life.js
// draws its old figures. A head is one shape with its paint; the others are where each of its vertices goes for them (a
// row of uPeH) and a layer of paint (uHeA, uHeB), chosen a person at a time, so nobody costs a program or a draw
import * as THREE from 'three';
import { U, ktx2, WALK } from '../engine/uniforms.js';
import { patch } from '../engine/patch.js';
import { ARCH } from './people/pose.js';
import { HEAD, FRAG, SNOW, MAP, NORMAL, LIGHT } from './people/surface.js';
import { brollyGeo, capeGeo, sashGeo, yokeGeo, costume } from './people/costume.js';

// levels by distance from the eye (m), and how many of each can stand in the town at once
const LOD = [6.5, 16, 36], CAP = [28, 90, 200, 320], SHADOWS = 360, FAR_SHADOW = 60;

const blank = (r, g, b, a) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1); t.needsUpdate = true; return t; };

/** lifeHead: life.js's vertex code (LIFE_HEAD), which poses these bodies too. */
export function createPeople(lifeHead, lifeRun) {
  const DEF = '#define LF_KIND 1\n#define LF_SKIN\n' + HEAD;
  const depthOf = (head) => {
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    depth.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = U.uTime; Object.assign(sh.uniforms, head);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\nuniform float uTime;\n${DEF}${lifeHead}`)
        .replace('#include <begin_vertex>', 'vec3 lfN = vec3(0.0, 1.0, 0.0); vec3 transformed = position; lfPose(transformed, lfN);');
    };
    depth.customProgramCacheKey = () => 'people-depth';
    return depth;
  };
  // The faces were painted one at a time, each under its own light: the darkest cheek came out a fifth as bright as the
  // palest, and some of the men looked like no one from this river. Each is brought to one hue, and most of the
  // way to one depth (what is left of that is who they are): the cheek of each layer as it was painted, measured, linear
  const SKIN = [0.5, 0.29, 0.2], CHEEK = [[0.379, 0.177, 0.106], [0.465, 0.307, 0.22], [0.389, 0.19, 0.114], [0.231, 0.087, 0.038], null, null, [0.573, 0.259, 0.142], [0.187, 0.062, 0.038], [0.41, 0.33, 0.267], [0.673, 0.5, 0.465], [0.263, 0.111, 0.053], [0.505, 0.263, 0.205]];
  const even = (i) => {
    if (!CHEEK[i]) return new THREE.Vector3(1, 1, 1);
    const Y = (c) => c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1, y = Y(CHEEK[i]), Y0 = Y(SKIN), l = (Y0 / y) ** 0.7;
    return new THREE.Vector3(...CHEEK[i].map((c, k) => l * ((SKIN[k] / Y0) / (c / y)) ** 0.85));
  };
  // the paint of the further faces, a layer each, for everybody
  const layer = (r, g, b, a) => { const t = new THREE.DataArrayTexture(new Uint8Array([r, g, b, a]), 1, 1, 1); t.needsUpdate = true; return t; };
  const paint = { uHeA: { value: layer(128, 128, 128, 0) }, uHeB: { value: layer(128, 128, 255, 255) }, uPeF: { value: Array.from({ length: 12 }, () => new THREE.Vector3(1, 1, 1)) }, uPeSt: { value: [0, 1, 2].map(() => new THREE.Vector4()) } };
  const rows = () => { const t = new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; };
  const group = new THREE.Group(); group.name = 'people';
  let going = null, ready = 0, frustum = null, zoom = 1;
  const ball = new THREE.Sphere();
  // starts the loading, once; done when every figure is in, or has failed and left the old ones standing
  const start = (renderer) => (going ||= load(renderer));
  const cut = {}; for (const { wear } of ARCH) cut[wear] ||= { uPeA: { value: blank(128, 128, 128, 0) }, uPeB: { value: blank(128, 128, 255, 255) } };
  const one = ({ name, wear }) => {
    const head = { uPeH: { value: rows() }, uPeN: { value: 0 }, uPeLid: { value: Array.from({ length: 8 }, () => new THREE.Vector3()) } }, tex = { ...cut[wear], ...paint, ...head }, depth = depthOf(head);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, side: THREE.DoubleSide });
    patch(mat, {
      key: 'people', snow: 0, wet: 0.5, wrap: 0.22, uniforms: tex, vertexHead: DEF + lifeHead, fragHead: 'uniform vec4 uLifeRun;\n' + FRAG,
      hooks: {
        beginNormal: 'lfPos = position; lfPose(lfPos, objectNormal);',
        vertex: 'transformed = lfPos; vLife = aLife; vLocal = position; vPU = aPuv; vPK = vec4(100.0 + (aWb.z * 255.0), aWb.w, aKit.w, peLid); if (aLife.w == 18.0 && aPose.w > 0.5) vLife.w = 18.25;',
        map: MAP, normal: NORMAL, preLight: SNOW, light: LIGHT,
        vertexPost: 'if (aKit.z > 0.0) { vec4 lfC = projectionMatrix * vec4(mvPosition.xyz * (1.0 - aKit.z / length(mvPosition.xyz)), 1.0); gl_Position.z = lfC.z / lfC.w * gl_Position.w; }',
      },
    });
    const compile = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => { compile(sh, r); sh.uniforms.uLifeRun = lifeRun; };
    const level = (cap, label, who = name) => {
      const geo = new THREE.BufferGeometry(), at = (n, k) => geo.setAttribute(n, new THREE.BufferAttribute(new Float32Array(3 * k), k));
      at('position', 3); at('normal', 3); at('aPuv', 2); at('aWa', 4); at('aWl', 4); at('aWb', 4); geo.setIndex([0, 1, 2]);
      const inst = ['aLife', 'aPose', 'aKit'].map((n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, a); return a; });
      const m = new THREE.InstancedMesh(geo, mat, cap);
      m.name = `people-${who}-${label}`; m.count = 0; m.frustumCulled = false; m.receiveShadow = true; m.customDepthMaterial = depth; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.onBeforeRender = (r) => { if (!going) start(r); };
      group.add(m);
      return { m, geo, inst, cap, n: 0 };
    };
    const lv = CAP.map((cap, i) => level(cap, i));
    // the shadows are thrown by a mesh of their own: the coarsest body, whose outline is within a texel of the finest's,
    // for everybody whose shadow can reach the picture, in it or not. It has no one in it but while the map is drawn
    const sh = level(SHADOWS, 's');
    sh.m.castShadow = true; sh.m.onBeforeShadow = () => { sh.m.count = sh.n; }; sh.m.onAfterShadow = () => { sh.m.count = 0; };
    return { name, head, lv, sh, level, faces: [], ready: false };
  };
  const MAN = 0, WORKER = 1, CHILD = 2, WOMAN = 3, cast = ARCH.map(one);
  // what the rippled mirror draws in place of a level: two coarser, on the same instances
  const mirrorLod = [];
  for (const c of cast) c.lv.forEach((l, i) => {
    const g = new THREE.BufferGeometry(); for (const k in l.geo.attributes) g.setAttribute(k, l.geo.attributes[k]); g.setIndex(l.geo.index);
    if (i === 3) g.setDrawRange(0, 0);
    l.mirror = g; mirrorLod.push([l.m, g]);
  });
  // what goes up when it rains: umbrellas, and bamboo hats for whoever has no hand free. Each a near and a far shape and
  // the one that throws the shadow, drawn with the men's own paint, and only while someone has one out
  const kitOf = (n, near, far, of = 0, sh = 160) => [cast[of].level(near, 'near', n), cast[of].level(far, 'far', n), cast[of].level(sh, 's', n)];
  const brollies = kitOf('brolly', 90, 240), hats = kitOf('hat', 90, 240), capes = kitOf('cape', 24, 40), troupe = [kitOf('dan', 6, 8, 3, 8), kitOf('sheng', 6, 8, 3, 8)], yokes = [6, 3, 3, 3].map((n, i) => kitOf('yoke' + i, n, n * 4, WORKER, n * 4)), baskets = kitOf('basket', 40, 160, WOMAN, 100), bowls = kitOf('bowl', 12, 40, 0, 4), bags = kitOf('bag', 12, 40, WORKER, 30), sashes = kitOf('sash', 24, 42, WORKER, 42), kits = [brollies, hats, capes, ...troupe, ...yokes, baskets, bowls, bags, sashes];
  for (const K of kits) {
    const s = K[2]; s.m.castShadow = true; s.m.onBeforeShadow = () => { s.m.count = s.n; }; s.m.onAfterShadow = () => { s.m.count = 0; };
    const g = new THREE.BufferGeometry(); K[0].mirror = g; mirrorLod.push([K[0].m, g]); for (const k in K[0].geo.attributes) g.setAttribute(k, K[0].geo.attributes[k]);
  }
  const fill = (l, at) => { for (const g of [l.geo, l.mirror]) if (g) for (const k in at) if (k === 'index') g.setIndex(at[k]); else g.setAttribute(k, at[k]); };
  const dress = (K, a, b) => { fill({ geo: K[0].geo }, a); fill({ geo: K[0].mirror }, b); fill(K[1], b); fill(K[2], b); };
  dress(brollies, brollyGeo(24), brollyGeo(0)); dress(capes, capeGeo(30, 2), capeGeo(10, 1)); dress(sashes, sashGeo(true), sashGeo(false)); [...yokes, baskets, bowls, bags].forEach((K, i) => dress(K, yokeGeo(i, true), yokeGeo(i, false)));
  const BASE = './assets/people/';
  const tables = Promise.all(ARCH.map(({ name: n }) => fetch(`${BASE}${n}.bin`).then((r) => { if (!r.ok) throw new Error(`${n}.bin ${r.status}`); return r.arrayBuffer(); })));
  tables.catch(() => {});
  async function load(renderer) {
    try {
      const bins = await tables, K = ktx2(renderer);
      const get = async (n, to) => {
        await Promise.all(['a', 'b'].map(async (k, i) => { const t = await K.loadAsync(`${BASE}${n}_${k}.ktx2`); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; t.needsUpdate = true; renderer.initTexture(t); to[i].value = t; }));
      };
      await Promise.all([get('heads', [paint.uHeA, paint.uHeB]), ...Object.keys(cut).map((n) => get(n, [cut[n].uPeA, cut[n].uPeB]))]);
      cast.forEach((c, ci) => {
        const buf = bins[ci], hl = new Uint32Array(buf, 0, 1)[0], H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))), o0 = 4 + hl;
        const attrs = H.levels.map((L) => ({
          position: new THREE.BufferAttribute(new Float32Array(buf, o0 + L.position, L.verts * 3), 3),
          normal: new THREE.BufferAttribute(new Int8Array(buf, o0 + L.normal, L.verts * 4), 4, true),
          aPuv: new THREE.BufferAttribute(new Float32Array(buf, o0 + L.uv, L.verts * 2), 2),
          aWa: new THREE.BufferAttribute(new Uint8Array(buf, o0 + L.wa, L.verts * 4), 4, true),
          aWl: new THREE.BufferAttribute(new Uint8Array(buf, o0 + L.wl, L.verts * 4), 4, true),
          aWb: new THREE.BufferAttribute(new Uint8Array(buf, o0 + L.wb, L.verts * 4), 4, true),
          index: new THREE.BufferAttribute(new Uint16Array(buf, o0 + L.index, L.indices), 1),
        }));
        const give = (g, at) => { for (const k in at) if (k === 'index') g.setIndex(at[k]); else g.setAttribute(k, at[k]); };
        c.lv.forEach((l, i) => { give(l.geo, attrs[i]); if (i < 3) give(l.mirror, attrs[Math.min(3, i + 2)]); });
        give(c.sh.geo, attrs[3]);
        // (their robe is cut from her jacket as it lies close to the body, before it was let out to hang loose)
        const close = (l) => { const L = H.levels[l], q = L.close, p = attrs[l].position.array.slice(), n = attrs[l].normal.array.slice(); p.set(new Float32Array(buf, o0 + q.position, q.count * 3), q.first * 3); n.set(new Int8Array(buf, o0 + q.normal, q.count * 4), q.first * 4); return { ...attrs[l], position: { array: p }, normal: { array: n } }; };
        if (c.name === 'woman') troupe.forEach((K, i) => dress(K, costume(close(0), true, i === 0), costume(close(2), false, i === 0)));
        if (c.name === 'worker') {
          // the bamboo hat out of his mesh, for the others to wear
          const only = (at) => { const I = at.index.array, W = at.aWb.array, ix = []; for (let i = 0; i < I.length; i += 3) if (W[I[i] * 4 + 2] === 12) ix.push(I[i], I[i + 1], I[i + 2]); return { ...at, index: new THREE.BufferAttribute(new Uint16Array(ix), 1) }; };
          dress(hats, only(attrs[1]), only(attrs[3]));
        }
        const T = H.heads, t = new THREE.DataTexture(new Float32Array(buf, o0 + T.data, T.rows * 4096), 1024, T.rows, THREE.RGBAFormat, THREE.FloatType);
        t.needsUpdate = true; renderer.initTexture(t); c.head.uPeH.value = t; c.head.uPeN.value = T.count; T.lids.forEach((q, i) => c.head.uPeLid.value[i].fromArray(q)); c.faces = T.faces; T.flesh.forEach((f, i) => paint.uPeF.value[i].fromArray(f).multiply(even(i)));
        c.ready = true; ready++;
      });
    } catch (e) { console.error('people', e); }
  }
  // who a role is drawn as: which mesh, which of its faces (0 the one it was cut for; the grown ones go by the seed), what is on the head (1 a cloth
  // wound round, or tied behind, 2 the bamboo hat, 3 a girl's knots). -1: nobody yet, the old figure
  const MEN = [0, 3, 2, 4], WOMEN = [0, 4, 5, 6], HANDS = [3, 0, 2, 1, 3];      // as geo.py lists the faces of a mesh: 1 is the old one
  const look = { arch: -1, face: 0, hat: 0 }, fr = (x) => x - Math.floor(x);
  const who = (role, seed) => {
    look.face = look.hat = 0;
    switch (role) {
      case 0: case 1: look.arch = MAN; look.face = MEN[Math.floor(fr(seed * 9.13) * (role ? 3 : 4))]; break;
      case 2: case 3: case 6: look.arch = WOMAN; look.face = WOMEN[Math.floor(fr(seed * 9.13) * 4)]; look.hat = look.face === 6 || fr(seed * 5.77) < (role === 2 ? 0.2 : 0.5) ? 1 : 0; break;
      case 4: look.arch = MAN; look.face = 1; break;
      case 5: look.arch = WORKER; look.hat = fr(seed * 5.77) < 0.6 ? 2 : 1; look.face = HANDS[Math.floor(fr(seed * 9.13) * 5)]; break;
      case 7: look.arch = WORKER; look.hat = fr(seed * 5.77) < 0.7 ? 2 : 1; look.face = HANDS[Math.floor(fr(seed * 9.13) * 5)]; break;
      // the builders: a head cloth, bare, or a bamboo hat
      case 8: { const h = fr(seed * 7.31); look.arch = WORKER; look.hat = h < 0.4 ? 1 : h < 0.72 ? 0 : 2; look.face = HANDS[Math.floor(fr(seed * 9.13) * 5)]; break; }
      // the pedlars: greens, a young man under a bamboo hat; bean curd, his head in a cloth; sweets, an old man
      case 13: look.arch = WORKER; look.face = 2; break;
      case 14: look.arch = WORKER; look.hat = 1; look.face = 3; break;
      case 15: look.arch = MAN; look.face = 1; break;
      case 16: look.arch = CHILD; if (fr(seed * 3.17) < 0.5) { look.face = 1; look.hat = 3; } else look.face = 2; break;
      case 17: look.arch = WOMAN; look.face = 1; break;
      // the dragon boats' crews, bareheaded under a band
      case 18: look.arch = WORKER; look.face = [3, 0, 2, 3, 4][Math.floor(fr(seed * 9.13) * 5)]; break;
      default: look.arch = -1;
    }
    return look;
  };
  return {
    group, mirrorLod, cast, load: start, stage: paint.uPeSt.value,
    get ready() { return ready === ARCH.length; },
    /** A new frame, seen by this camera through this frustum (null: everything is in view). */
    begin(cam, fr) {
      WALK.n = 0;
      for (const c of cast) { c.sh.n = 0; for (const l of c.lv) l.n = 0; }
      for (const K of kits) for (const l of K) l.n = 0;
      frustum = fr; zoom = cam ? Math.tan(cam.fov * Math.PI / 360) / Math.tan(19 * Math.PI / 180) : 1;
    },
    /** Where someone standing at x, y, z counts this frame: 1 in the picture, 2 only in the water's mirror of it, 4 their shadow may reach it. */
    seen(x, y, z) {
      if (!frustum) return 5;
      ball.radius = 1.4; ball.center.set(x, y + 0.9, z);
      if (frustum.intersectsSphere(ball)) return 5;
      ball.radius = 5; const s = frustum.intersectsSphere(ball) ? 4 : 0;
      ball.radius = 1.4; ball.center.y = -ball.center.y;
      return s + (frustum.intersectsSphere(ball) ? 2 : 0);
    },
    /** What someone does about the rain: 0 nothing, 1 an umbrella in the right hand, -1 in the left, 2 a hat, for want of a hand, 3 only the cape,
     *  the hat being on already. */
    gear(role, gait, lamp, seed) {
      if (role === 16 || role === 1 || role === 6 || (role > 12 && role < 16)) return 2;
      if (role === 5 || role === 7) return who(role, seed).hat === 2 ? 3 : 2;
      if (gait !== 0 && gait !== 1 && gait !== 4 && gait !== 6) return 0;
      if (role === 3) return lamp ? 2 : 1;
      if (role === 17 || role === 4) return lamp || role === 17 || fr(seed * 7.31) > 0.55 ? -1 : 1;
      return role === 0 || role === 2 ? (lamp ? -1 : 1) : 0;
    },
    /** One person, if there is a body for them. m: their matrix; d: metres from the eye; the rest as putP has it.
     *  gk, gu: what they have for the rain (gear) and how far it is up, 0 to 1. */
    put(m, d, a, b, c, role, e, f, g, h, hide, pull, gk = 0, gu = 0) {
      if (role === 19 || role === 20) return this.player(m, d, a, b, c, role, e, f, g, h, hide, pull);
      const w = who(role, c); if (w.arch < 0 || !cast[w.arch].ready) return false;
      const C = cast[w.arch], lv = C.lv, kit = w.face + (w.face ? C.faces[w.face - 1].layer * 8 : 0) + (gk === 2 && gu > 0.6 && w.hat === 3 ? 0 : w.hat) * 256, p = m.elements, v = this.seen(p[12], p[13], p[14]);
      const add = (l) => {
        const j = l.n++;
        l.m.setMatrixAt(j, m); l.inst[0].setXYZW(j, a, b, c, role); l.inst[1].setXYZW(j, e, f, g, h); l.inst[2].setXYZW(j, hide, gk === 1 || gk === -1 ? gk * gu : 0, pull, kit);
      };
      d *= role === 18 ? zoom * 1.2 : zoom;      // (forty of them at once)
      if (v & 4 && d < FAR_SHADOW && C.sh.n < C.sh.cap) add(C.sh);
      if (v & 4 && d < FAR_SHADOW && hide < 0.5 && WALK.n < WALK.CAP) { const o = WALK.n++ * 4; WALK.list[o] = p[12]; WALK.list[o + 1] = p[13]; WALK.list[o + 2] = p[14]; WALK.list[o + 3] = 1.62 * Math.hypot(p[4], p[5], p[6]); }
      // the mirror draws what the picture does: whoever is only in it goes among the coarse
      if (v & 3) {
        let i = v & 2 ? 2 : d < LOD[0] ? 0 : d < LOD[1] ? 1 : d < LOD[2] ? 2 : 3;
        while (i < 3 && lv[i].n >= lv[i].cap) i++;
        if (lv[i].n < lv[i].cap) add(lv[i]);
      }
      const load = role === 1 ? 0 : role > 12 && role < 16 ? role - 12 : -1;
      const bowl = b === 17 && fr(c * 3.71) < 0.6;      // (as the pose has it)
      if (gu > 0 || load >= 0 || role === 3 || role === 8 || role === 18 || bowl) {
        const wear = (K, u, w) => {
          const put = (l) => {
            if (l.n >= l.cap) return; const j = l.n++;
            l.m.setMatrixAt(j, m); l.inst[0].setXYZW(j, a, b, c, role); l.inst[1].setXYZW(j, e, f, g, h); l.inst[2].setXYZW(j, hide, u, pull, w);
          };
          if (v & 4 && d < FAR_SHADOW) put(K[2]);
          if (v & 3) put(d < 18 && v & 1 && K[0].n < K[0].cap ? K[0] : K[1]);
        };
        if (load >= 0) wear(yokes[load], 0, 0);
        if (role === 3) wear(baskets, 0, 0);
        if (bowl) wear(bowls, 0, 0);
        if (role === 18) wear(sashes, 0, 0);
        if (role === 8 && fr(c * 5.3) < 0.6) wear(bags, 0, 0);
        if (gu > 0) { if (gk === 2) wear(hats, gu, 512); else if (gk < 2) wear(brollies, gk * gu, 0); }
        if ((role === 5 || role === 7) && gu > 0.3) wear(capes, (gu - 0.3) / 0.7, 0);
      }
      return true;
    },
    /** One of the two on the stage: g how far they are out of the walk and into a pose. */
    player(m, d, a, b, c, role, e, f, g, h, hide, pull) {
      const C = cast[WOMAN]; if (!C.ready) return false;
      const K = troupe[role - 19], fc = C.faces.findIndex((q) => q.face === (role === 19 ? 'dan' : 'sheng')), kit = fc < 0 ? 0 : fc + 1 + C.faces[fc].layer * 8, p = m.elements, v = this.seen(p[12], p[13], p[14]);
      const add = (l) => { if (l.n >= l.cap) return; const j = l.n++; l.m.setMatrixAt(j, m); l.inst[0].setXYZW(j, a, b, c, role); l.inst[1].setXYZW(j, e, f, g, h); l.inst[2].setXYZW(j, hide, 0, pull, kit); };
      d *= zoom; if (v & 4 && d < FAR_SHADOW) add(K[2]);
      if (v & 3) add(d < 20 && v & 1 && K[0].n < K[0].cap ? K[0] : K[1]);
      return true;
    },
    /** What of the old figure is still needed for what this one carries: 1 a load or a stick, 2 a hand lantern, 4 a dragon boat's gear. */
    carries: (role, f, back, seed, gait) => role === 18 ? 4 : (role === 8 || role === 6 || role === 7 || back > 0.5 || ((role === 17 || (role === 4 && fr(seed * 7.31) > 0.55)) && gait !== 16) ? 1 : 0) + (f > 1.5 && role !== 6 && role !== 1 && (role < 13 || role > 15) ? 2 : 0),
    end() {
      for (const K of kits) for (const l of K) l.m.visible = l.n > 0;
      for (const c of [...cast, ...kits.map((K) => ({ lv: K.slice(0, 2), sh: K[2] }))]) for (const l of [...c.lv, c.sh]) {
        if (l !== c.sh) l.m.count = l.n;
        if (l.n) { l.m.instanceMatrix.needsUpdate = true; for (const a of l.inst) a.needsUpdate = true; }
      }
    },
  };
}
