// PBR maps (Poly Haven, CC0): <id>_diff (sRGB), <id>_nor (GL), <id>_arm (AO, roughness, metal). KTX2, already flipped
// (tools/textures/encode.sh): they stay compressed on the GPU and are unpacked off the main thread.
// The town opens with the 1024 set (5.6 MB, all a phone gets); the 2048 set (22 MB) comes in behind it and takes its
// place map by map, before the paper lifts wherever the line is quick enough. tex.also: copies of a map in use under
// other settings (the bark's), which are handed the same picture.
import * as THREE from 'three';
import { ktx2 } from './uniforms.js';
import { LEAN } from './device.js';

const BASE = './assets/tex/';
const MAPS = [
  'white_rough_plaster_diff', 'white_rough_plaster_nor', 'worn_mossy_plasterwall_diff', 'weathered_brown_planks_diff',
  'weathered_brown_planks_nor', 'rough_wood_diff', 'rough_wood_nor', 'grass_ground_diff', 'grass_ground_nor', 'grass_ground_arm',
  'sparse_grass_diff', 'sparse_grass_nor', 'dirt_diff', 'dirt_nor', 'dirt_arm', 'brown_mud_leaves_01_diff', 'brown_mud_leaves_01_nor',
  'mossy_rock_diff', 'bark_willow_diff', 'bark_willow_nor', 'granular_concrete_diff', 'granular_concrete_nor',
  'concrete_floor_worn_001_diff', 'rock_boulder_dry_diff', 'rock_boulder_dry_nor',
];

export async function loadTextures(renderer) {
  const K = ktx2(renderer), aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy()), out = { also: [] };
  await Promise.all(MAPS.map(async (id) => {
    const t = await K.loadAsync(`${BASE}1k/${id}.ktx2`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = aniso;
    t.colorSpace = id.endsWith('_diff') ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    out[id] = t;
  }));
  return out;
}

// the sharper set, two at a time, each put on the card in a frame of its own
export async function sharpen(renderer, tex) {
  if (LEAN) return;
  const K = ktx2(renderer), queue = [...MAPS];
  const put = (t, n) => {
    const all = [t, ...tex.also.filter((c) => c.source === t.source)];
    for (const c of all) c.dispose(); // their one place on the card was made for the smaller picture
    for (const c of all) { c.image = n.image; c.mipmaps = n.mipmaps; c.format = n.format; c.type = n.type; c.needsUpdate = true; }
    for (const c of all) renderer.initTexture(c);
  };
  const hand = async () => {
    for (let id; (id = queue.shift()); ) {
      try {
        const n = await K.loadAsync(`${BASE}2k/${id}.ktx2`);
        await new Promise((r) => (document.hidden ? setTimeout(r) : requestAnimationFrame(r)));
        put(tex[id], n);
      } catch (e) { console.warn('[tex]', id, e); } // (the smaller one stays)
    }
  };
  await Promise.all([hand(), hand()]);
}
