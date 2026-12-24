// The placement preview. Where it fits, the very building stands there: its own parts in their own materials, its
// windows and its lantern lit, a gold rim round it, so what is chosen is what will be lived in (paper boxes stood for
// it before, and nobody could tell what they were buying). Where it cannot go only its plan is left, drawn in red ink.
import * as THREE from 'three';
import { LAYER_FX } from '../engine/layers.js';
import { U } from '../engine/uniforms.js';

const VERT = /* glsl */ `
varying vec3 vBoxP; varying vec3 vScale; varying vec3 vWP; varying vec3 vN;
void main(){
  vScale = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  vBoxP = position * vScale;
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vWP = wp.xyz;
  vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const FRAG = /* glsl */ `
precision highp float;
uniform float uReveal, uBase, uNight, uHid;
varying vec3 vBoxP; varying vec3 vScale; varying vec3 vWP; varying vec3 vN;
void main(){
  vec3 e = 0.5 * vScale - abs(vBoxP);
  float lo = min(e.x, min(e.y, e.z)), hi = max(e.x, max(e.y, e.z));
  float edge = e.x + e.y + e.z - lo - hi;
  float aa = fwidth(edge);
  float line = 1.0 - smoothstep(aa * 0.35, aa * 1.35, edge);
  // the drawing appears from the ground up, as if sketched
  float h = vWP.y - uBase;
  float rev = smoothstep(h - 0.6, h, uReveal * 12.0);
  // a breath of red wash between the lines, so the plan still reads as a volume from builder height
  float wash = 0.07 + 0.04 * max(vN.y, 0.0);
  float a = max(line * 0.9, wash) * rev;
  vec3 ink = mix(vec3(0.62, 0.07, 0.035), vec3(0.42, 0.045, 0.022), uNight), paper = ink * 0.8;
  // the parts behind a roof or a tree: its lines and a breath of wash, so a spot behind a house still shows its house
  a *= mix(1.0, 0.45, uHid);
  vec3 col = mix(paper, ink, line);
  gl_FragColor = vec4(col, a);
}`;

// the building itself, from the kit's pools: a small double of each pool it uses, sharing geometry and materials
function createReal(kit) {
  const root = new THREE.Group(), pools = new Map();
  const twin = (src, a) => {
    const g = new THREE.BufferGeometry();
    g.setIndex(src.index);
    for (const k in src.attributes) if (k !== 'aBuild' && k !== 'aVar') g.setAttribute(k, src.attributes[k]);
    for (const gr of src.groups) g.addGroup(gr.start, gr.count, gr.materialIndex);
    g.setAttribute('aBuild', a.build); g.setAttribute('aVar', a.v);
    return g;
  };
  function room(name, n) {
    let e = pools.get(name);
    if (e && e.cap >= n) return e;
    if (e) for (const m of e.meshes) { root.remove(m); m.geometry.dispose(); m.dispose(); }
    const cap = Math.max(16, Math.ceil(n * 1.5)), P = kit.pools[name];
    const a = { build: new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), v: new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4) };
    e = { cap, a, im: null, meshes: [] };
    for (const src of [P.mesh, P.far, P.near]) {
      if (!src) continue;
      const m = new THREE.InstancedMesh(twin(src.geometry, a), src.material, src === P.mesh ? cap : 1);
      if (e.im) m.instanceMatrix = e.im; else e.im = m.instanceMatrix;
      m.castShadow = src.castShadow; m.receiveShadow = src.receiveShadow;
      m.customDepthMaterial = src.customDepthMaterial;
      m.layers.mask = src.layers.mask;
      m.frustumCulled = false;
      m.name = 'ghost:' + src.name;
      e.meshes.push(m); root.add(m);
    }
    pools.set(name, e);
    return e;
  }
  return {
    root,
    set(list) {
      const by = new Map();
      for (const p of list.parts) { if (!by.has(p.pool)) by.set(p.pool, []); by.get(p.pool).push(p); }
      for (const e of pools.values()) for (const m of e.meshes) { m.count = 0; m.visible = false; }
      for (const [name, ps] of by) {
        const e = room(name, ps.length);
        ps.forEach((p, i) => {
          p.m.toArray(e.im.array, i * 16);
          e.a.build.setXYZW(i, -1e6, p.dur, p.dy, p.mode);
          e.a.v.setXYZW(i, p.v[0], p.v[1], p.v[2], p.v[3]);
        });
        e.im.needsUpdate = e.a.build.needsUpdate = e.a.v.needsUpdate = true;
        for (const m of e.meshes) { m.count = ps.length; m.visible = true; }
      }
    },
  };
}

export function createGhost(kit) {
  const uniforms = { uReveal: { value: 0 }, uBase: { value: 0 }, uNight: U.uNight };
  // depth written so the boxes of one house do not pile their wash where they overlap
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, depthWrite: true, depthTest: true });
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, 512);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.layers.set(LAYER_FX);
  mesh.renderOrder = 10;
  mesh.name = 'ghost';
  // the same boxes again where something stands in front of them (same shader, so no program of its own)
  const hidMat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...uniforms, uHid: { value: 1 } }, transparent: true, depthWrite: false, depthTest: true, depthFunc: THREE.GreaterDepth });
  uniforms.uHid = { value: 0 };
  const hid = new THREE.InstancedMesh(mesh.geometry, hidMat, 512);
  hid.instanceMatrix = mesh.instanceMatrix;
  hid.count = 0;
  hid.frustumCulled = false;
  hid.layers.set(LAYER_FX);
  hid.renderOrder = 9;
  hid.name = 'ghost-hidden';
  const root = new THREE.Group(), real = createReal(kit);
  root.add(hid, mesh, real.root);
  // its door lantern: a light of its own on the paving, the walls beside it and the water
  const lamp = { pos: new THREE.Vector3(), col: new THREE.Vector3(0.8, 0.43, 0.2), r: 3.4 }, door = new THREE.Vector3();
  const plan = { top: 0 };
  const _m = new THREE.Matrix4();
  const api = {
    root, uniforms,
    lights: [],
    // list: the building's part list, in its own frame
    set(list) {
      const boxes = outlineFromParts(list);
      real.set(list);
      // the lantern nearest the street, or where one would hang
      let best = null;
      for (const p of list.parts) if (p.pool === 'lantern') { const e = p.m.elements; if (e[13] < 4.5 && (!best || e[14] > best[14] + 0.2 || (e[14] > best[14] - 0.2 && Math.abs(e[12]) < Math.abs(best[12])))) best = e; }
      if (best) door.set(best[12], best[13] - 0.2, best[14] + 0.35); else door.set(0, 2.3, 3.2);
      // (what stands above this is not the building's own: the light in its windows stops there)
      plan.top = 0;
      for (const p of list.parts) plan.top = Math.max(plan.top, p.m.elements[13] + 0.6);
      mesh.count = hid.count = Math.min(boxes.length, 512);
      for (let i = 0; i < mesh.count; i++) mesh.setMatrixAt(i, boxes[i]);
      mesh.instanceMatrix.needsUpdate = true;
      uniforms.uReveal.value = 0;
    },
    place(x, y, z, yaw, valid, fp) {
      root.position.set(x, y, z);
      root.rotation.set(0, yaw, 0);
      real.root.visible = valid;
      mesh.visible = hid.visible = !valid;
      const c = Math.cos(yaw), s = Math.sin(yaw);
      lamp.pos.set(x + door.x * c + door.z * s, y + door.y, z - door.x * s + door.z * c);
      U.uGhost.value.set(x, z, fp.hx + 0.03, fp.hz + 1.3); // (its neighbours stand wall to wall with it; its eaves and step reach out)
      U.uGhostR.value.set(c, s, y + plan.top, valid ? 1 : 0);
      if (valid) { U.uSel.value.set(x, z, fp.hx, fp.hz); U.uSelR.value.set(c, s, y + plan.top, 1); }
      uniforms.uBase.value = y;
    },
    update(dt) { uniforms.uReveal.value = Math.min(1, uniforms.uReveal.value + dt * 2.2); },
    show(v) {
      root.visible = v;
      const on = v && real.root.visible;
      if (!on) U.uGhostR.value.w = 0;
      api.lights.length = 0;
      if (on) api.lights.push(lamp);
    },
    get visible() { return root.visible; },
    get top() { return plan.top; },
  };
  root.visible = false;
  return api;
}

// the outline of a house for the preview: plinth, walls, the gable steps, the roof planes and the ridge
function outlineFromParts(list) {
  // a house draws its own plan: volumes, openings, roof planes and copings, not every panel and board
  if (list.ownOutline) return list.outline.slice(0, 512);
  const out = [];
  for (const p of list.parts) {
    if (p.pool === 'plaster' || (p.pool === 'ridge' && p.v[1] > 0.5) || p.pool === 'lattice') out.push(p.m);
  }
  return out.concat(list.outline);
}
