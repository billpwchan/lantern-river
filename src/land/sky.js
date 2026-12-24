// Sky dome drawn at the far plane after the opaque world (no overdraw): gradient, sun and moon, stars,
// two cloud layers lit from the sun, lightning inside the deck, and the same haze as the ground at the horizon.
import * as THREE from 'three';
import { U } from '../engine/uniforms.js';
import { UNIFORMS_GLSL, NOISE, ATMOS } from '../engine/glsl.js';

// Tileable cloud noise baked once: R billowy perlin-worley for the cumulus layer, G fine erosion detail,
// B worley cells for altocumulus, A fibres for cirrus. Texture fetches instead of per-pixel fbm.
function cloudNoise(N = 256) {
  const hash = (x, y, p, s) => {
    x = ((x % p) + p) % p; y = ((y % p) + p) % p;
    let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const grad = (x, y, p, s) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const g = (ix, iy) => { const a = hash(ix, iy, p, s) * Math.PI * 2; return Math.cos(a) * (xf - (ix - xi)) + Math.sin(a) * (yf - (iy - yi)); };
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
    const a = g(xi, yi), b = g(xi + 1, yi), c = g(xi, yi + 1), d = g(xi + 1, yi + 1);
    return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 0.7 + 0.5;
  };
  const worley = (x, y, p, s) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    let d = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = xi + i + hash(xi + i, yi + j, p, s), cy = yi + j + hash(xi + i, yi + j, p, s + 7);
      d = Math.min(d, (cx - x) ** 2 + (cy - y) ** 2);
    }
    return Math.sqrt(d);
  };
  const fbm = (x, y, p, oct, s) => { let v = 0, a = 0.5, f = 1, t = 0; for (let o = 0; o < oct; o++) { v += a * grad(x * f, y * f, p * f, s + o); t += a; a *= 0.5; f *= 2; } return v / t; };
  const data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N;
    const pw = fbm(u * 4, v * 4, 4, 5, 1);
    const w = 1 - Math.min(1, worley(u * 6, v * 6, 6, 3) * 1.2);
    const r = Math.min(1, Math.max(0, pw * 0.75 + w * 0.45 - 0.12));
    const g = fbm(u * 16, v * 16, 16, 3, 9);
    const b = 1 - Math.min(1, worley(u * 12, v * 12, 12, 21) * 1.35);
    const a = fbm(u * 3 + pw * 0.6, v * 14, 3, 4, 31);
    const i = (y * N + x) * 4;
    data[i] = r * 255; data[i + 1] = g * 255; data[i + 2] = b * 255; data[i + 3] = a * 255;
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export function createSky() {
  const uniforms = {
    ...U,
    tCloud: { value: cloudNoise() },
    uCloud: { value: 0.35 },
    uCloudDark: { value: 0 },
    uSunVis: { value: 1 },
    uMoonPhase: { value: 0.82 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    depthWrite: false,
    depthTest: true,
    side: THREE.BackSide,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main(){
        vDir = position;
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position + cameraPosition, 1.0);
        gl_Position = p.xyww; // at the far plane
      }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec3 vDir;
      ${UNIFORMS_GLSL}
      uniform float uCloud, uCloudDark, uSunVis, uMoonPhase, uMoonSize;
      uniform sampler2D tCloud;
      ${NOISE}
      ${ATMOS}

      vec3 starField(vec3 rd){
        // one jittered star per cell of a cube-mapped grid
        vec3 a = abs(rd);
        vec2 uv; float face;
        if (a.x > a.y && a.x > a.z){ uv = rd.yz / a.x; face = sign(rd.x); }
        else if (a.y > a.z){ uv = rd.xz / a.y; face = 2.0 + sign(rd.y); }
        else { uv = rd.xy / a.z; face = 4.0 + sign(rd.z); }
        vec2 g = uv * 160.0;
        vec2 id = floor(g);
        vec2 f = fract(g) - 0.5;
        float h = lrHash13(vec3(id, face));
        vec2 off = vec2(lrHash13(vec3(id, face + 7.0)), lrHash13(vec3(id, face + 13.0))) - 0.5;
        float d = length(f - off * 0.7);
        float bright = pow(h, 22.0) * 3.0;
        float tw = 0.65 + 0.35 * sin(uTime * (1.5 + h * 4.0) + h * 80.0);
        vec3 tint = mix(vec3(0.75, 0.82, 1.0), vec3(1.0, 0.86, 0.7), fract(h * 37.0));
        return tint * bright * tw * smoothstep(0.09, 0.0, d);
      }

      // the cumulus layer: billows warped by the detail channel, eroded at the edges, cover sets the threshold
      float cloudShape(vec2 p, float cover){
        vec4 w = texture2D(tCloud, p * 0.3 + 0.3);
        vec2 q = p + (w.ga - 0.5) * 0.35;
        // rolls stretched across the wind, broken into cells, so the deck reads as cloud streets
        float base = texture2D(tCloud, vec2(q.x * 0.3, q.y * 0.55)).r * 0.55 + texture2D(tCloud, q * 1.05 + 0.5).r * 0.45;
        // the baked noise is soft: stretch it round its mean so cloud and sky separate into shapes
        base = (base - 0.47) * 2.4 + 0.5;
        // past ~0.8 cover the gaps close into an overcast deck
        float th = mix(0.86, 0.1, cover) - smoothstep(0.7, 0.95, cover) * 0.75;
        return base - th;
      }
      float cloudDensity(vec2 p, float cover, float detail){
        float s = cloudShape(p, cover);
        float d = texture2D(tCloud, p * 3.4 + 0.17).g;
        // fair-weather cumulus has a crisp edge; the deck of a grey day a soft one
        // (and by night, with no sun to cut it out, no edge at all: a crisp one read as blots on the stars)
        float nt = smoothstep(0.5, 0.8, uNight);
        return smoothstep(-0.3 * nt, mix(mix(0.2, 0.35, smoothstep(0.6, 0.9, cover)), 0.75, nt), s - (d - 0.5) * mix(0.45, 0.3, nt) * detail);
      }

      void main(){
        vec3 rd = normalize(vDir);
        float h = rd.y;
        float hp = max(h, 0.0);
        vec3 sun = uTrueSun;
        float sd = dot(rd, sun);

        // gradient: zenith over a bright, slightly warm horizon band
        vec3 col = mix(uSkyHor, uSkyZen, pow(hp, 0.42));
        // below the horizon, the far valley haze
        col = mix(col, uFogAway * 0.85, smoothstep(0.0, -0.08, h));

        // warm bloom of the low sun spreading along the horizon
        float sunLow = smoothstep(0.45, -0.05, sun.y) * smoothstep(-0.25, -0.02, sun.y);
        float bandH = exp(-hp * 6.0);
        col += uFogSun * (pow(max(sd, 0.0), 6.0) * 0.55 * bandH * (0.4 + sunLow) + pow(max(sd, 0.0), 2.0) * 0.12 * sunLow * bandH) * uSunVis;
        // twilight: the earth's shadow and a rose belt opposite the sun
        float anti = max(-sd, 0.0);
        col += vec3(0.32, 0.16, 0.2) * sunLow * anti * exp(-hp * 9.0) * 0.35;

        // night: stars and a faint milky band
        float night = uNight;
        if (night > 0.01){
          vec3 band = normalize(vec3(0.45, 0.62, -0.64));
          float mw = exp(-pow(dot(rd, band) * 3.2, 2.0));
          float mwN = lrFbm(rd.xz * 7.0 / (abs(rd.y) + 0.4) + rd.y * 3.0);
          col += vec3(0.03, 0.034, 0.05) * mw * mwN * night * smoothstep(0.0, 0.25, h);
          // (none where the last of the sunset still lights the sky)
          col += starField(rd) * night * smoothstep(0.02, 0.18, h) * (1.0 - uCloud * 0.85) * (1.0 - smoothstep(0.1, 0.24, dot(col, vec3(0.3, 0.59, 0.11))));
        }

        // sun disc
        // about the sun's true size, hot enough to carry its own glare through the bloom
        float disc = smoothstep(0.99993, 0.99996, sd);
        col += uSunCol * 30.0 * disc * uSunVis * smoothstep(-0.02, 0.01, h);
        col += uSunCol * (pow(max(sd, 0.0), 2500.0) * 1.2 + pow(max(sd, 0.0), 300.0) * 0.25) * uSunVis;

        // moon: a softly cratered disc with a cool halo
        // the disc hangs lower than the light it stands for, where the play camera (never far above the horizon) can
        // frame it over the ridges; the moonlight itself keeps its height so roofs stay lit
        vec3 moonD = normalize(vec3(uMoonDir.x, 0.06 + 0.2 * uMoonDir.y, uMoonDir.z));
        float md = dot(rd, moonD);
        float moonVis = night * (1.0 - uCloud * 0.7);
        if (md > cos(0.1 * uMoonSize)){
          vec3 mx = normalize(cross(moonD, vec3(0, 1, 0)));
          vec3 my = cross(mx, moonD);
          vec2 mu = vec2(dot(rd, mx), dot(rd, my)) / (0.0105 * uMoonSize);
          float r = length(mu);
          float crater = lrFbm(mu * 2.3 + 4.0) * 0.5 + 0.55;
          float lit = smoothstep(0.1, -0.15, dot(normalize(vec3(mu, sqrt(max(0.0, 1.0 - r * r)))), vec3(-1.0 + uMoonPhase * 2.0, 0.0, -0.25)) - 0.35);
          col += vec3(1.25, 1.22, 1.12) * smoothstep(1.0, 0.94, r) * crater * (0.25 + 0.75 * lit) * 2.2 * moonVis;
        }
        // the halo: a bright corona hugging the disc, a soft aureole, and a wide glow that grows in damp air
        float mdp = max(md, 0.0);
        // a bigger disc keeps its corona and aureole in proportion (the lobe's width goes as one over the root of its power)
        float ms2 = uMoonSize * uMoonSize;
        col += (vec3(0.5, 0.56, 0.68) * pow(mdp, 2400.0 / ms2) + vec3(0.16, 0.2, 0.3) * pow(mdp, 220.0 / ms2) * 0.9
          + vec3(0.07, 0.09, 0.14) * pow(mdp, 32.0 / uMoonSize) * (0.25 + 0.25 * min(uMist, 1.5))) * moonVis;

        // clouds on a curved layer; storm cover thickens them into an overcast deck
        if (h > -0.02){
          float hh = max(h, 0.0) + 0.06;
          vec2 p = rd.xz / hh * 0.9;
          vec2 drift = uWind.xy * uTime * 0.012;
          float cover = uCloud;
          vec2 pc = p * 0.55 + drift;
          float d1 = cloudDensity(pc, cover, 1.0);
          // light marched toward the sun through the layer: three taps, Beer and powder
          // by night the moon lights the deck instead
          vec3 lt = night > 0.5 ? moonD : sun;
          float ld = dot(rd, lt);
          // long steps, so a cloud's sunward edge stands bright against its own thick shaded core
          vec2 toSun = normalize(lt.xz + 1e-4) * (0.085 + 0.09 * (1.0 - max(lt.y, 0.0)));
          float od = 0.0;
          for (int i = 1; i <= 3; i++) od += cloudDensity(pc + toSun * float(i), cover, 0.0) * (1.2 - float(i) * 0.25);
          float beer = exp(-od * 1.6 - d1 * 0.7);
          float powder = 1.0 - exp(-d1 * 3.0);
          float lightK = beer * mix(0.55, 1.0, powder);
          // sunlit cloud is several times brighter than the blue around it, and takes the sun's colour at either end of
          // the day; moonlit cloud is a cool silver, the brightest thing in the night sky after the moon
          float moonK = smoothstep(0.5, 0.75, night) * (1.0 - uCloudDark * 0.8);
          vec3 sunLit = (uSunCol * 0.2 + uFogSun * 0.35) * (0.3 + 0.7 * uSunVis) * (1.0 - smoothstep(0.25, 0.5, night))
            + vec3(0.15, 0.175, 0.24) * moonK;
          // ambient: the blue of the sky on the tops, a darker grey on the thick undersides
          vec3 ambTop = mix(uSkyZen, uSkyHor, 0.4) * 1.05;
          vec3 ambBase = mix(uSkyZen, uFogAway, 0.6) * 0.44 * (1.0 - uCloudDark * 0.6);
          ambBase = mix(ambBase, ambTop * 0.8, 0.75 * smoothstep(0.5, 0.8, night) * (1.0 - uCloudDark));
          vec3 amb = mix(ambTop, ambBase, smoothstep(0.15, 1.0, d1) * (0.65 + 0.35 * cover));
          // an overcast deck still has rolls: thicker bands hang darker
          amb *= 1.0 - smoothstep(0.6, 1.0, cover) * smoothstep(-0.1, 1.3, cloudShape(pc * 0.35 + 3.0, 1.0)) * 0.32;
          float phase = 0.55 + 0.45 * smoothstep(-0.3, 0.9, ld) + pow(max(ld, 0.0), 8.0) * 1.2;
          vec3 ccol = amb + sunLit * lightK * phase * (1.0 - uCloudDark * 0.7);
          // silver lining where thin cloud is backlit
          ccol += uFogSun * pow(max(sd, 0.0), 14.0) * (1.0 - d1) * smoothstep(0.0, 0.3, d1) * 2.4 * uSunVis;
          // thin cloud crossing the moon glows silver at its edges
          ccol += vec3(0.22, 0.26, 0.34) * moonK * pow(max(md, 0.0), 24.0) * (1.0 - d1) * smoothstep(0.0, 0.3, d1) * 3.0;
          // lightning inside the deck
          ccol += uFlash * vec3(0.7, 0.75, 1.0) * (0.5 + 0.5 * texture2D(tCloud, p * 0.3 + uTime).g) * d1;
          // the deck is kilometres away near the horizon: it sinks into the same air as distant ridges, so a fogged
          // mountain never stands brighter than the cloud above it
          float dc = min(1500.0 / max(h, 0.012), 30000.0);
          ccol = mix(ccol, lrFogColor(rd), 1.0 - exp(-lrOptical(cameraPosition, rd, dc)));
          float fade = smoothstep(0.0, 0.1, h);
          // the high layer: altocumulus cells in fair weather, a fibrous cirrus veil above them
          vec2 ph = rd.xz / (max(h, 0.0) + 0.12) * 0.6 + drift * 0.6;
          // a veil of fibres, mackerel ripples only where the veil thickens
          // fibres bent by a slow warp
          // and only mildly elongated: long straight fibres converge in perspective and read as sun rays
          vec2 pv = ph + (texture2D(tCloud, ph * 0.06 + 0.4).ga - 0.5) * vec2(9.0, 6.0);
          float veil = smoothstep(0.45, 0.85, texture2D(tCloud, vec2(pv.x * 0.55 + pv.y * 0.12, pv.y * 0.4) + 0.2).a);
          float ripples = smoothstep(0.5, 0.9, texture2D(tCloud, ph * vec2(2.6, 1.3)).b) * smoothstep(0.55, 0.8, veil);
          float high = (veil * 0.3 + ripples * 0.24) * smoothstep(0.3, 0.6, texture2D(tCloud, ph * 0.12 + 0.7).r) * (1.0 - cover * 0.8) * fade;
          vec3 hcol = mix(ambTop * 1.15, sunLit * 1.1, 0.55 + 0.45 * smoothstep(-0.2, 0.9, ld)) + uFogSun * pow(max(sd, 0.0), 10.0) * 0.8 * uSunVis * (1.0 - night);
          hcol += vec3(0.12, 0.14, 0.2) * moonK * pow(max(md, 0.0), 16.0);
          col = mix(col, hcol, clamp(high, 0.0, 0.7) * (1.0 - d1));
          // thin high cirrus streaks
          col = mix(col, ccol, clamp(d1 * fade, 0.0, 1.0));
        }

        // the same air as the ground near the horizon, fading out with altitude
        float T = exp(-lrOptical(cameraPosition, rd, 3200.0) * 0.55);
        float band = exp(-max(h, 0.0) * 10.0);
        col = mix(col, lrFogColor(rd), (1.0 - T) * mix(0.18, 1.0, band));
        col += uFlash * vec3(0.3, 0.32, 0.4) * 0.3;
        // a firework's smoke and the haze around it, lit from inside by the burst
        col += uFwCol * (0.02 + 0.14 * pow(max(dot(rd, uFwDir), 0.0), 10.0));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const geo = new THREE.SphereGeometry(1, 48, 24);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.scale.setScalar(1);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1000;
  mesh.name = 'sky';
  // the sphere radius in view must sit inside the far plane: projection uses position + cameraPosition at unit
  // radius, so give the vertex a large radius instead
  geo.scale(3000, 3000, 3000);
  return { mesh, uniforms };
}
