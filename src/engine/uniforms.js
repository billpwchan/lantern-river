// One set of uniforms drives every material, so light, air, season and weather stay consistent everywhere.
import * as THREE from 'three';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const v4 = (x = 0, y = 0, z = 0, w = 0) => new THREE.Vector4(x, y, z, w);

// Lamps (light contract). Static lamps live in town.lamps and in LAMPS (for code that runs before the town exists):
// { pos, kind: 'lantern'|'window'|'lamp', t, n (windows: outward normal), w, power, col (hue), off/on (hours after
// 22:00 it goes out / comes back), hide }. Moving lamps come from life.lights each frame. After changing an entry in
// place (hide, pos) or removing one, call markLampsDirty().
export const LAMPS = [];
export const lampState = { version: 0 };
export function markLampsDirty() { lampState.version++; }
// the light grid: 2 m cells over the site, each listing the (at most CAP) lamps that matter most there; one half-float
// texture holds the cell headers (rows 0..HR-1: first entry row x16 + count, first entry column, the cell's highest
// lamp, a bit mask of the moving lamps that reach it) and then the entries, two texels each (1024 entries a row)
export const LAMP_TEX = { W: 2048, HR: 22, ROWS: 64, NC: 208, CELL: 2, CAP: 6, DYN: 11 };

// bounced light (engine/bounce-light.js): the fields' span over the site, the height they start at and how far up they reach (m)
export const GI_BOX = { SPAN: 416, Y0: -0.4, HIGH: 12.8 };

// the lamps' own shadows (engine/lamp-shadows.js): a face's side in texels, the texels its edge is widened by, near and far (m)
export const SHADE = { F: 128, EDGE: 3, NEAR: 0.24, FAR: 7.5 };
// people whose shadow may be in the picture, as the frame places them: x, feet, z, height each (folk/people.js writes,
// engine/lamp-shadows.js sorts them into WALK.N squares a side, WALK.C metres each, four to a square)
export const WALK = { N: 48, C: 2, CAP: 400, n: 0, list: new Float32Array(1600) };

// the lit town (engine/lit-map.js): texels a side, metres a side
export const WAKE_N = 512, WAKE_SPAN = 416;

// one KTX2 transcoder for every model: each loader starts its own pool of workers and its own copy of the wasm
let ktx = null;
export function ktx2(renderer) {
  if (!ktx) ktx = new KTX2Loader().setTranscoderPath('./assets/basis/').detectSupport(renderer);
  return ktx;
}

export const U = {
  uTime: { value: 0 },
  uSunDir: { value: v3(0.3, 0.2, -0.9).normalize() }, // toward the dominant light (sun, or moon at night)
  uTrueSun: { value: v3(0.3, 0.2, -0.9).normalize() },
  uMoonDir: { value: v3(-0.3, 0.5, -0.8).normalize() },
  uMoonSize: { value: 1 }, // the disc's size, as a multiple of its own (env.moonSize)
  uSunCol: { value: v3(4, 3, 2) },
  uFogSun: { value: v3(1, 0.7, 0.4) },
  uFogAway: { value: v3(0.4, 0.5, 0.6) },
  uFogParams: { value: v4(0.00035, 0.012, 0.035, 0) }, // haze/m, height fog k, height falloff, -
  uMist: { value: 0.6 },
  uWind: { value: v4(0.6, -0.8, 0.5, 0) }, // dir xz, strength, gust phase
  uSeason: { value: v4(1, 0, 0, 0) }, // spring, summer, autumn, winter weights
  uSnow: { value: 0 },
  uWet: { value: 0 },
  uRain: { value: 0 },
  uNight: { value: 0 },
  uFlash: { value: 0 },
  uFlashDir: { value: v3(0, 0.6, -0.8).normalize() },
  // fireworks: the summed light of the live bursts as one directional flash, and each burst as a point for the
  // water's glints (xyz, intensity; colour and radius)
  uFwCol: { value: v3() },
  uFwDir: { value: v3(0, 0.5, -0.8).normalize() },
  uFwL: { value: Array.from({ length: 3 }, () => v4(0, -999, 0, 0)) },
  uFwC: { value: Array.from({ length: 3 }, () => v4()) }, // rgb, radius of the burst (m)
  uSkyZen: { value: v3(0.1, 0.2, 0.4) },
  uSkyHor: { value: v3(0.5, 0.55, 0.6) },
  uAmbUp: { value: v3(0.3, 0.35, 0.45) },
  uAmbDown: { value: v3(0.12, 0.1, 0.08) },
  tLamps: { value: null },
  uLampGrid: { value: v4(-LAMP_TEX.NC * LAMP_TEX.CELL / 2, -LAMP_TEX.NC * LAMP_TEX.CELL / 2, 1 / LAMP_TEX.CELL, LAMP_TEX.NC) }, // grid origin x, z; cells per metre; cells a side
  uDynPos: { value: Array.from({ length: LAMP_TEX.DYN }, () => v4(0, -999, 0, 0)) }, // moving lamps: xyz, reach (0 ends the list)
  uDynCol: { value: Array.from({ length: LAMP_TEX.DYN }, () => v4()) }, // rgb intensity, code (< 1: a flickering flame)
  uLampFull: { value: 1 }, // 0 in the mirror pass: each cell's four strongest lamps only
  uFlick: { value: new Array(16).fill(1) }, // a flame's brightness now, for sixteen phases (engine/lamp-grid.js)
  uDynAll: { value: 0 }, // bit mask of the moving lamps too wide for the cells' masks, read everywhere
  // the selected building: a soft gold glow over everything inside its footprint box (game sets these every frame)
  uSel: { value: v4(0, 0, 0, 0) }, // centre x, z, half-size x, z
  uSelR: { value: v4(1, 0, 0, 0) }, // cos yaw, sin yaw, top y, strength 0..1 (0: none)
  // the building being placed (town/preview.js): its windows and lantern burn and it wears the gold rim
  uGhost: { value: v4(0, 0, 0, 0) }, // centre x, z, half-size x, z
  uGhostR: { value: v4(1, 0, 0, 0) }, // cos yaw, sin yaw, top y, 1 while it stands (0: none)
  uBoat: { value: v4(0, 0, 0, 0) }, // x, z, heading, speed
  uSpirit: { value: 0 }, // night fantasy layer intensity
  uLampOn: { value: 0 }, // lanterns and windows lit, dusk to dawn
  // 0 in the lanes, 1 high over the town at night: the moon goes down on the fields and the lamps carry, so that from
  // above it is the town that burns (main.js sets it with the view's height)
  uAloft: { value: 0 },
  tLampSh: { value: null }, uShade: { value: new THREE.Vector4() }, uShadeF: { value: new THREE.Vector2(1, 1) }, tWalk: { value: null }, uWalk: { value: new THREE.Vector4() }, // the lamps' own shadows (engine/lamp-shadows.js)
  tGiV: { value: null }, tGiE: { value: null }, tGiS: { value: null }, // sky visibility, bounced light, the sun's reach (engine/bounce-light.js)
  uGiOn: { value: 0 }, // 1 while the pipeline draws the town: anything drawn elsewhere (a card's picture) stands in the open
  tWake: { value: null }, // when each spot of the town was lit (engine/lit-map.js)
  uWakeP: { value: v4(-WAKE_SPAN / 2, -WAKE_SPAN / 2, WAKE_N / WAKE_SPAN, 0) }, // origin x, z; texels per metre; the build clock now
  uCall: { value: v3() }, // where a dark house that could be lit answers a hand that asked too far (x, z), and how strongly (play/flame.js)
  // the view camera's position, for distance effects that must agree between the view and the shadow pass (where
  // cameraPosition is the light's)
  uViewPos: { value: v3() },
  uPxM: { value: 1000 }, // pixels a metre covers at one metre from the eye, for relief that must go when it is finer than they are
  // 1 only while the pipeline draws the opaque world: patched opaque materials then write their ambient share to alpha
  uAoW: { value: 0 },
  // the builder camera's target xyz; w 0 off, 1 fade what is right at the lens, up to 2 also thin what stands in
  // front of the target (close views): a screen-door dither in the opaque pass
  uNearFade: { value: v4(0, 0, 0, 0) },
  uSkySpec: { value: 1 }, // strength of the sky seen in glossy surfaces
};
