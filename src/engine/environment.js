// Time of day, season and weather: targets set by the journey or the viewer, eased into the shared uniforms.
import * as THREE from 'three';
import { U } from './uniforms.js';
import { clamp, lerp, smoothstep } from './math.js';

// sky keyframes by sun elevation (sine of altitude); colours are linear HDR
const KF = [
  // Light is set as it is measured outdoors: a white surface facing up gets about a fifth of the noon sun's strength
  // from the open sky, a little blue, and more than that near sunset; what the town adds or takes away comes from
  // engine/bounce-light.js. The sky's colours are pale at the horizon and never a pure blue: Jiangnan air is wet
  // night: a deep blue moonlit sky, its light on everything, never grey-black
  { e: -0.42, zen: [0.006, 0.014, 0.042], hor: [0.019, 0.033, 0.066], sun: [0, 0, 0], fs: [0.028, 0.038, 0.066], fa: [0.015, 0.025, 0.048], up: [0.022, 0.034, 0.066], dn: [0.006, 0.007, 0.01], exp: 3.6 },
  // the blue hour, when the lamps are lit: a clear deep blue with the last of the light along the hills
  { e: -0.28, zen: [0.0105, 0.028, 0.088], hor: [0.046, 0.08, 0.162], sun: [0, 0, 0], fs: [0.075, 0.082, 0.12], fa: [0.02, 0.039, 0.084], up: [0.025, 0.042, 0.084], dn: [0.008, 0.009, 0.013], exp: 3.2 },
  { e: -0.14, zen: [0.019, 0.045, 0.13], hor: [0.13, 0.125, 0.17], sun: [0, 0, 0], fs: [0.22, 0.14, 0.125], fa: [0.046, 0.064, 0.11], up: [0.042, 0.06, 0.104], dn: [0.012, 0.012, 0.016], exp: 2.9 },
  { e: -0.05, zen: [0.038, 0.078, 0.19], hor: [0.44, 0.26, 0.2], sun: [0, 0, 0], fs: [0.64, 0.34, 0.2], fa: [0.1, 0.12, 0.19], up: [0.08, 0.096, 0.15], dn: [0.022, 0.02, 0.022], exp: 2.4 },
  { e: 0.0, zen: [0.06, 0.11, 0.24], hor: [0.98, 0.48, 0.24], sun: [2.6, 0.92, 0.24], fs: [1.15, 0.58, 0.26], fa: [0.18, 0.195, 0.27], up: [0.12, 0.125, 0.17], dn: [0.045, 0.035, 0.032], exp: 1.8 },
  { e: 0.07, zen: [0.085, 0.165, 0.34], hor: [1.15, 0.69, 0.38], sun: [5.6, 3.05, 1.2], fs: [1.5, 0.88, 0.44], fa: [0.32, 0.345, 0.42], up: [0.175, 0.19, 0.25], dn: [0.08, 0.063, 0.047], exp: 1.3 },
  // day: a sun several times the sky's light, so walls in sun stand clear of the cool shadow beside them
  { e: 0.27, zen: [0.095, 0.205, 0.44], hor: [1.05, 0.83, 0.62], sun: [8.0, 5.25, 2.75], fs: [1.5, 1.04, 0.65], fa: [0.41, 0.48, 0.59], up: [0.235, 0.262, 0.335], dn: [0.13, 0.11, 0.082], exp: 1.08 },
  { e: 0.45, zen: [0.09, 0.215, 0.5], hor: [0.8, 0.86, 0.92], sun: [8.8, 7.35, 5.4], fs: [1.2, 1.06, 0.86], fa: [0.43, 0.535, 0.68], up: [0.28, 0.33, 0.44], dn: [0.18, 0.16, 0.12], exp: 1.04 },
  { e: 0.75, zen: [0.08, 0.2, 0.52], hor: [0.76, 0.87, 1.0], sun: [9.4, 8.45, 7.0], fs: [1.12, 1.08, 1.0], fa: [0.45, 0.555, 0.71], up: [0.32, 0.385, 0.51], dn: [0.21, 0.19, 0.15], exp: 1.04 },
  { e: 1.01, zen: [0.08, 0.2, 0.52], hor: [0.76, 0.87, 1.0], sun: [9.4, 8.5, 7.1], fs: [1.12, 1.08, 1.0], fa: [0.45, 0.555, 0.71], up: [0.32, 0.385, 0.51], dn: [0.21, 0.19, 0.15], exp: 1.04 },
];

const WEATHERS = {
  clear: { cloud: 0.5, dark: 0, fog: 1, mist: 0.55, rain: 0, wet: 0, snow: 0, sun: 1, flash: 0, wind: 0.45 },
  mist: { cloud: 0.5, dark: 0.12, fog: 3.2, mist: 1.8, rain: 0, wet: 0.25, snow: 0, sun: 0.55, flash: 0, wind: 0.2 },
  rain: { cloud: 0.86, dark: 0.42, fog: 1.7, mist: 1.0, rain: 0.6, wet: 1, snow: 0, sun: 0.045, flash: 0, wind: 0.7 },
  storm: { cloud: 1.0, dark: 0.7, fog: 2.6, mist: 1.2, rain: 1, wet: 1, snow: 0, sun: 0.06, flash: 1, wind: 1.15 },
  snow: { cloud: 0.86, dark: 0.28, fog: 2.6, mist: 0.6, rain: 0, wet: 0, snow: 1, sun: 0.12, flash: 0, wind: 0.35 },
};
const SEASONS = ['spring', 'summer', 'autumn', 'winter'];

const mix3 = (out, a, b, t) => out.set(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t));

const E = new THREE.Vector3(0.94, 0, 0.34).normalize(); // sunrise: east, a little south
const S = new THREE.Vector3(0, 0, 1); // noon: due south

function sunDirAt(hours, out = new THREE.Vector3()) {
  const a = ((hours - 6) / 12) * Math.PI;
  out.copy(E).multiplyScalar(Math.cos(a));
  out.addScaledVector(S, Math.sin(a) * 0.5);
  out.y = Math.sin(a) * 0.86;
  return out.normalize();
}

export class Environment {
  constructor() {
    this.hours = 8.4;
    this.hoursTarget = 8.4;
    this.season = 0; // index into SEASONS
    this.seasonW = new THREE.Vector4(1, 0, 0, 0);
    this.weather = 'clear';
    this._tint = new THREE.Vector3();
    this._moonCol = new THREE.Vector3();
    this.w = { ...WEATHERS.clear };
    this.exposure = 1;
    this.snowGround = 0; // settled snow, accumulates slowly
    this.lightning = { next: 4, flash: 0, strikes: [] };
    this.sunVis = 1;
    this.daylight = 1;
    this.lampOn = 0;
    this.cloud = 0.3;
    this.dark = 0;
    this.c = { zen: new THREE.Vector3(), hor: new THREE.Vector3(), sun: new THREE.Vector3(), fs: new THREE.Vector3(), fa: new THREE.Vector3(), up: new THREE.Vector3(), dn: new THREE.Vector3() };
    this._sun = new THREE.Vector3();
    this._moon = new THREE.Vector3();
    this.moonAt = null; // Vector3 | null, the moonlight's direction (the sky hangs the disc lower, as for the hour's moon)
    this.moonSize = 1; // the disc drawn this many times its size (play's long-lens moonrise)
    this.onStrike = null;
    this.update(0, true);
  }

  setSeason(i) { this.season = ((i % 4) + 4) % 4; }
  setWeather(name) { if (WEATHERS[name]) this.weather = name; }

  // shortest way round the clock, so 23h -> 1h moves forward
  setHours(h, snap = false) {
    this.hoursTarget = ((h % 24) + 24) % 24;
    if (snap) this.hours = this.hoursTarget;
  }

  update(dt, snap = false) {
    // ease time toward its target along the shorter arc
    let dh = this.hoursTarget - this.hours;
    if (dh > 12) dh -= 24;
    if (dh < -12) dh += 24;
    const maxRate = 1.6; // hours per second at most, so a dial spin still reads as a sweep
    this.hours += snap ? dh : clamp(dh * Math.min(1, dt * 1.8), -maxRate * dt, maxRate * dt);
    this.hours = ((this.hours % 24) + 24) % 24;

    // weather and season ease
    const k = snap ? 1 : 1 - Math.exp(-dt * 0.45);
    const tw = WEATHERS[this.weather];
    for (const key in tw) this.w[key] = lerp(this.w[key], tw[key], k);
    const ks = snap ? 1 : 1 - Math.exp(-dt * 0.9);
    const target = [0, 0, 0, 0];
    target[this.season] = 1;
    this.seasonW.set(lerp(this.seasonW.x, target[0], ks), lerp(this.seasonW.y, target[1], ks), lerp(this.seasonW.z, target[2], ks), lerp(this.seasonW.w, target[3], ks));
    U.uSeason.value.copy(this.seasonW);

    // snow settles in winter or under falling snow, melts otherwise
    const snowTarget = Math.max(this.seasonW.w * 0.9, this.w.snow * 0.95);
    this.snowGround = snap ? snowTarget : lerp(this.snowGround, snowTarget, 1 - Math.exp(-dt * (snowTarget > this.snowGround ? 0.25 : 0.4)));
    U.uSnow.value = this.snowGround;

    // sun and moon
    const sun = sunDirAt(this.hours, this._sun);
    const moon = sunDirAt(this.hours + 12.6, this._moon);
    moon.y = Math.max(moon.y, 0.12) * 0.9 + 0.08;
    moon.normalize();
    // a set piece may hang the moon where its shots need it (play's 中秋): disc and moonlight both follow
    if (this.moonAt) moon.copy(this.moonAt).normalize();
    U.uMoonSize.value = this.moonSize;
    U.uTrueSun.value.copy(sun);
    U.uMoonDir.value.copy(moon);

    // palette at this sun elevation
    const e = sun.y;
    let i = 0;
    while (i < KF.length - 2 && KF[i + 1].e < e) i++;
    const a = KF[i], b = KF[i + 1];
    const t = smoothstep(a.e, b.e, e);
    const c = this.c;
    for (const key of ['zen', 'hor', 'sun', 'fs', 'fa', 'up', 'dn']) mix3(c[key], a[key], b[key], t);
    this.exposure = lerp(a.exp, b.exp, t);

    // weather darkens, greys and flattens the light
    const w = this.w;
    // fair-weather cloud leaves the light its colour; a heavy deck or a fog greys it
    const dark = w.dark, grey = Math.max(clamp((w.cloud - 0.55) * 2.2, 0, 1), smoothstep(1.2, 3.2, w.fog) * 0.55);
    const lum = (v) => v.x * 0.3 + v.y * 0.55 + v.z * 0.15;
    const desat = (v, amt, mul) => {
      const l = lum(v);
      v.set(lerp(v.x, l, amt), lerp(v.y, l * 1.02, amt), lerp(v.z, l * 1.08, amt)).multiplyScalar(mul);
    };
    desat(c.zen, grey * 0.8, 1 - dark * 0.55);
    desat(c.hor, grey * 0.75, 1 - dark * 0.5);
    desat(c.fs, grey * 0.7, 1 - dark * 0.45);
    desat(c.fa, grey * 0.6, 1 - dark * 0.45);
    desat(c.up, grey * 0.5, 1 - dark * 0.35);
    // under a deck of cloud nothing throws an edge of shadow: what the deck takes from the sun it hands down from the
    // whole sky
    const spread = smoothstep(0.5, 0.1, w.sun) * lum(c.sun) * 0.16 * Math.max(e, 0);
    c.up.set(c.up.x + spread * 0.97, c.up.y + spread, c.up.z + spread * 1.04);
    c.sun.multiplyScalar(w.sun);
    // winter air is colder and paler
    const wint = this.seasonW.w;
    c.fa.lerp(this._tint.set(c.fa.x * 0.92, c.fa.y * 1.0, c.fa.z * 1.1), wint);
    this.exposure *= 1 + dark * 0.35;

    // the moon takes over below the horizon
    const night = smoothstep(0.02, -0.16, e);
    this.night = night;
    U.uNight.value = night;
    // moonlit snow is the brightest ground there is: hold the exposure back so a winter night still reads as night
    this.exposure *= 1 - 0.42 * this.snowGround * night;
    const moonCol = this._moonCol.set(0.16, 0.235, 0.4).multiplyScalar((1 - w.dark * 0.8) * 1.0);
    const dominantSun = e > -0.06;
    // fade the key light through the swap so shadows never jump
    const swap = dominantSun ? smoothstep(-0.06, 0.0, e) : smoothstep(-0.06, -0.14, e);
    if (dominantSun) {
      U.uSunDir.value.copy(sun);
      U.uSunCol.value.copy(c.sun).multiplyScalar(swap);
    } else {
      U.uSunDir.value.copy(moon);
      U.uSunCol.value.copy(moonCol).multiplyScalar(swap);
    }
    this.keyIsSun = dominantSun;
    this.daylight = smoothstep(-0.1, 0.15, e);
    this.lampOn = smoothstep(0.12, -0.04, e) * 0.85 + smoothstep(0.05, -0.1, e) * 0.15;
    // a wet or snowy day is dim indoors: the shops that have a light put it up early
    this.lampOn = Math.max(this.lampOn, smoothstep(0.16, 0.42, w.dark));

    U.uSkyZen.value.copy(c.zen);
    U.uSkyHor.value.copy(c.hor);
    U.uFogSun.value.copy(c.fs);
    U.uFogAway.value.copy(c.fa);
    U.uAmbUp.value.copy(c.up);
    U.uAmbDown.value.copy(c.dn);

    const fogMul = w.fog * (1 + 0.6 * smoothstep(0.25, -0.05, e) * (this.weather === 'clear' ? 0.6 : 0));
    // dawn and dusk mist is thicker
    const lowSun = 1 - smoothstep(0.05, 0.35, Math.abs(e - 0.02));
    // morning mist lies on the water from before dawn and burns off as the sun climbs; evenings gather less
    const morning = smoothstep(3, 5, this.hours) * (1 - smoothstep(9, 11, this.hours));
    // Jiangnan air is wet: ranges a kilometre off fade to grey-blue, the town itself stays clear. Once a fair day's sun
    // is up the air clears to layers: the valley haze stays low, so each ridge behind stands paler than the one before
    const clarity = (1 - smoothstep(1.2, 2.4, w.fog)) * smoothstep(0.12, 0.4, e) * (1 - 0.7 * morning);
    U.uFogParams.value.set(0.0009 * fogMul * (1 - 0.62 * clarity), 0.0022 * fogMul * (1 - 0.25 * clarity), 0.028, 0);
    U.uMist.value = w.mist * (1 + 0.8 * lowSun + 0.6 * night + 1.6 * morning * (1 - smoothstep(0.25, 0.6, e)));
    U.uRain.value = w.rain;
    U.uWet.value = lerp(U.uWet.value, Math.max(w.wet, w.rain), snap ? 1 : 1 - Math.exp(-dt * (w.wet > U.uWet.value ? 0.5 : 0.08)));
    U.uWind.value.z = w.wind + 1.5 * (this.gale || 0); // (gale: a gust, play/habits.js)
    this.cloud = w.cloud;
    this.dark = dark;
    this.sunVis = w.sun;

    // lightning: a strike every few seconds at full storm
    const L = this.lightning;
    L.flash = Math.max(0, L.flash - dt * 6);
    if (w.flash > 0.5 && !snap) {
      L.next -= dt;
      if (L.next <= 0) {
        L.next = 3 + Math.random() * 9;
        L.flash = 1;
        L.pulses = [0, 0.09 + Math.random() * 0.08, 0.25 + Math.random() * 0.2];
        L.t = 0;
        if (this.onStrike) this.onStrike();
      }
    }
    if (L.pulses) {
      L.t += dt;
      let f = 0;
      for (const p of L.pulses) f = Math.max(f, Math.exp(-Math.max(0, L.t - p) * 14) * (L.t >= p ? 1 : 0));
      U.uFlash.value = f * 2.2 * w.flash;
      if (L.t > 1.2) L.pulses = null;
    } else U.uFlash.value = 0;
  }
}
