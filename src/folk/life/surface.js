// One material for every living thing: poses in the vertex shader, cloth, straw, feather and fur in the other.
import * as THREE from 'three';
import { U } from '../../engine/uniforms.js';
import { patch } from '../../engine/patch.js';
import { PEOPLE_ATTR, PEOPLE_FUNC, PEOPLE_POSE } from '../people/pose.js';
import { WEAVE_GLSL } from '../wares.js';
import { boatUniforms, BOAT_VERT_HEAD, BOAT_FRAG_HEAD, BOAT_MAP, BOAT_NORMAL, BOAT_LIGHT, BOAT_FOLD } from '../boats/surface.js';

// ------------------------------------------------------------------ one material for every living thing
export const LIFE_HEAD = /* glsl */ `
${PEOPLE_ATTR}attribute vec4 aLife; // phase, gait, colour seed, role
attribute vec4 aPose; // stride (m, unscaled), -, -, - (w below zero: a look and a bow, packed by lookW)
#if LF_KIND == 1
attribute vec4 aKit; // how far gone from sight 0..1 (through a door, into the dark), what is on their back (1 a bundle), how far drawn toward the eye of what they stand in (m: a doorway's leaves), -
#endif
#if LF_KIND == 1 || LF_KIND == 2
varying float vHide; // people and boats go out of sight whole
#endif
varying float vPart; varying vec4 vLife; varying vec3 vLocal;
varying vec3 vFold; // a person's elbow bend, knee bend, stride: the creases the cloth takes
varying float vCore; // a lantern's paper: 0 at its waist, 1 at its caps (|rest normal.y|)
vec3 lfPos;
void lfRotX(inout vec3 p, inout vec3 n, float oy, float oz, float a){ float c = cos(a), s = sin(a); vec3 q = p - vec3(0.0, oy, oz); p = vec3(p.x, oy + q.y * c - q.z * s, oz + q.y * s + q.z * c); n = vec3(n.x, n.y * c - n.z * s, n.y * s + n.z * c); }
void lfRotY(inout vec3 p, inout vec3 n, vec3 o, float a){ float c = cos(a), s = sin(a); vec3 q = p - o; p = o + vec3(q.x * c + q.z * s, q.y, -q.x * s + q.z * c); n = vec3(n.x * c + n.z * s, n.y, -n.x * s + n.z * c); }
void lfRotZ(inout vec3 p, inout vec3 n, vec3 o, float a){ float c = cos(a), s = sin(a); vec3 q = p - o; p = o + vec3(q.x * c - q.y * s, q.x * s + q.y * c, q.z); n = vec3(n.x * c - n.y * s, n.x * s + n.y * c, n.z); }
// a dragon boat paddler's stroke at twelve even steps (catch, pull, exit at the hip, the recovery and the set-up
// over the water), a port paddler's: body (lean, twist), the inboard arm on the grip, the outboard one low on the
// shaft (sh, el, out, tw). Solved offline so the blade goes in at the start of the turn, runs 0.3 deep to the hip
// and comes back clear of the water, with both fists on the shaft
const vec2 LF_PB[12] = vec2[](vec2(0.62, -0.32), vec2(0.53, -0.259), vec2(0.398, -0.169), vec2(0.254, -0.071), vec2(0.127, 0.014), vec2(0.098, 0.034), vec2(0.265, -0.079), vec2(0.395, -0.167), vec2(0.491, -0.233), vec2(0.557, -0.277), vec2(0.597, -0.305), vec2(0.616, -0.317));
const vec4 LF_PI[12] = vec4[](vec4(2.52, 1.14, 0.625, 0.), vec4(2.075, 1.503, 0.868, 0.089), vec4(1.868, 1.573, 1.043, 0.104), vec4(1.742, 1.554, 1.19, 0.102), vec4(1.691, 1.539, 1.266, 0.074), vec4(2.055, 1.202, 0.917, -0.072), vec4(2.801, 0.607, 0.634, -0.07), vec4(3.048, 0.63, 0.577, -0.02), vec4(3.041, 0.915, 0.59, 0.009), vec4(2.951, 1.145, 0.62, 0.016), vec4(2.802, 1.264, 0.625, 0.01), vec4(2.691, 1.203, 0.605, -0.004));
const vec4 LF_PO[12] = vec4[](vec4(0.832, 0.977, 1.297, -0.485), vec4(0.806, 0.614, 0.688, 0.031), vec4(0.553, 0.44, 0.214, 0.096), vec4(0.171, 0.467, 0.059, 0.063), vec4(-0.386, 0.901, 0.039, 0.038), vec4(-1.093, 1.971, 0.07, 0.016), vec4(-0.608, 2.281, 0.204, 0.016), vec4(0.003, 2.265, 0.439, -0.091), vec4(0.276, 2.2, 0.575, -0.223), vec4(0.505, 1.921, 0.704, -0.348), vec4(0.679, 1.637, 0.846, -0.463), vec4(0.766, 1.361, 1.082, -0.547));
vec4 lfCR(vec4 a, vec4 b, vec4 c, vec4 d, float t){ return 0.5 * (2.0 * b + (c - a) * t + (2.0 * a - 5.0 * b + 4.0 * c - d) * t * t + (3.0 * b - a - 3.0 * c + d) * t * t * t); }
void lfRotA(inout vec3 p, inout vec3 n, vec3 o, vec3 k, float a){ float c = cos(a), s = sin(a); vec3 q = p - o; p = o + q * c + cross(k, q) * s + k * dot(k, q) * (1.0 - c); n = n * c + cross(k, n) * s + k * dot(k, n) * (1.0 - c); }
${PEOPLE_FUNC}void lfPose(inout vec3 p, inout vec3 n){
  vFold = vec3(0.0);
  float bone = aBone, part = aPart;
  float ph = aLife.x, gait = aLife.y, seed = aLife.z, role = aLife.w;
  float T = uTime;
#if LF_KIND == 1
  vHide = aKit.x;
  {
    // ---- people. role: 0 man, 1 porter, 2 woman, 3 woman with a basket, 4 old man in a gown, 5 boatman, 6 washer,
    // 7 fisherman, 8 craftsman, 16 a child, 17 an old woman with a stick; 13-15 a pedlar (a porter with greens, tofu
    // or sweets). Part 22 is the crew's props, which stand still
    if (part == 22.0) return;
    float goods = role > 12.5 && role < 15.5 ? role - 12.0 : 0.0;
    if (goods > 0.0) role = 1.0;
    float h1 = fract(seed * 7.31), h2 = fract(seed * 3.17);
    bool child = role == 16.0, elder = role == 17.0;
    // 19 and 20: players on the water stage, the 旦 and the 生, in silk with water sleeves
    bool opera = role == 19.0 || role == 20.0;
    bool woman = role == 2.0 || role == 3.0 || role == 6.0 || elder || (child && h2 < 0.5) || role == 19.0;
    // role 8: a craftsman (工匠) — head cloth, bare head or straw hat; aPose.y the mallet's swing, aPose.z what he carries
    bool crafts = role == 8.0;
    bool gown = role == 4.0 || opera;
    bool atTable = abs(gait - 17.0) < 0.5, sit = abs(gait - 16.0) < 0.5 || atTable;
    bool cane = (elder || (gown && h1 > 0.55 && !opera)) && !sit;
    // 25: running, both feet off the ground between steps
    bool run = gait > 24.5 && gait < 25.5;
    bool walk = (gait > 0.5 && gait < 1.5) || run;
    float carry = aPose.z;
    float hat = crafts ? (h1 < 0.4 ? 3.0 : (h1 < 0.72 ? 0.0 : 1.0)) : role == 5.0 ? 2.0 : (role == 7.0 ? 1.0 : (child ? 0.0 : (woman ? (h2 < 0.4 ? 3.0 : 0.0) : (h1 < 0.38 ? 1.0 : (h1 < 0.55 || gown ? 2.0 : 0.0)))));
    if (opera) hat = role == 19.0 ? 0.0 : 2.0;
    // 18: a dragon boat crewman, bareheaded under a headband; 20-24 the crew's work (paddle, drum, sweep, flag)
    bool crew = role == 18.0;
    bool rowing = gait > 19.5 && gait < 24.5 && !(gait > 21.5 && gait < 22.5);
    if (crew) hat = 0.0;
    bool show = true;
    if (part == 37.0) show = opera;
    if (part == 38.0 || part == 39.0) show = abs(gait - 20.0) < 0.5;
    if (part == 40.0 || part == 41.0 || part == 47.0) show = abs(gait - 21.0) < 0.5;
    if (part == 42.0 || part == 43.0) show = abs(gait - 23.0) < 0.5;
    if (part == 44.0 || part == 45.0) show = abs(gait - 24.0) < 0.5;
    if (part == 46.0) show = crew && aKit.w < 0.5;
    if (part == 48.0 || part == 49.0) show = aKit.y > 0.5 && role != 1.0;
    if (part == 3.0) show = hat == 1.0;
    if (part == 11.0) show = hat == 2.0 && !gown;
    if (part == 33.0) show = hat == 2.0 && gown;
    if (part == 12.0) show = hat == 3.0;
    if (part == 18.0 || part == 31.0) show = woman && !child && hat != 3.0;
    if (part == 32.0) show = child && woman;
    if (part == 9.0) show = woman && !child;
    if (part == 10.0) show = gown;
    if (part == 30.0) show = cane;
    if (bone == 10.0) show = part == 21.0 ? (crafts && carry > 0.5 && carry < 1.5) : (role == 1.0 || (crafts && carry > 1.5));
    if (part == 19.0) show = crafts && fract(seed * 5.3) < 0.6;
    if (part == 20.0) show = crafts && (abs(gait - 7.0) < 0.5 || abs(gait - 10.0) < 0.5);
    if (part == 24.0) show = crafts && abs(gait - 9.0) < 0.5;
    if (part == 6.0 && bone == 6.0) show = role == 3.0;
    if (part == 15.0) show = role == 7.0;
    if (part == 25.0) show = role == 6.0 && gait > 14.5 && aPose.y > 0.5;
    if (part == 26.0) show = goods == 1.0;
    if (part == 27.0) show = goods == 2.0;
    if (part == 28.0) show = goods == 3.0;
    if (part == 6.0 && bone == 10.0 && goods == 3.0) show = false;
    // aPose.y 2: carrying a lantern (never the porters, the craftsmen, the washers or those with a stick)
    bool lamp = aPose.y > 1.5 && !crafts && role != 6.0 && role != 1.0 && !cane;
    if (bone == 12.0) show = lamp;
    // the new bodies (people.js) are drawn in place of this one: only what it carries is left
    if (aKit.w > 0.5 && (part < 5.0 || (part > 7.5 && part < 13.5) || part == 18.0 || (part > 30.5 && part < 33.5))) show = false;
    if (!show) { p = vec3(0.0); return; }
    if (crafts && part == 4.0 && position.y < 0.37) {
      // trousers rolled to the knee: bare shins below the roll
      float cx = sign(p.x) * 0.089, k = position.y < 0.33 ? 0.64 : 0.92;
      p.x = cx + (p.x - cx) * k; p.z *= k;
    }
    // the men's and boys' trousers tied at the ankle (扎裤脚), bloused over the tie
    if (part == 4.0 && !woman && !crafts && !gown && position.y < 0.24) {
      float cx = sign(p.x) * 0.09;
      float tie = smoothstep(0.17, 0.11, position.y), puff = smoothstep(0.24, 0.19, position.y) * (1.0 - tie);
      float k = mix(1.0, 0.6, tie) * (1.0 + 0.08 * puff);
      p.x = cx + (p.x - cx) * k; p.z *= k;
    }
    // slight or stout, narrow or broad in the shoulder; the head keeps its size, and a child's is large for its body
#ifdef LF_SKIN
    const bool made = true;
#else
    bool made = aKit.w > 0.5;      // drawn by people.js, whose child is narrower: what is carried goes by that
#endif
    float build = child ? (made ? mix(0.72, 0.8, fract(seed * 17.3)) : 1.08) : mix(0.87, 1.05, fract(seed * 17.3)) * (woman ? 0.94 : 1.0);
    if (role == 1.0 || role == 5.0 || crafts || crew) build = max(build, 0.98);
    if (bone != 15.0 && bone != 16.0) {
      p.x *= build;
      if (bone != 10.0 && (part == 0.0 || part == 1.0 || part == 4.0 || part == 8.0 || part == 9.0 || part == 10.0 || part == 13.0)) p.z *= mix(1.0, build, 0.7);
    }
    if (child && bone == 15.0) p = vec3(0.0, 1.42, 0.0) + (p - vec3(0.0, 1.42, 0.0)) * (part == 3.0 ? vec3(1.28) : vec3(1.16, 1.28, 1.24));
    // grown up: the head smaller and carried up on the neck, the legs longer (legK, about the hip), the whole body
    // raised by what the legs gained (lift). Under a hat the hair is cropped close to the skull
    float legK = child ? (made ? 0.93 : 1.0) : 1.045, lift = 0.84 * (legK - 1.0);
    if (part == 2.0 && hat > 0.5) p = vec3(0.0, 1.51, 0.006) + (p - vec3(0.0, 1.51, 0.006)) * 0.955;
    // (a grown head is narrower than it is tall: about two thirds. The straw hat keeps its round brim)
    if (!child && bone == 15.0) p = vec3(0.0, 1.42, 0.0) + (p - vec3(0.0, 1.42, 0.0)) * (part == 3.0 ? vec3(0.95) : vec3(0.86, 0.98, 0.95)) + vec3(0.0, 0.032, 0.0);
    // a short work jacket
    if (crafts && bone == 11.0) p.y = mix(p.y, 0.9, 0.55);
    // the men's jackets to the top of the thigh
    else if (bone == 11.0 && !woman && !gown) p.y = mix(p.y, 0.9, 0.28);
    float hipL = 0.02, hipR = -0.03, kneeL = 0.07, kneeR = 0.1;
    float shL = 0.0, shR = 0.0, elL = 0.16, elR = 0.2, outL = 0.07, outR = 0.07, twL = 0.0, twR = 0.0;
    float lean = 0.03, drop = 0.0, nod = 0.0, turn = 0.0, sway = 0.0, bounce = 0.0, surge = 0.0, twist = 0.0;
    // an old back bowed at the shoulder blades
    float stoop = elder ? 0.4 : (cane ? (made ? 0.3 : 0.22) : (gown && !opera ? (made ? 0.21 : 0.06) : 0.0));
    if (part == 37.0) {
      // the silk lifts and ripples, more toward its end
      float L = max(0.86 - position.y, 0.0), sx = sign(position.x);
      p.z += sin(T * 2.4 + seed * 9.0 + L * 7.0) * L * 0.1;
      p.x += sx * (0.5 + 0.5 * sin(T * 1.9 + seed * 5.0 + L * 5.0)) * L * 0.07;
    }
    float gripL = 0.0, gripR = 0.0, offL = 0.0, liftL = 0.0, speak = 0.0;
    float stride = max(aPose.x, 0.3);
    if (walk) {
      // walking: in stance the foot moves back under the hip exactly as fast as the body moves on, so it stays put
      float LEG = 0.84 * legK, BETA = run ? 0.36 : 0.57;
      float range = stride * 2.0 * BETA;
      float cyc = ph / 6.2831853;
      float hb = 0.0;
      for (int i = 0; i < 2; i++) {
        float u = fract(cyc + float(i) * 0.5);
        float off, knee;
        if (u < BETA) { float w = u / BETA; off = range * (0.5 - w); knee = 0.06 + 0.1 * sin(3.14159 * w); }
        else { float w = (u - BETA) / (1.0 - BETA); off = range * (smoothstep(0.0, 1.0, w) - 0.5); knee = 0.06 + sin(3.14159 * pow(w, 0.8)) * (0.5 + stride * (run ? 1.05 : 0.55)); }
        float a = asin(clamp(off / LEG, -0.9, 0.9));
        if (u >= BETA) a += (knee - 0.06) * 0.32;
        else hb = max(hb, 1.0 - cos(a));
        if (i == 0) { hipL = a; kneeL = knee; offL = off; liftL = u < BETA ? 0.0 : sin(3.14159 * (u - BETA) / (1.0 - BETA)); }
        else { hipR = a; kneeR = knee; }
      }
      drop = hb * LEG - 0.012;
      // each arm swings with the opposite leg, the forearm bending more as it comes forward; a child's arms go wide,
      // an old body's hardly at all
      float swing = child ? 1.1 : (elder || gown ? 0.45 : (woman ? 0.62 : 0.85));
      shL = -hipL * swing; shR = -hipR * swing;
      elL = 0.2 + max(shL, 0.0) * 0.8 + max(-shL, 0.0) * 0.12; elR = 0.2 + max(shR, 0.0) * 0.8 + max(-shR, 0.0) * 0.12;
      lean = 0.045 + stride * 0.05;
      // the weight goes over the foot that bears it; the head rides level on the bob
      sway = sin(ph) * (woman ? 0.024 : 0.02);
      bounce = cos(2.0 * ph);
      turn = sin(ph) * 0.05;
      nod = -lean * 0.6 + bounce * 0.012;
      if (run) {
        // the elbows bent and pumping, the body thrown forward, up off the ground as the feet change
        shL = -hipL * 0.95; shR = -hipR * 0.95; elL = 1.35 + 0.35 * shL; elR = 1.35 + 0.35 * shR; outL = outR = 0.12;
        lean = 0.17; nod = -0.1; sway *= 0.6; turn *= 0.5;
        drop -= 0.05 * abs(sin(ph + 0.4));
      }
    } else if (atTable) {
      // on a bench at a tavern table: forearms on its edge, leaning in to talk, one hand up to make a point now and
      // then, or sitting back to listen
      float say = smoothstep(0.35, 0.7, sin(T * 0.37 + seed * 40.0)), br = sin(T * 1.2 + seed * 20.0);
      drop = 0.31; hipL = 1.5; hipR = 1.46; kneeL = 1.5; kneeR = 1.62;
      lean = 0.1 + 0.05 * sin(T * 0.23 + seed * 13.0) + 0.05 * say + 0.006 * br;
      turn = 0.22 * sin(T * 0.19 + seed * 9.0); nod = 0.05 + 0.05 * sin(T * 0.9 + seed * 5.0) * say;
      shL = 0.72; elL = 0.98; outL = -0.12;
      shR = mix(0.7, 0.62, say); elR = mix(1.0, 1.6 + 0.16 * sin(T * 3.1 + seed * 8.0), say); outR = mix(-0.12, 0.1, say);
    } else if (sit) {
      // on a 美人靠 bench with the water behind: the hip on the seat, the shoulders turned half round to it, one arm
      // on the back and the other hand on the seat, the head going further round to look out
      float sd = h2 < 0.5 ? 1.0 : -1.0;
      drop = 0.31; hipL = 1.5; hipR = 1.42; kneeL = 1.42; kneeR = 1.62; lean = -0.15;
      twist = 0.6 * sd;
      turn = sd * (0.75 + 0.25 * sin(T * 0.13 + seed * 9.0));
      nod = 0.06 + 0.04 * sin(T * 0.21 + seed * 3.0);
      // the elbow out and back, the forearm laid on the back's middle rail, where it bends out
      float sb = -0.35, eb = 1.6, ob = 0.95, sk = 0.22, ek = 0.3, ok = 0.16;
      if (sd > 0.0) { shL = sb; elL = eb; outL = ob; shR = sk; elR = ek; outR = ok; }
      else { shR = sb; elR = eb; outR = ob; shL = sk; elL = ek; outL = ok; }
    } else if (gait > 19.5 && gait < 21.5) {
      // the dragon boat crew on the thwarts, the seat 0.35 over the floor. 20: a paddler, aPose.y the side (+1 port),
      // aPose.z how hard; aLife.x the stroke, the blade going in at every whole turn, on the drum. 21: the drummer,
      // facing aft over his drum, a strike at every whole turn of aLife.x, the hands taking turns
      float k = clamp(aPose.z, 0.0, 1.0);
      drop = 0.48;
      if (gait < 20.5) {
        float sd = aPose.y >= 0.0 ? 1.0 : -1.0;
        float u = fract(ph / 6.2831853), x = u * 12.0, t = fract(x);
        int i1 = int(x) % 12, i0 = (i1 + 11) % 12, i2 = (i1 + 1) % 12, i3 = (i1 + 2) % 12;
        vec4 bd = lfCR(LF_PB[i0].xyxy, LF_PB[i1].xyxy, LF_PB[i2].xyxy, LF_PB[i3].xyxy, t);
        vec4 aI = lfCR(LF_PI[i0], LF_PI[i1], LF_PI[i2], LF_PI[i3], t), aO = lfCR(LF_PO[i0], LF_PO[i1], LF_PO[i2], LF_PO[i3], t);
        // harder: a deeper reach at the catch
        lean = bd.x + (k - 0.5) * 0.14 * (0.5 + 0.5 * cos(6.2831853 * u));
        twist = sd * bd.y;
        // the outboard leg braced forward, the inboard one tucked back under the seat
        if (sd > 0.0) { shL = aO.x; elL = aO.y; outL = aO.z; twL = aO.w; shR = aI.x; elR = aI.y; outR = aI.z; twR = aI.w; hipL = 1.3; kneeL = 0.95; hipR = 1.55; kneeR = 1.85; }
        else { shR = aO.x; elR = aO.y; outR = aO.z; twR = aO.w; shL = aI.x; elL = aI.y; outL = aI.z; twL = aI.w; hipR = 1.3; kneeR = 0.95; hipL = 1.55; kneeL = 1.85; }
        nod = -0.45 * lean; turn = sd * 0.1;
      } else {
        float b = ph / 6.2831853;
        hipL = hipR = 1.45; kneeL = kneeR = 1.55;
        // each hand strikes every other beat: up after its strike, poised, then down onto the head on its beat (the
        // strike solved to put the stick's tip on the head)
        for (int i = 0; i < 2; i++) {
          float v = fract((b - float(i)) * 0.5);
          float up = smoothstep(0.0, 0.3, v) * (1.0 - smoothstep(0.8, 1.0, v));
          vec4 a = mix(vec4(0.651, 1.784, 0.082, 0.163), vec4(1.6, 1.9, 0.12, 0.1), up);
          if (i == 0) { shL = a.x; elL = a.y; outL = a.z; twL = a.w; } else { shR = a.x; elR = a.y; outR = a.z; twR = a.w; }
        }
        float hit = exp(-fract(b) * 14.0);
        lean = 0.26 - 0.08 * (1.0 - hit); nod = 0.15 + 0.08 * hit;
      }
      gripL = gripR = 1.0;
    } else if (gait > 22.5 && gait < 24.5) {
      if (gait < 23.5) {
        // 23: the helmsman standing at the stern on the long steering sweep, aPose.y its side, the inboard hand on
        // the handle's end and the outboard one at his hip; aLife.x the slow sway of his steering
        float sd = aPose.y >= 0.0 ? 1.0 : -1.0, w = 0.5 + 0.5 * sin(ph);
        hipL = 0.18; hipR = -0.12; kneeL = 0.2; kneeR = 0.12; drop = 0.03; lean = 0.12;
        twist = sd * mix(0.42, 0.58, w);
        vec4 aI = mix(vec4(0.103, 1.26, -0.47, 0.231), vec4(0.432, 0.673, -0.745, 0.159), w);
        vec4 aO = mix(vec4(-0.586, 0.577, 0.133, -0.004), vec4(-0.184, 0.243, 0.378, -0.016), w);
        if (sd > 0.0) { shL = aO.x; elL = aO.y; outL = aO.z; twL = aO.w; shR = aI.x; elR = aI.y; outR = aI.z; twR = aI.w; }
        else { shR = aO.x; elR = aO.y; outR = aO.z; twR = aO.w; shL = aI.x; elL = aI.y; outL = aI.z; twL = aI.w; }
        turn = -sd * 0.35; nod = 0.05;
      } else {
        // 24: the flag at the bow, the pole in both fists swept from side to side, one sweep each turn of aLife.x
        float w = sin(ph), w2 = sin(ph * 2.0);
        hipL = 0.15; hipR = -0.1; kneeL = 0.25; kneeR = 0.2; drop = 0.04; lean = -0.04;
        shR = 0.7; elR = 1.1; outR = -0.15 + 0.1 * w;
        shL = 2.2 + 0.25 * w2; elL = 0.45; outL = 0.15 + 0.75 * w;
        twist = 0.35 * w; sway = 0.03 * w; turn = 0.2 * w; nod = -0.25;
      }
      gripL = gripR = 1.0;
    } else if (gait > 21.5 && gait < 22.5) {
      // on the stage: the slow set gestures of 昆曲, one flowing into the next — a hand raised in an orchid, both
      // sleeves thrown out, a sleeve brought up across the face; knees soft, the head turning with the hands
      float cyc = T * 0.16 + seed * 7.0;
      float u = fract(cyc), w = smoothstep(0.05, 0.4, u) * (1.0 - smoothstep(0.7, 0.98, u));
      float act = mod(floor(cyc) + floor(seed * 3.0), 3.0);
      float b = sin(T * 0.6 + seed * 11.0);
      hipL = 0.1 + b * 0.04; hipR = 0.05 - b * 0.04; kneeL = 0.16; kneeR = 0.14; drop = 0.025; lean = 0.0;
      sway = b * 0.02; outL = outR = 0.15; elL = elR = 0.6; shL = shR = 0.3;
      if (act < 1.0) {
        shR = mix(0.3, 2.1, w); elR = mix(0.6, 1.25, w); outR = mix(0.15, 0.55, w); twR = -0.4 * w;
        shL = mix(0.3, 0.75, w); elL = mix(0.6, 1.5, w); outL = 0.25;
        turn = -0.35 * w; nod = -0.12 * w;
      } else if (act < 2.0) {
        float fl = sin(T * 1.2 + seed * 4.0) * 0.15 * w;
        outL = mix(0.15, 1.15, w) + fl; outR = mix(0.15, 1.15, w) - fl; shL = shR = mix(0.3, 0.7, w); elL = elR = mix(0.6, 0.25, w);
        nod = -0.08 * w; turn = 0.25 * sin(T * 0.4 + seed);
      } else {
        shL = mix(0.3, 1.55, w); elL = mix(0.6, 2.05, w); outL = mix(0.15, 0.05, w); twL = 0.5 * w;
        shR = mix(0.3, 0.45, w); outR = mix(0.15, 0.5, w);
        turn = 0.4 * w; nod = 0.18 * w; lean = 0.06 * w;
      }
    } else if (gait > 17.5 && gait < 19.5) {
      if (gait < 18.5) {
        // 撒网, aLife.x the throw's progress: the net gathered low and swung back with the body wound round, then flung
        // out wide over the water (let go at 0.47), the arms following it out and the body round after them; settling
        float u = clamp(ph, 0.0, 1.0);
        float g = smoothstep(0.0, 0.35, u), f = smoothstep(0.35, 0.5, u), o = smoothstep(0.5, 0.7, u), st = smoothstep(0.7, 1.0, u);
        float wind = g * (1.0 - f);
        hipL = 0.1 + 0.22 * wind; hipR = -0.05 + 0.28 * wind; kneeL = 0.15 + 0.28 * wind; kneeR = 0.1 + 0.32 * wind; drop = 0.045 * wind;
        twist = -0.7 * wind + 0.45 * f * (1.0 - st);
        lean = 0.25 * wind - 0.05 * f + 0.2 * o * (1.0 - st);
        shL = mix(mix(0.2, 0.55, g), mix(1.9, 1.3, o), f); shR = mix(mix(0.2, 0.6, g), mix(2.0, 1.35, o), f);
        elL = mix(mix(0.2, 0.9, g), 0.15, f); elR = mix(mix(0.2, 0.95, g), 0.15, f);
        outL = mix(0.1, mix(0.9, 0.5, o), f); outR = mix(0.1, mix(0.95, 0.5, o), f);
        shL = mix(shL, 0.1, st); shR = mix(shR, 0.1, st); elL = mix(elL, 0.25, st); elR = mix(elR, 0.25, st); outL = mix(outL, 0.08, st); outR = mix(outR, 0.08, st);
        nod = 0.15 * wind - 0.1 * f * (1.0 - st); turn = -0.3 * wind + 0.2 * f * (1.0 - st);
        gripL = gripR = 1.0 - f * (1.0 - st);
      } else {
        // hauling the net in hand over hand, aLife.x the stroke's phase, leaning back on the rope
        float a = sin(ph), b = cos(ph);
        lean = -0.12; hipL = 0.25; hipR = 0.05; kneeL = 0.35; kneeR = 0.2; drop = 0.05;
        shL = 0.85 + 0.45 * a; shR = 0.85 - 0.45 * a; elL = 0.7 - 0.45 * a; elR = 0.7 + 0.45 * a; outL = outR = 0.12;
        nod = 0.25; twist = 0.08 * b; gripL = gripR = 1.0;
      }
    } else if (gait > 13.5) {
      if (gait < 14.5) {
        // 摇橹: standing at the stern beside the scull, pushing its handle across the boat and drawing it back, the
        // weight going onto the front foot with each push
        float k = 0.5 + 0.5 * sin(ph);
        hipL = 0.34; kneeL = 0.22; hipR = -0.3; kneeR = 0.14; drop = 0.035;
        lean = mix(-0.03, 0.27, k); surge = mix(-0.07, 0.1, k);
        shL = shR = mix(0.8, 1.32, k); elL = elR = mix(1.5, 0.32, k);
        outL = -0.14; outR = 0.03; nod = mix(0.14, -0.04, k);
        turn = sin(ph) * 0.08;
      } else {
        // squatting on the bottom step: beating the cloth on the stone with the paddle a while, then rinsing it
        drop = 0.52; hipL = 1.95; hipR = 1.85; kneeL = 2.35; kneeR = 2.3; outL = 0.12; outR = 0.12; nod = 0.25;
        if (aPose.y > 0.5) {
          float u = fract(ph);
          float up = smoothstep(0.0, 0.55, u) * (1.0 - smoothstep(0.8, 0.88, u));
          lean = 0.72 - up * 0.14;
          shR = mix(0.3, 1.55, up); elR = mix(0.35, 1.45, up);
          shL = 1.1; elL = 0.28;
          nod = 0.3 - up * 0.1;
        } else {
          float sc = sin(T * 5.2 + seed * 10.0);
          lean = 0.98;
          shL = 1.3 + sc * 0.18; shR = 1.3 - sc * 0.18; elL = 0.25; elR = 0.25;
        }
      }
    } else if (gait > 6.5 && gait != 8.0) {
      // at work. 7: striking with the mallet, bent over the work; 10: the same crouched at the plinth; 9: lifting tiles
      // up to the man on the ladder; 11: standing back to look up at the roof; 12: on the ladder, taking tiles and
      // laying them; 13: climbing
      float A = aPose.y;
      if (gait < 7.5) {
        hipL = 0.28; hipR = -0.06; kneeL = 0.38; kneeR = 0.14; drop = 0.045;
        lean = mix(0.55, 0.2, A);
        shR = mix(0.5, 2.75, A); elR = mix(0.3, 1.75, A); outR = 0.1;
        shL = 0.8; elL = 0.65; outL = 0.14;
        nod = 0.4 - A * 0.2;
      } else if (gait < 9.5) {
        float u = fract(T * 0.42 + seed * 3.0);
        float up = smoothstep(0.18, 0.46, u) * (1.0 - smoothstep(0.64, 0.9, u));
        lean = mix(0.7, -0.06, up);
        hipL = hipR = mix(0.6, 0.0, up); kneeL = kneeR = mix(0.75, 0.06, up); drop = mix(0.12, 0.0, up);
        shL = shR = mix(0.4, 2.9, up); elL = elR = mix(0.45, 0.12, up); outL = outR = 0.02;
        nod = mix(0.35, -0.5, up);
      } else if (gait < 10.5) {
        drop = 0.52; hipL = 1.95; hipR = 1.85; kneeL = 2.35; kneeR = 2.3;
        lean = mix(0.78, 0.55, A);
        shR = mix(0.85, 2.35, A); elR = mix(0.35, 1.5, A); shL = 1.05; elL = 0.45; outL = 0.12; outR = 0.12;
        nod = 0.3;
      } else if (gait < 11.5) {
        nod = -0.55; lean = -0.04;
        shL = 0.25; elL = 1.35; outL = 0.55;
        shR = 0.08; elR = 0.2;
        hipL = 0.05; hipR = -0.08; kneeL = 0.05; kneeR = 0.12;
      } else if (gait < 12.5) {
        float u = fract(T * 0.42 + seed * 3.0 + 0.3);
        float r = smoothstep(0.08, 0.38, u) * (1.0 - smoothstep(0.62, 0.9, u));
        hipL = 0.8; kneeL = 1.25; hipR = 0.12; kneeR = 0.3; lean = 0.14;
        shL = 1.95; elL = 0.85; outL = 0.05;
        shR = mix(0.9, 2.75, r); elR = mix(0.25, 0.55, r); outR = 0.08;
        nod = mix(0.45, -0.45, r);
      } else {
        float sc = sin(ph);
        hipL = 0.6 + 0.45 * sc; kneeL = 0.95 + 0.6 * sc; hipR = 0.6 - 0.45 * sc; kneeR = 0.95 - 0.6 * sc;
        shL = 2.2 - 0.35 * sc; elL = 0.85 + 0.3 * sc; shR = 2.2 + 0.35 * sc; elR = 0.85 - 0.3 * sc;
        outL = outR = 0.05; lean = 0.12; drop = 0.1; nod = -0.15;
      }
    } else if (gait < 0.5 || (gait > 3.5 && gait < 4.5) || gait > 5.5) {
      // standing: breathing, the weight drifting from foot to foot, a look about now and then
      float b = sin(T * 0.7 + seed * 20.0);
      sway = b * 0.018;
      hipL = 0.02 + b * 0.03; hipR = -0.05 - b * 0.03; kneeL = 0.06 + max(-b, 0.0) * 0.12; kneeR = 0.08 + max(b, 0.0) * 0.12;
      shL = 0.05 + sin(T * 0.5 + seed * 9.0) * 0.04; shR = 0.05 + sin(T * 0.43 + seed * 7.0) * 0.04;
      nod = sin(T * 0.31 + seed * 13.0) * 0.05;
      turn = sin(T * 0.17 + seed * 5.0) * 0.45 * smoothstep(0.2, 0.9, sin(T * 0.11 + seed * 3.0));
      if (gait > 3.5 && gait < 4.5) {
        // talking: the speaker's hands move with the words, the listener nods
        speak = smoothstep(-0.2, 0.4, sin(T * 0.23 + seed * 17.0));
        float g = sin(T * 2.1 + seed * 31.0) * 0.5 + sin(T * 3.7 + seed * 11.0) * 0.5;
        shR = 0.25 + 0.35 * speak + g * 0.12 * speak; elR = 0.5 + 0.9 * speak + g * 0.25 * speak;
        shL = 0.1 + 0.25 * speak * max(g, 0.0); elL = 0.3 + 0.7 * speak * smoothstep(0.0, 1.0, g);
        nod = sin(T * (speak > 0.5 ? 2.6 : 1.3) + seed * 7.0) * mix(0.07, 0.04, speak);
        turn *= 0.3;
      }
      if (gait > 5.5) { shR = 0.75; elR = 0.55; shL = 0.55; elL = 0.95; outL = 0.0; }
      if (gait < 0.5 || (gait > 3.5 && gait < 4.5 && speak < 0.2)) {
        // and now and then, standing about: a scratch at the head, hands clasped behind, arms folded, the weight on
        // one leg, a long look along the lane
        float cyc = T / 14.0 + seed * 5.3;
        float u = fract(cyc);
        float act = floor(fract(sin((floor(cyc) + seed * 31.0) * 91.17) * 43758.5453) * 6.0);
        float w = smoothstep(0.04, 0.16, u) * (1.0 - smoothstep(0.6, 0.74, u));
        bool freeR = role != 1.0 && !crafts && role != 7.0 && !cane, freeL = role != 3.0 && role != 1.0;
        if (act < 1.0 && freeR) {
          shR = mix(shR, 2.6, w) + sin(T * 11.0) * 0.07 * w; elR = mix(elR, 2.35, w); outR = mix(outR, 0.8, w); twR = mix(twR, -0.2, w);
          nod = mix(nod, 0.15, w); turn = mix(turn, -0.2, w);
        } else if (act < 2.0 && freeR && freeL) {
          shL = mix(shL, -0.5, w); shR = mix(shR, -0.5, w); elL = mix(elL, 1.45, w); elR = mix(elR, 1.45, w);
          twL = mix(twL, 1.45, w); twR = mix(twR, 1.45, w);
        } else if (act < 3.0 && freeR && freeL) {
          shL = mix(shL, 0.4, w); shR = mix(shR, 0.46, w); elL = mix(elL, 1.8, w); elR = mix(elR, 1.66, w);
          twL = mix(twL, 1.2, w); twR = mix(twR, 1.15, w); outL = mix(outL, 0.14, w); outR = mix(outR, 0.14, w);
        } else if (act < 4.0) {
          hipL = mix(hipL, 0.0, w); kneeL = mix(kneeL, 0.02, w); hipR = mix(hipR, 0.14, w); kneeR = mix(kneeR, 0.36, w);
          sway = mix(sway, 0.045, w);
        } else if (act < 5.0) {
          turn = mix(turn, sin(T * 0.5 + seed * 9.0), w); nod = mix(nod, -0.05, w);
        }
      }
    } else if (gait < 2.5) {
      // seated at the stern, working the long oar with his feet and steering with the paddle under his arm
      float s = sin(ph);
      drop = 0.7;
      hipL = 1.38; hipR = 1.38;
      kneeL = 0.75 + 0.45 * s; kneeR = 0.7 + 0.45 * s;
      lean = -0.1 + 0.09 * s;
      shL = 0.35; elL = 0.6; outL = 0.18;
      shR = 0.5 + 0.12 * s; elR = 0.9;
      nod = 0.05 * s;
    } else {
      // crouched on the washing step: scrubbing in the water, now and then sitting back to wring
      float sc = sin(T * 5.2 + seed * 10.0);
      float rest = smoothstep(0.7, 0.95, sin(T * 0.13 + seed * 4.0));
      drop = 0.52;
      hipL = 1.95; hipR = 1.85; kneeL = 2.35; kneeR = 2.3;
      lean = mix(0.85, 0.45, rest);
      shL = mix(1.15 + sc * 0.18, 0.7, rest); shR = mix(1.15 - sc * 0.18, 0.75, rest);
      elL = mix(0.3, 1.2, rest); elR = mix(0.3, 1.25, rest);
      outL = 0.12; outR = 0.12;
      nod = 0.25;
    }
    // shoulder pole: the right hand holds it in front, the pole bows and bounces with each step
    // (a pedlar stopped at a door has set his load down beside him: aPose.w)
    if ((role == 1.0 && aPose.w < 0.5) || (crafts && carry > 0.5)) { shR = 0.85; elR = 1.45; outR = -0.05; gripR = 1.0; }
    if (role == 3.0) { shL = 0.12; elL = 1.55; outL = 0.18; }
    if (role == 7.0) { shR = 0.7; elR = 0.7; gripR = 1.0; }
    // the stick goes out with the left foot and takes the weight off it
    if (cane) { shR = walk ? 0.3 + hipL * 0.55 : 0.3; elR = 0.3; outR = 0.1; twR = 0.0; gripR = 1.0; }
    // the lantern held out a little in front, the forearm steady so it does not knock against the legs
    if (lamp) { shR = 0.2 + (walk ? 0.04 * sin(ph) : 0.0); elR = 0.8; outR = 0.1; twR = 0.15; gripR = 1.0; }
    // the hands close on what they hold: the mallet, the tiles, the ladder, the scull, the paddle
    if (crafts && (abs(gait - 7.0) < 0.5 || abs(gait - 10.0) < 0.5)) gripR = 1.0;
    if ((crafts && gait > 8.5 && gait < 9.5) || (crafts && gait > 11.5 && gait < 13.5) || (gait > 13.5 && gait < 14.5)) { gripL = 1.0; gripR = 1.0; }
    if ((gait > 14.5 && aPose.y > 0.5) || (gait > 1.5 && gait < 2.5)) gripR = 1.0;
    nod -= stoop * 0.85;
    if (drop > 0.3) drop += lift * 0.7;
${PEOPLE_POSE}    bool leg = bone >= 0.5 && bone <= 4.5;
    vFold = vec3(0.0, 0.0, walk ? stride : 0.0);
    // the knee bends over the rings either side of it, not at one seam
    if (bone == 2.0 || bone == 4.0) lfRotX(p, n, 0.45, 0.0, (bone == 2.0 ? kneeL : kneeR) * smoothstep(0.5, 0.41, position.y));
    if (leg) { vFold.y = bone < 2.5 ? kneeL : kneeR; p.y = 0.84 + (p.y - 0.84) * legK; lfRotX(p, n, 0.84, 0.0, -(bone < 2.5 ? hipL : hipR)); }
    if (bone == 9.0) {
      p.y = 0.84 + (p.y - 0.84) * legK;
      // the skirt and gown go with the thighs below the hip
      float k = clamp((0.88 - position.y) / 0.55, 0.0, 1.0);
      float avg = (hipL + hipR) * 0.5;
      lfRotX(p, n, 0.88, 0.0, -avg * k * 0.85);
      // each side of the skirt goes with the leg under it
      p.z += (hipL - hipR) * 0.3 * k * clamp(position.x / 0.14, -1.0, 1.0);
      // the hem: flaring round the striding legs, swinging after them and across with the weight, trailing a little
      float kk = clamp((0.86 - position.y) / 0.78, 0.0, 1.0);
      kk *= kk;
      if (walk) {
        float fl = 1.0 + kk * (0.08 + 0.1 * abs(sin(ph))) * (part == 10.0 ? 1.0 : 0.6);
        p.x *= fl; p.z *= mix(1.0, fl, 0.6);
        p.x += kk * 0.032 * sin(ph - 1.3);
        p.z += kk * (0.022 * sin(2.0 * ph - 1.0) - 0.03 * stride);
      } else p.x += kk * 0.006 * sin(T * 1.1 + seed * 7.0);
    }
    if (bone >= 4.5 && bone <= 8.5) {
      bool left = bone < 6.5;
      float sx = left ? 1.0 : -1.0;
      float el = left ? elL : elR, tw = left ? twL : twR, gp = left ? gripL : gripR;
      vFold.x = 1.0 + el;
      if (part == 1.0 && position.y < 0.87 && gp > 0.0) {
        // a hand closed round what it holds: the fingers folded up into the palm
        vec3 C = vec3(sx * 0.186 * build, 0.775, 0.022);
        vec3 q = p - C;
        if (q.y < 0.0) q.y *= mix(1.0, 0.45, gp);
        q.x *= mix(1.0, 1.12, gp);
        q.z *= mix(1.0, 0.8, gp);
        p = C + q;
      }
      vFold.y = gp;
      // the elbow bends over the rings either side of it; the forearm turns in or out with the upper arm
      if (bone == 6.0 || bone == 8.0) {
        lfRotX(p, n, 1.06, 0.0, -el * (part == 0.0 ? smoothstep(1.1, 1.02, position.y) : 1.0));
        lfRotY(p, n, vec3(sx * 0.172 * build, 0.0, 0.0), -sx * tw);
      }
      // and the top of the sleeve eases into the shoulder
      float ws = part == 0.0 ? smoothstep(1.37, 1.29, position.y) : 1.0;
      lfRotX(p, n, 1.33, 0.0, -(left ? shL : shR) * ws);
      lfRotZ(p, n, vec3(sx * 0.165 * build, 1.33, 0.0), sx * ((left ? outL : outR) + (woman || gown ? 0.03 : 0.0)) * ws);
    }
    if (bone == 10.0 && part != 21.0) {
      float az = abs(position.z);
      p.y -= (0.03 + 0.045 * max(bounce, 0.0) * (gait == 1.0 ? 1.0 : 0.0)) * smoothstep(0.1, 0.8, az) * az;
    }
    if (bone == 11.0) {
      // the jacket's hem goes with the thigh on its side (the middle with both), and trails a little as he walks
      float k = clamp((0.9 - position.y) / 0.16, 0.0, 1.0);
      float side = position.x > 0.0 ? hipL : hipR;
      float w = smoothstep(0.02, 0.12, abs(position.x));
      // (under a skirt or a gown it stays put)
      float free = woman || role == 4.0 ? 0.0 : 1.0;
      lfRotX(p, n, 0.92, 0.0, -mix((hipL + hipR) * 0.5, side, w) * k * 0.85 * free);
      if (gait > 0.5 && gait < 1.5) p.z -= k * stride * 0.03 * free * (0.7 + 0.3 * sin(ph * 2.0 + position.x * 9.0));
    }
    if (bone == 10.0 && goods > 0.0 && aPose.w > 0.0) {
      // the load set down on his right: baskets on the ground, the pole laid across them, the ropes slack
      float w = aPose.w;
      if (part == 14.0 && position.y > 0.72 && w > 0.5) { p = vec3(0.0); return; }
      p.y -= ((part == 5.0 ? (goods == 3.0 ? 0.92 : 1.07) : 0.425) + lift) * w;
      p.x -= 0.42 * w;
    }
    if (aPose.w < -0.5 && !crew) {
      // noticing something: the head turned to it, and to the one who has called on them a small bow
      float v = -aPose.w, bw = floor(v / 1000.0);
      v -= bw * 1000.0;
      float lw = floor(v / 10.0);
      float lk = v - lw * 10.0 - 5.0;
      lw /= 20.0; bw /= 20.0;
      turn = mix(turn, lk, lw); nod = mix(nod, -0.04, lw * 0.6) + 0.3 * bw; lean += 0.2 * bw;
    }
    if (bone == 15.0) { lfRotY(p, n, vec3(0.0, 1.42, 0.0), turn); lfRotX(p, n, 1.42, 0.0, nod); }
    if (stoop > 0.0 && !leg && bone != 9.0 && bone != 11.0 && bone != 16.0) lfRotX(p, n, 1.05, -0.06, stoop * (bone == 0.0 ? smoothstep(1.02, 1.3, position.y) : 1.0));
    if ((walk || sit || rowing) && !leg && bone != 9.0 && bone != 11.0 && bone != 16.0) {
      // the shoulders turn against the hips: the arm that swings forward carries its shoulder with it
      float wt = bone == 0.0 || bone == 13.0 ? smoothstep(0.95, 1.3, position.y) : 1.0;
      lfRotY(p, n, vec3(0.0), ((walk ? (hipL - hipR) * 0.07 : 0.0) + twist) * wt);
    }
    if (!leg && bone != 16.0 && bone != 9.0) lfRotX(p, n, 0.84, 0.0, lean);
    if (bone == 9.0) lfRotX(p, n, 0.84, 0.0, lean * 0.5);
    if (bone != 16.0) { p.y += lift - drop; p.x += sway; p.z += surge; }
    if (part == 30.0) {
      // the stick: its head where the hand went (the hand's own chain, for its grip), its foot on the ground beside
      // and ahead of the left foot, planted with it and lifted with it
      vec3 g = vec3(-0.186 * build, 0.78, 0.03), gn = vec3(0.0, 1.0, 0.0);
      lfRotX(g, gn, 1.06, 0.0, -elR);
      lfRotY(g, gn, vec3(-0.172 * build, 0.0, 0.0), twR);
      lfRotX(g, gn, 1.33, 0.0, -shR);
      lfRotZ(g, gn, vec3(-0.165 * build, 1.33, 0.0), -(outR + 0.03));
      lfRotX(g, gn, 1.05, -0.06, stoop);
      if (walk) lfRotY(g, gn, vec3(0.0), (hipL - hipR) * 0.07);
      lfRotX(g, gn, 0.84, 0.0, lean);
      g += vec3(sway, lift - drop, surge);
      vec3 tip = vec3(-0.27, walk ? liftL * 0.05 : 0.0, walk ? offL + 0.16 : 0.2);
      vec3 ro = vec3(position.x + 0.186, 0.0, position.z - 0.03);
      p = mix(g, tip, clamp((0.8 - position.y) / 0.8, 0.0, 1.0)) + ro;
      n = normalize(ro + vec3(0.0, 1e-4, 0.0));
    }
    if (bone > 16.5 && bone < 19.5) {
      // what both fists hold (17 the paddle, 18 the sweep, 19 the flag), laid from hand A through hand B by the
      // hands' own chains, so it stays in both whatever the arms do. A: the paddle's and the sweep's inboard hand,
      // the flag's lower one
      vec3 hL = vec3(0.186 * build, 0.78, 0.03), hR = vec3(-0.186 * build, 0.78, 0.03), gn = vec3(0.0, 1.0, 0.0);
      lfRotX(hL, gn, 1.06, 0.0, -elL); lfRotY(hL, gn, vec3(0.172 * build, 0.0, 0.0), -twL); lfRotX(hL, gn, 1.33, 0.0, -shL); lfRotZ(hL, gn, vec3(0.165 * build, 1.33, 0.0), outL);
      lfRotX(hR, gn, 1.06, 0.0, -elR); lfRotY(hR, gn, vec3(-0.172 * build, 0.0, 0.0), twR); lfRotX(hR, gn, 1.33, 0.0, -shR); lfRotZ(hR, gn, vec3(-0.165 * build, 1.33, 0.0), -outR);
      lfRotY(hL, gn, vec3(0.0), twist); lfRotY(hR, gn, vec3(0.0), twist);
      lfRotX(hL, gn, 0.84, 0.0, lean); lfRotX(hR, gn, 0.84, 0.0, lean);
      vec3 sh3 = vec3(sway, lift - drop, surge);
      hL += sh3; hR += sh3;
      bool port = aPose.y >= 0.0;
      vec3 gA = bone == 19.0 || port ? hR : hL, gB = bone == 19.0 || port ? hL : hR;
      vec3 a = normalize(gB - gA + vec3(0.0, -1e-4, 0.0));
      // the paddle's blade square to the boat's way, the sweep's blade upright, the flag flying out sideways
      vec3 u = normalize(bone == 18.0 ? cross(a, vec3(0.0, 1.0, 0.0)) : bone == 19.0 ? cross(a, vec3(0.0, 0.0, 1.0)) : cross(vec3(0.0, 0.0, 1.0), a));
      vec3 v = cross(a, u);
      vec3 lq = position;
      vec3 ln = normal;
      if (part == 45.0) {
        // the 牙旗's folds: two waves running out along the cloth and a third across it, the normal turned with them
        float fx = max(lq.x, 0.0), w1 = T * 5.0 - fx * 7.0 + lq.y * 2.5 + seed * 9.0, w2 = T * 3.1 - fx * 3.5, w3 = T * 7.3 - fx * 10.0 - lq.y * 6.0;
        lq.z += (sin(w1) * 0.15 + sin(w2) * 0.08 + sin(w3) * 0.035) * fx;
        float dx = (sin(w1) * 0.15 + sin(w2) * 0.08 + sin(w3) * 0.035) - fx * (cos(w1) * 1.05 + cos(w2) * 0.28 + cos(w3) * 0.35);
        float dy = fx * (cos(w1) * 0.375 - cos(w3) * 0.21);
        lq.y -= fx * fx * 0.12;
        if (abs(normal.z) > 0.5) ln = normalize(vec3(-dx, -dy, 1.0)) * sign(normal.z);
      }
      p = gA + u * lq.x - a * lq.y + v * lq.z;
      n = normalize(u * ln.x - a * ln.y + v * ln.z);
    }
    if (bone == 12.0) {
      // the lantern: the stick where the right hand went (the hand's own chain), the cord and the lantern hanging
      // from its tip and swinging, twice a stride as he walks
      vec3 g = vec3(-0.186 * build, 0.78, 0.03), gn = vec3(0.0, 1.0, 0.0);
      if (made) g = vec3(-0.196 * mix(1.0, build, 0.8) + 0.036, 0.782, 0.018);      // the middle of the fist
      lfRotX(g, gn, 1.06, 0.0, -elR);
      lfRotY(g, gn, vec3(-0.172 * build, 0.0, 0.0), twR);
      lfRotX(g, gn, 1.33, 0.0, -shR);
      lfRotZ(g, gn, vec3(-0.165 * build, 1.33, 0.0), -(outR + (made ? -0.035 : woman || gown ? 0.03 : 0.0)));
      if (stoop > 0.0) lfRotX(g, gn, 1.05, -0.06, stoop);
      if (walk || sit) lfRotY(g, gn, vec3(0.0), (walk ? (hipL - hipR) * 0.07 : 0.0) + twist);
      lfRotX(g, gn, 0.84, 0.0, lean);
      g += vec3(sway, lift - drop, surge);
      if (child && !made) g.y = g.y < 0.84 ? g.y * 0.86 : g.y - 0.84 * 0.14;
      vec3 q = position - vec3(-0.186, 0.78, 0.03);
      if (q.y < 0.015 && q.z > 0.2) {
        float a1 = walk ? 0.2 * sin(ph * 2.0 - 1.2) : 0.05 * sin(T * 1.4 + seed * 9.0);
        float a2 = walk ? 0.07 * sin(ph - 0.5) : 0.03 * cos(T * 1.1 + seed * 5.0);
        lfRotX(q, n, 0.02, 0.26, a1);
        lfRotZ(q, n, vec3(0.0, 0.02, 0.26), a2);
      }
      if (made) {
        // the stick slopes up out of the fist, and what hangs from its tip goes up with it
        vec3 t = vec3(0.0, 0.028, 0.26), m = vec3(0.0), h = t; lfRotX(t, m, 0.0, 0.0, -0.3);
        if (position.y < 0.795 && position.z > 0.2) q += t - h; else lfRotX(q, n, 0.0, 0.0, -0.3);
      }
      p = g + q;
    }
    // a child: the legs short for the body
    if (child && !made && bone != 12.0) p.y = p.y < 0.84 ? p.y * 0.86 : p.y - 0.84 * 0.14;
  }
#elif LF_KIND == 2
  {
    // ---- boats. role 0 the covered boat, 1 a fishing sampan (only the aft awning); gait 2 under way, 0 moored
    if (role == 1.0 && (bone == 23.0 || bone == 24.0 || bone == 21.0 || bone == 22.0)) { p = vec3(0.0); return; }
    // role 4, the passing cargo boat: aPose.x, .y, .z how many of the six units of timber, brick and tile, rice are
    // left aboard, a unit's place in its pile its bone's last digit; aPose.w 1 the lantern shipped, + 2 or 4 the
    // gangplank out on +x or -x, + 8 for each twentieth of the hold under its matting, + 200 for each quarter metre
    // the gangplank lies forward of z -4; its fraction, how far it has gone from under the eye
    bool cargoBoat = role == 4.0;
    float cw = aPose.w;
    if (cargoBoat) {
      if (bone > 49.5 && mod(bone, 10.0) > (bone > 69.5 ? aPose.z : (bone > 59.5 ? aPose.y : aPose.x)) - 0.5) { p = vec3(0.0); return; }
      float pz = floor(cw / 200.0) * 0.25 - 4.0;
      cw -= floor(cw / 200.0) * 200.0;
      float plank = floor(mod(cw, 8.0) / 2.0), cover = floor(cw / 8.0) / 20.0;
      if ((bone == 47.0 && plank != 1.0) || (bone == 48.0 && plank != 2.0) || (bone == 46.0 && cover < 0.02)) { p = vec3(0.0); return; }
      if (bone == 46.0) p.z = -0.6 + (p.z + 0.6) * cover;
      if (bone == 47.0 || bone == 48.0) {
        // its inboard end on the gunwale, which rises toward the ends
        float u = pz / 4.5, gy = 0.3 * pow(abs(u), 2.4) + (u > 0.0 ? 0.24 : 0.12) * pow(abs(u), 6.0) - 0.1185;
        p.z += pz + 2.95;
        p.y += gy * clamp((2.3 - abs(p.x)) / 1.35, 0.0, 1.0);
      }
    }
    // role 3, a market stall: only its own trade's goods (aPose.x)
    if (!cargoBoat && bone > 39.5 && abs(bone - 40.0 - aPose.x) > 0.5) { p = vec3(0.0); return; }
    // aPose.z: the bow lantern is shipped; it swings from the crook, trailing a little when under way
    if (bone > 27.5 && bone < 29.5 && (cargoBoat ? mod(cw, 2.0) : aPose.z) < 0.5) { p = vec3(0.0); return; }
    if (bone == 29.0) {
      vec2 lc = cargoBoat ? vec2(2.16, 4.56) : vec2(1.66, 3.66);
      lfRotX(p, n, lc.x, lc.y, 0.06 * sin(T * 1.6 + seed * 9.0) + (gait > 1.5 ? 0.1 : 0.0));
      lfRotZ(p, n, vec3(0.0, lc), 0.05 * cos(T * 1.3 + seed * 5.0));
    }
    if (bone == 21.0 && gait > 1.5) { float s = sin(ph); lfRotY(p, n, vec3(-0.62, 0.46, -2.35), s * 0.28); lfRotX(p, n, 0.46, -2.35, cos(ph) * 0.07); }
    if (bone == 21.0 && gait < 0.5) { lfRotY(p, n, vec3(-0.62, 0.46, -2.35), -0.35); lfRotX(p, n, 0.46, -2.35, -0.22); }
    if (bone == 22.0 && gait > 1.5) lfRotY(p, n, vec3(0.32, 0.86, -2.25), sin(ph * 0.5 + 1.0) * 0.12);
    if (bone == 23.0 && gait < 0.5 && fract(seed * 5.3) < 0.6) p.z -= 0.62;
    // aPose.x: cargo (1 sacks, 2 jars, 3 greens, 4 firewood), the fore and middle awnings off a laden boat;
    // aPose.y: worked standing with the scull, not with the foot oar
    float cargo = cargoBoat ? 0.0 : aPose.x, scull = cargoBoat ? 1.0 : aPose.y;
    if (bone == 26.0 && !((cargo == 1.0 && part == 66.0) || (cargo == 2.0 && part == 67.0) || (cargo == 3.0 && (part == 68.0 || part == 72.0)) || (cargo == 4.0 && part == 69.0))) { p = vec3(0.0); return; }
    if (cargo > 0.5 && (bone == 23.0 || bone == 24.0)) { p = vec3(0.0); return; }
    if (scull > 0.5 ? (bone == 21.0 || bone == 22.0) : bone == 27.0) { p = vec3(0.0); return; }
    if (bone == 27.0) {
      // the figure of eight: the handle swings across and dips and rises twice a stroke, the blade feathering
      // about the oar so it bites both ways
      vec3 P = vec3(0.25, 0.66, -3.05) + (role == 2.0 ? vec3(0.0, 0.37, -2.35) : (cargoBoat ? vec3(0.0, 0.32, -1.15) : vec3(0.0)));
      float s = sin(ph), c = cos(ph);
      if (part == 71.0) lfRotA(p, n, P, vec3(0.0, -0.494, -0.869), c * 0.55);
      if (gait > 1.5) { lfRotX(p, n, P.y, P.z, sin(2.0 * ph) * 0.05); lfRotY(p, n, P, s * 0.33); }
      else { lfRotY(p, n, P, 0.2); }
      // hung off the stern quarter: the whole oar turned 15 degrees outboard about a point 0.4 of the way from its pin
      // to its handle, so the blade trails out to the side and the handle comes inboard to the boatman's chest
      lfRotY(p, n, P + vec3(0.0, 0.296, 0.52), -0.26);
      // its rope: the top goes with the handle, the foot stays tied to the deck, out in front of the man's feet (boats.js, scull)
      vec3 H = P + (cargoBoat ? vec3(0.0, 0.88, 1.55) : vec3(0.0, 0.74, 1.30));
      if (part == 88.0 && position.z > H.z - 0.012 && position.y < H.y - 0.02) {
        float t = clamp((H.y - position.y) / (H.y - P.y + (cargoBoat ? 0.3 : role == 2.0 ? 0.25 : 0.22)), 0.0, 1.0); vec3 h = H, m = normal;
        if (gait > 1.5) { lfRotX(h, m, P.y, P.z, sin(2.0 * ph) * 0.05); lfRotY(h, m, P, s * 0.33); } else lfRotY(h, m, P, 0.2);
        lfRotY(h, m, P + vec3(0.0, 0.296, 0.52), -0.26);
        p = position + (h - H) * (1.0 - t) - vec3(0.06, 0.0, 0.17) * t; n = normal;
      }
    }
  }
#elif LF_KIND == 3
  if (bone < 39.5) {
    // ---- egrets. gait 0 standing with the neck up, now and then stabbing at the water; 0.4 at rest, the neck drawn in;
    // 3 flying, the neck in, the legs trailing, the wings' outer half a beat behind the arm
    bool fly = gait > 2.5, drawn = gait > 0.2;
    if (((bone == 32.0 || bone == 33.0) && !fly) || (bone == 34.0 && fly) || (bone == 31.0 && drawn) || (bone == 38.0 && !drawn)) { p = vec3(0.0); return; }
    if (bone == 32.0 || bone == 33.0) {
      float sx = bone < 32.5 ? -1.0 : 1.0, w = smoothstep(0.24, 0.42, abs(p.x));
      lfRotZ(p, n, vec3(sx * 0.33, 0.62, 0.0), sx * w * (0.12 + 0.55 * sin(ph * 5.0 - 1.1)));
      lfRotZ(p, n, vec3(sx * 0.04, 0.6, 0.0), sx * (0.14 + 0.62 * sin(ph * 5.0)));
    }
    if (bone == 37.0 && drawn) p += vec3(0.0, -0.2165, 0.034);
    if ((bone == 31.0 || bone == 37.0) && !drawn) {
      // a slow look about, then the stab
      float peck = smoothstep(0.85, 1.0, sin(ph * 0.6));
      if (bone == 37.0) lfRotY(p, n, vec3(0.0, 0.94, 0.19), 0.7 * (smoothstep(-0.3, 0.3, sin(ph * 0.37 + seed * 9.0)) - 0.5) * (1.0 - peck));
      lfRotX(p, n, 0.6, 0.12, peck * 1.1);
    }
    if (bone == 36.0 && fly) {
      if (p.y < 0.0115) lfRotX(p, n, 0.008, -0.012, 1.25);      // (the toes in line with the shank)
      lfRotX(p, n, 0.5, -0.03, 1.5);
    }
    if (fly) lfRotX(p, n, 0.56, 0.0, 0.16);
  } else if (bone < 49.5) {
    // ---- ducks: paddling bob; dabbling, head under and tail up. Role 1 a goose: deeper in the body, the neck long
    if (part == 94.0 && (role > 0.5 || fract(seed * 13.7) >= 0.5)) { p = vec3(0.0); return; }
    if (role > 0.5 && bone != 41.0 && bone != 43.0) {
      // a goose sits higher and rounder in the water, its tail short and blunt
      if (position.z < -0.12) p.z = -0.12 + (p.z + 0.12) * 0.5;
      p.x *= 1.0 + 0.8 * smoothstep(-0.05, -0.28, position.z);
      if (p.y > 0.0) p.y *= 1.3;
    }
    if (gait > 2.5) {
      // put up by a boat: running over the water on beating wings, the breast lifted, the neck stretched out
      float fb = sin(T * 21.0 + seed * 40.0);
      if (bone > 43.5) {
        float sx = bone < 44.5 ? 1.0 : -1.0;
        vec3 S = vec3(sx * 0.045, 0.088, 0.06);
        lfRotY(p, n, S, -sx * 1.3);
        lfRotZ(p, n, S, sx * (0.3 + 0.85 * fb));
      }
      if (bone == 41.0 || bone == 43.0) lfRotX(p, n, 0.08, 0.13, 0.45);
      lfRotX(p, n, 0.0, 0.0, -0.3);
      p.y += 0.045 + 0.012 * fb;
      return;
    }
    float dab = smoothstep(0.88, 0.98, sin(ph * 0.37 + seed * 9.0));
    if (gait > 1.5) {
      // asleep: the neck sunk into the shoulders, the head turned right round and laid along the back, the bill
      // pushed in among the folded wing's feathers
      // (the neck laid back over the shoulders makes the rounded front of the sleeping bird)
      if (bone == 43.0 || bone == 41.0) lfRotX(p, n, 0.06, 0.125, -1.72);
      if (bone == 41.0) {
        vec3 hc = vec3(0.0, 0.06 + 0.136 * cos(1.72) + 0.071 * sin(1.72), 0.125 + 0.071 * cos(1.72) - 0.136 * sin(1.72));
        lfRotX(p, n, hc.y, hc.z, 1.72);
        lfRotY(p, n, hc, 2.9);
        lfRotX(p, n, hc.y, hc.z, -0.25);
        p += vec3(0.022, -0.008, 0.0);
      }
      // (a goose's back stands higher: its thick neck lies in a curve over it, and the head on top, not inside it)
      if (role > 0.5 && (bone == 41.0 || bone == 43.0)) {
        if (bone == 43.0) { p.x *= 1.25; p.y += 0.03 * smoothstep(0.02, 0.1, position.y - 0.06); }
        p.y += bone == 41.0 ? 0.062 : 0.036;
        p.z += bone == 41.0 ? 0.012 : 0.0;
      }
      // fluffed up against the cold
      if (bone != 41.0 && bone != 43.0 && p.y > 0.0) p.y *= 1.15;
      p.y += sin(T * 0.9 + seed * 30.0) * 0.003;
      return;
    }
    if (role > 0.5) {
      // the goose's neck: long and slender, drawn back a little in the middle and forward under the head
      if (bone == 43.0) {
        float k = clamp((position.y - 0.06) / 0.12, 0.0, 1.0);
        vec3 c0 = vec3(0.0, position.y, 0.125 + 0.058 * k);
        vec3 c1 = vec3(0.0, 0.06 + 0.27 * k, 0.125 + 0.05 * k - 0.045 * sin(k * 3.1416));
        p = c1 + (p - c0) * mix(0.85, 0.8, k);
      }
      if (bone == 41.0) p += vec3(0.0, 0.15, -0.008);
    }
    if (bone == 41.0 || bone == 43.0) lfRotX(p, n, 0.08, 0.13, dab * 2.2 + sin(T * 1.7 + seed * 20.0) * 0.08);
    if (bone == 42.0 || bone > 43.5) p.y += dab * 0.05 + sin(T * 6.0 + seed * 9.0) * 0.003;
    lfRotX(p, n, 0.05, 0.0, dab * 0.35);
    p.y += sin(T * 2.3 + seed * 30.0) * 0.008;
  }
#else
  {
    // ---- the cat. gait 0 asleep, curled on a step or a wall; 1 walking, the tail up; 2 standing, about to go
    if (gait < 0.5) {
      // curled up asleep: lying low, legs folded under, the spine bent round a circle so the head comes to rest by
      // the hind quarters and the tail wraps on round outside the nose
      if (bone >= 50.5 && bone <= 54.5) { p.y = 0.035 + p.y * 0.14; p.x *= 0.55; }
      if (bone == 50.0) { p.y = 0.078 + (p.y - 0.2) * 0.95; p.x *= 1.3 + sin(T * 1.3 + seed * 9.0) * 0.03; }
      if (bone == 56.0) p.y -= 0.185;
      float R = 0.105, th = p.z / R;
      if (bone == 55.0) {
        // the tail runs on round outside the body, its angle by its own (larger) radius
        float a = max(0.0, -0.19 - position.z), rt = R + 0.08 * smoothstep(0.0, 0.15, a);
        p.y = 0.04 + (p.y - 0.2) * 1.3; p.x = R - rt + p.x * 1.3;
        th = -0.19 / R - a / rt;
      }
      float r = R - p.x, c = cos(th), s = sin(th);
      p.x = R - r * c; p.z = r * s;
      n = vec3(n.x * c + n.z * s, n.y, -n.x * s + n.z * c);
    } else {
      float walk = gait > 1.5 ? 0.0 : 1.0;
      if (bone >= 50.5 && bone <= 54.5) {
        // diagonal pairs: the left fore with the right hind
        float o = bone == 51.0 || bone == 54.0 ? 0.0 : 3.1416;
        float hy = bone < 52.5 ? 0.19 : 0.2, hz = bone < 52.5 ? 0.14 : -0.15;
        float a = sin(ph + o) * 0.42 * walk;
        float lift = max(0.0, -cos(ph + o)) * 0.035 * walk;
        lfRotX(p, n, hy, hz, a);
        p.y += lift * smoothstep(0.15, 0.0, position.y);
      }
      if (bone == 55.0) {
        // the tail carried up in a curve (bent round a circle above its root), the tip swaying
        float a = max(0.0, -0.2 - position.z), Rt = 0.38 / (0.95 + 0.3 * walk), ph2 = a / Rt, dy = p.y - 0.2;
        float c = cos(ph2), s = sin(ph2);
        p.y = 0.2 + Rt - (Rt - dy) * c; p.z = -0.2 - (Rt - dy) * s;
        n = vec3(n.x, n.y * c - n.z * s, n.y * s + n.z * c);
        p.x += sin(T * 1.4 + seed * 7.0 + a * 6.0) * 0.12 * a;
      }
      if (bone == 56.0) lfRotX(p, n, 0.24, 0.2, sin(ph * 2.0) * 0.04 * walk - 0.05);
      p.y += abs(sin(ph)) * 0.008 * walk;
    }
  }
#endif
}
`;

// the 牙旗's characters, set by play (src/play/dragon-boat.js)
export const FLAG_GLYPH = { value: null };

const FRAG_HEAD = /* glsl */ `
varying float vPart; varying vec4 vLife; varying vec3 vLocal; varying vec3 vFold; varying float vCore;
uniform vec4 uLifeRun; // the finale's light: from x, z, come y metres; w how far gone out everything else is
float lfRun(){ return 1.0 - uLifeRun.w * (1.0 - smoothstep(0.0, 10.0, uLifeRun.y + 5.0 - distance(vLrWP.xz, uLifeRun.xz))); }
// (every lamp in these materials goes by it)
#define uLampOn (uLampOn * lfRun())
#if LF_KIND == 1 || LF_KIND == 2
varying float vHide;
#endif
float lfRough = 0.85;
// a height (m) for small relief the mesh does not carry (cloth folds, feathers), turned into a normal from its
// screen derivatives; and a soft sheen at grazing angles (silk, cotton nap)
float lfHt = 0.0, lfSheen = 0.0, lfSilk = 0.0;
float lfH(float x){ return fract(sin(x * 91.17) * 43758.5453); }
#if LF_KIND == 1
// the glyph sampler belongs to the 牙旗 alone (play sets FLAG_GLYPH: 赤 left half, 金 right, white on black)
uniform sampler2D uFlagGlyph;
// the dragon boats' 牙旗 (cloth x 0.025 at the pole to 0.975 at the fly, y -2.225 at the top to -1.475): the team's
// field and character, a border of dog teeth in the boat's second colour pointing out along the top, fly and foot,
// a fringe on the fly
vec3 lfYaqi(vec3 lp, vec3 cc, bool gold){
  vec3 tooth = gold ? vec3(0.06, 0.34, 0.14) : vec3(0.85, 0.62, 0.16);
  float et = lp.y + 2.225, eb = -1.475 - lp.y, ef = 0.975 - lp.x, b = 0.1;
  float e = min(min(et, eb), ef);
  float s = ef < min(et, eb) ? lp.y : lp.x;
  float tri = abs(fract(s / 0.085) * 2.0 - 1.0);
  vec3 c = cc;
  if (e < b && e > b * tri) c = tooth;
  if (abs(e - b) < 0.008) c = vec3(0.08, 0.05, 0.03);
  if (ef < 0.03) c = mix(tooth * 0.7, tooth * 1.1, step(0.5, fract(lp.y * 70.0)));
  lfRough = 0.55; lfSheen = 0.25; lfSilk = 1.0;
  // the character square in the middle of the field, read the right way round from either side
  vec2 g = vec2(0.45 - lp.x, -1.85 - lp.y) / (0.75 - 2.0 * b) + 0.5;
  if (lp.z < 0.0) g.x = 1.0 - g.x;
  if (min(g.x, g.y) > 0.0 && max(g.x, g.y) < 1.0) {
    float k = texture2D(uFlagGlyph, vec2((gold ? 0.5 : 0.0) + g.x * 0.5, g.y)).r;
    c = mix(c, gold ? vec3(0.62, 0.06, 0.04) : vec3(0.95, 0.78, 0.3), k);
  }
  return c;
}
#endif
vec3 lifeCol(float part, float seed, float role, vec3 lp){
  float h = fract(seed * 13.7), h2 = fract(seed * 5.91), h3 = fract(seed * 29.3);
#if LF_KIND == 1
  // cloth: indigo in several fades, undyed cotton, black, grey, brown; blue-and-white print (蓝印花布) on some
  vec3 indigo = mix(vec3(0.035, 0.06, 0.15), vec3(0.17, 0.25, 0.36), h2);
  vec3 top = h < 0.4 ? indigo : (h < 0.55 ? vec3(0.5, 0.47, 0.4) : (h < 0.68 ? vec3(0.06, 0.06, 0.065) : (h < 0.8 ? vec3(0.24, 0.24, 0.23) : vec3(0.17, 0.11, 0.07))));
  // the women: indigo and faded blue mostly, a few in muted madder red or undyed cotton
  bool wmn = role == 2.0 || role == 3.0 || role == 6.0 || role == 17.0 || (role == 16.0 && fract(seed * 3.17) < 0.5);
  if (role == 2.0 || role == 3.0 || role == 6.0) top = h < 0.45 ? indigo : (h < 0.62 ? vec3(0.4, 0.48, 0.56) : (h < 0.75 ? mix(vec3(0.33, 0.1, 0.08), vec3(0.42, 0.17, 0.14), h3) : (h < 0.88 ? vec3(0.2, 0.25, 0.37) : vec3(0.5, 0.47, 0.42))));
  if (role == 4.0) top = h < 0.5 ? vec3(0.3, 0.3, 0.28) : vec3(0.1, 0.1, 0.11);
  // the old women in black or the darkest indigo; the children in brighter things, the girls in madder red and pink
  if (role == 17.0) top = h < 0.5 ? vec3(0.07, 0.075, 0.09) : mix(vec3(0.04, 0.06, 0.13), vec3(0.12, 0.16, 0.24), h2);
  if (role == 16.0) top = wmn ? (h < 0.35 ? vec3(0.5, 0.12, 0.09) : (h < 0.6 ? vec3(0.62, 0.38, 0.36) : (h < 0.8 ? vec3(0.32, 0.45, 0.58) : vec3(0.58, 0.44, 0.22)))) : (h < 0.4 ? indigo : (h < 0.65 ? vec3(0.34, 0.46, 0.6) : (h < 0.85 ? vec3(0.5, 0.47, 0.4) : vec3(0.42, 0.13, 0.1))));
  // no two dyed alike
  top *= 1.0 + (vec3(h3, fract(seed * 41.7), h2) - 0.5) * 0.1;
  if (role == 5.0) top = vec3(0.05, 0.055, 0.07);
  // craftsmen: undyed and faded work cotton, a few in grey-black or brown
  if (role == 8.0) top = h < 0.38 ? vec3(0.52, 0.49, 0.41) : (h < 0.7 ? mix(vec3(0.16, 0.22, 0.32), vec3(0.3, 0.36, 0.44), h2) : (h < 0.85 ? vec3(0.13, 0.13, 0.13) : vec3(0.3, 0.22, 0.14)));
  // the players' silks: the 旦 in peach or madder rose, the 生 in pale sky blue or moon white, a gilt hem
  if (role == 19.0 || role == 20.0) {
    top = role == 19.0 ? (h < 0.5 ? vec3(0.6, 0.12, 0.16) : vec3(0.66, 0.36, 0.38)) : (h < 0.5 ? vec3(0.32, 0.45, 0.58) : vec3(0.56, 0.57, 0.52));
    if (part == 37.0) return vec3(0.74, 0.73, 0.7);
    if (part == 9.0 || part == 10.0) return lp.y < 0.16 || (part == 9.0 && lp.y < 0.56) ? vec3(0.72, 0.55, 0.22) : top * (part == 9.0 ? 1.1 : 0.92);
    if (part == 0.0) return lp.y > 1.36 ? vec3(0.72, 0.55, 0.22) : top;
  }
  // the dragon boat crews: sleeveless tops and headbands in the crew's colour, red or (role 18.25) yellow; their
  // paddles, drum, sweep and flag
  if (role > 17.9 && role < 18.5) {
    vec3 cc = role > 18.1 ? vec3(0.8, 0.56, 0.08) : vec3(0.62, 0.07, 0.05);
    if (part == 46.0) return cc * 1.15;
    if (part == 0.0) return vFold.x > 0.5 && lp.y < 1.25 ? mix(vec3(0.5, 0.33, 0.23), vec3(0.62, 0.43, 0.32), h3) : cc;
    if (part == 38.0 || part == 42.0 || part == 44.0) return mix(vec3(0.36, 0.24, 0.13), vec3(0.46, 0.33, 0.19), h2);
    if (part == 39.0 || part == 43.0) return lp.y < -1.18 || lp.y < -3.82 ? cc : vec3(0.3, 0.19, 0.1);
    if (part == 40.0) {
      vec2 q = vec2(lp.x, lp.z - 0.78);
      if (lp.y < 0.33 || length(q) < 0.205) return vec3(0.1, 0.055, 0.03) * (0.8 + 0.4 * lrNoise(vec2(lp.y * 9.0, atan(q.y, q.x) * 6.0)));
      // red lacquer over the staves, a gilt band of cloud scrolls round the belly, a row of brass nails under each hide
      float a = atan(q.y, q.x), y = abs(lp.y - 0.475);
      vec3 c = vec3(0.4, 0.03, 0.018) * (0.88 + 0.2 * lrNoise(vec2(a * 9.0, lp.y * 14.0)));
      c *= 1.0 - 0.3 * smoothstep(0.03, 0.0, abs(fract(a * 3.1831) - 0.5) * 0.314);
      vec2 g = vec2(a * 1.9099, (lp.y - 0.475) * 7.6); // twelve scrolls round
      vec2 f = vec2(fract(g.x) - 0.5, g.y);
      float rr = length(f), sw = abs(fract(rr * 4.6 - atan(f.y, f.x) / 6.2832) - 0.5);
      float scroll = smoothstep(0.2, 0.12, sw) * smoothstep(0.42, 0.36, rr);
      float band = smoothstep(0.004, 0.002, abs(y - 0.062));
      c = mix(c, vec3(0.66, 0.42, 0.12), max(scroll, band));
      vec2 nl = vec2((fract(a * 5.0930) - 0.5) * 0.045, y - 0.122);
      float nd = length(nl);
      c = mix(c, vec3(0.05, 0.02, 0.01), smoothstep(0.0125, 0.0105, nd));
      return mix(c, vec3(0.7, 0.46, 0.15) * (1.15 - 40.0 * nd), smoothstep(0.0095, 0.008, nd));
    }
    if (part == 41.0) return vec3(0.72, 0.62, 0.46);
    if (part == 47.0) return lp.y < 0.5 ? cc : vec3(0.45, 0.3, 0.16);
#if LF_KIND == 1
    if (part == 45.0) return lfYaqi(lp, cc, role > 18.1);
#endif
  }
  if (part == 22.0) {
    // what the crew brings: bamboo poles (9), a timber (10), baskets of tiles (11) or of stone (12)
    if (role < 9.5) return mix(vec3(0.55, 0.47, 0.27), vec3(0.62, 0.56, 0.36), h);
    if (role < 10.5) return mix(vec3(0.46, 0.34, 0.21), vec3(0.56, 0.43, 0.28), h);
    if (lp.y > 0.98) return role < 11.5 ? vec3(0.17, 0.18, 0.2) : vec3(0.36, 0.38, 0.4);
    return vec3(0.45, 0.35, 0.19);
  }
  if (part == 19.0) return h2 < 0.5 ? vec3(0.36, 0.3, 0.2) : vec3(0.12, 0.13, 0.16);
  // the bundle's cloth: indigo printed with white, or a plain madder red
  if (part == 48.0 || part == 49.0) {
    if (h3 < 0.3) return vec3(0.34, 0.09, 0.07);
    vec2 g = fract(vec2(atan(lp.x, -0.2 - lp.z) * 3.0, lp.y * 14.0) + 0.5) - 0.5;
    return mix(vec3(0.045, 0.08, 0.2), vec3(0.6, 0.62, 0.62), smoothstep(0.24, 0.16, length(g)) * 0.8);
  }
  if (part == 20.0) return lp.z < -0.24 ? vec3(0.32, 0.22, 0.13) : vec3(0.5, 0.4, 0.26);
  if (part == 21.0) return vec3(0.52, 0.4, 0.25);
  if (part == 24.0) return vec3(0.115, 0.122, 0.132) * (0.72 + 0.5 * fract(sin(floor((lp.y - 0.035 * (1.0 - lp.x * lp.x * 58.3) - 0.6855) / 0.0135) * 12.9) * 43.7));
  // the washer's paddle; a pedlar's greens, tofu on its tray, the sweet-seller's red boxes
  if (part == 25.0) return vec3(0.3, 0.21, 0.12);
  if (part == 26.0) return mix(vec3(0.13, 0.27, 0.07), vec3(0.3, 0.43, 0.13), h);
  if (part == 27.0) return lp.y > 0.737 ? vec3(0.86, 0.84, 0.76) : vec3(0.42, 0.3, 0.17);
  if (part == 28.0) return lp.y > 0.826 ? vec3(0.16, 0.08, 0.05) : vec3(0.38, 0.13, 0.07);
  vec3 trou = (h3 < 0.6 ? vec3(0.03, 0.035, 0.06) : vec3(0.09, 0.09, 0.09)) * (1.0 + (fract(seed * 53.1) - 0.5) * 0.3);
  if (role == 16.0) trou = h3 < 0.5 ? vec3(0.08, 0.12, 0.22) : vec3(0.05, 0.06, 0.08);
  if (part == 0.0) return top;
  if (part == 1.0) return mix(vec3(0.5, 0.33, 0.23), vec3(0.62, 0.43, 0.32), h3) * (lp.y < 0.9 ? 0.74 : 1.0) * (role == 17.0 || role == 4.0 ? vec3(0.96, 0.95, 0.95) : vec3(1.0));
  // hair black, grey on the old women and some of the old men
  if (part == 2.0 || part == 18.0 || part == 32.0) return role == 17.0 || (role == 4.0 && h3 > 0.5) ? mix(vec3(0.16, 0.16, 0.155), vec3(0.33, 0.33, 0.32), h2) : vec3(0.018, 0.016, 0.015);
  // the skullcap black satin, its knot red or black
  if (part == 33.0) return lp.y > 1.622 ? (h2 < 0.6 ? vec3(0.3, 0.04, 0.03) : vec3(0.02, 0.02, 0.02)) : vec3(0.018, 0.018, 0.02);
  if (part == 30.0) return mix(vec3(0.3, 0.2, 0.11), vec3(0.45, 0.36, 0.2), h2);
  if (part == 31.0) return h3 < 0.6 ? vec3(0.62, 0.62, 0.6) : vec3(0.3, 0.5, 0.36);
  if (part == 3.0) return vec3(0.55, 0.43, 0.24);
  if (part == 4.0) return role == 8.0 && lp.y < 0.355 ? mix(vec3(0.48, 0.31, 0.21), vec3(0.58, 0.4, 0.29), h3) * 0.85 : trou;
  if (part == 5.0) return vec3(0.5, 0.42, 0.22);
  if (part == 6.0) return vec3(0.45, 0.34, 0.18);
  if (part == 8.0) return role == 8.0 ? (lp.y > 0.035 ? mix(vec3(0.48, 0.31, 0.21), vec3(0.58, 0.4, 0.29), h3) * 0.8 : vec3(0.5, 0.42, 0.24)) : lp.y < 0.011 && lp.z < 0.13 ? vec3(0.4, 0.37, 0.32) : vec3(0.025, 0.025, 0.028);
  if (part == 9.0) return role == 17.0 ? vec3(0.04, 0.045, 0.06) : (h2 < 0.5 ? vec3(0.04, 0.05, 0.08) : vec3(0.05, 0.1, 0.2));
  if (part == 10.0) return h < 0.4 ? vec3(0.2, 0.2, 0.19) : (h < 0.7 ? vec3(0.06, 0.07, 0.1) : vec3(0.15, 0.1, 0.06));
  if (part == 11.0) return vec3(0.02, 0.02, 0.022);
  if (part == 12.0 && role == 8.0) return h3 < 0.55 ? vec3(0.62, 0.6, 0.53) : vec3(0.13, 0.17, 0.27);
  if (part == 12.0) return h3 < 0.45 ? vec3(0.06, 0.09, 0.2) : (h3 < 0.85 ? vec3(0.12, 0.18, 0.32) : vec3(0.36, 0.12, 0.1));
  if (part == 13.0) return h2 < 0.5 ? vec3(0.5, 0.47, 0.4) : vec3(0.04, 0.05, 0.09);
  if (part == 14.0) return vec3(0.25, 0.2, 0.12);
  if (part == 15.0) return vec3(0.45, 0.38, 0.2);
  if (part == 17.0) return (role == 0.0 || role == 1.0 || role == 5.0 || role == 7.0) ? mix(vec3(0.48, 0.31, 0.21), vec3(0.58, 0.4, 0.29), h3) : trou;
  // the hand lantern: red paper, or oiled white paper gone yellow; a bamboo stick, dark wooden caps
  if (part == 34.0) {
    // each hoop shows through the paper, and dust lies in between them
    float q = (lp.y - 0.472) / 0.0236 + 0.5, w = fwidth(q), a = abs(fract(q) - 0.5); vec3 c = fract(seed * 23.1) < 0.55 ? vec3(0.62, 0.08, 0.05) : vec3(0.78, 0.7, 0.52);
    return c * mix(mix(0.62, 1.0, smoothstep(0.06, 0.14 + w, a)) * mix(1.0, 0.9, smoothstep(0.3, 0.5, a)), 0.9, smoothstep(0.25, 0.7, w));
  }
  if (part == 35.0) return vec3(0.42, 0.34, 0.18);
  if (part == 36.0) return lp.y < 0.4585 ? vec3(0.42, 0.03, 0.025) * (0.7 + 0.5 * fract(sin(floor(atan(lp.x + 0.186, lp.z - 0.29) * 9.0) * 12.9) * 43.7)) : vec3(0.07, 0.05, 0.035);
#elif LF_KIND == 2
  // boats' cargo: rice sacks, glazed jars with mud seals, greens and radishes, firewood; the scull
  if (part == 66.0) return mix(vec3(0.5, 0.43, 0.3), vec3(0.6, 0.53, 0.38), h);
  if (part == 67.0) return lp.y > 0.505 ? vec3(0.45, 0.38, 0.28) : (lp.y < 0.14 ? vec3(0.42, 0.32, 0.21) : vec3(0.16, 0.085, 0.045));
  if (part == 68.0) return vec3(0.18, 0.34, 0.09);
  if (part == 69.0) return vec3(0.42, 0.33, 0.21);
  if (part == 70.0 || part == 71.0) return vec3(0.36, 0.25, 0.14);
  if (part == 72.0) return vec3(0.86, 0.85, 0.79);
  if (part == 60.0) return vec3(0.03, 0.026, 0.022);
  if (part == 61.0) return vec3(0.2, 0.13, 0.07);
  if (part == 62.0) return vec3(0.03, 0.029, 0.026);
  if (part == 63.0) return vec3(0.09, 0.06, 0.035);
  if (part == 64.0) return vec3(0.3, 0.2, 0.1);
  if (part == 65.0) return vec3(0.12, 0.085, 0.05);
  // the bow lantern's red paper, ribbed, and its caps
  if (part == 73.0) return mix(vec3(0.62, 0.08, 0.05), vec3(0.4, 0.05, 0.03), smoothstep(0.3, 0.5, abs(fract(lp.y * 40.0) - 0.5) * 2.0) * 0.5);
  if (part == 74.0) return vec3(0.08, 0.06, 0.04);
  // the cargo boat's load: timber in the bark and its pale sawn ends, blue-grey brick, roof tiles; its furled sail,
  // straw fenders
  if (part == 82.0) return vec3(0.17, 0.12, 0.08);
  if (part == 83.0) return vec3(0.58, 0.44, 0.27);
  if (part == 84.0) return vec3(0.3, 0.31, 0.32);
  if (part == 85.0) return vec3(0.15, 0.15, 0.16);
  if (part == 86.0) return vec3(0.2, 0.1, 0.06);
  if (part == 87.0) return vec3(0.27, 0.22, 0.13);
  // the pleasure boat: oxblood lacquer, gilt, red-lacquered posts, paper, the roof's dark shingles
  if (part == 75.0) return vec3(0.1, 0.03, 0.022);
  if (part == 76.0) return vec3(0.52, 0.36, 0.12);
  if (part == 77.0) return vec3(0.3, 0.065, 0.035);
  if (part == 78.0) return vec3(0.6, 0.5, 0.36);
  if (part == 79.0) return vec3(0.045, 0.043, 0.045);
  // the night market's stalls
  if (part == 50.0) return vec3(0.25, 0.17, 0.1);
  if (part == 51.0) {
    // an indigo cloth sign: a pale border, a pale roundel with a dark mark in it
    vec2 q = vec2(lp.z - 0.08, lp.y - 1.37);
    bool edge = abs(q.x) > 0.16 || abs(q.y) > 0.39;
    float r = length(q - vec2(0.0, 0.12));
    if (edge) return vec3(0.62, 0.58, 0.48);
    if (r < 0.12) return (abs(q.x) < 0.014 && r < 0.09) || (abs(q.y - 0.12) < 0.012 && r < 0.09) || (abs(q.y - 0.07) < 0.01 && abs(q.x) < 0.06) ? vec3(0.06, 0.05, 0.05) : vec3(0.7, 0.66, 0.56);
    return vec3(0.05, 0.08, 0.2);
  }
  if (part == 52.0) return vec3(0.3, 0.19, 0.12);
  if (part == 53.0) return vec3(0.045, 0.045, 0.05);
  if (part == 54.0) return vec3(0.78, 0.77, 0.72);
  if (part == 55.0) return vec3(0.9, 0.35, 0.08);
  if (part == 56.0) return mix(vec3(0.5, 0.4, 0.22), vec3(0.36, 0.27, 0.14), step(0.82, fract(lp.y * 22.0)));
  if (part == 57.0) {
    // a kind of fruit to each basket: tangerines, green pears, persimmons, riper on the side that had the sun
    float n = lrNoise(lp.xz * 13.0 + lp.y * 9.0);
    return lp.x < -0.23 ? mix(vec3(0.7, 0.3, 0.03), vec3(0.62, 0.2, 0.02), n) : lp.x < 0.23 ? mix(vec3(0.46, 0.46, 0.12), vec3(0.6, 0.42, 0.12), n) : mix(vec3(0.62, 0.17, 0.025), vec3(0.5, 0.09, 0.02), n);
  }
#elif LF_KIND == 3
  if (part == 80.0 || part == 82.0 || part == 83.0) return role == 1.0 ? vec3(0.03, 0.03, 0.035) : vec3(0.8, 0.8, 0.77);
  if (part == 81.0) return lp.y > 0.8 ? vec3(0.66, 0.46, 0.07) : vec3(0.045, 0.045, 0.042);
  if (part == 84.0) return vec3(0.015);
#else
  // cats: ginger or grey tabby, black, white
  if (part == 95.0) return h < 0.35 ? vec3(0.6, 0.36, 0.16) : (h < 0.65 ? vec3(0.4, 0.38, 0.35) : (h < 0.85 ? vec3(0.05, 0.045, 0.04) : vec3(0.8, 0.77, 0.7)));
  if (part == 96.0) return vec3(0.03, 0.025, 0.025);
#endif
  return vec3(0.5);
}
`;

// one program per kind (1 people and the crew's props, 2 boats, 3 egrets and ducks, 4 cats), each compiled with only
// its own pose and surface code; `far` drops the detail a figure past the LOD distance cannot show
export function lifeMaterial(kind, far = false) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, side: THREE.DoubleSide });
  const def = `#define LF_KIND ${kind}\n${far ? '#define LF_FAR\n' : ''}`;
  patch(mat, {
    key: `life3-${kind}${far ? 'f' : ''}`, snow: 0.5, wet: 0.6,
    uniforms: kind === 1 ? { uFlagGlyph: FLAG_GLYPH } : kind === 2 ? boatUniforms() : {},
    vertexHead: def + (kind === 2 ? BOAT_VERT_HEAD : '') + LIFE_HEAD, fragHead: def + FRAG_HEAD + (kind === 1 ? WEAVE_GLSL : kind === 2 ? BOAT_FRAG_HEAD : ''),
    hooks: {
      beginNormal: 'lfPos = position; lfPose(lfPos, objectNormal);',
      vertex: (kind === 2 ? 'vTx = aTx; ' : '') + 'transformed = lfPos; vPart = aPart; vLife = aLife; if (aLife.w == 18.0 && aPose.w > 0.5) vLife.w = 18.25; vLocal = position; vCore = abs(normal.y);' + (kind === 2 ? ' vHide = aLife.w < 0.5 || aLife.w == 2.0 ? aPose.w : aLife.w == 4.0 ? fract(aPose.w) * 1.13 : 0.0;' : '') + (kind === 2 && far ? BOAT_FOLD : ''),
      map: /* glsl */ `
      {
#if LF_KIND == 1 || LF_KIND == 2
        if (vHide > 0.0 && lrBayer4(gl_FragCoord.xy) < vHide) discard;
#endif
        float part = vPart, role = vLife.w;
        vec3 lp = vLocal;
        if (part != 22.0 && role > 12.5 && role < 15.5) role = 1.0;
        vec3 c = lifeCol(part, vLife.z, role, lp);
#if LF_KIND == 1
        if (part == 3.0) {
          // the straw hat: rings of plaited strips and the spokes under them
#ifdef LF_FAR
          c *= 0.87;
#else
          float r = length(lp.xz);
          c *= 0.78 + 0.35 * smoothstep(0.25, 0.5, abs(fract(r * 45.0) - 0.5)) + 0.12 * sin(atan(lp.z, lp.x) * 40.0);
#endif
          lfRough = 0.9;
        } else if (part == 6.0) {
#ifdef LF_FAR
          c *= 0.925;
#else
          vec2 bc = lp.z > 0.5 ? vec2(-0.17, 0.74) : lp.z < -0.5 ? vec2(-0.17, -0.74) : vec2(0.24, 0.04);
          vec2 q = vec2(atan(lp.z - bc.y, lp.x - bc.x) * (abs(lp.z) > 0.5 ? 34.0 : 24.0) / 6.2831853, lp.y / 0.0115); float h;
          c *= wvBasket(q, max(fwidth(lp.y) / 0.0115, fwidth(lp.x) * 25.0), h); lfHt = 0.003 * h; lfRough = 0.6;
#endif
        } else if (part == 1.0) {
          // the head read from any side: the jaw's shadow on the neck, the ear's hollow and the shade behind it, the
          // hair cap's edge (its own tilt and reach) as a shadowed hairline; and from the front the face painted:
          // thin tapering brows, almond eyes under a lid line, the nose's and lip's shadows. A mark thinner than a
          // pixel is lost between pixels, so as the pixel grows they give way to their average, an eye band; past
          // ~30 m nothing
          vec3 hq = lp - vec3(0.0, 1.51, 0.006);
          if (hq.y > -0.18 && hq.y < 0.13 && length(hq.xz) < 0.12) {
            float vd = length(vViewPosition);
            float near = 1.0 - smoothstep(25.0, 32.0, vd);
            float r2 = length(hq.xz);
            float neckSh = smoothstep(0.066, 0.05, r2) * smoothstep(-0.068, -0.094, hq.y) * (1.0 - 0.6 * smoothstep(-0.11, -0.17, hq.y));
            c *= 1.0 - 0.3 * neckSh;
            if (near > 0.0) {
              vec3 c0 = c;
              float ax = abs(lp.x), fz = smoothstep(0.03, 0.08, lp.z);
              // the ear: its hollow, the warmer thin skin, the shade where it stands off the head
              float onEar = smoothstep(0.0805, 0.083, ax) * smoothstep(0.03, 0.02, abs(hq.y)) * smoothstep(0.022, 0.012, abs(hq.z));
              float concha = smoothstep(0.011, 0.004, length(vec2(hq.y + 0.003, hq.z + 0.001)));
              float behind = smoothstep(0.072, 0.079, ax) * smoothstep(0.081, 0.079, ax) * smoothstep(0.024, 0.01, abs(hq.y)) * smoothstep(-0.035, -0.018, hq.z) * smoothstep(-0.004, -0.014, hq.z);
              c *= mix(vec3(1.0), vec3(1.04, 0.95, 0.93) * (1.0 - 0.38 * concha), onEar);
              c *= 1.0 - 0.28 * behind;
              // the hairline: the cap was built tilted 0.72 forward over a sphere reaching 1.68 rad from its crown
              vec3 q = vec3(hq.x / 0.8, hq.y / 1.06, hq.z / 0.93);
              float qy = q.y * 0.7518 - q.z * 0.6594, ang = acos(clamp(qy / max(length(q), 1e-4), -1.0, 1.0));
              float band = smoothstep(1.86, 1.68, ang) * step(1.66, ang);
              c *= 1.0 - 0.24 * band * (onEar > 0.5 ? 0.0 : 1.0);
              vec3 cAvg = c * (1.0 - (0.46 * smoothstep(0.024, 0.008, abs(lp.y - 1.523)) * smoothstep(0.064, 0.05, ax) * smoothstep(0.003, 0.012, ax) + 0.12 * smoothstep(0.012, 0.0, length(vec2(lp.x, (lp.y - 1.481) * 2.0))) + 0.16 * smoothstep(0.01, 0.0, abs(lp.y - 1.462)) * smoothstep(0.024, 0.012, ax)) * fz);
#ifndef LF_FAR
              float fine = 1.0 - smoothstep(0.0025, 0.007, length(fwidth(lp)));
              if (fine > 0.0) {
                vec3 cf = c;
                float ex = ax - 0.034;
                float sock = smoothstep(0.034, 0.01, length(vec2(ex * 0.8, (lp.y - 1.52) * 1.3)));
                float lid = smoothstep(0.009, 0.0, abs(lp.y - 1.524 + ex * ex * 4.0)) * smoothstep(0.024, 0.014, abs(ex));
                float ey = lp.y - 1.5135 - ex * 0.06;
                float eye = smoothstep(0.0098, 0.0072, length(vec2(ex, ey * 2.3)));
                float lash = smoothstep(0.0112, 0.0092, length(vec2(ex * 0.95, (ey - 0.0006) * 2.6))) * smoothstep(-0.0012, 0.0012, ey);
                // the brow over the eye's outer half, thick at its head and thinning to its tail
                float bx = ax - 0.036;
                float bth = mix(0.0034, 0.0015, smoothstep(-0.02, 0.024, bx));
                float brow = smoothstep(bth, bth * 0.35, abs(lp.y - (1.5405 - bx * bx * 6.0 - bx * 0.05))) * smoothstep(-0.025, -0.019, bx) * smoothstep(0.027, 0.021, bx);
                float nose = smoothstep(0.014, 0.0, length(vec2(lp.x * 1.1, (lp.y - 1.48) * 2.6)));
                float mouth = smoothstep(0.005, 0.0013, abs(lp.y - 1.463 + lp.x * lp.x * 2.0)) * smoothstep(0.019, 0.011, ax);
                float lip = smoothstep(0.011, 0.004, abs(lp.y - 1.455)) * smoothstep(0.02, 0.01, ax);
                float cheek = smoothstep(0.038, 0.0, length(vec2(ex - 0.006, lp.y - 1.485)));
                cf *= 1.0 - (sock * 0.22 + lid * 0.22 + nose * 0.3) * fz;
                cf = mix(cf, cf * vec3(1.04, 0.95, 0.94), cheek * (role == 16.0 ? 0.5 : 0.18) * fz);
                cf = mix(cf, cf * vec3(0.84, 0.7, 0.67), lip * 0.4 * fz);
                vec3 ink = role == 17.0 || role == 4.0 ? vec3(0.07, 0.065, 0.06) : vec3(0.022, 0.018, 0.016);
                cf = mix(cf, ink, max(max(eye, lash) * 0.94, brow * (role == 17.0 ? 0.45 : 0.78)) * fz);
                cf = mix(cf, cf * 0.5, mouth * fz);
                float bridge = smoothstep(0.009, 0.0, lp.x * sign(lp.x)) * smoothstep(1.47, 1.49, lp.y) * smoothstep(1.535, 1.512, lp.y);
                float hollow = smoothstep(0.024, 0.0, length(vec2(ax - 0.058, (lp.y - 1.466) * 1.4)));
                float crease = smoothstep(0.007, 0.0, abs(lp.y - 1.446)) * smoothstep(0.02, 0.008, ax);
                cf *= (1.0 + bridge * 0.12 * fz) * (1.0 - (hollow * 0.1 + crease * 0.16) * fz);
                c = mix(cAvg, cf, fine);
              } else c = cAvg;
#else
              c = cAvg;
#endif
              c = mix(c0, c, near);
            }
          }
          // skin is never one flat tone; a hand closed on a pole or a stick is in its own shade
#ifdef LF_FAR
          c *= 0.99;
#else
          c *= 0.94 + 0.1 * lrNoise(lp.xy * 70.0 + lp.z * 40.0);
#endif
          if (lp.y < 0.9 && vFold.x > 0.5) c *= 1.0 - 0.2 * vFold.y;
          lfRough = 0.55;
        } else if (part == 2.0 || part == 18.0 || part == 32.0) {
          // hair combed back from the brow (a parting for the women), wound round in the bun; a gloss where it
          // catches the light
          c *= 0.93;
#ifndef LF_FAR
          float fd2 = 1.0 - smoothstep(0.004, 0.012, length(fwidth(lp)));
          if (fd2 > 0.0) {
            float a = part == 2.0 ? atan(lp.x, lp.z + 0.03) : atan(lp.y - 1.49, lp.x);
            c *= 1.0 + 0.14 * sin(a * 55.0 + lrNoise(vec2(a * 5.0, lp.y * 18.0)) * 5.0) * fd2 * lrNoise(vec2(a * 9.0, lp.y * 30.0));
          }
#endif
          lfRough = 0.42; lfSheen = 0.2; lfSilk = 1.0;
        } else if (part == 31.0) {
          lfRough = 0.3;
        } else if (part == 33.0) {
          // six panels meeting at the knot, a band round the edge
#ifdef LF_FAR
          c *= 0.98;
#else
          float a = atan(lp.x, lp.z - 0.006);
          c *= 1.0 - 0.4 * smoothstep(0.45, 0.5, abs(fract(a * 6.0 / 6.2831853) - 0.5)) * step(lp.y, 1.618);
#endif
          lfRough = 0.5; lfSheen = 0.3; lfSilk = 0.4;
        } else if (part == 22.0) {
          float len = vLife.x;
          if (role < 9.5) {
            // bamboo: a node ring every few spans, the skin streaked
            float node = smoothstep(0.03, 0.0, abs(fract(lp.y * len / 0.38 + vLife.z * 3.0) - 0.5) - 0.47);
            c *= (0.85 + 0.25 * lrNoise(vec2(atan(lp.z, lp.x) * 2.0, lp.y * len * 3.0))) * (1.0 - node * 0.45);
            lfRough = 0.55;
          } else if (role < 10.5) {
            c *= 0.8 + 0.3 * lrNoise(vec2(atan(lp.z, lp.x) * 6.0, lp.y * len * 0.8));
            lfRough = 0.8;
          } else if (lp.y < 0.98) {
            float h, rows = floor(len / 0.013);
            c *= wvBasket(vec2(atan(lp.z, lp.x) * 36.0 / 6.2831853, lp.y * rows), max(fwidth(lp.y) * rows, fwidth(lp.x) * 9.0), h); lfHt = 0.003 * h;
          } else if (role < 11.5) {
            // tiles stood on edge in it, side by side
            float e = abs(fract(lp.x * 9.0) - 0.5);
            c *= mix(0.45, 1.15, smoothstep(0.08, 0.2, e)) * (0.8 + 0.4 * lrNoise(vec2(floor(lp.x * 9.0) * 7.0, lp.z * 3.0)));
          } else {
            // broken stone
            float n = lrNoise(lp.xz * 5.0 + vLife.z * 9.0); c *= 0.45 + 0.9 * smoothstep(0.25, 0.6, n) * (0.7 + 0.5 * lrNoise(lp.xz * 17.0));
          }
        } else if (part == 4.0) {
          // leg wrappings (绑腿) on the porters and boatmen; elsewhere the knees worn pale and the hems dusty
          bool wrap = (role == 1.0 || role == 5.0 || role == 7.0 || (role == 0.0 && fract(vLife.z * 9.1) < 0.4)) && lp.y < 0.34;
          if (role == 8.0 && lp.y < 0.42) {
            // the roll of cloth above the bare shin, its inside paler
            if (lp.y > 0.355) c = mix(c, c * 1.5 + 0.03, 0.6);
          } else if (wrap) {
#ifdef LF_FAR
            c = vec3(0.48, 0.45, 0.39) * 0.816;
#else
            float band = smoothstep(0.25, 0.45, abs(fract(lp.y * 28.0 + atan(lp.z, lp.x - sign(lp.x) * 0.088) * 0.9) - 0.5));
            c = vec3(0.48, 0.45, 0.39) * (0.72 + 0.32 * band);
#endif
          } else {
            c = mix(c, c * 1.4 + 0.015, smoothstep(0.035, 0.0, abs(lp.y - 0.47)) * step(0.0, lp.z) * 0.5);
            c = mix(c, vec3(0.2, 0.18, 0.15), smoothstep(0.17, 0.09, lp.y) * 0.3);
          }
          bool wmn = role == 2.0 || role == 3.0 || role == 6.0 || role == 17.0 || (role == 16.0 && fract(vLife.z * 3.17) < 0.5);
          bool tied = !wmn && role != 8.0 && role != 4.0;
          float H = 0.0;
#ifdef LF_FAR
          c *= 0.98;
#else
          c *= 0.88 + 0.2 * lrNoise(vec2(atan(lp.z, lp.x - sign(lp.x) * 0.088) * 2.0, lp.y * 10.0));
          // creased behind the bending knee, gathered over the ankle tie, a few long folds down the leg
          float fd = 1.0 - smoothstep(0.006, 0.02, length(fwidth(lp)));
          if (fd > 0.0) {
            float a4 = atan(lp.z, lp.x - sign(lp.x) * 0.09);
            H = sin(a4 * 3.0 + lp.y * 25.0 + vLife.z * 9.0) * 0.004;
            H += sin((lp.y - 0.45) * 190.0 + a4) * 0.003 * smoothstep(0.07, 0.0, abs(lp.y - 0.45)) * smoothstep(0.15, 1.0, vFold.y) * step(lp.z, 0.01);
            if (tied) H += sin(a4 * 13.0) * 0.004 * smoothstep(0.1, 0.13, lp.y) * smoothstep(0.24, 0.16, lp.y);
            H *= fd;
          }
#endif
          if (tied) c = mix(c, c * 0.55, smoothstep(0.014, 0.006, abs(lp.y - 0.118)));
          // a knee patched on a working man
          if ((role == 1.0 || role == 5.0 || role == 7.0) && fract(vLife.z * 19.3) < 0.5 && lp.z > 0.02 && abs(lp.y - 0.47) < 0.05 && abs(lp.x - sign(lp.x) * 0.09) < 0.045 && (lp.x > 0.0) == (fract(vLife.z * 7.7) < 0.5))
            c *= mix(0.8, 1.25, fract(vLife.z * 31.0));
          lfHt = H;
          c *= 1.0 + lfHt * 30.0;
          lfRough = 0.93; lfSheen = 0.1;
        } else if (part == 0.0 || part == 9.0 || part == 10.0 || part == 12.0) {
          // cloth: blue-and-white print on some, a darker fold now and then, the dye faded on the shoulders
          // 蓝印花布: only on indigo, white four-petalled flowers in staggered rows with small dots between
          bool indigoCloth = part == 12.0 ? (fract(vLife.z * 29.3) < 0.85 && role != 8.0) : (fract(vLife.z * 13.7) < 0.45 && (role == 2.0 || role == 3.0 || role == 6.0));
          if (fract(vLife.z * 3.9) > (part == 12.0 ? 0.35 : 0.72) && indigoCloth && (part == 12.0 || part == 0.0)) {
#ifdef LF_FAR
            c = mix(c, vec3(0.72, 0.74, 0.76), 0.22);
#else
            vec2 q = vec2(atan(lp.z, lp.x) * 0.18, lp.y) * 24.0;
            q.x += step(0.5, fract(floor(q.y) * 0.5)) * 0.5;
            float pfd = 1.0 - smoothstep(0.25, 0.6, length(fwidth(q)));
            if (pfd > 0.0) {
              vec2 g = fract(q) - 0.5;
              float r = length(g), a = atan(g.y, g.x) + lfH(floor(q.x) + floor(q.y) * 7.0) * 3.0;
              float flower = smoothstep(0.3, 0.22, r / (0.62 + 0.38 * abs(cos(a * 2.0)))) * smoothstep(0.035, 0.07, r);
              float dots = smoothstep(0.07, 0.035, length(fract(q + 0.5) - 0.5));
              c = mix(c, vec3(0.72, 0.74, 0.76), max(flower, dots) * pfd);
            }
            c = mix(c, mix(c, vec3(0.72, 0.74, 0.76), 0.22), 1.0 - pfd);
#endif
          }
          bool arm = vFold.x > 0.5;
          float H = 0.0;
#ifdef LF_FAR
          c *= 0.975;
          c = mix(c, c * 1.35 + 0.02, smoothstep(1.2, 1.38, lp.y) * 0.4);
          if (part == 0.0 && !arm) {
            c = mix(c, c * 0.68, smoothstep(0.768, 0.748, lp.y) * step(abs(lp.x), 0.18));
            c *= 1.0 - smoothstep(1.38, 1.39, lp.y) * 0.2;
          }
          if (part == 10.0) c *= mix(1.0, 0.8, smoothstep(0.28, 0.08, lp.y));
#else
          float ang = atan(lp.z, lp.x);
          c *= 0.85 + 0.25 * lrNoise(vec2(ang * 3.0, lp.y * 8.0));
          c = mix(c, c * 1.35 + 0.02, smoothstep(1.2, 1.38, lp.y) * 0.4);
          if (part == 0.0 && lp.z > 0.0 && lp.y > 0.74 && abs(lp.x) < 0.17) {
            // the opening: 对襟 down the middle with cloth knot buttons for the men; 大襟 across to the right for the women
            bool wmn = role == 2.0 || role == 3.0 || role == 6.0;
            float line = wmn ? (lp.y > 1.25 ? abs(lp.x + (1.39 - lp.y) * 1.08) : abs(lp.x + 0.15)) : abs(lp.x);
            c = mix(c, c * 0.42, smoothstep(0.007, 0.002, line));
            if (!wmn && lp.y > 0.95) c = mix(c, c * 0.35 + 0.02, smoothstep(0.011, 0.006, length(vec2(lp.x, (fract(lp.y * 9.0) - 0.5) / 9.0))));
          }
          // the hem turned back
          if (part == 0.0 && !arm) c = mix(c, c * 0.68, smoothstep(0.768, 0.748, lp.y) * step(abs(lp.x), 0.18));
          // folds, in relief and a little darker in their hollows, faded where one falls under a few pixels: soft
          // twisting folds down a sleeve, bunched at the cuff and creased across the inside of a bent elbow; long folds
          // from the chest, gathered under the sash and fanning out below it; long folds down a skirt or gown,
          // deepening to the hem
          float fd = 1.0 - smoothstep(0.006, 0.02, length(fwidth(lp)));
          if (arm) {
            vec2 sc = vec2((lp.x - sign(lp.x) * 0.175) * sign(lp.x), lp.z - 0.005);
            float inner = smoothstep(-0.3, 0.6, sc.y / 0.05);
            float elb = smoothstep(0.075, 0.0, abs(lp.y - 1.06));
            if (fd > 0.0) {
              float a2 = atan(sc.y, sc.x);
              H += sin(lp.y * 38.0 + a2 * 2.0 + vLife.z * 9.0) * 0.007;
              H += sin(lp.y * 140.0 + a2 * 1.5) * 0.0025 * smoothstep(0.93, 0.85, lp.y);
              H += sin((lp.y - 1.06) * 230.0 + a2 * 0.8) * 0.005 * elb * smoothstep(0.2, 1.2, vFold.x - 1.0) * inner;
            }
            // worn pale at the point of the elbow
            c = mix(c, c * 1.3 + 0.015, elb * (1.0 - inner) * 0.35);
          } else if (part == 0.0) {
            if (fd > 0.0) {
              H += sin(ang * 5.0 + lp.y * 6.0 + vLife.z * 20.0) * 0.007 * smoothstep(1.3, 1.1, lp.y);
              H += sin(ang * 16.0 + lrNoise(vec2(ang * 3.0, lp.y * 4.0)) * 3.0) * 0.007 * smoothstep(0.92, 0.84, lp.y);
              H += sin(lp.y * 160.0 + ang * 2.0) * 0.002 * smoothstep(0.05, 0.0, abs(lp.y - 0.985));
            }
            // the collar band
            c *= 1.0 - smoothstep(1.38, 1.39, lp.y) * 0.2 - smoothstep(0.004, 0.0, abs(lp.y - 1.384)) * 0.3;
            // a patch on the back of a working jacket, its stitching a darker line round it
            if ((role == 1.0 || role == 5.0 || role == 8.0 || (role == 0.0 && fract(vLife.z * 19.3) > 0.6)) && lp.z < -0.03) {
              vec2 d = abs(vec2(lp.x - (fract(vLife.z * 29.3) - 0.5) * 0.12, lp.y - 1.1 - fract(vLife.z * 3.17) * 0.12)) / vec2(0.055, 0.045);
              float m = step(max(d.x, d.y), 1.0);
              c = mix(c, c * mix(0.8, 1.22, fract(vLife.z * 23.0)), m);
              c *= 1.0 - smoothstep(0.85, 0.97, max(d.x, d.y)) * m * 0.18;
            }
          } else if (part == 9.0 || part == 10.0) {
            if (fd > 0.0) H += (sin(ang * 11.0 + lrNoise(vec2(ang * 2.0, lp.y * 2.0)) * 4.0 + vLife.z * 7.0) * 0.007 + sin(ang * 23.0 + lp.y * 3.0) * 0.002) * smoothstep(0.95, 0.3, lp.y);
            // dust along the hem
            c *= mix(1.0, 0.8, smoothstep(0.28, 0.08, lp.y) * (part == 10.0 ? 1.0 : 0.0));
          }
          H *= fd;
#endif
          lfHt = H;
          c *= 1.0 + lfHt * 28.0;
          // the better-off old men's gowns are silk: glossier, the sheen in the cloth's own colour; cotton has a
          // pale nap at grazing angles
          bool silk = part == 10.0 && fract(vLife.z * 13.7) < 0.4;
          lfRough = silk ? 0.45 : 0.92;
          lfSheen = silk ? 0.4 : 0.1;
          lfSilk = silk ? 1.0 : 0.0;
        } else if (part == 26.0) {
          // leaves: veined, lighter at the hearts
          c *= 0.7 + 0.55 * lrNoise(lp.xz * 28.0 + lp.y * 19.0);
          lfRough = 0.7;
        } else if (part == 27.0 && lp.y > 0.737) {
          c *= 0.92 + 0.12 * step(0.06, abs(fract(lp.x * 9.0) - 0.5)) * step(0.06, abs(fract(lp.z * 9.0) - 0.5));
          lfRough = 0.6;
        }
#elif LF_KIND == 2
${BOAT_MAP}
#elif LF_KIND == 3
        if (part == 80.0 || part == 82.0 || part == 83.0) {
          // soft down, darker underneath; on the wings the feathers' edges: round ones over the shoulder, long quills behind
          c *= 0.9 + 0.16 * lrNoise(lp.xz * 34.0 + lp.y * 26.0);
          c *= mix(vec3(0.72, 0.74, 0.8), vec3(1.0), smoothstep(0.4, 0.56, lp.y));
          if (part > 81.0) {
            bool open = part > 82.5;
            vec2 q = open ? vec2(abs(lp.x), 0.14 - lp.z) : vec2(lp.y - 0.553 - (lp.z + 0.115) * 0.22, 0.13 - lp.z);
            float quill = smoothstep(open ? 0.07 : 0.12, open ? 0.1 : 0.19, q.y);
            float lq = q.x * (open ? 27.0 : 62.0) + 0.25 * sin(q.y * 9.0), wq = fwidth(lq);
            float line = smoothstep(0.42 - wq, 0.5, abs(fract(lq) - 0.5)) * (1.0 - smoothstep(0.25, 0.6, wq));
            vec2 sq = vec2(q.x * (open ? 30.0 : 48.0), q.y * (open ? 34.0 : 30.0));
            sq.x += floor(sq.y) * 0.5;
            float ws = max(fwidth(sq.x), fwidth(sq.y)), tip = length(vec2((fract(sq.x) - 0.5) * 1.5, fract(sq.y)));
            float scal = smoothstep(0.78, 0.97, tip) * (1.0 - smoothstep(0.2, 0.5, ws));
            c *= 1.0 - mix(0.13, 0.2, quill) * mix(scal, line, quill);
          }
          lfRough = 0.78;
        } else if (part == 84.0) {
          lfRough = 0.15;
        } else if (part == 81.0) {
          lfRough = 0.5;
        } else if (part >= 89.5 && part <= 94.5) {
          // plumage. Feathers lie in overlapping rows from breast to tail, each rounded tip over the next one's base;
          // drawn as relief and a dark line at each tip, faded out where a row falls under a few pixels
          bool goose = role > 0.5, drake = !goose && fract(vLife.z * 13.7) < 0.5;
          float rows = part == 93.0 ? 38.0 : 30.0;
          vec2 fq = vec2(-lp.z * rows, atan(lp.y - 0.04, lp.x) * (part == 93.0 ? 9.0 : 5.5));
          fq.y += floor(fq.x) * 0.5 + lrNoise(fq * 0.7) * 0.6;
          vec2 cf = fract(fq);
          float tip = length(vec2(cf.x, (cf.y - 0.5) * 1.6));
          float fFade = 1.0 - smoothstep(0.25, 0.6, length(fwidth(fq)));
          float fn = lrNoise(lp.xz * 70.0 + lp.y * 40.0);
          float edge = smoothstep(0.78, 0.98, tip) * fFade;
          if (goose) {
            // white farm geese: matte, the wings a shade greyer at the feather edges
            c = vec3(0.74, 0.73, 0.69) * (part == 93.0 ? 0.93 : 1.0);
            if (part == 92.0) c = vec3(0.8, 0.4, 0.07);
          } else if (part == 92.0) {
            // the drake's yellow bill with its dark nail; the duck's orange one with a dark saddle
            c = drake ? vec3(0.66, 0.6, 0.12) : vec3(0.58, 0.36, 0.12);
            if (!drake) c = mix(c, vec3(0.14, 0.09, 0.05), smoothstep(0.006, 0.002, abs(lp.x)) * step(lp.y, 0.193) * smoothstep(0.24, 0.255, lp.z) * 0.8);
            c = mix(c, vec3(0.06, 0.05, 0.04), smoothstep(0.274, 0.282, lp.z));
          } else if (drake) {
            if (part == 91.0) {
              // bottle-green head and neck, a white collar, chestnut below it
              c = mix(vec3(0.012, 0.075, 0.03), vec3(0.02, 0.05, 0.07), smoothstep(0.2, 0.225, lp.y));
              c = mix(c, vec3(0.82, 0.81, 0.77), smoothstep(0.006, 0.003, abs(lp.y - 0.1)));
              c = mix(c, vec3(0.27, 0.11, 0.05), smoothstep(0.096, 0.092, lp.y));
            } else if (part == 94.0) c = vec3(0.02);
            else if (part == 93.0) c = vec3(0.33, 0.3, 0.26);
            else {
              // pale grey flanks finely pencilled, a chestnut breast, the back grey-brown, black at the rump with
              // white outer tail feathers
              c = vec3(0.56, 0.56, 0.53) * (0.93 + 0.07 * sin(lp.y * 700.0 + sin(lp.z * 260.0) * 2.0) * fFade);
              c = mix(c, vec3(0.3, 0.27, 0.22), smoothstep(0.07, 0.085, lp.y));
              c = mix(c, vec3(0.27, 0.11, 0.05), smoothstep(0.09, 0.14, lp.z) * step(-0.01, lp.y));
              c = mix(c, vec3(0.025, 0.025, 0.028), smoothstep(-0.17, -0.2, lp.z) * step(0.045, lp.y));
              c = mix(c, vec3(0.8, 0.79, 0.75), smoothstep(-0.25, -0.27, lp.z));
            }
          } else {
            // the duck: brown, every feather dark at the centre with a buff edge; a dark crown and eye-stripe
            vec3 buff = vec3(0.47, 0.36, 0.23), dark = vec3(0.16, 0.1, 0.055);
            c = mix(dark, buff, mix(0.55, smoothstep(0.3, 0.8, tip), fFade * 0.75) * (0.75 + 0.5 * fn));
            if (part == 91.0) {
              c = mix(buff * 0.95, dark, step(0.5, fract(lp.y * 160.0 + fn)) * 0.35 * fFade);
              c = mix(c, dark, smoothstep(0.214, 0.222, lp.y) * step(0.15, lp.z) + smoothstep(0.005, 0.002, abs(lp.y - 0.201 + (lp.z - 0.2) * 0.25)) * step(0.17, lp.z) * 0.8);
            }
            if (part == 93.0) c *= 0.8;
          }
          // the speculum: a band of blue across the folded wing, white-edged, showing below the flank feathers
          if (part == 93.0 && !goose) {
            float spz = smoothstep(-0.14, -0.13, lp.z) * smoothstep(-0.06, -0.07, lp.z) * step(lp.y, 0.088);
            float spw = (smoothstep(-0.145, -0.14, lp.z) * smoothstep(-0.13, -0.135, lp.z) + smoothstep(-0.07, -0.065, lp.z) * smoothstep(-0.055, -0.06, lp.z)) * step(lp.y, 0.088);
            c = mix(c, vec3(0.07, 0.13, 0.5), spz);
            c = mix(c, vec3(0.8, 0.8, 0.77), spw);
            c = mix(c, c * 0.45, smoothstep(-0.17, -0.2, lp.z));
          }
          // the eye
          if (part == 91.0 && vLife.y < 1.5) c = mix(c, vec3(0.015), smoothstep(0.0055, 0.0035, length(vec3(abs(lp.x) - 0.024, lp.y - 0.202, lp.z - 0.217))));
          if (part != 92.0) {
            c *= (1.0 - edge * (drake && part == 90.0 || goose ? 0.05 : 0.12)) * (0.92 + 0.16 * fn);
            lfHt = smoothstep(0.0, 1.0, 1.0 - cf.x) * 0.0006 * fFade;
          }
          // moonlit white reads blue and bright as plastic: night takes the plumage greyer and darker
          c *= mix(vec3(1.0), vec3(0.72, 0.69, 0.6), uNight * (goose ? 1.0 : 0.5));
          lfRough = part == 91.0 && drake ? 0.5 : (part == 92.0 ? 0.6 : 0.95);
          lfSheen = goose ? 0.12 : 0.0;
        }
#else
        if (part == 95.0) {
          // fur: tabby bars across the back and rings on the tail; white chest and paws on the black ones
          float h = fract(vLife.z * 13.7);
          if (h < 0.65) c *= 0.7 + 0.4 * smoothstep(-0.3, 0.6, sin(lp.z * 70.0 + lrNoise(lp.xy * 30.0) * 2.5 + abs(lp.x) * 20.0));
          else if (h < 0.85 && (lp.y < 0.08 || (lp.z > 0.17 && lp.y < 0.25))) c = vec3(0.82, 0.8, 0.75);
          c *= 0.85 + 0.25 * lrNoise(lp.xz * 60.0 + lp.y * 40.0);
          lfRough = 0.95;
        }
#endif
        diffuseColor.rgb = c;
      }`,
      light: /* glsl */ `
      {
        // cloth and hair: a sheen at grazing angles, pale off cotton's nap, in its own colour off silk and hair
#if LF_KIND == 1 || LF_KIND == 3
        if (lfSheen > 0.0) {
          float nv = saturate(dot(normal, geometryViewDir));
          reflectedLight.indirectSpecular += lfSheen * pow(1.0 - nv, 3.0) * mix(vec3(0.5), diffuseColor.rgb * 3.0, lfSilk) * (uAmbUp + uSunCol * 0.2 * lrShadow);
        }
#endif
#if LF_KIND == 1 || LF_KIND == 2
        // a lantern's paper, lit from within at dusk: hottest at its waist, red at the caps, flickering a little
        if (vPart == 34.0 || (vPart == 73.0 && vLife.w == 3.0)) {
          float core = 1.0 - vCore, hoop = 1.0, lit = 1.0;
          if (vPart == 34.0) {
            // a hand lantern: hottest about the candle, below the middle; each hoop a dark line across the light
            float v = (vLocal.y - 0.59) / 0.118, q = abs(fract((v + 1.0) * 5.0 + 0.5) - 0.5), w = fwidth(v) * 5.0;
            float nv = saturate(dot(normal, geometryViewDir)); core = (1.0 - smoothstep(0.0, 1.2, abs(v + 0.2))) * mix(0.2, 1.0, nv * nv); lit = 1.35 + 2.0 * core * core; hoop = mix(1.0 - 0.72 * smoothstep(0.13 + w, 0.05, q), 0.86, smoothstep(0.25, 0.7, w)) * mix(1.0, 0.25, smoothstep(0.88, 0.94, abs(v)));
          }
          bool white = vPart == 34.0 && fract(vLife.z * 23.1) >= 0.55;
          vec3 cA = white ? vec3(1.0, 0.42, 0.14) : vec3(1.0, 0.13, 0.04), cB = white ? vec3(1.0, 0.72, 0.42) : vec3(1.0, 0.45, 0.16);
          float fl = 0.88 + 0.12 * sin(uTime * 6.3 + vLife.z * 40.0) * sin(uTime * 2.9 + vLife.z * 17.0);
          reflectedLight.indirectDiffuse += mix(cA, cB, core * core) * uLampOn * (0.8 + 1.6 * core) * fl * hoop * lit;
        }
#endif
#if LF_KIND == 2
        ${BOAT_LIGHT}
        // the stove's mouth: the fire in it, day or night
        if (vPart == 55.0) reflectedLight.indirectDiffuse += vec3(1.0, 0.42, 0.1) * (1.6 + 0.5 * sin(uTime * 7.0 + vLocal.x * 30.0) * sin(uTime * 3.1));
#endif
#if LF_KIND == 1
        if (vPart == 1.0) {
          // skin: light carried on round the terminator and reddened there, as through the flesh of a cheek or an ear
          float ndl = dot(lrNW, uSunDir);
          float wx = max((ndl + 0.55) / 1.55, 0.0) - max(ndl, 0.0);
          reflectedLight.directDiffuse += BRDF_Lambert(diffuseColor.rgb) * uSunCol * wx * lrShadow * vec3(0.9, 0.48, 0.36);
          reflectedLight.indirectDiffuse *= vec3(1.06, 0.98, 0.94);
        }
#endif
      }`,
      normal: /* glsl */ `
      roughnessFactor = lfRough;
${BOAT_NORMAL}
#if (LF_KIND == 1 && !defined(LF_FAR)) || LF_KIND == 2 || LF_KIND == 3
      {
        vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
        vec2 dh = vec2(dFdx(lfHt), dFdy(lfHt));
        vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
        float det = dot(dpx, r1);
        if (abs(det) > 1e-12) normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2));
      }
#endif`,
      // (a body in a doorway is drawn before the leaves it walks through)
      vertexPost: kind === 1 ? 'if (aKit.z > 0.0) { vec4 lfC = projectionMatrix * vec4(mvPosition.xyz * (1.0 - aKit.z / length(mvPosition.xyz)), 1.0); gl_Position.z = lfC.z / lfC.w * gl_Position.w; }' : '',
    },
  });
  const compile = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => { compile(sh, r); sh.uniforms.uLifeRun = LIFE_RUN; };
  return mat;
}
// the shadow of a posed body is posed too
export function lifeDepth(kind) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uTime;\n#define LF_KIND ${kind}\n${LIFE_HEAD}`)
      .replace('#include <begin_vertex>', 'vec3 lfN = vec3(0.0, 1.0, 0.0); vec3 transformed = position; lfPose(transformed, lfN);');
  };
  m.customProgramCacheKey = () => 'life-depth3-' + kind;
  return m;
}

// ------------------------------------------------------------------ the life of the town
export const LIFE_RUN = { value: new THREE.Vector4() };
