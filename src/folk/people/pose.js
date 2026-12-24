// How a body moves, worked out on the GPU from a phase the CPU advances by the distance walked: gait, reach, trades.


// the working man has his sleeves turned up, trousers rolled, straw sandals; the child is the man's cut on a small frame
export const ARCH = [{ name: 'man', wear: 'man' }, { name: 'worker', wear: 'man' }, { name: 'child', wear: 'man' }, { name: 'woman', wear: 'woman' }];

// ------------------------------------------------------------------ the pose, run inside life.js's lfPose once the joint angles are known
// aWa: how much of the arm's joints a point follows (shoulder, elbow, wrist, which side); aWl: hips left and right, knee,
// ankle; aWb: neck, head, part, occlusion. A joint's angle is shared out along these, so an elbow stays round
export const PEOPLE_ATTR = /* glsl */ `
#ifdef LF_SKIN
uniform highp sampler2D uPeH; uniform float uPeN; uniform vec3 uPeLid[8];
attribute vec2 aPuv; attribute vec4 aWa; attribute vec4 aWl; attribute vec4 aWb;
varying vec2 vPU; varying vec4 vPK;
#define aPart 99.0
#define aBone 16.0
#else
attribute float aPart; attribute float aBone;
#endif
`;
// how far a point of the head is above the middle of a headband: over the brow, a little lower behind
export const BROW = 'float peBrow(vec3 p) { return p.y - 1.5895 - 0.11 * (p.z - 0.05); }\n';
const PEOPLE_LEG = BROW + /* glsl */ `
// one leg from where its foot is: z the sole's middle ahead of the hip, a the foot's pitch (heel first < 0 < on the toes),
// low how far the hips are down. Gives hip and knee
void peLeg(float z, float a, float low, float legK, out float hp, out float kn) {
  float L1 = 0.39 * legK, L2 = 0.372 * legK, FK = 0.078 * legK, pz = a < 0.0 ? -0.05 : 0.115;
  vec2 q = vec2(z + pz + FK * sin(a) - pz * cos(a), -0.84 * legK + FK * cos(a) + pz * sin(a) + low);
  float d = min(length(q), (L1 + L2) * 0.9985);
  kn = 3.14159265 - acos(clamp((L1 * L1 + L2 * L2 - d * d) / (2.0 * L1 * L2), -1.0, 1.0));
  hp = atan(q.x, -q.y) + acos(clamp((L1 * L1 + d * d - L2 * L2) / (2.0 * L1 * d), -1.0, 1.0));
}
`;
const PEOPLE_ARM = /* glsl */ `
#ifdef LF_SKIN
// 油纸伞. aKit.y is how far it is up, + in the right hand, - in the left: 0.2 it is shut and hangs from the hand, point down
// and forward; from there it swings up in front and opens over the head. Where the hand is, which way the shaft goes on
// from it, and how far it is open
void peBrolly(float u, float sx, float bd, float stoop, float going, out vec3 G, out vec3 ax, out float op) {
  float k = smoothstep(0.2, 0.62, u), a = mix(-0.95, 1.5708 - 0.05 - 0.07 * going, k); op = smoothstep(0.5, 1.0, u);
  G = mix(vec3(sx * 0.25 * bd, 0.86, 0.15), vec3(sx * 0.165 * bd, 1.13 - 0.05 * stoop, 0.205 + 0.3 * stoop), k) + vec3(sx * 0.05, 0.0, 0.16) * sin(3.14159 * k);
  ax = normalize(vec3(-sx * 0.1 * k, sin(a), cos(a)));
}
// where the middle of a closed hand comes to, by the same turns the arm's points go through below
vec3 peHand(float sx, float bd, float sh, float el, float tw, float yw, float pr, float wv) {
  float hx = sx * 0.196 * mix(1.0, bd, 0.8); vec3 k = vec3(hx - sx * 0.036, 0.77, 0.004), m = vec3(0.0);
  if (wv != 0.0) lfRotX(k, m, 0.838, -0.014, wv);
  lfRotY(k, m, vec3(hx, 0.0, -0.012), -sx * pr); lfRotX(k, m, 1.06, 0.0, -el); lfRotY(k, m, vec3(sx * 0.176 * bd, 0.0, 0.0), -sx * tw);
  lfRotX(k, m, 1.33, 0.0, -sh); lfRotY(k, m, vec3(sx * 0.16 * bd, 1.33, 0.0), yw); return k;
}
// the arm that puts the hand at t (in the chest's own space): tw how far the elbow stands off, pr the forearm rolled
// over, wv the wrist bent to thumb or little finger. The shoulder lifts and then swings about the upright, which stays
// steady through the level, where sideways does not
void peArm(vec3 t, float sx, float bd, float tw, float pr, float wv, out float sh, out float el, out float yw) {
  const float L1 = 0.27, L2 = 0.292; vec3 g = t;
  for (int i = 0; i < 4; i++) {
    vec3 v = g - vec3(sx * 0.16 * bd, 1.33, 0.0); float d0 = length(v), d = min(d0, 0.556); v *= d / d0;
    el = acos(clamp((d * d - L1 * L1 - L2 * L2) / (2.0 * L1 * L2), -1.0, 1.0));
    float h = L2 * sin(el), y = -L1 - L2 * cos(el), z = h * cos(tw), x = -sx * h * sin(tw), R = length(vec2(y, z)), A = acos(clamp(-v.y / R, -1.0, 1.0));
    sh = A - atan(z, -y); yw = atan(v.x, v.z) - atan(x, R * sin(A));
    if (d0 < 0.555) g -= 0.9 * (peHand(sx, bd, sh, el, tw, yw, pr, wv) - t);
  }
}
// an arm by its elbow: w where the wrist goes, S the shoulder, o which way the elbow stands from the line between them. ya
// is the arm put out sideways, before the shoulder lifts it (sh, on past the upright if need be): no jump anywhere a paddler goes
void peReach(vec3 w, vec3 S, vec3 o, float sx, out float sh, out float el, out float tw, out float ya) {
  const float L1 = 0.27, L2 = 0.222; vec3 v = w - S, q = vec3(0.0); float d = length(v); v /= d; d = clamp(d, 0.1, 0.488);
  float a = (d * d + L1 * L1 - L2 * L2) / (2.0 * d); vec3 U = v * a + normalize(o - v * dot(o, v)) * sqrt(max(L1 * L1 - a * a, 0.0)), F = normalize(v * d - U); U /= L1;
  ya = asin(clamp(U.x, -1.0, 1.0)); sh = atan(U.z, -U.y); if (sh < -1.9) sh += 6.2831853;
  lfRotX(q, F, 0.0, 0.0, sh); lfRotZ(q, F, vec3(0.0), -ya); el = acos(clamp(-F.y, -1.0, 1.0)); tw = -sx * atan(F.x, F.z);
}
// how far shut someone's eyes are: down in 0.12 s, up again in 0.2, once in every four seconds of their own clock at a moment
// of its own, so 2 to 6 s apart; one time in six a second follows at once. The old: slower, and never quite all the way open
float peLid = 0.0;
float peBlink(float t, float s, bool old) {
  float c = t * 0.25 + fract(s * 57.31) * 64.0, k = floor(c), x = (c - k) * 4.0 - 1.9 * fract(sin(k * 12.9898 + s * 78.233) * 437.585), o = old ? 0.3 : 0.2;
  float two = step(fract(sin(k * 39.425 + s * 11.71) * 246.346), 0.17), b = smoothstep(0.0, 0.12, x) * (1.0 - smoothstep(0.15, 0.15 + o, x)); x -= 0.16 + o;
  b = max(b, two * smoothstep(0.0, 0.12, x) * (1.0 - smoothstep(0.15, 0.15 + o, x))); return old ? 0.13 + 0.87 * b : b;
}
// the players on the water stage. Where their hands are at a moment t of the play: four set poses each, held and breathed
// in, one drawn into the next round a circle (云手); at a walk (still 0) one sleeve carried before the waist, the other let
// swing. ga: how far each water sleeve is shaken up on to the wrist, so that the hand shows. g: lean, turn, nod, twist
void pePlay(float t, float s, bool dan, float still, float ph, out vec3 hl, out vec3 hr, out vec4 g, out vec2 ga) {
  float c = t / 7.5 + s * 17.0, k = floor(c), u = smoothstep(0.68, 1.0, fract(c)), b = sin(3.14159 * u); vec3 L[2], R[2]; vec4 G[2]; vec2 A[2];
  for (int i = 0; i < 2; i++) {
    int j = int(mod(k + float(i), 4.0));
    if (dan) {
      if (j == 0) { L[i] = vec3(0.13, 1.33, 0.36); R[i] = vec3(0.03, 1.1, 0.29); G[i] = vec4(0.03, 0.3, 0.07, -0.16); A[i] = vec2(1.0, 0.0); }            // telling it: one hand by the shoulder, one laid across
      else if (j == 1) { L[i] = vec3(0.55, 1.2, 0.2); R[i] = vec3(-0.54, 1.31, 0.18); G[i] = vec4(-0.02, -0.25, -0.05, 0.08); A[i] = vec2(0.0); }         // both sleeves let fall wide
      else if (j == 2) { L[i] = vec3(0.4, 1.03, 0.22); R[i] = vec3(-0.21, 1.57, 0.32); G[i] = vec4(-0.03, -0.38, -0.08, -0.22); A[i] = vec2(0.0, 1.0); }  // looking far off under a raised hand
      else { L[i] = vec3(0.08, 1.12, 0.3); R[i] = vec3(0.02, 1.41, 0.36); G[i] = vec4(0.06, 0.32, 0.16, 0.12); A[i] = vec2(0.6, 0.0); }                      // shy behind a sleeve
    } else {
      if (j == 0) { L[i] = vec3(0.07, 1.1, 0.27); R[i] = vec3(-0.34, 1.26, 0.42); G[i] = vec4(0.05, -0.22, 0.02, 0.14); A[i] = vec2(0.0, 1.0); }           // a hand held out to her, or to the boats
      else if (j == 1) { L[i] = vec3(0.045, 1.24, 0.37); R[i] = vec3(-0.045, 1.25, 0.37); G[i] = vec4(0.13, 0.0, 0.16, 0.0); A[i] = vec2(0.0); }           // a bow over joined sleeves
      else if (j == 2) { L[i] = vec3(0.36, 1.46, 0.3); R[i] = vec3(-0.4, 1.04, 0.2); G[i] = vec4(-0.04, 0.35, -0.1, 0.2); A[i] = vec2(1.0, 0.0); }          // pointing out the moon
      else { L[i] = vec3(0.52, 1.13, 0.24); R[i] = vec3(-0.53, 1.18, 0.22); G[i] = vec4(-0.01, 0.2, 0.0, -0.06); A[i] = vec2(0.0); }
    }
  }
  float br = sin(t * 1.35 + s * 9.0), wk = sin(ph);
  hl = mix(L[0], L[1], u) + vec3(0.09, -0.05, 0.05) * b + vec3(0.012 * sin(t * 0.9), 0.012 * br, 0.01 * cos(t * 0.9));
  hr = mix(R[0], R[1], u) + vec3(-0.09, 0.06, 0.05) * b + vec3(0.012 * cos(t * 0.8), 0.012 * sin(t * 1.1 + 2.0), 0.01 * br);
  g = mix(G[0], G[1], u) + vec4(0.008 * br, 0.05 * sin(t * 0.5), 0.02 * sin(t * 0.9 + 1.0), 0.03 * sin(t * 0.45)); ga = mix(A[0], A[1], smoothstep(0.0, 0.7, u));
  hl = mix(vec3(0.1, 1.09, 0.29) + vec3(0.0, 0.01, 0.01) * wk, hl, still); hr = mix(vec3(-0.38, 1.02, 0.14 + 0.08 * wk), hr, still); g = mix(vec4(0.03, 0.0, 0.0, 0.0), g, still); ga *= still;
}
#endif
`;
export const PEOPLE_FUNC = PEOPLE_LEG + PEOPLE_ARM;
// the acts numbered from 26: what the arms and trunk do is set for the old figure too, whose hand carries the things
export const PEOPLE_POSE = /* glsl */ `
    float ftL = 0.0, ftR = 0.0, list = 0.0, hipTurn = 0.0, behind = 0.0;
    if (gait > 25.5 && gait < 26.5) {
      // leaning on the rail to look at the water: forearms on it, the hips back, one foot on its toes behind the other
      float br = sin(T * 1.1 + seed * 20.0);
      surge = -0.17; drop = 0.035; lean = 0.8 + 0.008 * br; nod = -0.42 + 0.05 * sin(T * 0.31 + seed * 9.0); turn = 0.42 * sin(T * 0.17 + seed * 31.0); sway = 0.02;
      ftR = 0.75; peLeg(-0.02, 0.0, drop, legK, hipL, kneeL); peLeg(-0.24, ftR, drop, legK, hipR, kneeR);
      shL = 0.98; elL = 1.42; shR = 1.02; elR = 1.38; twL = 0.55; twR = 0.62; outL = 0.1; outR = 0.1; gripL = gripR = 0.35; list = 0.05;
    } else if (gait > 27.5 && gait < 28.5) {
      // handing the lantern over: the weight gone on to the front foot, the arm out at chest height, the other hand
      // holding back the sleeve, the head a little bowed
      float br = sin(T * 1.3 + seed * 20.0);
      surge = 0.07; drop = 0.045; lean = 0.2 + 0.006 * br; nod = 0.12; turn = 0.0; sway = -0.02;
      ftL = 0.5; peLeg(0.16, 0.0, drop, legK, hipR, kneeR); peLeg(-0.36, ftL, drop, legK, hipL, kneeL);
      shR = 1.18 + 0.02 * br; elR = 0.42; outR = 0.0; twR = 0.12; gripR = 1.0;
      shL = 0.72; elL = 1.45; outL = 0.02; twL = 0.95; gripL = 0.4; twist = 0.16;
    }
#ifdef LF_SKIN
    {
      vec3 P0 = position;
      // who this is (aKit.w, packed by put): which face, what is on the head
      float lk = aKit.w, hat = mod(floor(lk / 256.0), 4.0), face = mod(lk, 8.0), pt = 100.0 + floor(aWb.z * 255.0 + 0.5);
      if ((pt == 111.0 && hat != 1.0) || (pt == 112.0 && hat != 2.0) || (pt == 113.0 && hat != 3.0) || (hat == 1.0 && (pt == 102.0 || pt == 108.0))) { p = vec3(0.0, 1.5, 0.0); return; }
      if (pt == 112.0) p.y += 0.011;      // clear of the hair
      bool hb = aWb.x > 0.003 && (pt < 102.5 || pt == 108.0 || (pt > 110.5 && pt < 118.5));      // a point of the head: its arm weights say which
      if (hb && face > 0.5) {
        int i = int(aWa.x * 255.0 + 0.5) * 256 + int(aWa.y * 255.0 + 0.5) + int(face - 0.5) * int(uPeN);
        vec4 q = texelFetch(uPeH, ivec2(i % 1024, i / 1024), 0); P0 = p = q.xyz;
        n = normalize(vec3(floor(q.w / 65536.0), floor(mod(q.w, 65536.0) / 256.0), mod(q.w, 256.0)) - 127.0);
      }
      if (hb && pt < 101.5) {
        // a blink: the upper lid turned down about the eye and up again. aWa.z: how much of it a point goes (tools/people/
        // lids.py); uPeLid: the eye's middle and how far, for each face
        peLid = peBlink(T, seed, elder || role == 4.0 || role == 15.0); if (role > 18.5 && role < 20.5) peLid *= 1.0 - smoothstep(0.0, 0.3, aPose.z);
        if (peLid > 0.0 && aWa.z > 0.0 && pt < 100.5) { vec3 L = uPeLid[int(face + 0.5)]; float w = peLid * aWa.z; lfRotX(p, n, L.x, L.y, w * L.z); p.yz += normalize(p.yz - L.xy) * 0.0008 * w; }
        if (pt > 100.5 && aWa.z > 0.5) peLid += 2.0;      // too coarse for that: painted on the ball (MAP)
      }
      // no two the same length or breadth of face
      if (!child && role < 18.5) { vec3 c = vec3(0.0, 1.42, 0.0); p = c + (p - c) * mix(vec3(1.0), vec3(0.965 + 0.07 * fract(seed * 23.7), 0.97 + 0.06 * fract(seed * 61.3), 1.0), hb ? aWb.x : 0.0); }
      if (child) {
        // a head nearly grown on a body that is not: a fifth of the height, short in the leg and narrow in the shoulder
        vec3 c = vec3(0.0, 1.405, 0.0); float w = aWb.x * 0.4 + aWb.y * 0.6;
        p = c + (p - c) * mix(1.0, 1.27, w); p.y -= 0.022 * w;
      }
      float wL = aWl.x, wR = aWl.y, wLeg = clamp(wL + wR, 0.0, 1.0), wS = hb ? 0.0 : aWa.x, wE = hb ? 0.0 : aWa.y, wH = hb ? 0.0 : aWa.z, sx = aWa.w * 2.0 - 1.0;
      if (pt == 105.0) wLeg = 0.0;
      float HG = 0.84 * legK, L1 = 0.39 * legK, L2 = 0.372 * legK, FK = 0.078 * legK;
      if (walk && !run) {
        // The feet are put down and stay: heel first, then flat, then rolling off the ball; the hips ride over them, low
        // when both feet are down. Hip and knee are whatever that asks of them
        float BETA = 0.61, range = stride * 2.0 * BETA, cyc = ph / 6.2831853, D1 = 0.045 * stride * stride + 0.004;
        drop = 0.012 + D1 * (1.0 + cos(12.5663706 * (cyc - 0.055)));
        for (int i = 0; i < 2; i++) {
          float u = fract(cyc + float(i) * 0.5), a, z, y;
          const float HS = -0.3, TO = 0.82;
          vec2 s0 = vec2(range * 0.5 - 0.05 + FK * sin(HS) + 0.05 * cos(HS), -HG + FK * cos(HS) - 0.05 * sin(HS)); // at the strike (z, y)
          vec2 s1 = vec2(-range * 0.5 + 0.115 + FK * sin(TO) - 0.115 * cos(TO), -HG + FK * cos(TO) + 0.115 * sin(TO)); // and leaving
          if (u < BETA) {
            float w = u / BETA, c = range * (0.5 - w), up = smoothstep(0.52, 1.0, w);
            a = HS * (1.0 - smoothstep(0.0, 0.17, w)) + TO * up * up * (1.6 - 0.6 * up);
            float pz = a < 0.0 ? -0.05 : 0.115;
            z = c + pz + FK * sin(a) - pz * cos(a); y = -HG + FK * cos(a) + pz * sin(a);
          } else {
            float w = (u - BETA) / (1.0 - BETA), m = -range / BETA * (1.0 - BETA), w2 = w * w, w3 = w2 * w;
            a = mix(TO, HS, smoothstep(0.0, 0.85, w));
            z = s1.x * (2.0 * w3 - 3.0 * w2 + 1.0) + m * (w3 - 2.0 * w2 + w) + s0.x * (3.0 * w2 - 2.0 * w3) + m * (w3 - w2);
            y = mix(s1.y, s0.y, smoothstep(0.0, 1.0, w)) + (0.02 + 0.05 * stride) * sin(3.14159 * w) * (1.0 - 0.35 * w);
          }
          y += drop;
          float d = min(length(vec2(z, y)), (L1 + L2) * 0.9985);
          float kn = 3.14159265 - acos(clamp((L1 * L1 + L2 * L2 - d * d) / (2.0 * L1 * L2), -1.0, 1.0));
          float hp = atan(z, -y) + acos(clamp((L1 * L1 + d * d - L2 * L2) / (2.0 * L1 * d), -1.0, 1.0));
          if (i == 0) { hipL = hp; kneeL = kn; ftL = a; } else { hipR = hp; kneeR = kn; ftR = a; }
        }
        // over the standing foot, the free hip hanging a little; the pelvis goes round with the leg, the chest against it
        float s = sin(ph - 0.35);
        sway = s * (woman ? 0.02 : 0.017); list = s * (woman ? 0.065 : 0.045) * smoothstep(0.2, 0.6, stride);
        hipTurn = -cos(ph - 0.35) * (woman ? 0.1 : 0.075) * stride * 1.6;
        float sg = child ? 1.0 : (elder || gown ? 0.45 : (woman ? 0.72 : 0.9)), fw = cos(ph - 0.5) * stride * 0.72 * sg, bw = -fw;
        if (abs(gripR) < 0.5) { shR = fw + 0.05; elR = 0.24 + max(shR, 0.0) * 0.95; }
        if (abs(gripL) < 0.5 && role != 3.0) { shL = bw + 0.05; elL = 0.24 + max(shL, 0.0) * 0.95; }
        lean = 0.035 + stride * 0.05; nod = -lean * 0.7 + 0.03; turn = 0.0;
      } else if (gait < 0.5 || (gait > 3.5 && gait < 4.5)) {
        // standing: the weight on one leg, that hip out and up, the other knee loose; every so often it changes over.
        // Each has their own way of holding the arms
        float k = smoothstep(-0.18, 0.18, sin(T * 0.13 + seed * 41.0)) * 2.0 - 1.0, br = sin(T * 1.5 + seed * 20.0);
        if (cane) { k *= 0.25; }      // three legs to stand on: hardly any shifting over
        else sway = 0.034 * k;
        list = 0.075 * k;
        float fR = max(k, 0.0), fL = max(-k, 0.0);
        hipL = 0.012 + 0.2 * fL; kneeL = 0.03 + 0.34 * fL; hipR = 0.012 + 0.2 * fR; kneeR = 0.03 + 0.34 * fR; ftL = 0.1 * fL; ftR = 0.1 * fR;
        drop = 0.004; lean = 0.02 + 0.006 * br; hipTurn = 0.09 * k;
        // the brow wiped with the back of the wrist
        if (child && !lamp) { shR = min(shR, 0.5); elR = min(elR, 1.3); }      // (his head is where the arm would go)
        if (!lamp && shR > 0.5) { float w = smoothstep(0.5, 1.4, shR); shR = mix(shR, 1.5, w); elR = mix(elR, 2.15, w); twR = mix(twR, 0.5, w); outR = mix(outR, 0.12, w); }
        shL += 0.02 * br; shR += 0.02 * br; elL = max(elL, 0.2 + 0.1 * h1); elR = max(elR, 0.2 + 0.1 * h2);
        // hands behind the back: one lying in the other in the small of it. They go back and wide of the hips first and
        // fold in after, and come out the same way, or the forearms would pass through the jacket
        if (shL < -0.03 && shR < -0.03) {
          float w = smoothstep(-0.03, -0.46, shL), in0 = smoothstep(0.0, 0.12, w), back = smoothstep(0.0, 0.5, w), fold = smoothstep(0.38, 1.0, w), wide = sin(3.14159 * smoothstep(0.0, 1.0, w));
          behind = fold; float near = 1.35 * (build - 1.0);      // (narrow shoulders bring the hands together sooner)
          shL = mix(shL, mix(0.0, -0.5, back) - 0.3 * wide, in0); elL = mix(elL, mix(0.24, 1.02 + near, fold), in0); twL = mix(twL, 1.42 * fold, in0); outL = mix(outL, 0.1 + 0.3 * wide, in0);
          shR = mix(shR, mix(0.0, -0.6, back) - 0.3 * wide, in0); elR = mix(elR, mix(0.24, 1.12 + near, fold), in0); twR = mix(twR, 1.42 * fold, in0); outR = mix(outR, 0.1 + 0.3 * wide, in0);
          gripL = max(gripL, 0.3 * fold); gripR = max(gripR, 0.45 * fold);
        }
      }
      float prL = 1.2 * behind, prR = 1.2 * behind, ywL = 0.0, ywR = 0.0, spine = max(gripL, gripR) > 0.5 ? 0.0 : 0.45;     // with something in the hand the back goes as the old figure's does, which holds it
      vec3 holdL = vec3(0.0), holdR = vec3(0.0); bool held = false; float sip = 0.0;
      float oarE = 0.0, tilt = 0.0, shrug = 0.0;      // a paddler's upper elbow round the line of that arm; his head to one side; that shoulder up
      float stepL = 0.0, stepR = 0.0, knees = 0.0;      // a foot put out to its side; both knees swung to the left
      float bu = abs(aKit.y), bs = aKit.y < 0.0 ? 1.0 : -1.0, wearing = 1.0;
      vec3 bG, bA; float bO = 0.0, bw_ = smoothstep(0.0, 0.2, bu);
      if (pt == 118.0) {
        // 蓑衣: shaken out from the neck down as it is put on
        float k = smoothstep(0.0, 1.0, bu); bu = 0.0; p.y = 1.42 + (p.y - 1.42) * mix(0.12, 1.0, k); p.xz *= mix(0.5, 1.0, smoothstep(0.0, 0.5, k));
      }
      if (pt == 112.0 && bu > 0.0) {
        // a hat carried slung on the back, and swung up on to the head
        float k = smoothstep(0.3, 1.0, bu), g = smoothstep(0.0, 0.25, bu); wearing = smoothstep(0.55, 1.0, k); bu = 0.0;
        vec3 q = p - vec3(0.0, 1.6, 0.0), m = n; q *= g * (child ? 1.0 / mix(1.27, 1.0, k) : 1.0);
        lfRotX(q, m, 0.0, 0.0, -1.78 * (1.0 - k)); n = m;
        p = q + vec3(0.0, child ? 0.035 * k : 0.0, 0.0) + mix(vec3(0.0, child ? 1.2 : 1.17, child ? -0.125 : -0.155), vec3(0.0, 1.6, 0.0), k) + vec3(0.0, 0.16, -0.1) * sin(3.14159 * k);
        if (aPuv.x > 8.5) {
          // its cord (geo.py): from the brim behind, up over the shoulders and round the front of the neck
          vec3 K[7] = vec3[7](vec3(0.1, 1.2, -0.17), vec3(0.1, 1.27, -0.135), vec3(0.094, 1.405, -0.082), vec3(0.09, 1.452, 0.01), vec3(0.068, 1.4, 0.084), vec3(0.03, 1.35, 0.106), vec3(-0.03, 1.35, 0.106));
          float t = aPuv.y * 4.999, f = fract(t); int i = int(t); vec3 a = K[i] * (0.5 * (1.0 - f) * (1.0 - f)) + K[i + 1] * (0.5 + f * (1.0 - f)) + K[i + 2] * (0.5 * f * f);
          a *= vec3(sign(P0.x + 1e-5) * mix(1.0, build, 0.8), 1.0, mix(1.0, build, 0.5));
          p = mix(mix(vec3(0.0, 1.2, -0.1), a + normal * 0.0022, g), p, k);
        }
      }
      if (gait > 16.5 && gait < 17.5) {
        // at a table: both hands resting on it, the right one lifted from it to talk with
        float say = smoothstep(0.35, 0.7, sin(T * 0.37 + seed * 40.0)), w = sin(T * 3.1 + seed * 8.0);
        holdL = vec3(0.12, 0.865, 0.4 + 0.03 * seed); holdR = mix(vec3(-0.1, 0.865, 0.42), vec3(-0.2 - 0.03 * w, 1.02 + 0.05 * w, 0.38 + 0.03 * sin(T * 2.3 + seed)), say); held = true;
        gripL = gripR = 0.3; spine = 0.45;
        if (fract(seed * 3.71) < 0.6) {
          // or with a bowl of tea in it (put draws it): turned a little in the fingers, now and then lifted, drunk from and put back
          float c = fract(T * 0.041 + seed * 7.0), up = smoothstep(0.10, 0.2, c) * (1.0 - smoothstep(0.36, 0.48, c)); vec3 M = vec3(-0.012, 1.452, 0.158), m = vec3(0.0);
          sip = smoothstep(0.19, 0.24, c) * (1.0 - smoothstep(0.32, 0.36, c)); nod = mix(nod, -0.1, sip);
          lfRotX(M, m, 1.42, 0.0, -0.1); if (stoop > 0.0) lfRotX(M, m, 1.05, -0.06, stoop); lfRotY(M, m, vec3(0.0), twist); lfRotX(M, m, 1.12, 0.0, lean * 0.45); lfRotX(M, m, 0.84, 0.0, lean * 0.55); M += vec3(sway, lift - drop, surge);
          holdR = mix(vec3(-0.1 + 0.004 * w, 0.866, 0.4), M, up) + vec3(-0.05, 0.0, 0.05) * sin(3.14159 * up); gripR = 0.6;
        }
      }
      if (gait > 13.5 && gait < 14.5) {
        // 摇橹. The feet stay where they are, a pace apart across the stern; the weight falls on to the front one as the
        // handle is pushed away and back on to the other as it is drawn in, hips first, then the back, the arms last. The
        // handle is where the boat puts it (life.js, bone 27), and both hands are on its cross-grip all the way
        float k = 0.5 + 0.5 * sin(ph + 0.28), kb = 0.5 + 0.5 * sin(ph), dp = 0.5 + 0.5 * sin(2.0 * ph + 0.6);
        surge = mix(-0.16, 0.175, k); drop = 0.058 + 0.022 * dp; lean = mix(-0.1, 0.62, kb); sway = 0.02 * sin(ph + 0.6); list = 0.05 * cos(ph); hipTurn = mix(-0.12, 0.1, k);
        ftL = -0.2 * smoothstep(0.35, 0.0, k); ftR = 0.62 * smoothstep(0.35, 1.0, k);
        peLeg(0.17 - surge, ftL, drop, legK, hipL, kneeL); peLeg(-0.23 - surge, ftR, drop, legK, hipR, kneeR);
        twist = mix(0.12, 0.06, kb); nod = mix(0.06, -0.3, kb); turn = 0.3 * sin(T * 0.21 + seed * 9.0) * smoothstep(0.1, 0.7, sin(T * 0.13 + seed * 4.0)) - 0.05; lean += 0.007 * sin(T * 1.4); spine = 0.4;
        vec3 P = vec3(0.25, 0.66, -3.05), m = vec3(0.0); held = true; gripL = gripR = 0.76;     // a thick bar: the fingers do not close on it
        for (int i = 0; i < 2; i++) {
          vec3 g = vec3(0.25, 1.418, i == 0 ? -1.845 : -1.705);
          lfRotX(g, m, P.y, P.z, sin(2.0 * ph) * 0.05); lfRotY(g, m, P, sin(ph) * 0.33); lfRotY(g, m, P + vec3(0.0, 0.0, 0.52), -0.26);
          g = vec3(-(g.z + 1.8), g.y - 0.37, g.x + 0.38) / 0.98; if (i == 0) holdL = g; else holdR = g;
        }
      }
      float swL = 0.42, swR = 0.5, roL = 1.5708 - swL, roR = 1.5708 - swR, hwL = 0.0, hwR = 0.0;      // how far each elbow stands off, each forearm rolled over
      bool slv = pt > 119.5 && pt < 121.5; float slT = 0.0, slU = 0.0, slW = 0.0, slG = 0.0;
      if (role > 18.5 && role < 20.5) {
        // a player. The long white ends of the sleeves are where the arm was a moment ago, the further down the longer ago
        float still = aPose.z, lag = 0.0; vec4 g; vec2 ga;
        if (slv) { slT = P0.x; slU = P0.y; slW = P0.z; lag = max(slT - 0.5, 0.0) * 0.62; }
        pePlay(T - lag, seed, role < 19.5, still, ph - lag * 3.9 * (1.0 - still), holdL, holdR, g, ga); held = true;
        lean = g.x; turn = g.y; nod = g.z; twist = g.w; spine = 0.45; gripL = 0.1 + 0.2 * ga.y; gripR = 0.1 + 0.2 * ga.x; swL = swR = 0.62; roL = 0.35 - 0.3 * ga.x; roR = 0.35 - 0.3 * ga.y; outL = outR = 0.0;
        float b = sin((T - lag) * 0.42 + seed * 11.0) * still; sway = 0.022 * b; list = 0.03 * b; hipTurn = 0.06 * b; drop = 0.012; surge = 0.0; stoop = 0.0; ftL = ftR = 0.0;
        hipL = hipL * (1.0 - still) + 0.03; hipR = hipR * (1.0 - still) + 0.03; kneeL = kneeL * (1.0 - still) + 0.06; kneeR = kneeR * (1.0 - still) + 0.06;
        if (slv) {
          // a point on the arm's own line; the cloth is hung on it below, when it is known where the arm is
          // (its top is inside the shoulder)
          float a = min(slT, 0.5); p = P0 = vec3(sx * (a < 0.0 ? 0.165 + a * 0.9 : mix(0.165, 0.196, a * 2.0)), 1.33 - max(a, 0.0), -0.004 + min(a, 0.0) * -0.2); n = vec3(0.0, -1.0, 0.0);
          wS = smoothstep(-0.08, 0.02, a); wE = smoothstep(0.215, 0.325, a); wH = 0.0; slG = sx > 0.0 ? ga.x : ga.y;
        }
      }
      if (gait > 17.5 && gait < 19.5) {
        // 撒网. The net hangs where play/net.js hangs it, at N: the hands go to it, not it to them
        vec3 N = vec3(0.0, 1.204, aPose.z < -0.5 ? 0.38 : 0.54); held = true; spine = 0.45; roL = roR = 0.75; swL = swR = 0.55; float zf = 0.21, zb = -0.27;
        if (gait < 18.5) {
          // wound up: the weight sat back on the rear leg, the chest turned away over it, the bundle in both hands; then
          // the hips go first, the chest whips round after them and the arms fly up and out, open, off the front foot; the
          // rear heel comes up, and he settles with the line running through the one hand and its coil in the other
          float u = clamp(ph, 0.0, 1.0), g = smoothstep(0.0, 0.35, u), hp = smoothstep(0.33, 0.46, u), f = smoothstep(0.36, 0.49, u), o = smoothstep(0.47, 0.66, u), st = smoothstep(0.66, 1.0, u);
          float wind = g * (1.0 - hp), out_ = hp * (1.0 - st), br = sin(T * 1.4 + seed * 9.0);
          surge = -0.02 - 0.05 * wind + 0.17 * out_; drop = 0.05 + 0.09 * wind + 0.02 * out_ * o; sway = -0.03 * wind + 0.02 * out_; list = -0.05 * wind + 0.06 * out_;
          hipTurn = -0.28 * wind + 0.2 * out_; twist = -0.42 * g * (1.0 - f) + 0.42 * f * (1.0 - st); lean = 0.16 + 0.2 * wind - 0.2 * f * (1.0 - o) + 0.26 * o * (1.0 - st) + 0.006 * br;
          nod = 0.02 - 0.1 * out_; turn = 0.5 * wind - 0.2 * out_;
          ftR = 0.75 * out_; ftL = -0.12 * wind;
          vec3 bl = mix(vec3(0.115, 1.075, N.z - 0.02), vec3(0.15, 1.02, N.z - 0.1), g), br0 = N + vec3(-0.035, 0.01, 0.0);
          vec3 fl = mix(vec3(0.50, 1.62, 0.95), vec3(0.62, 1.2, 0.85), o), fr_ = mix(vec3(-0.18, 1.86, 0.95), vec3(-0.36, 1.32, 1.05), o);      // out of reach: the arms go straight toward them
          holdL = mix(mix(bl, fl, f), vec3(0.15, 1.02, 0.34), st); holdR = mix(mix(br0, fr_, f), br0, st);
          roL = roR = mix(0.75, 1.35, f * (1.0 - st)); gripL = gripR = 1.0 - 0.8 * f * (1.0 - st);
        } else {
          // hand over hand: one draws the line in to the hip while the other goes out over it for more, the body sitting
          // back against the wet weight a little with each pull. Standing still (phase 0), the catch held up to be seen
          float go = smoothstep(0.0, 1.2, ph), pl = sin(ph), br = sin(T * 1.4);
          for (int i = 0; i < 2; i++) {
            float c = fract(ph / 6.2831853 + float(i) * 0.5), dr = smoothstep(0.0, 0.58, c), bk = smoothstep(0.58, 1.0, c), sx1 = i == 0 ? 1.0 : -1.0, z = mix(mix(N.z + 0.05, N.z - 0.28, dr), N.z + 0.05, bk), up = sin(3.14159 * bk);
            vec3 q = vec3(sx1 * (0.022 + 0.05 * dr * (1.0 - bk) + 0.09 * up), 1.13 - 0.12 * dr * (1.0 - bk) + 0.07 * up, z), h0 = i == 0 ? vec3(0.05, 1.10, N.z) : N + vec3(-0.02, 0.0, 0.0);
            q = mix(h0, q, go); if (i == 0) { holdL = q; gripL = 1.0 - 0.6 * up * go; } else { holdR = q; gripR = 1.0 - 0.6 * up * go; }
          }
          surge = -0.04 - 0.03 * go * abs(pl); drop = 0.075 + 0.02 * go * abs(pl); lean = 0.18 - 0.13 * go * abs(pl) + 0.006 * br; twist = 0.2 * pl * go; hipTurn = -0.05 * pl * go; list = 0.03 * pl * go; nod = 0.22; turn = -0.08 * pl * go; ftL = -0.08 * go;
        }
        peLeg(zf - surge, ftL, drop, legK, hipL, kneeL); peLeg(zb - surge, ftR, drop, legK, hipR, kneeR); outL = 0.0;
      }
      vec3 axL = vec3(0.0), axR = vec3(0.0); float wvL = 0.0, wvR = 0.0;
      if (crew && rowing) {
        // the dragon boat's crew. What they hold is laid by the old figure's fists (life.js, bones 6, 8 and 17 to 19), so
        // these hands go to where those are, by its own chain, and the stroke is the same; axL, axR: which way it lies
        for (int i = 0; i < 2; i++) {
          float s1 = i == 0 ? 1.0 : -1.0; vec3 h = vec3(s1 * 0.186 * build, 0.78, 0.03), d = vec3(0.0, -0.54, -0.84);
          lfRotX(h, d, 1.06, 0.0, i == 0 ? -elL : -elR); lfRotY(h, d, vec3(s1 * 0.172 * build, 0.0, 0.0), i == 0 ? -twL : twR); lfRotX(h, d, 1.33, 0.0, i == 0 ? -shL : -shR); lfRotZ(h, d, vec3(s1 * 0.165 * build, 1.33, 0.0), i == 0 ? outL : -outR);
          lfRotY(h, d, vec3(0.0), twist); lfRotX(h, d, 0.84, 0.0, lean); h += vec3(sway, lift - drop, surge);
          if (i == 0) { holdL = h; axL = d; } else { holdR = h; axR = d; }
        }
        held = true; spine = 0.35; bool port = aPose.y >= 0.0; float br = sin(T * 1.9 + seed * 20.0);
        if (gait < 20.5) {
          // the upper hand closes on the grip, across the shaft, and the lower one round the shaft, thumb up. One foot
          // braced ahead on the bottom boards, in from the boat's side, the other on its toes under the thwart;
          // the knees turned in, or the shaft would go through the near one
          float sd = port ? 1.0 : -1.0; vec2 w1 = vec2(cos(ph), sin(ph)), w2 = vec2(cos(2.0 * ph), sin(2.0 * ph)); vec3 a = normalize(port ? holdL - holdR : holdR - holdL);
          if (port) { ftR = 0.8; axL = -a; axR = vec3(-a.y, a.x, 0.0); holdR -= a * 0.062; } else { ftL = 0.8; axR = -a; axL = vec3(a.y, -a.x, 0.0); holdL -= a * 0.062; }
          axL = normalize(axL); axR = normalize(axR); knees = -0.3 * sd; spine = 0.15;
          // the trunk swings as the stroke's table has it, and over the paddle besides; the head goes out from under the upper
          // arm. Fitted with that table so that the sleeve clears the head all the way round (first and second harmonics)
          #define STROKE(c, x, y, z, w) ((c) + dot(vec4(w1, w2), vec4(x, y, z, w)))
          oarE = STROKE(0.559, -0.096, 0.875, 0.228, 0.066); twist += sd * STROKE(0.117, -0.074, 0.174, 0.07, 0.08); lean -= STROKE(0.116, -0.03, -0.178, -0.002, -0.004);
          list = sd * STROKE(0.249, 0.062, -0.093, 0.074, 0.084); nod += STROKE(0.075, 0.072, -0.202, -0.202, -0.094); tilt = sd * STROKE(0.155, 0.056, -0.162, 0.133, 0.01); shrug = STROKE(0.011, -0.014, -0.004, 0.017, 0.005);
          peLeg(port ? 0.5 : 0.1, ftL, drop, legK, hipL, kneeL); peLeg(port ? 0.1 : 0.5, ftR, drop, legK, hipR, kneeR);
        } else if (gait < 21.5) { swL = swR = 0.2; roL = roR = 0.3; peLeg(0.36, 0.0, drop, legK, hipL, kneeL); peLeg(0.36, 0.0, drop, legK, hipR, kneeR); }
        else {
          axL = axR = normalize(holdL - holdR); drop = 0.045; lean += 0.008 * br;
          bool fl = gait > 23.5;      // the flag in the bow, where the boat is narrow: feet close together
          if (fl) { swR = 0.3; roR = 0.5; swL = 1.1; roL = 1.2; stepL = -0.04; stepR = 0.04; }
          else if (port) { swR = 1.0; roR = 1.4; swL = -0.1; roL = -0.4; } else { swL = 1.0; roL = 1.4; swR = -0.1; roR = -0.4; }
          ftR = 0.25; peLeg(fl ? 0.05 : 0.17, 0.0, drop, legK, hipL, kneeL); peLeg(fl ? -0.17 : -0.2, ftR, drop, legK, hipR, kneeR);
        }
      }
      if (elder) outL += 0.09;       // clear of the skirt, bowed as she is
      if (cane) outR += 0.052;       // to where the old figure's hand is, which has the stick
      if (held) hwL = hwR = 1.0;
      else if (bu > 0.0) {
        // an umbrella: the hand goes to where it is held, the fist upright; the other arm is let down from whatever it was at
        peBrolly(bu, bs, build, stoop, walk ? stride : 0.0, bG, bA, bO); bG += vec3(sway, lift - drop + (walk ? 0.006 * sin(2.0 * ph) : 0.0), surge);
        float still = walk ? 0.0 : bw_;
        if (bs > 0.0) { holdL = bG; hwL = bw_; gripL = max(gripL, bw_); swL = 0.35; roL = 0.12; if (gripR < 0.5) { shR = mix(shR, 0.05, still); elR = mix(elR, 0.26, still); twR *= 1.0 - still; outR = mix(outR, woman ? 0.14 : 0.06, still); } }
        else { holdR = bG; hwR = bw_; gripR = max(gripR, bw_); swR = 0.35; roR = 0.12; if (gripL < 0.5 && role != 3.0) { shL = mix(shL, 0.05, still); elL = mix(elL, 0.26, still); twL *= 1.0 - still; outL = mix(outL, woman ? 0.14 : 0.06, still); } }
        if (pt > 113.5) {
          // the thing itself. A point: the angle round the shaft, how far out along the rib, and a third that says what of
          float th = position.x, rr = position.y, w = position.z, al = mix(0.045, 1.25, bO), c = cos(th), s = sin(th), y; vec3 q, m;
          const float LR = 0.545, TOP = 0.87;
          if (pt < 115.5) {
            // paper between the ribs: drawn a little hollow when it is stretched, folded in when it is not; the ribs under it
            float rad = sin(al) * LR * rr * (pt < 114.5 ? 1.0 - w * mix(0.6, 0.012, bO) : 1.0) + 0.011 * (1.0 - bO) * smoothstep(0.0, 0.2, rr);
            y = TOP - cos(al) * LR * rr - bO * 0.02 * rr * rr - (pt < 114.5 ? w * 0.004 * bO : 0.005);
            q = vec3(c * rad, y, s * rad); m = normalize(vec3(c * cos(al), sin(al), s * cos(al)));
            if (pt > 114.5) { q += vec3(-s, 0.0, c) * w * 0.0036; m = -m; }
          } else if (pt < 116.5) {
            // the stretchers, from the runner on the shaft out to the middle of each rib
            float ra = sin(al) * LR * 0.47, ya = TOP - cos(al) * LR * 0.47 - 0.01, ru = ya - sqrt(max(0.27 * 0.27 - ra * ra, 0.0));
            if (rr < -0.5) { q = vec3(c * 0.0165, ru + w * 0.02, s * 0.0165); m = vec3(c, 0.0, s); }
            else { q = mix(vec3(c * 0.014, ru + 0.01, s * 0.014), vec3(c * ra, ya, s * ra), rr) + vec3(-s, 0.0, c) * w * 0.003; m = vec3(c * 0.4, -0.9, s * 0.4); }
          } else { q = vec3(c * rr, w, s * rr); m = vec3(c, 0.0, s); }
          vec3 X = normalize(cross(bA, vec3(0.0, 0.3, 1.0))), Z = cross(X, bA); float g = smoothstep(0.02, 0.17, bu);
          p = bG + (X * q.x + bA * q.y + Z * q.z) * g; n = X * m.x + bA * m.y + Z * m.z; vFold = vec3(0.0); return;
        }
      } else if (pt > 113.5 && pt < 117.5) { p = vec3(0.0, 1.0, 0.0); return; }
      if (aPose.w < -0.5) {
        // noticing something (packed by lookW): the head goes to it, and a small bow to the one who has called
        float v = -aPose.w, bw = floor(v / 1000.0); v -= bw * 1000.0;
        float lw = floor(v / 10.0), lk = v - lw * 10.0 - 5.0; lw /= 20.0; bw /= 20.0;
        turn = mix(turn, lk, lw); nod = mix(nod, -0.04, lw * 0.6) + 0.3 * bw; lean += 0.2 * bw;
      }
/*YOKE POSE*/
      if (role == 1.0) {
        // 挑担. The pole lies over the right shoulder and gives at every step, most a moment after the foot comes down, so
        // that the loads ride level while he goes up and down under them; each sways from its end, the hind one a little
        // later than the front. aPose.w (a pedlar's) sets it down: his knees bend till the loads stand, the pole comes off the
        // shoulder and upright beside him, he steps out to his left and straightens
        float w = goods > 0.0 ? clamp(aPose.w, 0.0, 1.0) : 0.0, am = goods > 0.0 ? aPose.z : walk ? 1.0 : 0.0, still = smoothstep(0.26, 0.4, w);
        float sq = smoothstep(0.0, 0.4, w) * (1.0 - smoothstep(0.64, 1.0, w)), off = smoothstep(0.42, 0.78, w), ys = 0.42 * smoothstep(0.5, 0.95, w);
        spine = 0.45;
        if (walk) { drop += 0.014; lean += 0.045; nod -= 0.02; list *= 1.25; turn = 0.05 * sin(T * 0.4 + seed * 9.0); }
        if (w > 0.0) {
          float a = clamp((w - 0.5) / 0.225, 0.0, 1.0), b = clamp((w - 0.725) / 0.225, 0.0, 1.0), k = smoothstep(0.0, 0.12, w) * (1.0 - smoothstep(0.9, 1.0, w)), hl, kl, hr, kr, dr = 0.4 * sq + 0.004;
          stepL = 0.42 * smoothstep(0.0, 1.0, a) - ys; stepR = 0.42 * smoothstep(0.0, 1.0, b) - ys;
          surge = mix(surge, -0.13 * sq, k); lean = mix(lean, 0.05 + 0.4 * sq, k); nod = mix(nod, 0.12 * sq, k);
          peLeg(0.1 - surge, 0.0, dr, legK, hl, kl); peLeg(-0.12 - surge, 0.45 * sq, dr, legK, hr, kr);
          hl += 0.3 * sin(3.14159 * a); kl += 0.6 * sin(3.14159 * a); hr += 0.3 * sin(3.14159 * b); kr += 0.6 * sin(3.14159 * b);
          hipL = mix(hipL, hl, k); kneeL = mix(kneeL, kl, k); hipR = mix(hipR, hr, k); kneeR = mix(kneeR, kr, k); ftL = mix(ftL, 0.0, k); ftR = mix(ftR, 0.45 * sq, k);
          drop = mix(drop, dr, k); sway *= 1.0 - k; list *= 1.0 - k; hipTurn *= 1.0 - k;
          shL = mix(shL, 0.12 + 0.35 * sq, k); elL = mix(elL, 0.3 + 0.3 * sq, k);
        }
        // where that shoulder is, by the trunk's own turns below
        vec3 Y = vec3(-0.128 * mix(1.0, build, 0.8), 1.407, -0.012), m = vec3(0.0);
        if (stoop > 0.0) lfRotX(Y, m, 1.05, -0.06, stoop);
        lfRotY(Y, m, vec3(0.0), twist - hipTurn * 1.9); lfRotZ(Y, m, vec3(0.0, 1.12, 0.0), list * 1.25); lfRotX(Y, m, 1.12, 0.0, lean * spine); lfRotX(Y, m, 0.84, 0.0, lean * (1.0 - spine));
        lfRotZ(Y, m, vec3(0.0, 0.86, 0.0), -list); lfRotY(Y, m, vec3(0.0), hipTurn); Y += vec3(sway, lift - drop, surge);
        float up = off * 1.53, yw = 0.35 * (twist - hipTurn * 0.9) * (1.0 - off), pc = (0.025 + 0.012 * am * sin(ph * 2.0 + 0.6)) * (1.0 - off), bear = 1.0 - smoothstep(0.28, 0.42, w);
        vec3 yD = normalize(vec3(sin(yw), sin(up + pc), cos(up + pc) * cos(yw))), yU = normalize(cross(yD, vec3(1.0, 0.0, 0.0)));
        Y = mix(Y, vec3(-0.35, 0.85, 0.17), off) + vec3(-0.1, 0.0, 0.08) * sin(3.14159 * off);
        // how far each end is bent down, against the lift it has when nothing hangs there
        vec2 fx = mix(vec2(-0.018), vec2(0.052) + 0.03 * am * vec2(cos(2.0 * ph - 1.9), cos(2.0 * ph - 2.6)), bear);
        #define YOKE(z) (Y + yD * (z) - yU * ((z) > 0.0 ? fx.x : fx.y) * pow(abs(z) / 0.78, 1.8))
        holdR = YOKE(mix(0.33, 0.27, off)) + yU * 0.004; hwR = 1.0; gripR = 0.92; swR = mix(0.55, 0.4, off); roR = mix(0.5, 0.12, off);
        if (pt > 127.5) {
          vec3 q = position - vec3(-0.15, 1.4, 0.0), nn = normal;
          if (pt < 128.5) {
            float g = 1.8 * (q.z > 0.0 ? fx.x : fx.y) * sign(q.z) * pow(abs(q.z) / 0.78, 0.8) / 0.78; vec3 X = normalize(cross(yU, yD)), D = normalize(yD - yU * g), U = cross(D, X);
            p = YOKE(q.z) + X * q.x + U * q.y; n = X * nn.x + U * nn.y + D * nn.z;
          } else {
            float e = sign(q.z), l = q.z > 0.0 ? 0.0 : 0.7; vec3 tip = YOKE(e * 0.78), at = tip; q.z -= e * 0.78;
            float a = am * 0.035 * cos(2.0 * ph - 2.4 - l) + 0.012 * sin(T * 1.1 + seed * 9.0 + l), b = am * 0.06 * sin(ph - 1.5 - l) + 0.01 * sin(T * 0.9 + seed * 5.0 + l * 3.0), c = am * 0.07 * sin(ph - 2.2 - l) + 0.05 * sin(T * 0.45 + seed * 31.0 + l * 4.0);
            float t = aWa.x; a *= 1.0 - still; b *= 1.0 - still;
            lfRotY(q, nn, vec3(0.0), c * (1.0 - still)); lfRotX(q, nn, 0.0, 0.0, a); lfRotZ(q, nn, vec3(0.0), b);
            // it goes down as far as the ground and stands there, whatever he does next
            at.y = mix(max(at.y, 1.4 - 0.351), 1.4 - 0.351, still); at.xz = mix(at.xz, vec2(-0.13 - ys, e * 0.78), still);
            vec3 slack = vec3(0.09 * e, -0.80, e * 0.25), out_ = vec3(sign(position.x + 0.15), 0.25, sign(position.z - e * 0.78));
            p = at + q + t * mix(tip - at, slack, smoothstep(0.4, 0.56, w)) + still * (1.0 - t) * t * 0.22 * out_; n = nn;
          }
          vFold = vec3(0.0); return;
        }
      } else if (pt == 136.0) {
        // the tea bowl, where the hand is
        vec3 q = position, nn = normal; lfRotX(q, nn, -0.02, 0.0, -0.85 * sip); p = holdR + q; n = nn; vFold = vec3(0.0); return;
      } else if (pt > 127.5 && role != 3.0 && pt < 136.5) { p = vec3(0.0, 1.0, 0.0); return; }
      // the arm with the basket on it: the elbow stood off her side, the forearm up and across her
      if (role == 3.0) { shL = -0.04 + (walk ? 0.05 * sin(ph - 0.5) : 0.0); elL = 1.68; outL = 0.33; twL = 0.66; gripL = 0.45; }
/*YOKE POSE*/      // slight or stout; the head keeps its size
      if (crew && pt < 107.5) {
        // the jacket drawn in under the sash, and standing out a little below it; the band round the brow stands off the hair
        if (pt > 102.5 && aWa.x < 0.1) { vec2 q = p.xz - vec2(0.0, 0.012), e = q / vec2(0.146, 0.113); float r = length(e); if (r > 1.0) p.xz = vec2(0.0, 0.012) + q * mix(1.0, 1.0 / r, exp(-pow((P0.y - 0.985) / (P0.y > 0.985 ? 0.12 : 0.075), 2.0))); }
        else if (pt < 100.5 && hb) p += n * 0.0022 * smoothstep(0.024, 0.017, abs(peBrow(position)));
      }
      p.x *= mix(mix(1.0, build, 0.8), 1.0, aWb.y); p.z *= mix(mix(1.0, build, 0.5), 1.0, aWb.y);

      vec3 off = vec3(0.0), rise = vec3(0.0);
      if (hwL + hwR > 0.0 && wS > 0.0) {
        // the hands' places taken back through the trunk's turns (below) to where the arms begin; each point asks for its
        // own arm only
        for (int i = 0; i < 2; i++) {
          float w = i == 0 ? hwL : hwR, a, e, t; if (w == 0.0 || (i == 0) != left_arm(sx)) continue;
          vec3 m = i == 0 ? axL : axR;
          vec3 g = (i == 0 ? holdL : holdR) - vec3(sway, lift - drop, surge);
          lfRotY(g, m, vec3(0.0), -hipTurn); lfRotZ(g, m, vec3(0.0, 0.86, 0.0), list); lfRotX(g, m, 0.84, 0.0, -lean * (1.0 - spine)); lfRotX(g, m, 1.12, 0.0, -lean * spine);
          lfRotZ(g, m, vec3(0.0, 1.12, 0.0), -list * 1.25); lfRotY(g, m, vec3(0.0), hipTurn * 1.9 - twist); if (stoop > 0.0) lfRotX(g, m, 1.05, -0.06, -stoop);
          if (crew) {
            // the forearm rolled and the wrist bent until the fist lies along what it holds
            float sx1 = i == 0 ? 1.0 : -1.0, sw = i == 0 ? swL : swR, mid = i == 0 ? roL : roR, r = mid, v = 0.0; vec3 q = vec3(0.0), S = vec3(sx1 * 0.16 * build, 1.33, 0.0);
            if (gait < 20.5) {
              // a paddler: the elbow of the arm on the grip goes round by oarE, 0 straight out and more to the front; the other's
              // stays where the stroke's table has it
              bool tp = (aPose.y >= 0.0) != (i == 0); vec3 o, W, S1 = tp ? S + shrug * vec3(-0.25 * sx1, 1.0, 0.0) : S, u = normalize(g - S1);
              if (tp) { o = normalize(vec3(sx1, 0.0, 0.0) - u * u.x * sx1); o = o * cos(oarE) - sx1 * sin(oarE) * cross(u, o); }
              else { o = vec3(sx1 * 0.176 * build, 1.06, 0.0); lfRotX(o, q, 1.33, 0.0, i == 0 ? -shL : -shR); lfRotZ(o, q, S, sx1 * ((i == 0 ? outL : outR) - 0.035)); o -= S; q = vec3(0.0); }
              u = normalize(g - S1 - 0.1 * o); W = g - 0.068 * normalize(u - m * dot(u, m));
              for (int j = 0; j < 2; j++) {
                vec3 d = m, k; peReach(W, S1, o, sx1, a, e, sw, t);
                lfRotX(q, d, 0.0, 0.0, a); lfRotZ(q, d, vec3(0.0), -t); lfRotY(q, d, vec3(0.0), sx1 * sw); lfRotX(q, d, 0.0, 0.0, e);
                r = clamp(-sx1 * atan(d.x, d.z), -1.2, 2.1); v = clamp(-asin(clamp(d.y, -1.0, 1.0)), -0.62, 0.62);
                k = peHand(sx1, build, a, e, sw, 0.0, r, v); d = vec3(0.0); lfRotX(k, d, 1.33, 0.0, a); lfRotZ(k, d, S, t); lfRotX(k, d, 1.33, 0.0, -a); off = g - k - (S1 - S); W += off;
              }
              rise = S1 - S; w = 2.0;
            } else {
              for (int j = 0; j < 2; j++) {
                vec3 d = m; peArm(g, sx1, build, sw, r, v, a, e, t); lfRotY(q, d, vec3(0.0), -t);
                lfRotX(q, d, 0.0, 0.0, a); lfRotY(q, d, vec3(0.0), sx1 * sw); lfRotX(q, d, 0.0, 0.0, e);
                if (dot(d.xz, vec2(-sx1 * sin(mid), cos(mid))) < 0.0) d = -d;
                r = -sx1 * atan(d.x, d.z); v = clamp(-asin(clamp(d.y, -1.0, 1.0)), -0.62, 0.62);
              }
              peArm(g, sx1, build, sw, r, v, a, e, t); off = g - peHand(sx1, build, a, e, sw, t, r, v);
            }
            if (i == 0) { shL = a; elL = e; twL = sw; prL = r; wvL = v; ywL = t; hwL = w; } else { shR = a; elR = e; twR = sw; prR = r; wvR = v; ywR = t; hwR = w; }
            continue;
          }
          if (i == 0) { peArm(g, 1.0, build, swL, roL, 0.0, a, e, t); shL = mix(shL, a, w); elL = mix(elL, e, w); twL = mix(twL, swL, w); prL = roL * w; ywL = t * w; }
          else { peArm(g, -1.0, build, swR, roR, 0.0, a, e, t); shR = mix(shR, a, w); elR = mix(elR, e, w); twR = mix(twR, swR, w); prR = roR * w; ywR = t * w; }
        }
      }
      if (pt > 127.5 && role == 3.0) {
        // her basket, by its handle over the forearm a hand's breadth from the elbow, hanging plumb whatever the arm does,
        // its side against her hip; it swings a little after each step
        vec3 g = vec3(0.196 * mix(1.0, build, 0.8), 0.985, -0.012), m = vec3(0.0), q = position, nn = normal; float am = walk ? 1.0 : 0.0;
        lfRotX(g, m, 1.06, 0.0, -elL); lfRotY(g, m, vec3(0.176 * build, 0.0, 0.0), -twL); lfRotX(g, m, 1.33, 0.0, -shL); lfRotZ(g, m, vec3(0.16 * build, 1.33, 0.0), outL - 0.035);
        if (stoop > 0.0) lfRotX(g, m, 1.05, -0.06, stoop);
        lfRotY(g, m, vec3(0.0), twist - hipTurn * 1.9); lfRotZ(g, m, vec3(0.0, 1.12, 0.0), list * 1.25); lfRotX(g, m, 1.12, 0.0, lean * spine); lfRotX(g, m, 0.84, 0.0, lean * (1.0 - spine));
        lfRotZ(g, m, vec3(0.0, 0.86, 0.0), -list); lfRotY(g, m, vec3(0.0), hipTurn); g += vec3(sway, lift - drop, surge);
        lfRotY(q, nn, vec3(0.0), -0.3 + am * 0.05 * sin(ph - 2.0)); lfRotX(q, nn, 0.0, 0.0, am * 0.07 * sin(ph - 1.1) + 0.012 * sin(T * 0.9 + seed * 9.0)); lfRotZ(q, nn, vec3(0.0), 0.13 + am * 0.03 * sin(2.0 * ph - 1.0));
        p = g + vec3(0.02, 0.043, 0.0) + q; n = nn; vFold = vec3(0.0); return;
      }
      // a man's trousers go on up under the jacket, with the trunk, or the slits at its sides show straight through him
      if (pt == 104.0 && (!woman || child)) { float up = smoothstep(0.862, 0.884, P0.y); p.y += 0.09 * up; p.xz = mix(p.xz, vec2(0.0, 0.05) + (p.xz - vec2(0.0, 0.02)) * vec2(0.84, 0.45), up); wL *= 1.0 - up; wR *= 1.0 - up; }
      // ---- legs, from the foot up
      bool left = wL >= wR;
      float kn = left ? kneeL : kneeR, hh = left ? hipL : hipR, ft = left ? ftL : ftR;
      if (pt == 119.0 || (pt == 123.0 && P0.y < 1.0)) {
        // the robe to the ground: it goes with the hips and lags below them; the forward knee shows in it and is gone
        float k = smoothstep(1.0, 0.1, P0.y), a = atan(P0.x, P0.z), h = max(mix(hipR, hipL, smoothstep(-0.1, 0.1, P0.x)), 0.0); wL = wR = wLeg = 0.0;
        p.z += smoothstep(-0.05, 0.12, P0.z) * h * 0.3 * k * (1.4 - k); p.y += drop * k; p.x -= sway * k;
        if (walk) p.z -= (0.05 + 0.02 * sin(2.0 * ph)) * k * k;
        p.xz += normalize(P0.xz + 1e-4) * k * k * (0.007 * sin(T * 0.9 + a * 3.0 + seed * 7.0) + 0.01 * sin(ph * (walk ? 1.0 : 0.0) + a * 2.0) * (1.0 - aPose.z)) * aWa.z;
      } else if (pt == 105.0) {
        vec3 n0 = n; float px = p.x, bent = smoothstep(0.6, 1.2, max(hipL, hipR));
        if (sit) {
          // sat on: the back of it goes with the thighs, flat beneath them
          float k = smoothstep(0.96, 0.62, P0.y), h = mix(hipR, hipL, smoothstep(-0.12, 0.12, P0.x));
          p.z = mix(p.z, P0.z * mix(0.52, 0.66, smoothstep(-0.03, 0.05, P0.z)), k); p.x *= mix(1.0, 0.93, k);
          lfRotX(p, n, 0.86, 0.0, -h * smoothstep(0.98, 0.80, P0.y)); p.y -= k * 0.03 * smoothstep(0.12, 0.22, abs(P0.x));
        } else {
        // the leading thigh carries the front of it, the trailing one the back, and it swings on a little after
        float k = clamp((0.95 - P0.y) / 0.5, 0.0, 1.0), sL = smoothstep(-0.11, 0.11, P0.x), h = mix(hipR, hipL, sL), fr = smoothstep(-0.08, 0.1, P0.z);
        float big = smoothstep(0.7, 1.4, max(hipL, hipR));
        h = mix(min(h, mix(h, min(hipL, hipR), 0.7)), max(h, mix(h, max(hipL, hipR), 0.8)), fr);
        p.y = 0.84 + (p.y - 0.84) * mix(1.0, legK, smoothstep(0.95, 0.8, P0.y));
        p += n * (0.03 * fr * k * clamp(h * 2.0, 0.0, 1.0));
        lfRotX(p, n, 0.9, 0.0, -h * k * mix(mix(0.62, 0.84, fr), mix(0.3, 1.0, smoothstep(-0.13, 0.03, P0.z)), big));
        if (big > 0.0) p.y = max(p.y, drop - lift + 0.03 + 0.02 * sin(P0.x * 60.0) * big);
        if (walk) { float kk = k * k; p.x += kk * 0.03 * sin(ph - 1.4); p.z += kk * (0.02 * sin(2.0 * ph - 1.2) - 0.035 * stride); p.x *= 1.0 + kk * 0.05 * abs(sin(ph)); }
        else p.x += k * k * 0.006 * sin(T * 1.1 + seed * 7.0);
        }
        if (bent > 0.0 && P0.y < 0.92) {
          // sitting or crouching, the front of it is laid from the lap to the top of the knee, over it, and hangs from there;
          // down between the legs a little, and lower to the sides. (z, y)
          float sd = smoothstep(-0.1, 0.1, P0.x), h = mix(hipR, hipL, sd), g = h - mix(kneeR, kneeL, sd), s = max(0.92 - P0.y, 0.0); const float r = 0.128;
          vec2 K = vec2(sin(h), -cos(h)) * 0.39 * legK + vec2(0.0, 0.84), n1 = vec2(cos(h), sin(h)), n2 = vec2(cos(g), sin(g)), W = vec2(0.13, 0.92), A = K + (sit ? r : 0.088) * n1, e = A - W, q, m;
          float a = length(e), c = length(n2 - n1) * r * 1.1;
          if (s < a) { q = W + e * s / a; m = mix(vec2(1.0, 0.0), vec2(-e.y, e.x) / a, smoothstep(0.0, 0.06, s)); }
          else if (s < a + c) { m = normalize(mix(n1, n2, (s - a) / c)); q = K + mix(sit ? r : 0.088, r, (s - a) / c) * m; }
          else { m = n2; q = K + r * n2 + vec2(0.25 * sin(g), -1.0) * (s - a - c); }
          q -= m * (0.17 * pow(clamp(0.86 - P0.z / mix(0.125, 0.165, s * 2.2), 0.0, 1.0), 1.5) + 0.04 * exp(-P0.x * P0.x / 0.0016) * smoothstep(0.02, 0.2, s));
          float w = bent * smoothstep(-0.02, 0.06, P0.z) * smoothstep(0.92, 0.88, P0.y), nz = max(n0.z, 0.25);
          p = mix(p, vec3(px * 0.97, q.y, q.x), w); n = normalize(mix(n, vec3(n0.x, m.y * nz, m.x * nz), w));
        }
      } else {
        // her trousers drawn in under the skirt; at the waist towards the middle, for the band is folded over and its normals point anywhere
        if (woman && !child && pt == 104.0) p -= mix(n, vec3(normalize(P0.xz + 1e-4), 0.0).xzy, smoothstep(0.78, 0.86, P0.y)) * (0.02 * smoothstep(0.44, 0.6, P0.y) + 0.03 * smoothstep(0.34, 0.46, P0.y) * smoothstep(0.7, 1.4, max(hipL, hipR)));
        // bent double, the top of them gathers into the lap, where nothing sees it
        if (woman && !child && pt == 104.0) p.xz *= 1.0 - 0.7 * smoothstep(0.66, 0.8, P0.y) * smoothstep(0.7, 1.4, max(hipL, hipR));
        if (aWl.w > 0.0) lfRotX(p, n, 0.078, 0.0, (ft - (kn - hh)) * aWl.w);
        if (aWl.z > 0.0) lfRotX(p, n, 0.45, 0.0, kn * aWl.z);
        p.y = 0.84 + (p.y - 0.84) * mix(1.0, legK, wLeg);
        if (wLeg > 0.0) lfRotX(p, n, 0.84, 0.0, -(hipL * wL + hipR * wR));
      }
      if (knees != 0.0 && wLeg > 0.0) lfRotY(p, n, vec3(sign(P0.x) * 0.088, 0.0, 0.0), knees * wLeg);
      // the feet stay where they stand while the hips go over: the legs take up the difference
      if (wLeg > 0.0) lfRotZ(p, n, vec3(sign(P0.x) * 0.088, 0.84, 0.0), ((P0.x > 0.0 ? stepL : stepR) - sway) / 0.82 * wLeg);

      // ---- arms, from the hand up
      if (wS > 0.0) {
        float pr = left_arm(sx) ? prL : prR, el = left_arm(sx) ? elL : elR, tw = left_arm(sx) ? twL : twR, gp = left_arm(sx) ? gripL : gripR, sh = left_arm(sx) ? shL : shR, ot = left_arm(sx) ? outL : outR;
        float hx = sx * 0.196 * mix(1.0, build, 0.8);
        // fingers hang half curled; round what they hold they close, at the middle joints and then the knuckles
        if (P0.y < 0.79 && gp > 0.0) { lfRotZ(p, n, vec3(hx - sx * 0.004, 0.715, 0.0), -sx * 1.35 * gp * smoothstep(0.725, 0.7, P0.y)); lfRotZ(p, n, vec3(hx, 0.755, 0.0), -sx * 1.15 * gp * smoothstep(0.768, 0.745, P0.y)); }
        // the wrist gives a little against the swing
        lfRotX(p, n, 0.838, -0.014, ((0.12 - 0.25 * sh * (1.0 - gp)) * 0.5 * (crew ? 0.0 : 1.0) + (left_arm(sx) ? wvL : wvR)) * wH);
        if (pr != 0.0) lfRotY(p, n, vec3(hx, 0.0, -0.012), -sx * pr * wE * smoothstep(1.04, 0.86, P0.y));     // the forearm rolled over, more of it toward the wrist
        lfRotX(p, n, 1.06, 0.0, -el * wE);
        lfRotY(p, n, vec3(sx * 0.176 * build, 0.0, 0.0), -sx * tw * wE);
        float hq = left_arm(sx) ? hwL : hwR;
        if (hq > 1.5) lfRotZ(p, n, vec3(sx * 0.16 * build, 1.33, 0.0), (left_arm(sx) ? ywL : ywR) * wS);
        lfRotX(p, n, 1.33, 0.0, -sh * wS);
        if (hq > 0.0 && hq < 1.5) lfRotY(p, n, vec3(sx * 0.16 * build, 1.33, 0.0), (left_arm(sx) ? ywL : ywR) * wS);
        p += off * (0.35 * wS + 0.65 * wE) + rise * wS;
        if (hq < 1.0) lfRotZ(p, n, vec3(sx * 0.16 * build, 1.33, 0.0), sx * (ot - 0.035) * (1.0 - hq) * wS);
        vFold.x = el * wS;
      }
      // ---- the trunk: hip, waist and chest each take a share; the head stays level over it all
      float sp = spine;
      float up = max(wS, smoothstep(0.86, 1.08, P0.y)), ch = max(wS, smoothstep(1.02, 1.3, P0.y)), hw = max(aWb.x, 0.0);
      float hd = (0.45 * aWb.x + 0.55 * aWb.y) * wearing;
      if (hd > 0.0) { lfRotZ(p, n, vec3(0.0, 1.42, 0.0), list * 0.25 * hd); lfRotY(p, n, vec3(0.0, 0.0, -0.01), (turn - hipTurn * 0.4) * hd); lfRotX(p, n, 1.42, 0.0, nod * hd); if (tilt != 0.0) lfRotZ(p, n, vec3(0.0, 1.42, 0.0), -(tilt + list * 0.25) * hd); }
      if (stoop > 0.0) lfRotX(p, n, 1.05, -0.06, stoop * ch);
      lfRotY(p, n, vec3(0.0), (twist - hipTurn * 1.9) * ch);
      lfRotZ(p, n, vec3(0.0, 1.12, 0.0), list * 1.25 * ch);
      lfRotX(p, n, 1.12, 0.0, lean * sp * ch);
      if (pt != 105.0 || P0.y > 0.9) lfRotX(p, n, 0.84, 0.0, lean * (1.0 - sp) * up * (1.0 - wLeg));
      float pv = pt == 119.0 || pt == 123.0 ? smoothstep(0.1, 0.8, P0.y) : 1.0 - wLeg;
      if (pt > 123.5 && aWa.y > 0.0) p.xz += aWa.y * 0.02 * vec2(sin(T * 1.7 + P0.x * 9.0), cos(T * 1.3)) + aWa.y * vec2(0.02, 0.012) * sin(turn * 5.0 + ph);
      lfRotZ(p, n, vec3(0.0, 0.86, 0.0), -list * pv); lfRotY(p, n, vec3(0.0), hipTurn * pv);
      p.y += lift - drop; p.x += sway; p.z += surge;
      vFold.y = kn * max(aWl.z, 0.0); vFold.z = walk ? stride : 0.0;
      if (slv) {
        // the wide sleeve and its white end. n is which way the arm goes; the cloth lies over it, hangs from it by its own
        // weight, deeper toward the cuff, and from there falls free
        vec3 d = normalize(n), dn = vec3(0.0, -1.0, 0.0), hz = normalize(cross(d, dn) + vec3(0.35, 0.0, 0.0)), gd = dn - d * dot(dn, d), dd = normalize(gd + (0.12 + 0.3 * smoothstep(0.35, 0.0, length(gd))) * vec3(0.0, 0.0, -1.0));
        dd = normalize(dd - d * dot(dd, d) * 0.8); hz = normalize(hz - dd * dot(hz, dd));
        float a = min(slT, 0.5), hang = 1.0 - smoothstep(0.1, 0.6, length(gd)), ra = mix(0.03, mix(0.07, 0.047, smoothstep(0.06, 0.4, a)), smoothstep(-0.08, 0.02, a)), D = mix(0.1, 0.29, smoothstep(0.05, 0.5, a)) * mix(1.0, 0.25 + 0.75 * smoothstep(0.05, 0.42, a), hang), th = mix(0.03, mix(0.08, 0.045, smoothstep(0.08, 0.36, a)), smoothstep(-0.08, 0.02, a)), si = slW, co = 1.0 - 2.0 * slU;
        float fo = sin(a * 46.0 + slU * 3.0 + seed * 20.0 + sx) * 0.55 + sin(a * 27.0 - slU * 5.0 + sx * 2.0) * 0.45, dfo = cos(a * 46.0 + slU * 3.0 + seed * 20.0 + sx) * 25.0 + cos(a * 27.0 - slU * 5.0 + sx * 2.0) * 12.0, am = 0.013 * smoothstep(0.1, 0.7, slU) * smoothstep(0.02, 0.2, a);
        // (its end in the shoulder is closed, and round)
        float cap = sqrt(clamp((a + 0.08) / 0.11, 0.0, 1.0)); vec3 ax = p, o = (dd * (-ra + slU * (D + ra)) + hz * (si * th * (1.0 - 0.45 * slU) + fo * am)) * cap; p = ax + o; n = normalize(hz * si * 1.6 - dd * co * mix(1.0, 0.35, slU) - d * dfo * am * sign(si + 1e-3));
        if (pt > 120.5) {
          float t = (slT - 0.5) / 0.6, l = mix(0.62, 0.13, slG) * t, e = 0.02 + 0.10 * (1.0 - slU) * (1.0 - 0.6 * slG); vec3 fw = vec3(d.x, min(d.y, 0.0) * 0.3, d.z); float hf = length(d.xz);
          float x = e * (1.0 - exp(-l / e)); vec3 q = ax + dd * (-ra + slU * (D * 0.94 + ra)) + hz * (si * th * (1.0 - 0.45 * slU) * mix(0.92, 0.45, t) + fo * am * (1.0 - t));
          float gq = slU * 13.0 + seed * 9.0 + sx, fl = sin(gq + t * 2.0), wd = 0.02 * smoothstep(0.0, 0.35, t) * (1.0 - 0.85 * slG);
          q += fw * x + dn * (l - x * 0.75 * hf) + hz * fl * wd * (0.7 + t) + normalize(fw + vec3(0.001, 0.0, 0.0)) * cos(gq * 0.7 + 1.0) * wd * t; q += vec3(sin(T * 1.1 + t * 2.5 + sx), 0.0, cos(T * 0.9 + t * 2.0)) * 0.012 * t * t;
          p = q; p.y = max(p.y, 0.012 + 0.01 * fl); n = normalize(mix(n, normalize(hz * si + fw * cos(gq) * 1.1 * sign(si + 1e-3) + vec3(0.0, 0.12, 0.0)), smoothstep(0.02, 0.3, t)));
        }
      }
      return;
    }
#endif
`;
