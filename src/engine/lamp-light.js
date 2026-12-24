// Every lit lamp in town: binned into the light grid the surfaces read, with the shadows and the glow in the air that
// belong to it. moving: lists of lamps that go about (boats, lanterns in the hand).
import { U, LAMPS } from './uniforms.js';
import { LampField, LampGlow } from './lamp-grid.js';
import { LAYER_FX } from './layers.js';
import { BU } from '../town/kit/state.js';

export function createLampLight({ scene, pipe, town, rig, env, camera, moving }) {
  const lampField = new LampField();
  const lampLists = [town.lamps, LAMPS];
  // built once now, so the texture uploads behind the loader rather than when the lamps first come on
  lampField.sync(lampLists, BU.uBuildT.value, env.hours);
  pipe.lamps = lampField;
  // and what stands in their light
  const lampShade = pipe.shades, P = town.kit.pools;
  lampShade.attach(scene, [P.granite.mesh.geometry, P.gable.mesh.geometry, P.post.mesh.geometry, P.tile.far.geometry]);
  pipe.gi.onChange = (box) => lampShade.changed(box);
  lampField.shades = lampShade;
  lampField.dynLists = moving;
  // their glow in the night air, drawn with the effects; empty by day, never hidden, so the prewarm compiles it
  const lampGlow = new LampGlow(lampField);
  lampGlow.mesh.layers.set(LAYER_FX);
  scene.add(lampGlow.mesh);
  lampField.glow = lampGlow;
  function update() {
    // the near-camera fade follows the builder camera only; boat and festival shots are framed by hand
    U.uNearFade.value.set(rig.target.x, rig.target.y, rig.target.z, rig.enabled ? 1 : 0); // the half-dither band read as screen-door dots on roofs at dpr 1: near fade only
    // by day nothing reads the grid; it catches up the moment the lamps come on
    if (env.lampOn <= 0.01) { lampGlow.update(0); return; }
    lampLists[0] = town.lamps;
    lampShade.update(lampLists, camera.position); lampShade.people(rig.target);
    lampField.sync(lampLists, BU.uBuildT.value, env.hours);
    lampField.dynamic(moving, rig.target);
    lampGlow.update(Math.min(0.35 + 0.5 * U.uMist.value, 1.2) * (1 + 2.4 * U.uAloft.value));
  }
  return { field: lampField, update };
}
