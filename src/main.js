// The start of it all: makes the town piece by piece in the page's own time (engine/breathe.js), ties what the player does
// to what is seen, heard and counted, and runs the frame.
import * as THREE from 'three';
import { breathe } from './engine/breathe.js';
import { CameraRig } from './engine/camera.js';
import { Environment } from './engine/environment.js';
import { watchLoss, cannotDraw } from './engine/gpu-lost.js';
import { createLampLight } from './engine/lamp-light.js';
import { createFx } from './engine/particles.js';
import { Pipeline } from './engine/pipeline.js';
import { createSun } from './engine/sun.js';
import { loadTextures, sharpen } from './engine/textures.js';
import { U } from './engine/uniforms.js';
import * as SITE from './land/site.js';
import { buildCanals } from './land/canal.js';
import { postsFollow } from './land/canal/lamp-posts.js';
import { layFields } from './land/fields.js';
import { createGrass } from './land/grass.js';
import { createMulberries } from './land/mulberry.js';
import { createSiteTexture } from './land/site-texture.js';
import { createSky } from './land/sky.js';
import { createTerrain, createGroundMask } from './land/terrain.js';
import { createTrees } from './land/trees.js';
import { plantSite } from './land/trees/planting.js';
import { createWater } from './land/water.js';
import { createKit } from './town/kit.js';
import { BU } from './town/kit/state.js';
import { corridorClear } from './town/house/corridors.js';
import { houseWalls } from './town/house/plan.js';
import { layOldTown } from './town/old-town.js';
import { createGhost } from './town/preview.js';
import { Town } from './town/town.js';
import { createLife } from './folk/life.js';
import { createGame } from './game/game.js';
import { QUARTERS } from './game/quarters.js';
import * as SAVE from './game/save.js';
import { createFinaleEye } from './play/finale-camera.js';
import { createFlame } from './play/flame.js';
import { createHabits } from './play/habits.js';
import { createHands } from './play/hands.js';
import { openTown } from './play/opening.js';
import { createPlay } from './play/play.js';
import { TownAudio } from './audio/audio.js';
import { createHud } from './ui/hud.js';
import { createSpots } from './ui/spots.js';

// { id: { day: { art }, night: { art } } }
const SHELF_ART = {};
for (const [f, art] of Object.entries(import.meta.glob('./ui/art/shelf/*.webp', { eager: true, import: 'default' }))) {
  const [, id, mode] = /([\w-]+)-(day|night)\.webp$/.exec(f);
  (SHELF_ART[id] ??= {})[mode] = { art };
}

const params = new URLSearchParams(location.search);
// ?apart: how the picture is made (ui/apart.js), in a town of its own, lit, on a fixed hour
const APART = params.has('apart');
if (APART) for (const [k, v] of [['fresh', '1'], ['title', '0'], ['rate', '0']]) params.set(k, v);
// the layout the town of 12-12 to 12-22 was seeded with (town.seeded, as its save carries it)
const OLD_LAYOUT = !params.has('fresh') && SAVE.pendingLayout?.() === 'k0kbm3:34';

async function boot() {
  const canvas = document.getElementById('c');
  // everything there is, for the parts that must know of each other (people look at the camera's view, the interface at
  // the hour); complete once the town stands, and to be played with in the console as __river
  const world = {};
  let pipe;
  try { pipe = new Pipeline(canvas); } catch (e) { cannotDraw(); throw e; }
  // nothing is drawn until the prewarm (index.html) has compiled every program off the main thread: one frame drawn
  // before it makes each program compile in turn while the page stands still (17 s and more on a first visit)
  pipe.hold = true;
  const renderer = pipe.renderer;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 6000);
  const rig = new CameraRig(camera, canvas);
  rig.goal.set(-5, 1, -12); rig.target.copy(rig.goal);
  rig.yaw = rig.yawGoal = Number(params.get('yaw') ?? 0.95);
  rig.dist = rig.distGoal = Number(params.get('dist') ?? 54);

  const env = new Environment();
  if (params.has('h')) env.setHours(Number(params.get('h')), true);
  if (params.has('s')) { env.setSeason(Number(params.get('s'))); }
  if (params.has('w')) env.setWeather(params.get('w'));
  env.update(0, true);

  const t0 = performance.now();
  const tex = await loadTextures(renderer);
  const ground = createGroundMask();
  await pipe.gi.site();
  await breathe();
  const siteTex = await createSiteTexture();
  await layFields();
  const terrain = await createTerrain(tex, ground, siteTex);
  scene.add(terrain);
  await breathe();
  const sky = createSky();
  scene.add(sky.mesh);
  await breathe();
  const water = createWater(pipe.reflection);
  scene.add(water.mesh);
  await breathe();
  const TOUCH = matchMedia('(pointer: coarse)').matches;
  const LITE = params.has('lite') || TOUCH;
  const grass = createGrass(siteTex, ground.tex, LITE);
  scene.add(grass);

  await breathe();
  const kit = createKit(tex, { cull: !params.has('nocull') });
  scene.add(kit.group);
  pipe.reflection.lod.push(...kit.mirrorLod);
  await breathe();
  const canalStats = buildCanals(kit);
  await breathe();
  const town = new Town(kit, ground);
  const mulberries = createMulberries(LITE);
  scene.add(mulberries);
  postsFollow(town);
  const ghost = createGhost(kit);
  scene.add(ghost.root);
  const spots = createSpots({ heightAt: SITE.heightAt });
  scene.add(spots.root);
  console.log(`[river] world ${(performance.now() - t0).toFixed(0)}ms`, JSON.stringify(canalStats));

  const sun = createSun(scene, camera);
  // (the lights stand before anything is drawn: a program is made for the lights it is drawn under)
  pipe.early(scene, camera);
  await breathe();
  const corridorSpans = await layOldTown(town, kit, OLD_LAYOUT);
  // the old town is complete: its buildings get their ids (the same on every load) before anything else is built
  town.sealSeeded();
  await breathe();
  const trees = await createTrees(tex);
  trees.kit = kit;
  scene.add(trees.group);
  const inBuilding = (x, z, r) => town.solid.some((b) => {
    const dx = x - b.x, dz = z - b.z, c = Math.cos(b.yaw), s = Math.sin(b.yaw);
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    return Math.abs(lx) < b.fp.hx + r && Math.abs(lz) < b.fp.hz + r;
  });
  await breathe();
  await plantSite(trees, SITE, inBuilding, town.buildings);
  await breathe();
  const life = createLife(water, world);
  await breathe();
  const folkIn = life.loadPeople?.(renderer); // the townspeople's bodies come in while the town is being built
  life.setCorridors(town.corridors);
  pipe.reflection.lod.push(...life.mirrorLod);
  scene.add(life.group);
  await breathe();
  const fx = createFx();
  scene.add(fx.group);
  life.useFx(fx);
  life.useTown(town);
  // play: the player's boat, net, river lanterns and festivals; it poses its boat in life's meshes before life.update
  const play = createPlay({ scene, camera, rig, town, life, env, kit, trees, canvas, setTool: (id) => hands.setTool(id) });
  // the light the player carries through the dark town (what is lit, where it can go next)
  await breathe();
  const flame = createFlame({ town, camera, rig, BU, heightAt: SITE.heightAt, getTrees: () => trees });
  scene.add(flame.mesh);
  // the people and the chimneys come from the game (src/game: residents → life.setPeople, keepChimneys)
  town.onPlace = (b) => {
    if (b.parts?.walls) b.walls = houseWalls(b);
    life.addBuild?.(b, b.t0);
    clearTrees(b);
    trees.openFront(b, BU.uBuildT.value - b.t0 < 1);
  };
  town.onRebuild = (b) => clearTrees(b);
  const clearTrees = (b) => trees.clear((x, z) => {
    const dx = x - b.x, dz = z - b.z, c = Math.cos(b.yaw), s = Math.sin(b.yaw);
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    // a house with its own corridor clears the lane in front of it out to the water as well
    const reach = b.spec?.corridor ? b.spec.depth / 2 + 4.9 : b.fp.hz + 0.8;
    return Math.abs(lx) < b.fp.hx + 0.8 && lz > -b.fp.hz - 0.8 && lz < reach;
  });
  trees.clear(corridorClear(corridorSpans));
  // (after the trees and the houses are laid out, so neither the planting nor a save's fingerprint knows of them)
  if (!params.has('noback')) town.fillBehind(clearTrees);
  await breathe();
  console.log('[river] trees', trees.list.length);

  let game = null; // attached once the town can hold it: attachGame
  const audio = new TownAudio();
  await breathe();
  audio.turn = folkIn;
  audio.prepare();
  // the line, in turn: the town and its people, what the first strokes sound like, the sharper walls and ground, the rest
  audio.first.then(() => sharpen(renderer, tex)).catch(() => {}).then(() => audio.go());
  audio.festivals = () => (game?.festivals?.() ?? []).filter((f) => f.unlocked).map((f) => f.id);
  audio.hasPagoda = () => town.buildings.some((b) => b.type === 'pagoda');
  play.on('stroke', (e) => audio.scull(e.effort, e.side));
  play.on('bump', (e) => audio.knock(e.strength));
  play.on('mode', (e) => { audio.inBoat = e.mode === 'boat'; });
  play.on('net', (e) => audio.net(e));
  play.on('fishjump', (e) => audio.plip(e.x, e.z));
  play.on('festival', (e) => audio.festival(e));
  // the first touch anywhere wakes the sound
  const wake = () => { audio.start(); removeEventListener('pointerdown', wake); removeEventListener('keydown', wake); };
  addEventListener('pointerdown', wake);
  addEventListener('keydown', wake);
  // the light as it is carried: heard, seen, counted
  flame.on('catch', (e) => { audio.lamp?.(e); fx.lamp?.(e); hud.lamp?.(e); });
  flame.on('press', () => hud.stroke?.(true)); flame.on('stroke', () => hud.stroke?.(false));
  flame.on('site', (e) => { audio.site?.(e); hud.site?.(e); });
  flame.on('far', (e) => { audio.far?.(e); hud.far?.(e); });
  flame.on('change', () => { const L = [...flame.sites.values()]; audio.setLit?.(L.filter((q) => q.lit).length / Math.max(1, L.length)); });
  // what the light does in one quarter and in no other (the children of the gallery, the wind on the creek)
  const QUARTER = {}; for (const Q of QUARTERS) for (const id of Q.sites) QUARTER[id] = Q.id;
  const habits = createHabits({ flame, life, env, rig, now: () => BU.uBuildT.value, quarterOf: (id) => QUARTER[id], isDone: (q) => !game || !!game.quarters.find((v) => v.id === q)?.done, say: (k) => hud.tell?.(k) });
  // the flame put down to build comes back to the hand when the house stands, if it is still night and nothing else is held
  flame.on('built', () => { const h = hands.state; if (h.lent && !h.tool && hands.inTown() && env.night > 0.5) hands.setTool('flame'); h.lent = false; });
  flame.on('ember', (e) => { audio.ember?.(e); });
  flame.on('out', (e) => fx.lampOut?.(e));
  habits.on('gust', (e) => audio.gale?.(e));
  // the water stage with all its lamps burning: the gong, and the play begins there and then
  // (and the pagoda with its last storey alight: its own bell, over the whole water)
  let toldRiver = false;
  flame.on('site', (e) => {
    if (game?.finalePhase) return;
    if (e.rec?.type === 'stage') { life.strikeUp?.(); audio.strikeUp?.(e.rec.x, e.rec.z); }
    if (e.rec?.type === 'pagoda') audio.bell?.(e.rec.x, e.rec.z);
  });
  // the first house a drifting lantern lights by itself is worth a word: it is another way to carry the flame
  play.on('drifted', () => { if (!toldRiver) { toldRiver = true; hud.tell?.('river'); } });
  life.setLit?.((id) => flame.isLit(id));
  play.setFlame?.(flame);
  audio.flame = flame;
  // the eye of the finale, and the hand that takes the view back from it
  const finaleEye = createFinaleEye({ rig, home: { x: rig.goal.x, z: rig.goal.z, yaw: rig.yawGoal, dist: 62 }, setTool: (t) => hands.setTool(t), flame });
  canvas.addEventListener('pointerdown', () => { if (!(flame.still && flame.hand.on)) finaleEye.took(); }); // (a stroke is not a hand on the view)
  canvas.addEventListener('wheel', () => finaleEye.took(), { passive: true });
  const hud = createHud({
    world,
    env, audio, camera, rig, canvas,
    onTool: (id) => hands.setTool(id),
    onUndo: () => hands.undo(),
    onRedo: () => hands.redo(),
    onMove: (rec) => { hands.state.moving = rec; hands.setTool('move'); },
    onAction: (k, rec) => hands.act(k, rec),
    onPhoto: (on) => { if (on) { hands.setTool(null); hud.select(null); } },
    onGoal: () => hands.locateGoal(),
  });
  hud.setPlay(play);
  // (only what is in front of the house, where the eye is)
  hud.setFacts?.((rec) => ({ trees: trees.list.filter((t) => !t.gone && (t.x - rec.x) * Math.sin(rec.yaw) + (t.z - rec.z) * Math.cos(rec.yaw) > -1 && Math.hypot(t.x - rec.x, t.z - rec.z) < 9.5).map((t) => t.species), season: Math.floor(U.uSeason.value + 0.5) % 4, laundry: !!rec.spec?.laundry, shop: !!rec.spec?.shop, tea: !!rec.spec?.tea }));
  const hands = createHands({ canvas, camera, rig, pipe, town, trees, ghost, spots, life, play, flame, audio, hud });
  function attachGame(g) {
    game = g;
    hands.setGame(g);
    play.setGame(g);
    hud.setGame(g);
    g.on?.('trader', (e) => audio.trader(e));
    g.on?.('select', (e) => life.attend?.(e.hit?.kind === 'person' ? e.hit.id : null));
    g.on?.('trader', (e) => life.cargo?.(e));
    g.on?.('loaded', () => life.cargo?.({ phase: 'loaded', trader: g.trader }));
    life.cargo?.({ phase: 'loaded', trader: g.trader });
    g.on?.('quarter', (e) => { audio.quarter?.(e); hud.quarter?.(e); });
    g.on?.('unlock', () => audio.festivalsOpen());
    g.on?.('reveal', (e) => hud.reveal?.(e));
    // the town plays its part (play/finale-river.js: the river lanterns, the people on the banks); the eye is finaleEye's
    g.on?.('finale', (e) => { if (e.phase === 'dusk' || e.phase === 'dark') g.select?.(null); audio.finale?.(e.phase); play.finale?.({ ...e, eye: false }); finaleEye.event(e); });
    g.on?.('homecoming', (e) => life.homecoming?.(e));
  }

  pipe.afterWarm = async () => {
    // nobody changes their looks in front of the player; on a slow line the town does not wait for them for ever
    await Promise.race([folkIn, new Promise((r) => setTimeout(r, 8000))]);
  };
  // The shelf's pictures of each piece were painted beforehand from the pieces themselves (tools/pictures/shelf.mjs, which asks
  // for them here): painting them at every opening took a set of programs of its own, 2.4 s on a new machine
  hud.setThumbs(SHELF_ART);
  const paintShelf = async (each) => {
    const { createThumbStudio } = await import('./ui/shelf-pictures.js'), studio = createThumbStudio(renderer, tex);
    for (const it of hands.pieces) {
      if (it.ready === false || !it.spec || !it.parts) continue;
      const spec = it.spec(it.id === 'shop' ? 17 : it.id === 'house' ? 12 : 5);
      const bridge = (it.type ?? it.id) === 'bridge';
      if (bridge) spec.hw = 5;
      await each(await studio.draw({ id: it.id, parts: it.parts(spec), view: it.view ?? (bridge ? [1, 0.16, 0.3] : [0.85, 0.2, 1]), zoom: it.zoom ?? (bridge ? 0.9 : 1), base: bridge ? 0 : undefined }));
    }
  };
  await breathe();
  // the game (src/game): economy, residents, chronicle, clock, save, selection. It brings back the save here, behind
  // the loader
  // (the trees dress the old town first, the same before any save is opened: game.js)
  if (trees.pending) { const f = trees.pending; trees.pending = null; await f(town); await breathe(); }
  attachGame(createGame({ town, flame, env, life, trees, fx, camera, rig, play, U, BU, params }));
  hands.listen();
  // every light that moves: the flame in the hand, life's lanterns, the player's boat and the festivals, the preview
  const lamps = createLampLight({ scene, pipe, town, rig, env, camera, moving: [flame.lights, life.lights, play.lights, ghost.lights] });

  function resize() {
    pipe.resize();
    rig.fit(innerWidth / innerHeight);
  }
  addEventListener('resize', resize);
  resize();

  // how much of the town is lit, 0..1. The moon steps back over a few seconds, not in a jump with each house
  const DARK = { moon: 1.9, sky: 0.8, haze: 0.5 };
  let litNow = -1;
  function townLit(dt) {
    let a = 0, b = 0;
    for (const S of flame.sites.values()) { b++; if (S.lit) a++; }
    const to = b ? THREE.MathUtils.smoothstep(a / b, 0.04, 0.45) : 1;
    return (litNow = litNow < 0 ? to : litNow + (to - litNow) * (1 - Math.exp(-dt * 1.2)));
  }

  const clock = { t: 0, b: 0 };
  let last = performance.now();
  // one part of the town failing for a frame must not stop the picture, the hand or the saving: it is reported once and
  // the rest goes on
  const faults = new Map();
  const part = (name, f) => { try { f(); } catch (e) { const k = `${name}: ${e.message}`, n = (faults.get(k) ?? 0) + 1; faults.set(k, n); if (n === 1) console.error(name, e); } };
  function frame(now) {
    requestAnimationFrame(frame);
    const dtMs = Math.max(0, Math.min(100, now - last));
    last = now;
    const dt = dtMs / 1000;
    clock.t += dt;
    U.uTime.value = clock.t;
    // the build clock (every construction, upgrade and demolition show) runs on real time even while the day is
    // paused, so the player's own action always answers; at 3× it runs 3× too
    clock.b += dt * (game?.speed === 3 ? 3 : 1);
    BU.uBuildT.value = clock.b;
    BU.uHour.value = env.hours;
    // the game's day (?rate fixes its pace, ?rate=0 holds it still), its goods, people and chronicle
    part('game', () => game?.update(dt));
    part('env', () => env.update(dt));
    const aloft = env.night * THREE.MathUtils.smoothstep(rig.dist, 42, 115);
    U.uAloft.value = aloft;
    if (aloft > 0) {
      // from up here a lit town is its lamps, and the moon steps back for them; while the town is still dark there is
      // only the moon to see it by, and it comes forward instead
      const g = townLit(dt), m = THREE.MathUtils.lerp(DARK.moon, 0.38, g), a = THREE.MathUtils.lerp(DARK.sky, 0.65, g), h = THREE.MathUtils.lerp(DARK.haze, 1, g);
      U.uSunCol.value.multiplyScalar(1 + (m - 1) * aloft); U.uAmbUp.value.multiplyScalar(1 + (a - 1) * aloft); U.uAmbDown.value.multiplyScalar(1 + (a - 1) * aloft);
      U.uFogParams.value.x *= 1 + (h - 1) * aloft; U.uFogParams.value.y *= 1 + (h - 1) * aloft;
    }
    part('habits', () => habits.update(dt));
    part('flame', () => flame.update(dt));
    part('eye', () => finaleEye.update());
    rig.update(dt);
    rig.obstacles = town.solid;
    part('play', () => play.update(dt));
    part('grass', () => grass.userData.update(rig.target));
    part('mulberry', () => mulberries.userData.update(camera.position, town.buildings, trees.list));
    trees.clearWay = rig.enabled && !rig.photo && !rig.staged;
    part('trees', () => trees.update(rig.target));
    part('life', () => life.update(dt, U.uSeason.value, env.lampOn, env.hours));
    part('fx', () => fx.update(env, rig.target));
    part('hands', () => hands.update(dt));
    part('hud', () => hud.update());
    audio.setListener(rig.target.x, rig.target.z, rig.yaw, rig.dist);
    part('audio', () => audio.update(dt, env, U.uSeason.value));

    sky.uniforms.uCloud.value = env.cloud;
    sky.uniforms.uCloudDark.value = env.dark;
    sky.uniforms.uSunVis.value = env.sunVis;

    sun.update(rig.dist);

    U.uLampOn.value = env.lampOn;
    lamps.update();

    const cu = pipe.post.composite.uniforms;
    cu.uExposure.value = env.exposure;
    cu.uTime.value = clock.t;
    cu.uNightK.value = env.night;
    cu.uShaftCol.value.copy(U.uFogSun.value);
    cu.uSunVeil.value = env.sunVis * (1 - env.night) * 0.6;
    // glow only from what is brighter than a sunlit white wall at this exposure
    pipe.post.down.uniforms.uThresh.value = 1.5 / env.exposure;
    cu.uBloom.value = 0.07 + env.night * 0.15 + U.uAloft.value * 0.1;
    // a fixed lens focused on what the camera looks at: the background blur falls off as 1/focus, and wide views
    // stay sharp throughout
    pipe.focus = camera.position.distanceTo(rig.target);
    pipe.dofPx = pipe.dofOn === false ? 0 : Math.min(150 / pipe.focus, 8) * (1 - THREE.MathUtils.smoothstep(rig.dist, 35, 80));
    // in the boat the lens stays almost deep: what lies ahead down the canal is what the player steers by
    if (play.ownsCamera) { pipe.focus = play.focus; pipe.dofPx = pipe.dofOn === false ? 0 : play.dofPx; }

    camera.getWorldPosition(U.uViewPos.value);
    U.uPxM.value = 0.5 * pipe.H * camera.projectionMatrix.elements[5];
    kit.see?.(camera, rig.dist, sun.fitted);
    flame.field.flush(renderer);
    pipe.render(scene, camera, { water, sunDir: U.uTrueSun.value, shaftK: env.sunVis * (1 - env.night) * 0.4 });
    pipe.govern(dtMs);
  }
  openTown({ world, params, hud, game, rig, env, audio, setTool: hands.setTool });
  rig.obstacles = town.solid;
  watchLoss(canvas, () => game, () => [rig.goal.x, rig.goal.y, rig.goal.z, rig.yawGoal, rig.distGoal, env.hours]);
  window.__river = Object.assign(world, { THREE, sun: sun.light, renderer, scene, camera, pipe, rig, env, town, kit, trees, life, flame, game, play, hands, state: hands.state, setTool: hands.setTool, hud, audio, U, BU, clock, heightAt: SITE.heightAt, paintShelf });
  // the plants list themselves ready once __river.trees exists: the shelf looks again
  requestAnimationFrame(() => hud.refresh());
  requestAnimationFrame(frame);
  if (APART) {
    hud.show(false);
    const { openApart } = await import('./ui/apart.js');
    const open = () => openApart(world, params.get('apart'));
    if (document.querySelector('#lr-load:not(.done)')) addEventListener('river:ready', open, { once: true }); else open();
  }
}

boot().catch((e) => console.error(e));
