// The opening: low over the main canal in the last of the light, drifting up the water; a new town blue already and
// every lamp in it out, one with a history with its lamps coming on. 点灯 puts the flame in the player's hand: the night
// comes down as the eye settles over the water before the first house.
import { takeView } from '../engine/gpu-lost.js';
import { showTitle, dropTitle } from '../ui/title.js';

export function openTown({ world, params, hud, game, rig, env, audio, setTool }) {
  if (params.get('title') !== '0') {
    hud.show(false);
    const portrait = innerWidth < innerHeight;
    const home = { goal: rig.goal.clone(), yaw: rig.yawGoal, dist: rig.distGoal * (portrait ? 1.35 : 1) };
    // a new town begins with the flame (it finds its own place over the water); a town with a history lands where it
    // was left, with nothing in hand
    const fresh = !!game.fresh && !params.has('tool');
    const hours0 = params.has('h') ? env.hours : fresh ? 18.75 : 18.5;
    game.setHour(hours0, true);
    rig.enabled = false;
    rig.goal.set(-15, 1.2, -3);
    rig.target.copy(rig.goal);
    rig.yaw = rig.yawGoal = 1.4;
    rig.dist = rig.distGoal = portrait ? 64 : 48;
    rig.pitchBias = rig.pitchBiasGoal = -0.05;
    rig.ease = 0.05;
    let drifting = true;
    // (it holds still until the town is up: the picture the page opened with is this very view)
    let t0 = 0;
    addEventListener('river:ready', () => { t0 = performance.now(); }, { once: true });
    const drift = () => {
      if (!drifting) return;
      const k = t0 ? Math.min(1, (performance.now() - t0) / 60000) : 0;
      rig.distGoal = (portrait ? 64 : 48) - 12 * k;
      rig.yawGoal = 1.4 - 0.12 * k;
      requestAnimationFrame(drift);
    };
    drift();
    const enter = () => {
      drifting = false;
      audio.start();
      if (fresh) {
        // (the evening stays as the title has it, and goes down lamp by lamp: game.js. A hand that starts at once is not
        // kept waiting)
        rig.ease = 0.2;
        setTool('flame');
        setTimeout(() => { hud.show(true); rig.enabled = true; }, 1200);
        const settle = () => { rig.ease = 1; removeEventListener('pointerdown', settle, true); };
        setTimeout(settle, 5200);
        addEventListener('pointerdown', settle, true);
        return;
      }
      // back after the GPU let go of the page: where the eye was, at the hour it was
      const was = game.entering === 'back' ? takeView() : null;
      if (was) {
        game.setHour(was[5], true);
        rig.goal.set(was[0], was[1], was[2]); rig.target.copy(rig.goal);
        rig.yaw = rig.yawGoal = was[3]; rig.dist = rig.distGoal = was[4];
        rig.pitchBias = rig.pitchBiasGoal = 0; rig.ease = 1;
        hud.show(true); rig.enabled = true;
        return;
      }
      if (!params.has('h')) game.setHour(18.55, false);
      rig.ease = 0.16;
      rig.goal.copy(home.goal);
      // the short way round
      rig.yawGoal = rig.yaw + Math.atan2(Math.sin(home.yaw - rig.yaw), Math.cos(home.yaw - rig.yaw));
      rig.distGoal = home.dist;
      rig.pitchBiasGoal = 0;
      setTimeout(() => { hud.show(true); rig.enabled = true; setTool(params.get('tool')); }, 1500);
      setTimeout(() => { rig.ease = 1; }, 5200);
    };
    // the page that was asked, on the page before, to open a town goes straight into it
    if (game.entering) { dropTitle(); enter(); } else showTitle({ world, lang: hud.lang, onEnter: enter });
  } else {
    dropTitle();
    setTool(params.get('tool'));
    if (innerWidth < innerHeight) rig.dist = rig.distGoal = rig.distGoal * 1.35;
  }
}
