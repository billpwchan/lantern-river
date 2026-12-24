// The whole town in one long picture, taken from the running town itself: one wide view from beyond the south creek,
// rendered in upright strips through the same pipeline as every frame (so the light, the water and the grade are the
// player's own), each strip copied off the canvas right after its frame. The caller covers the screen meanwhile.
import * as THREE from 'three';

const ASPECT = 3.6;
const frames = (n) => new Promise((res) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : res()); f(); });

// town: { buildings }. Returns a canvas of about `height` pixels
export async function panorama({ camera, rig, canvas, pipe, town, height = 1000 }) {
  // the stretch of river the town stands on: everything the player has, with a little air at both ends
  const B = town.buildings, xs = B.map((b) => b.x).sort((a, b) => a - b);
  const x0 = xs[0] - 11, x1 = xs[xs.length - 1] + 11, mid = (x0 + x1) / 2, wide = Math.max(150, x1 - x0);
  // the banks do not run square to the map: the eye stands square to the line the houses keep, so the river lies level
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length, mz = B.reduce((a, b) => a + b.z, 0) / B.length;
  let sxz = 0, sxx = 0;
  for (const b of B) { sxz += (b.x - mx) * (b.z - mz); sxx += (b.x - mx) ** 2; }
  const slope = Math.max(-0.35, Math.min(0.35, sxx ? sxz / sxx : 0)), l = Math.hypot(1, slope);
  const at = new THREE.Vector3(mid, 7.4, mz + slope * (mid - mx)), eye = new THREE.Vector3(at.x - (slope / l) * wide * 0.84, wide * 0.3, at.z + (1 / l) * wide * 0.84);
  const dist = eye.distanceTo(at), vfov = THREE.MathUtils.radToDeg(2 * Math.atan(wide / ASPECT / 2 / dist));
  const cu = pipe?.post?.composite?.uniforms, kept = { fov: camera.fov, aspect: camera.aspect, dof: pipe?.dofOn, vig: cu?.uVignette?.value, chroma: cu?.uChroma?.value, target: rig.target.clone(), dist: rig.dist };
  const cw = canvas.width, ch = canvas.height, W = Math.round(ch * ASPECT), n = Math.ceil(W / (cw - 24)), step = n > 1 ? (W - cw) / (n - 1) : 0;
  const out = document.createElement('canvas');
  out.height = Math.min(height, ch); out.width = Math.round(out.height * ASPECT);
  const k = out.height / ch, ctx = out.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  rig.update = () => { camera.position.copy(eye); camera.lookAt(at); rig.target.set(mid, 1, 0); rig.dist = 190; };
  try {
    if (pipe) pipe.dofOn = false;
    if (cu?.uVignette) cu.uVignette.value = 0;
    if (cu?.uChroma) cu.uChroma.value = 0;
    camera.fov = vfov; camera.aspect = W / ch;
    for (let i = 0; i < n; i++) {
      const x = n > 1 ? step * i : (W - cw) / 2;
      camera.setViewOffset(W, ch, x, 0, cw, ch);
      // the mirror and the lamp grid read the frame before
      await frames(i ? 3 : 8);
      const strip = document.createElement('canvas');
      strip.width = Math.round(cw * k); strip.height = out.height;
      const sc = strip.getContext('2d');
      sc.imageSmoothingQuality = 'high';
      sc.drawImage(canvas, 0, 0, strip.width, strip.height);
      // a soft edge over the strip before it: the water moved on between the two
      if (i) { const g = sc.createLinearGradient(0, 0, 22 * k, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, '#000'); sc.globalCompositeOperation = 'destination-in'; sc.fillStyle = g; sc.fillRect(0, 0, strip.width, strip.height); }
      ctx.drawImage(strip, Math.round(x * k), 0);
    }
  } finally {
    delete rig.update;
    camera.clearViewOffset();
    camera.fov = kept.fov; camera.aspect = kept.aspect; camera.updateProjectionMatrix();
    rig.target.copy(kept.target); rig.dist = kept.dist;
    if (pipe) pipe.dofOn = kept.dof;
    if (cu?.uVignette) cu.uVignette.value = kept.vig;
    if (cu?.uChroma) cu.uChroma.value = kept.chroma;
  }
  return out;
}
