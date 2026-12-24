// Lattice and paper: the windows, by day and with the light on inside.
import * as THREE from 'three';
import { surface } from './surface.js';

export function makeLattice() {
  // lattice windows and doors: a wooden grille over paper (dark by day, warm when the lamps are lit), each leaf its own
  // plane. vVar.x = pattern (0 grid, 1 ice-crack, 2 vertical slats, 3 步步锦, 4 灯笼锦, 5 方胜, 6 board panel,
  // 7 louvres, 8 万字, 9 a dark room seen through an opening; +10 = a door leaf with a board skirt), vVar.z = tone.
  // vVar.y = lit share (fract, x0.99) + the room's lamp: brightness 1-7 + 8 x warmth 0-7; vVar.w = random (fract) +
  // when the room's lamp goes out, in quarter hours after 22:00 (0-63), + 64 x when it is lit again, in quarter hours
  // after 03:00. A leaf with vVar.w < 1 has no room (lit share = vVar.y, always lit with the town)
  const lattice = surface('lattice', { roughness: 0.75, side: THREE.DoubleSide }, {
    map: /* glsl */ `
    {
      ltR = fract(vVar.w);
      vec2 S = vScale.xy;
      vec2 q = vUv * S;
      float pat = vVar.x;
      bool skirt = pat > 9.5;
      if (skirt) pat -= 10.0;
      float px = max(fwidth(q.x), fwidth(q.y));
      vec3 woodC = vec3(0.075, 0.045, 0.03) * (0.75 + 0.5 * vVar.z);
      vec3 col;
      float bar = 0.0;
      if (pat > 8.5) {
        // a dark room: a little light from the opening falls on the floor, shapes of furniture in the gloom
        float k = 0.55 + 0.5 * smoothstep(S.y, 0.0, q.y);
        float shelf = step(0.6, lrNoise(floor(q * vec2(2.2, 3.5)) + ltR * 17.0)) * step(0.35, q.y / S.y);
        col = vec3(0.034, 0.027, 0.021) * k * (1.0 - 0.45 * shelf);
        bar = 1.0;
        ltRoom = 1.0;
        // by lamplight: board walls, a press with jars on it or a table's edge, a scroll or a coat on its peg, and
        // the paper lamp itself in some of them
        bool back = abs(S.x - ltDeep) > 0.004 && abs(S.y - ltDeep) > 0.004;
        float pk = q.x / 0.19 + ltR * 5.0, pf = abs(fract(pk) - 0.5);
        vec3 pic = vec3(0.34, 0.2, 0.115) * (0.72 + 0.5 * lrHash12(vec2(floor(pk), ltR * 91.0))) * (0.86 + 0.28 * lrNoise(vec2(q.x * 26.0, q.y * 1.7) + ltR * 9.0));
        pic *= 1.0 - 0.6 * smoothstep(0.5 - 0.02 - px / 0.19, 0.5, pf);
        vec2 lp = vec2(S.x * (0.36 + 0.28 * fract(ltR * 7.0)), S.y * 0.74);
        float globe = 0.0;
        if (back) {
          float sx = S.x * (0.3 + 0.4 * fract(ltR * 23.0));
          if (fract(ltR * 3.0) < 0.6) {
            // a scroll: silk mount, the paper, a few strokes of ink
            vec2 a = abs(q - vec2(sx, S.y * 0.58)) - vec2(0.15, 0.36);
            float inS = 1.0 - smoothstep(0.0, px, max(a.x, a.y)), inP = 1.0 - smoothstep(0.0, px, max(a.x + 0.025, a.y + 0.07));
            float inkS = smoothstep(0.56, 0.7, lrFbm(q * vec2(9.0, 6.0) + ltR * 40.0));
            pic = mix(pic, mix(vec3(0.3, 0.27, 0.2), mix(vec3(0.62, 0.55, 0.42), vec3(0.09, 0.08, 0.07), inkS * 0.8), inP), inS);
          } else {
            // a blue coat hung on the boards
            vec2 a = q - vec2(sx, S.y * 0.56);
            float w = 0.13 + 0.07 * smoothstep(0.32, -0.34, a.y) + 0.012 * sin(a.y * 19.0);
            float coat = (1.0 - smoothstep(w, w + 0.012 + px, abs(a.x))) * smoothstep(0.36 + 0.012, 0.34, abs(a.y));
            pic = mix(pic, vec3(0.05, 0.085, 0.16) * (0.7 + 0.5 * lrNoise(vec2(a.x * 34.0, a.y * 3.0))), coat);
          }
          // the press, its top edge catching the lamp, and what stands on it
          float ph = S.y * (0.24 + 0.1 * fract(ltR * 11.0)), pe = q.y - ph;
          float inC = 1.0 - smoothstep(0.0, px, pe);
          vec3 press = vec3(0.16, 0.07, 0.035) * (0.5 + 0.5 * smoothstep(0.004, 0.012, abs(fract(q.x / 0.42 + ltR) - 0.5) * 0.42));
          pic = mix(pic, press + vec3(0.22, 0.13, 0.07) * smoothstep(0.035, 0.02, -pe), inC);
          for (int i = 0; i < 3; i++) {
            float fi = float(i), hj = lrHash12(vec2(fi + 3.0, ltR * 57.0));
            if (hj < 0.3) continue;
            vec2 j = (q - vec2(S.x * (0.24 + 0.26 * fi) + 0.06 * hj, ph + 0.075 + 0.03 * hj)) / vec2(0.055 + 0.02 * hj, 0.08 + 0.03 * hj);
            float r2 = dot(j, j), inJ = (1.0 - smoothstep(0.86, 1.0 + px * 8.0, r2)) * step(0.0, pe);
            pic = mix(pic, (hj > 0.65 ? vec3(0.62, 0.64, 0.62) : vec3(0.2, 0.09, 0.045)) * (0.45 + 0.75 * clamp(0.5 + 0.35 * j.y - 0.25 * j.x, 0.0, 1.0)), inJ);
          }
          if (fract(ltR * 5.0) < 0.5) globe = 1.0 - smoothstep(0.7, 1.0 + px * 6.0, length((q - lp) / vec2(0.12, 0.15)));
        }
        float ld = length((q - lp) * vec2(1.0, 0.85));
        ltPic = mix(pic * (0.16 + 0.95 / (1.0 + 5.5 * ld * ld)), vec3(1.05, 0.92, 0.72), globe);
      } else {
        float leaves = (pat < 2.5 && S.x > 0.95) ? floor(S.x / 0.6 + 0.5) : 1.0;
        float lw = S.x / leaves;
        vec2 lq = vec2(mod(q.x, lw), q.y);
        vec2 fe = min(lq, vec2(lw, S.y) - lq);
        float fw = 0.042;
        float frame = 1.0 - smoothstep(fw, fw + px, min(fe.x, fe.y));
        float skH = skirt ? S.y * 0.38 : 0.0;
        vec2 iq = lq - vec2(fw, fw + skH);
        vec2 isz = vec2(lw, S.y - skH) - 2.0 * fw;
        float hb = 0.009 + px * 0.5;
        if (pat < 0.5) {
          vec2 gq = abs(fract(iq / 0.1 + 0.5) - 0.5) * 0.1;
          bar = 1.0 - smoothstep(hb, hb + px, min(gq.x, gq.y));
        } else if (pat < 1.5) {
          // ice-crack: the edges of a jittered cell pattern
          vec2 p = iq / 0.13;
          vec2 ip = floor(p), fp = fract(p);
          float d1 = 8.0, d2 = 8.0;
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
            vec2 o = vec2(float(i), float(j));
            vec2 h = vec2(lrHash12(ip + o + ltR * 13.0), lrHash12(ip + o + 71.0 + ltR * 7.0));
            float d = length(o + h * 0.8 + 0.1 - fp);
            if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
          }
          bar = 1.0 - smoothstep(hb / 0.13 * 2.0, (hb + px) / 0.13 * 2.0, d2 - d1);
        } else if (pat < 2.5) {
          float gx = abs(fract(iq.x / 0.06 + 0.5) - 0.5) * 0.06;
          float gy = min(abs(iq.y - isz.y / 3.0), abs(iq.y - isz.y * 2.0 / 3.0));
          bar = 1.0 - smoothstep(hb, hb + px, min(gx, gy));
        } else if (pat < 3.5) {
          // 步步锦: a grid with a stepped bar in every cell
          vec2 cs = vec2(0.2, 0.15);
          vec2 c = fract(iq / cs) * cs;
          float g = min(min(c.x, cs.x - c.x), min(c.y, cs.y - c.y));
          float s1 = max(abs(c.y - cs.y * 0.5), c.x > cs.x * 0.6 ? 1.0 : 0.0);
          float s2 = max(abs(c.x - cs.x * 0.6), c.y < cs.y * 0.5 ? 1.0 : 0.0);
          bar = 1.0 - smoothstep(hb, hb + px, min(g, min(s1, s2)));
        } else if (pat < 4.5) {
          // 灯笼锦: an open pane in the middle, small cells round it
          vec2 cq = abs(iq - isz * 0.5) - isz * vec2(0.28, 0.24);
          float inPane = step(max(cq.x, cq.y), 0.0);
          float paneEdge = abs(max(cq.x, cq.y));
          vec2 gq = abs(fract(iq / 0.085 + 0.5) - 0.5) * 0.085;
          float g = min(gq.x, gq.y);
          bar = 1.0 - smoothstep(hb, hb + px, mix(g, paneEdge, inPane));
          bar = max(bar, 1.0 - smoothstep(hb * 1.6, hb * 1.6 + px, paneEdge));
        } else if (pat < 5.5) {
          // 方胜: a grid of squares, each with a turned square inside
          vec2 c = fract(iq / 0.16) - 0.5;
          float g = (0.5 - max(abs(c.x), abs(c.y))) * 0.16;
          float dmd = abs(abs(c.x) + abs(c.y) - 0.32) * 0.16 * 0.7071;
          bar = 1.0 - smoothstep(hb, hb + px, min(g, dmd));
        } else if (pat < 6.5) {
          // a board panel: planks with a raised inner frame
          float pl = abs(fract(iq.x / 0.16) - 0.5) * 0.16;
          bar = 1.0;
          ltPlank = 1.0 - smoothstep(0.004, 0.004 + px, 0.08 - pl);
        } else if (pat > 7.5) {
          // 万字不到头: a 卍 in every cell whose hooks run on into the next cell's, so the fret never ends
          float cs = 0.19;
          vec2 c = fract(iq / cs + 0.25);
          float d = min(abs(c.x - 0.5), abs(c.y - 0.5));
          d = min(d, max(abs(c.y - 1.0), max(0.5 - c.x, 0.0)));
          d = min(d, max(abs(c.y), max(c.x - 0.5, 0.0)));
          d = min(d, max(abs(c.x - 1.0), max(c.y - 0.5, 0.0)));
          d = min(d, max(abs(c.x), max(0.5 - c.y, 0.0)));
          bar = 1.0 - smoothstep(hb / cs, (hb + px) / cs, d);
        } else {
          float gy = abs(fract(iq.y / 0.06 + 0.5) - 0.5) * 0.06;
          bar = 1.0 - smoothstep(0.016, 0.016 + px, gy);
        }
        bar = max(bar, frame);
        if (skirt) {
          float sk = 1.0 - step(skH + fw, lq.y);
          float inner = smoothstep(0.08, 0.08 + px, min(min(lq.x, lw - lq.x), min(lq.y - fw, skH - lq.y)));
          bar = max(bar, sk);
          ltPlank = max(ltPlank, sk * inner * 0.5);
        }
        // paper by day: a warm grey, darker where the room behind is deep, a few panes torn or pushed open
        float pane = lrHash12(floor(iq / 0.1) + ltR * 31.0);
        ltTorn = step(0.93, pane);
        vec3 paper = vec3(0.23, 0.2, 0.165) * (0.62 + 0.38 * lrNoise(q * 1.3 + ltR * 10.0)) * (pane > 0.93 ? 0.35 : 1.0);
        vec3 wc = woodC * (1.0 - 0.3 * ltPlank);
        col = mix(paper, wc, bar);
      }
      diffuseColor.rgb = col;
      ltBar = bar;
    }`,
    light: /* glsl */ `
    if (uLampOn > 0.001) {
      // lamplight through the paper (and out of open rooms) at night. Each room its own lamp: warmer or paler, brighter
      // or dimmer, the lamp gone out late at night and lit again before dawn in a few, all from its instance data
      float lit = vVar.y, bright = 1.0, warm = 0.45, on = 1.0;
      if (vVar.w >= 1.0) {
        float code = floor(vVar.y);
        lit = fract(vVar.y) / 0.99;
        bright = 0.32 + 0.14 * mod(code, 8.0);
        warm = floor(code / 8.0) / 7.0;
        float sch = floor(vVar.w);
        float offH = mod(sch, 64.0) * 0.25, onH = 5.0 + floor(sch / 64.0) * 0.25;
        float hs = mod(uHour + 2.0, 24.0);
        on = 1.0 - smoothstep(offH, offH + 0.06, hs) * (1.0 - smoothstep(onH, onH + 0.06, hs));
      }
      // the paper glows most where the lamp stands behind it, mid-height and toward the middle of the room
      float hot = 0.26 + 0.95 * smoothstep(0.2, 0.85, lrNoise(vLrWP.xz * 0.62 + vLrWP.y * 0.35 + ltR * 0.12)) + 0.42 * (1.0 - abs(vUv.y - 0.58) * 1.7);
      vec3 lampC = mix(vec3(1.0, 0.74, 0.46), vec3(1.0, 0.44, 0.15), warm);
      float k = uLampOn * lit * on * bright * smoothstep(0.1, 0.4, uLampOn); // (the ember of a house that could be lit is its lanterns' alone: a window with a glow in it says somebody is home)
      // and the family itself, home again, on the paper: someone standing or sitting between the lamp and the window, one
      // who crosses the room now and then, a child. A room is two and a half metres of wall, so a shadow passes from one
      // leaf to the next; the closer to the paper it stands, the sharper
      float fam = 0.0;
      if (vVar.w >= 1.0 && ltRoom < 0.5 && k > 0.05) {
        float fpx = max(fwidth(vLrWP.x) + fwidth(vLrWP.z), 1e-4), near = 1.0 - smoothstep(0.03, 0.09, fpx);
        if (near > 0.0) {
          float a = dot(vLrWP, vWT) / 2.6, room = floor(a), up = vUv.y * vScale.y + (vVar.x > 9.5 ? 0.0 : 0.72), storey = floor(vLrWP.y / 3.0);
          for (int i = 0; i < 2; i++) {
            float h = lrHash12(vec2(room * 1.7 + float(i) * 13.0, storey * 5.3 + 3.0));
            if (h > (i == 0 ? 0.8 : 0.45)) continue;
            float h2 = fract(h * 41.7), h3 = fract(h * 97.3), h4 = fract(h * 173.1);
            float cyc = fract(uTime / (19.0 + 17.0 * h2) + h3), go = smoothstep(0.38, 0.38 + 0.13, cyc) - smoothstep(0.86, 0.99, cyc);
            bool sits = h4 < 0.4 && i == 0;
            if (sits) go = 0.0;
            float walk = step(0.38, cyc) * step(cyc, 0.51) + step(0.86, cyc) * step(cyc, 0.99);
            float x = (a - room - mix(0.24 + 0.2 * h2, 0.62 + 0.2 * h3, go)) * 2.6, big = i == 1 && h3 < 0.6 ? 0.66 : 0.94 + 0.12 * h2;
            float y = (up + (sits ? 0.44 : 0.0) + walk * 0.02 * sin(uTime * 7.0)) / big; x /= big;
            x += 0.03 * sin(uTime * (0.5 + 0.4 * h2) + h * 40.0) * smoothstep(0.6, 1.5, y); // the weight shifted, a nod
            float soft = mix(0.02, 0.1, h3) + fpx;
            float head = length((vec2(x, y) - vec2(0.012, 1.5)) / vec2(0.088, 0.115)) * 0.1 - 0.1;
            float bun = length(vec2(x + (h2 < 0.5 ? 0.07 : 0.0), y - (h2 < 0.5 ? 1.55 : 1.62))) - (h2 < 0.72 ? 0.05 : 0.0);
            float w = mix(0.215, 0.17, smoothstep(0.9, 1.15, y)) * sqrt(max(1.0 - pow(max(y - 1.02, 0.0) / 0.36, 2.0), 0.0)) + 0.05 * smoothstep(0.9, 0.2, y);
            float body = y < 1.38 ? abs(x) - w : max(abs(x) - 0.05, y - 1.45);
            // a cup lifted, sewing drawn up: the forearm, now and then
            float lift = sits || h4 > 0.7 ? smoothstep(0.55, 0.9, sin(uTime * 0.45 + h * 60.0)) : 0.0;
            vec2 el = vec2(0.2, 1.02), ha = mix(vec2(0.3, 1.04), vec2(0.13, 1.4), lift), pa = vec2(x, y) - el, ba = ha - el;
            float arm = length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)) - 0.042;
            float d = min(min(min(head, bun), body), arm) * big;
            fam = max(fam, (1.0 - smoothstep(-soft, soft, d)) * mix(0.97, 0.74, h3));
          }
          fam *= near * (1.0 - 0.6 * ltTorn);
        }
      }
      hot *= (1.0 - fam) * (1.0 - fam);
      // a torn pane lets the lamp itself show through
      reflectedLight.indirectDiffuse += ((1.0 - ltBar) * hot * (1.0 + 1.4 * ltTorn * (1.0 - ltBar)) * 0.66 + ltRoom * ltPic * 1.1) * lampC * k * 2.0;
    }`,
  }, { fragHead: 'uniform float uHour; float ltBar = 1.0, ltRoom = 0.0, ltPlank = 0.0, ltR = 0.0, ltTorn = 0.0; vec3 ltPic = vec3(0.0); const float ltDeep = 1.0;', snow: 0 });
  return { lattice };
}
