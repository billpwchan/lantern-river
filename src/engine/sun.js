// The sun (at night the moon), its shadow fitted to what the eye sees, and the light of the sky.
import * as THREE from 'three';
import { U } from './uniforms.js';
import { SHADOW_N } from './device.js';

export function createSun(scene, camera) {
  const sun = new THREE.DirectionalLight(0xffffff, 1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(SHADOW_N, SHADOW_N);
  // three would hang a colour picture of the same size on the shadow map, which nothing reads: one byte a texel, not four
  {
    const m = sun.shadow.map = new THREE.WebGLRenderTarget(SHADOW_N, SHADOW_N, { format: THREE.RedFormat, generateMipmaps: false });
    const d = m.depthTexture = new THREE.DepthTexture(SHADOW_N, SHADOW_N, THREE.UnsignedIntType);
    d.format = THREE.DepthFormat; d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter;
  }
  sun.shadow.bias = -0.0001;
  sun.shadow.normalBias = 0.03;
  const sc = sun.shadow.camera;
  sc.near = 1; sc.far = 900;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, Math.PI);
  scene.add(hemi);

  // the shadow frustum fitted, in the light's frame, to the slice of the view where shadow detail reads (ground up to
  // the roofs, out to `reach`). Its size moves in 6% steps and its centre in whole texels, so a pan does not crawl
  // the shadow edges. Returns the texel size in metres.
  const fitted = { k: new THREE.Vector3(), lx: new THREE.Vector3(), ly: new THREE.Vector3(), cx: 0, cy: 0, hw: 0, hh: 0 };
  const fitShadow = (() => {
    const lx = new THREE.Vector3(), ly = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
    const fw = new THREE.Vector3(), rt = new THREE.Vector3(), cu = new THREE.Vector3(), d = new THREE.Vector3(), p = new THREE.Vector3();
    const CEIL = 40, FLOOR = -1.5, N = SHADOW_N;
    const q = (v) => Math.pow(1.06, Math.ceil(Math.log(Math.max(v, 6)) / Math.log(1.06)));
    return (k, reach) => {
      lx.crossVectors(UP, k);
      if (lx.lengthSq() < 1e-8) lx.set(1, 0, 0);
      lx.normalize();
      ly.crossVectors(k, lx);
      camera.getWorldDirection(fw);
      rt.crossVectors(fw, camera.up).normalize();
      cu.crossVectors(rt, fw);
      const ty = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), tx = ty * camera.aspect;
      const o = camera.position;
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      const add = (v) => {
        const a = v.dot(lx), b = v.dot(ly), c = v.dot(k);
        x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); z0 = Math.min(z0, c); z1 = Math.max(z1, c);
      };
      for (let i = 0; i < 4; i++) {
        d.copy(fw).addScaledVector(rt, (i & 1 ? 1 : -1) * tx).addScaledVector(cu, (i & 2 ? 1 : -1) * ty);
        let t = reach;
        if (d.y < 0 && o.y > FLOOR) t = Math.min(t, (FLOOR - o.y) / d.y);
        if (d.y > 0 && o.y < CEIL) t = Math.min(t, (CEIL - o.y) / d.y);
        add(p.copy(o).addScaledVector(d, Math.max(t, 1)));
        add(p.copy(o).addScaledVector(d, 1));
      }
      const hw = q((x1 - x0) / 2), hh = q((y1 - y0) / 2);
      const txW = (2 * hw) / N, txH = (2 * hh) / N;
      const cx = Math.round((x0 + x1) / 2 / txW) * txW, cy = Math.round((y0 + y1) / 2 / txH) * txH;
      // the light stands beyond the nearest point toward the sun, with room behind for roofs and trees that cast in
      const back = z1 + 120;
      sun.position.set(0, 0, 0).addScaledVector(lx, cx).addScaledVector(ly, cy).addScaledVector(k, back);
      sun.target.position.copy(sun.position).sub(k);
      sc.left = -hw; sc.right = hw; sc.top = hh; sc.bottom = -hh;
      sc.near = 1; sc.far = back - z0 + 20;
      sc.updateProjectionMatrix();
      const b = fitted; b.k.copy(k); b.lx.copy(lx); b.ly.copy(ly); b.cx = cx; b.cy = cy; b.hw = hw; b.hh = hh;
      return Math.max(txW, txH);
    };
  })();

  // key light centred on what the camera looks at, its shadow frustum sized to the view
  function update(dist) {
    const k = U.uSunDir.value;
    const texel = fitShadow(k, THREE.MathUtils.clamp(dist * 1.8, 60, 380));
    // a few centimetres of depth bias over the frustum's range; the normal offset and the soft edge follow the texel
    sun.shadow.bias = -0.03 / (sc.far - sc.near);
    sun.shadow.normalBias = texel * 1.4;
    sun.shadow.radius = THREE.MathUtils.clamp(0.035 / texel, 1, 2.5);
    const scol = U.uSunCol.value;
    const si = Math.max(scol.x, scol.y, scol.z);
    sun.intensity = si;
    if (si > 0) sun.color.setRGB(scol.x / si, scol.y / si, scol.z / si);
    hemi.color.setRGB(U.uAmbUp.value.x, U.uAmbUp.value.y, U.uAmbUp.value.z);
    hemi.groundColor.setRGB(U.uAmbDown.value.x, U.uAmbDown.value.y, U.uAmbDown.value.z);
  }
  return { light: sun, fitted, update };
}
