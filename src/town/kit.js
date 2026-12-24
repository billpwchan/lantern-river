// The part kit. Every piece of every building (granite block, post, beam, wall panel, board, lattice, tile row, ridge)
// is one instance in a shared pool, so the whole town draws in a few dozen calls. Each instance carries the moment
// it is put in place; the vertex shader animates its arrival (rise, drop, lay, pop), so building costs the CPU nothing
// per frame and any moment can be reproduced from the clock alone.
import * as THREE from 'three';
import { Lists, share } from '../engine/cull.js';
import { U } from '../engine/uniforms.js';
import { LAYER_NOREFL } from '../engine/layers.js';
import { BU, EAVE_NEAR, LANTERN_NEAR } from './kit/state.js';
import { GEO } from './kit/shapes.js';
import { makeMaterials } from './kit/materials.js';
import { Pool } from './kit/pool.js';

// cull: draw only what can be seen (the town); without it every pool is drawn whole (the shelf's portraits)
export function createKit(tex, { cull = false } = {}) {
  const M = makeMaterials(tex);
  const small = { castShadow: false };
  const pools = {
    granite: new Pool('granite', GEO.box(), M.granite, 8192),
    plaster: new Pool('plaster', GEO.box(), M.plaster, 4096),
    // the triangle of a plain gable above its eave line
    gable: new Pool('gable', GEO.prism(), M.plaster, 256),
    wood: new Pool('wood', GEO.boxCh(), M.wood, 16384),
    post: new Pool('post', GEO.postRound(), M.wood, 2048),
    drum: new Pool('drum', GEO.drum(), M.granite, 1024),
    postCap: new Pool('postCap', GEO.postCap(), M.granite, 1024, cull ? { far: { geometry: GEO.postCapFar(), material: M.granite, at: 20 } } : {}),
    drumStone: new Pool('drumStone', GEO.drumStone(), M.granite, 128, cull ? { far: { geometry: GEO.drumStoneFar(), material: M.granite, at: 26 } } : {}),
    tile: new Pool('tile', GEO.strip(), M.tile, 16384, { far: { geometry: GEO.stripFar(), material: M.tileFar } }),
    // short tile rows: wall copings, door hoods, waist eaves
    tileS: new Pool('tileS', GEO.stripShort(), M.tile, 32768, { ...small, far: { geometry: GEO.stripShortFar(), material: M.tileFar } }),
    // the drip and cap closing each tile row at an eave
    eave: new Pool('eave', GEO.eaveEnd(), M.eave, 32768, { ...small, near: { geometry: GEO.eaveEndNear(), material: M.eaveNear, R: EAVE_NEAR, cap: 4096 } }),
    curl: new Pool('curl', GEO.curl(), M.clay, 1024),
    ridge: new Pool('ridge', GEO.box(), M.ridge, 8192),
    lattice: new Pool('lattice', GEO.plane(), M.lattice, 4096, small),
    lantern: new Pool('lantern', GEO.lantern(), M.lantern, 512, { ...small, near: { geometry: GEO.lanternNear(), material: M.lanternNear, R: LANTERN_NEAR, cap: 160 } }),
    cloth: new Pool('cloth', GEO.cloth(), M.cloth, 1024, small),
    sign: new Pool('sign', GEO.box(), M.sign, 256, small),
    plant: new Pool('plant', GEO.plant(), M.plant, 1024, small),
    // what is seen through open fronts
    furn: new Pool('furn', GEO.box(), M.furn, 4096, small),
    ware: new Pool('ware', GEO.jar(), M.ware, 2048, small),
    // what each household hangs out for the season
    sbox: new Pool('sbox', GEO.box(), M.sbox, 4096),
    sround: new Pool('sround', GEO.jarLo(), M.sround, 4096),
    bloom: new Pool('bloom', GEO.bloom(), M.sround, 256),
  };
  // thousands of small pieces the rippled mirror cannot resolve: drawn in the frame and its shadows, not in the water
  for (const n of ['tileS', 'eave', 'cloth', 'sign', 'plant', 'furn', 'ware', 'sbox', 'sround', 'bloom']) {
    pools[n].mesh.layers.set(LAYER_NOREFL);
    pools[n].far?.layers.set(LAYER_NOREFL);
    pools[n].near?.layers.set(LAYER_NOREFL);
  }
  const group = new THREE.Group();
  group.name = 'town';
  for (const p of Object.values(pools)) { group.add(p.mesh); if (p.far) group.add(p.far); if (p.near) group.add(p.near); }
  let mirrorOf = (p) => p.mesh;
  let see = null;
  if (cull) {
    const all = Object.values(pools), lod = () => BU.uTileLod.value;
    for (const p of all) for (const m of p.culled(lod)) group.add(m);
    mirrorOf = (p) => p.cull.draws[0].mesh;
    // before a frame is drawn: the lists follow the eye, and any pool that has changed is read again
    const lists = new Lists(all.map((p) => p.cull));
    see = (camera, dist, light) => lists.see(camera, dist, light);
  }
  // the near sets follow the eye: refreshed as the scene's matrices are, before anything of a frame is uploaded
  const nears = cull ? [] : Object.values(pools).filter((p) => p.near);
  const um = group.updateMatrixWorld;
  group.updateMatrixWorld = function (force) { for (const p of nears) p.nearTick(U.uViewPos.value); um.call(this, force); };
  const commit = () => { for (const p of Object.values(pools)) p.commit(); };
  // [mesh, geometry]: in the rippled mirror the near tile rows draw with the far strip too (pipe.reflection.lod)
  const attrs = (m) => ({ aBuild: m.geometry.attributes.aBuild, aVar: m.geometry.attributes.aVar }), tm = mirrorOf(pools.tile);
  const mirrorLod = [[tm, cull ? share(pools.tile.far.geometry, attrs(tm)) : pools.tile.far.geometry]];
  // the carved stones as their coarse twins
  if (cull) for (const p of [pools.postCap, pools.drumStone]) { const m = mirrorOf(p), g = share(p.far.geometry, attrs(m)); mirrorLod.push([m, g]); p.cull.draws[0].twin = g; }
  // and the timber as plain boxes: its chamfers are millimetres
  {
    const g = GEO.box(), w = pools.wood, wm = mirrorOf(w);
    mirrorLod.push([wm, g]);
    w.twin = g;
    g.setAttribute('aBuild', wm.geometry.attributes.aBuild); g.setAttribute('aVar', wm.geometry.attributes.aVar);
    if (cull) for (const [m, q] of mirrorLod) for (const p of [pools.tile, w]) if (p.cull.draws[0].mesh === m) p.cull.draws[0].twin = q;
  }
  return { pools, group, materials: M, commit, mirrorLod, see };
}
