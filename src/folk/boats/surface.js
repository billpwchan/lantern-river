// The boats' surfaces: oiled planks, bamboo matting, wet wood at the water line, a paper lantern at the bow.
import { groundAssets } from '../../land/terrain.js';
import { CABIN, BOAT_NEAR } from './hulls.js';

export const BOAT_FOLD = `if (cameraPosition.y >= 0.0 && distance((modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz, uViewPos) < ${BOAT_NEAR.toFixed(1)}) transformed *= 0.0;`;

// ------------------------------------------------------------------ their surfaces
// set into life.js's material for boats (LF_KIND 2): vTx is aTx, part and lp its colour class and place in the boat's own
// frame (the water lies at lp.y 0)
export const boatUniforms = () => {
  const T = groundAssets.tex;
  return { tBtWood: { value: T.rough_wood_diff }, tBtWoodN: { value: T.rough_wood_nor } };
};
export const BOAT_VERT_HEAD = /* glsl */ `attribute vec3 aTx; varying vec3 vTx;`;
export const BOAT_FRAG_HEAD = /* glsl */ `
varying vec3 vTx;
uniform sampler2D tBtWood, tBtWoodN;
vec3 btN = vec3(0.0, 0.0, 1.0); // the surface's own relief, x along the piece and y across it
float btMet = 0.0, btPaper = 0.0;
vec2 btX, btY; float btPx, btNear;
// timber from the scan, its grain along p.x (metres): its colour, and its relief into btN
vec3 btWood(vec2 p, float sd, float k){
  const vec2 S = vec2(0.8, 1.36);
  vec2 uv = p.yx / S + vec2(sd * 3.7, sd * 1.9), gx = btX.yx / S, gy = btY.yx / S;
  if (btNear > 0.0) { vec3 n = textureGrad(tBtWoodN, uv, gx, gy).xyz * 2.0 - 1.0; btN = vec3(n.yx * k * btNear, max(n.z, 0.3)); }
  return textureGrad(tBtWood, uv, gx, gy).rgb;
}
// the planks of a hull: rows w metres broad, their seams caulked with lime putty, butted end to end here and there, and
// clenched with iron along both edges. Returns (seam, putty, nail, row)
vec4 btPlanks(vec2 p, float w){
  float row = floor(p.y / w), f = fract(p.y / w), d = min(f, 1.0 - f) * w;
  float h = lrHash12(vec2(row, 7.0)), e = abs(fract(p.x / 2.7 + h) - 0.5) * 2.7;
  float dd = min(d, e), aa = btPx * 0.7;
  float seam = (1.0 - smoothstep(0.0018, 0.0055 + aa, dd)) / (1.0 + btPx * 60.0);
  btN.y += (f - 0.5) * 0.3 * btNear + (d < 0.0055 ? sign(f - 0.5) * 0.7 * seam * btNear : 0.0);
  vec2 nq = vec2((fract(p.x / 0.17 + h * 3.0) - 0.5) * 0.17, d - 0.021);
  float nail = (1.0 - smoothstep(0.0035, 0.0065 + aa, length(nq))) * btNear;
  float putty = (1.0 - smoothstep(0.004, 0.011 + aa, dd)) * smoothstep(0.35, 0.6, lrNoise(vec2(p.x * 5.0, row * 3.7)));
  return vec4(seam, putty, nail, row);
}
// slime, scum and wet along a hull's waterline, over colour c and roughness r
void btWaterline(inout vec3 c, inout float r, vec3 lp, vec2 p){
  float n = lrNoise(vec2(p.x * 2.3, 1.7)) * 0.6 + lrNoise(vec2(p.x * 17.0, lp.y * 9.0)) * 0.4, y = lp.y - (n - 0.5) * 0.05;
  float wet = smoothstep(0.13, 0.05, y), scum = smoothstep(0.03, 0.0, abs(y - 0.055)) * smoothstep(0.3, 0.7, lrNoise(vec2(p.x * 9.0, p.y * 60.0)));
  c *= 1.0 - 0.45 * wet;
  c = mix(c, vec3(0.2, 0.19, 0.15), scum * 0.45);
  vec3 alg = mix(vec3(0.02, 0.034, 0.011), vec3(0.06, 0.085, 0.022), lrNoise(vec2(p.x * 40.0, p.y * 24.0)));
  float al = smoothstep(0.05, 0.0, y + (lrNoise(vec2(p.x * 60.0, p.y * 9.0)) - 0.5) * 0.04);
  c = mix(c, alg, al * 0.85);
  r = mix(r, 0.2, wet * 0.8);
}
// carving in low relief on a board: cloud scrolls curling alternate ways in a running row, a bead along each edge. Height
float btCarve(vec2 p){
  vec2 q = vec2(p.x / 0.15, (p.y - 0.06) / 0.12);
  float id = floor(q.x), dir = mod(id, 2.0) * 2.0 - 1.0;
  vec2 f = vec2(fract(q.x) - 0.5, q.y * dir * 0.9);
  float r = length(f), a = atan(f.y, f.x);
  float sp = sin(r * 34.0 - a * 1.0 + 1.2), h = smoothstep(-0.25, 0.55, sp) * (1.0 - smoothstep(0.36, 0.44, r));
  vec2 g = vec2(fract(q.x + 0.5) - 0.5, q.y * dir);
  float leaf = 1.0 - smoothstep(0.0, 0.05, abs(length(vec2(g.x * 1.6, g.y - 0.55)) - 0.42) - 0.05);
  h = max(h, leaf * 0.8 * step(0.3, r));
  float ed = abs(q.y);
  h = max(h, smoothstep(0.43, 0.45, ed) * (ed < 0.5 ? 0.6 + 0.4 * sin(p.x * 420.0) : 0.8));
  return h;
}
// a dado panel, 0.34 high: a raised border, inside it a begonia-shaped medallion with a flower, a curl in each corner
float btPanel(vec2 p){
  p = abs(p.x) < 0.01 ? vec2(0.01, p.y) : p;
  vec2 a = abs(p);
  float q = min(length(a - vec2(0.062, 0.0)), length(a - vec2(0.0, 0.052))) - 0.058;
  float h = 1.0 - smoothstep(0.005, 0.009, abs(q));
  float r = length(p), th = atan(p.y, p.x);
  float pet = 0.05 * (0.72 + 0.28 * abs(cos(th * 2.5)));
  h = max(h, (1.0 - smoothstep(pet - 0.004, pet, r)) * (0.45 + 0.55 * smoothstep(0.1, 0.5, abs(sin(th * 2.5)))) * smoothstep(0.011, 0.015, r));
  h = max(h, 1.0 - smoothstep(0.008, 0.011, r));
  float e = 0.17 - a.y;
  h = max(h, 1.0 - smoothstep(0.004, 0.007, abs(e - 0.022)));
  vec2 c = vec2(a.x - 0.19, a.y - 0.085);
  float cr = length(c), ca = atan(c.y, c.x);
  h = max(h, smoothstep(-0.2, 0.5, sin(cr * 230.0 - ca)) * (1.0 - smoothstep(0.036, 0.042, cr)));
  return h;
}
// a bracket's cheek: two scrolls, a large one under the eave and a small one at its foot, a groove along its edge
float btBracket(vec2 p){
  vec2 a = p - vec2(0.12, -0.13), b = p - vec2(0.055, -0.33);
  float ra = length(a), rb = length(b);
  float h = smoothstep(-0.3, 0.5, sin(ra * 190.0 - atan(a.y, a.x))) * (1.0 - smoothstep(0.1, 0.115, ra));
  h = max(h, smoothstep(-0.3, 0.5, sin(rb * 260.0 + atan(b.y, b.x))) * (1.0 - smoothstep(0.052, 0.06, rb)));
  h = max(h, 1.0 - smoothstep(0.004, 0.008, abs(p.y + 0.035)));
  return h;
}
`;
export const BOAT_MAP = /* glsl */ `
{
  vec3 tx = vTx;
  btX = dFdx(tx.xy); btY = dFdy(tx.xy);
  btPx = max(length(btX), length(btY));
  btNear = cameraPosition.y < 0.0 ? 0.0 : 1.0 - smoothstep(18.0, 28.0, distance(cameraPosition, vLrWP));
  float sd = tx.z, stall = role == 3.0 ? 1.0 : 0.0;
  if (part == 60.0 || part == 75.0) {
    // a hull. Boats: planks payed with tar and tung oil, black and brushed on, worn back to grey wood where quays, poles and
    // other hulls rub. The pleasure boat: the same planks under oxblood lacquer, black below
    bool lac = part == 75.0;
    vec3 tc = btWood(tx.xy + vec2(0.0, floor(tx.y / 0.16) * 0.31), 0.13 + lrHash12(vec2(floor(tx.y / 0.16), 3.0)), lac ? 0.35 : 0.9);
    float L = dot(tc, vec3(0.3, 0.45, 0.25)) / 0.125;
    vec4 pk = btPlanks(tx.xy, 0.16);
    float rubN = lrNoise(vec2(tx.x * 0.8 + vLife.z * 31.0, tx.y * 9.0)) * 0.55 + lrNoise(vec2(tx.x * 5.0, tx.y * 47.0)) * 0.45;
    float worn = smoothstep(lac ? 0.68 : 0.6, lac ? 0.8 : 0.78, rubN + (L - 1.0) * 0.12) * smoothstep(0.08, 0.2, lp.y);
    vec3 bare = tc * mix(vec3(0.85, 0.78, 0.7), vec3(0.75), lrHash12(vec2(pk.w, 1.0)));
    if (lac) {
      c = mix(vec3(0.013, 0.011, 0.011), vec3(0.1, 0.017, 0.012) * (0.8 + 0.3 * L), smoothstep(0.17, 0.19, lp.y));
      c = mix(c, vec3(0.42, 0.28, 0.09), smoothstep(0.012, 0.006, abs(lp.y - 0.2)));
      lfRough = 0.24 + 0.12 * lrNoise(tx.xy * vec2(3.0, 20.0));
      c = mix(c, bare * vec3(0.9, 0.6, 0.5), worn * 0.7);
      c *= 1.0 - 0.45 * pk.x;
    } else {
      float brush = lrNoise(vec2(tx.x * 4.0, tx.y * 90.0));
      c = mix(vec3(0.013, 0.0115, 0.011), vec3(0.042, 0.033, 0.026), smoothstep(0.6, 1.5, L) * 0.6 + brush * 0.4);
      lfRough = 0.36 + 0.26 * brush;
      c = mix(c, bare, worn * 0.85);
      c = mix(c, vec3(0.3, 0.27, 0.22), pk.y * (0.25 + 0.6 * worn) * 0.6);
      c *= 1.0 - 0.7 * pk.x;
    }
    lfRough = mix(lfRough, 0.85, worn);
    c = mix(c, vec3(0.06, 0.03, 0.018), pk.z * 0.8);
    btWaterline(c, lfRough, lp, tx.xy);
  } else if (part == 61.0) {
    // boards bare to the weather: grey, footworn paler and smooth down their middles, dirt in the joints
    vec3 tc = btWood(tx.xy, sd, 1.0);
    float L = dot(tc, vec3(0.3, 0.45, 0.25)) / 0.125;
    c = tc * mix(vec3(1.0, 0.86, 0.7), vec3(0.95, 0.93, 0.9), fract(sd * 7.3)) * mix(0.8, 1.25, fract(sd * 13.1));
    float tread = lrNoise(lp.xz * vec2(3.0, 2.0) + sd * 5.0);
    c *= mix(0.72, 1.12, smoothstep(0.3, 0.7, tread));
    lfRough = mix(0.88, 0.6, smoothstep(0.45, 0.8, tread));
    if (abs(sd - 0.5) < 1e-3) { vec4 pk = btPlanks(tx.xy, 0.16); c *= (0.6 + 0.1 * L) * (1.0 - 0.6 * pk.x); }
    c *= mix(0.55, 1.0, smoothstep(-0.02, 0.3, lp.y + 0.25 * lrNoise(lp.xz * 4.0)));
  } else if (part == 62.0) {
    // the matting: split bamboo in a two-and-two twill laid on the bias, tung-oiled black outside, rubbed to brown on its
    // crowns and bleached along the top; raw and smoked inside
    const float SW = 0.019;
    vec2 q = vec2(tx.x + tx.y, tx.y - tx.x) * 0.7071 / SW;
    vec2 cc = floor(q), f = fract(q) - 0.5;
    float over = step(2.0, mod(cc.x - cc.y, 4.0));
    float ac = over > 0.5 ? f.y : f.x, id = over > 0.5 ? cc.y : cc.x + 57.0;
    float al = over > 0.5 ? (mod(cc.x - cc.y, 4.0) - 3.0 + f.x + 0.5) : (mod(cc.x - cc.y, 4.0) - 1.0 + f.x * 0.0 - f.y);
    float k = 1.0 - smoothstep(0.22, 0.6, btPx / SW);
    float crown = sqrt(max(0.0, 1.0 - 3.6 * ac * ac)) * (1.0 - 0.3 * al * al);
    float tone = lrHash12(vec2(id, 5.0 + over)), fib = lrNoise(vec2((over > 0.5 ? q.x : q.y) * 0.7, id * 9.0 + ac * 22.0));
    vec2 sl = vec2(over > 0.5 ? al * 0.35 : -ac * 2.3, over > 0.5 ? -ac * 2.3 : al * 0.35);
    sl = sl.x * vec2(0.7071, 0.7071) + sl.y * vec2(-0.7071, 0.7071);
    btN = normalize(vec3(-sl * -0.55 * k * btNear, 1.0));
    float crownK = mix(0.62, crown, k);
    vec3 raw = vec3(0.27, 0.185, 0.09) * (0.65 + 0.6 * tone) * (0.8 + 0.4 * fib);
    if (tx.z > 0.5) { c = raw * 0.55 * mix(0.35, 1.0, crownK); lfRough = 0.7; }
    else {
      float wr = lrNoise(tx.xy * vec2(2.2, 1.4) + vLife.z * 23.0) * 0.6 + lrNoise(tx.xy * 11.0) * 0.4;
      float rub = smoothstep(0.52, 0.78, wr + (crownK - 0.6) * 0.3 + (tone - 0.5) * 0.12);
      vec3 oil = mix(vec3(0.018, 0.016, 0.0145), vec3(0.05, 0.04, 0.03), tone * 0.6 + 0.4 * fib);
      c = mix(oil, raw * 0.6, rub * 0.75) * mix(0.3, 1.08, crownK);
      // dust and weather along the crown of the arch
      float up = smoothstep(0.55, 1.0, vCore);
      c = mix(c, vec3(0.13, 0.12, 0.105), up * 0.3 * (0.4 + 0.6 * wr));
      lfRough = mix(0.44, 0.78, max(rub, up * 0.6)) + 0.1 * (1.0 - crownK);
    }
  } else if (part == 65.0 || part == 89.0) {
    // bamboo: split and oiled dark for hoops and battens, whole and still a little green for a pole; ringed at its nodes
    float nd = fract(tx.x / 0.29 + sd * 3.0), ring = 1.0 - smoothstep(0.004, 0.012 + btPx, abs(nd - 0.5) * 0.29);
    float fib = lrNoise(vec2(tx.x * 6.0, tx.y * 420.0 + sd * 50.0));
    c = part == 65.0 ? vec3(0.125, 0.08, 0.04) : mix(vec3(0.34, 0.25, 0.115), vec3(0.24, 0.24, 0.1), fract(sd * 3.1) * 0.7);
    c *= (0.75 + 0.45 * fib) * (0.85 + 0.3 * lrNoise(vec2(tx.x * 2.0, sd * 9.0)));
    c = mix(c, c * 1.45, ring * 0.7); c *= 1.0 - 0.5 * smoothstep(0.006, 0.0, abs(abs(nd - 0.5) * 0.29 - 0.011));
    btN.x = ring * sign(nd - 0.5) * 0.4 * btNear;
    lfRough = part == 65.0 ? 0.55 : 0.4;
  } else if (part == 88.0) {
    // hemp rope: three strands laid up, hairy and grey with use
    float s = fract(tx.x * 46.0 + tx.y * 30.0), k = 1.0 - smoothstep(0.2, 0.5, btPx * 46.0);
    float cr = sin(s * 3.14159);
    btN = normalize(vec3((s - 0.5) * vec2(1.6, 1.0) * k * btNear, 1.0));
    c = vec3(0.3, 0.235, 0.145) * mix(0.75, 0.3 + 0.8 * cr, k) * (0.75 + 0.45 * lrNoise(tx.xy * vec2(160.0, 300.0) + sd * 9.0));
    lfRough = 0.95;
  } else if (part == 63.0 || part == 64.0 || part == 70.0 || part == 71.0 || part == 50.0) {
    // worked timber: gunwales dark with oil and hands, oars pale and polished where they are held, their blades soaked
    vec3 tc = btWood(tx.xy, sd, 1.0);
    float L = dot(tc, vec3(0.3, 0.45, 0.25)) / 0.125;
    vec3 dark = vec3(0.055, 0.036, 0.024) * (0.5 + 0.55 * L), pale = tc * vec3(1.05, 0.85, 0.66);
    float w = smoothstep(0.45, 0.75, lrNoise(vec2(tx.x * 1.8, sd * 9.0 + tx.y * 14.0)) + (L - 1.0) * 0.1);
    c = part == 63.0 ? mix(dark, tc * vec3(0.75, 0.68, 0.6), w * 0.75) : mix(pale * 0.72, pale * 1.05, w);
    lfRough = part == 63.0 ? mix(0.48, 0.78, w) : 0.62;
    if (part == 71.0 || part == 64.0) {
      float dw = smoothstep(0.1, -0.02, vLrWP.y + (lrNoise(vec2(tx.x * 9.0, tx.y * 20.0)) - 0.5) * 0.06);
      c = mix(c, c * vec3(0.34, 0.36, 0.27), dw); lfRough = mix(lfRough, 0.18, dw);
    }
  } else if (part == 77.0) {
    // red lacquer over timber, thinned and crazed, rubbed through to brown along its runs
    vec3 tc = btWood(tx.xy, sd, 0.45);
    float L = dot(tc, vec3(0.3, 0.45, 0.25)) / 0.125;
    float w = smoothstep(0.66, 0.8, lrNoise(vec2(tx.x * 3.0, sd * 19.0 + tx.y * 24.0)) * 0.7 + lrNoise(tx.xy * vec2(17.0, 90.0)) * 0.3 + (L - 1.0) * 0.1);
    c = vec3(0.225, 0.03, 0.018) * (0.75 + 0.3 * L) * mix(0.85, 1.15, fract(sd * 9.1));
    c = mix(c, tc * vec3(0.6, 0.42, 0.32), w * 0.7);
    lfRough = mix(0.3, 0.7, w) + 0.08 * lrNoise(tx.xy * 30.0);
  } else if (part == 59.0) {
    // carved boards: the ground red, the relief gilded, the gold rubbed to its bole on the crests and dirty in the cuts
    float k = 1.0 - smoothstep(0.004, 0.014, btPx);
    float h = abs(sd - 0.65) < 1e-3 ? btPanel(tx.xy) : (abs(sd - 0.75) < 1e-3 ? btBracket(tx.xy) : (abs(sd - 0.72) < 1e-3 ? 0.8 : btCarve(vec2(tx.x, tx.y + (abs(sd - 0.15) < 1e-3 ? 0.0 : 0.06)))));
    h = mix(0.45, h, k);
    float n = lrNoise(tx.xy * 90.0 + sd * 7.0), g = smoothstep(0.35, 0.6, h);
    vec3 gold = mix(vec3(0.5, 0.33, 0.1), vec3(0.66, 0.47, 0.17), n);
    float bole = smoothstep(0.62, 0.78, n * 0.5 + lrNoise(tx.xy * 23.0) * 0.5);
    c = mix(vec3(0.13, 0.018, 0.012), mix(gold, vec3(0.2, 0.04, 0.02), bole * 0.6), g) * mix(0.55, 1.0, smoothstep(0.0, 0.5, abs(h - 0.42) * 2.0));
    btMet = g * (1.0 - bole) * 0.75; lfRough = mix(0.45, 0.36, g);
    lfHt = h * 0.0045 * k;
  } else if (part == 76.0) {
    float n = lrNoise(tx.xy * 70.0 + lp.yz * 9.0), bole = smoothstep(0.6, 0.78, n * 0.5 + lrNoise(tx.xy * 19.0 + 3.0) * 0.5);
    c = mix(mix(vec3(0.5, 0.33, 0.1), vec3(0.66, 0.47, 0.17), n), vec3(0.2, 0.04, 0.02), bole * 0.6);
    btMet = 0.8 * (1.0 - bole); lfRough = 0.34 + 0.2 * bole;
  } else if (part == 58.0) {
    float cl = lrNoise(tx.xy * 3.0 + 4.0);
    if (tx.z < 1.0) {
      // small grey tiles lapped up the slope, each with its own firing; the pans between dark with wet and moss
      const float C = 0.105;
      float row = floor(tx.y / 0.166), cv = abs(fract(tx.y / 0.166) - 0.5), cover = 1.0 - smoothstep(0.25, 0.3, cv), cs = step(cv, 0.275);
      float s = tx.x / C + lrHash12(vec2(row, cs)) * 0.6, i = floor(s), f = fract(s);
      float hh = lrHash12(vec2(i + cs * 31.0, row)), k = 1.0 - smoothstep(0.012, 0.04, btPx);
      c = mix(vec3(0.05, 0.052, 0.056), vec3(0.115, 0.115, 0.115), hh * 0.6 + 0.4 * cl);
      c = mix(c, c * vec3(1.2, 1.05, 0.88), step(0.84, hh));
      c *= mix(1.0, (0.45 + 0.55 * smoothstep(0.0, 0.16, f)) * (1.0 + 0.3 * smoothstep(0.86, 0.96, f)), k);
      c *= mix(0.5, 1.0, cover);
      lfHt = f * 0.007 * k;
      float ms = smoothstep(0.52, 0.72, lrNoise(tx.xy * 1.7) * 0.6 + lrNoise(tx.xy * 13.0) * 0.4) * (1.0 - 0.6 * cover);
      c = mix(c, mix(vec3(0.03, 0.045, 0.014), vec3(0.09, 0.115, 0.035), lrNoise(tx.xy * 60.0)), ms * 0.75);
      float lc = lrNoise(tx.xy * 34.0) * 0.6 + lrNoise(tx.xy * 97.0) * 0.4;
      c = mix(c, vec3(0.2, 0.2, 0.175), smoothstep(0.6, 0.78, lc) * smoothstep(0.45, 0.7, lrNoise(tx.xy * 4.0 + 9.0)) * cover * 0.3);
      lfRough = 0.72 + 0.16 * hh;
    } else {
      // end tiles: a lotus in a beaded rim; the drips a spray within a raised border
      float r = tx.z < 2.5 ? length(tx.xy) : max(abs(tx.x), abs(tx.y)), a = atan(tx.y, tx.x);
      float h = max(smoothstep(0.76, 0.86, r), (1.0 - smoothstep(0.0, 0.12, abs(r - 0.4) - 0.2)) * smoothstep(0.1, 0.7, abs(cos(a * 4.0))));
      h = max(h, 1.0 - smoothstep(0.14, 0.2, length(tx.xy)));
      c = mix(vec3(0.03, 0.031, 0.034), vec3(0.15, 0.15, 0.148), h) * (0.8 + 0.4 * lrNoise(lp.yz * 60.0));
      lfHt = h * 0.005; lfRough = 0.75;
    }
  } else if (part == 79.0) {
    // the ridge: thin tiles on edge, course on course, a coat of dark lime over them
    float row = fract(tx.y / 0.019), jn = fract(tx.x / 0.16 + floor(tx.y / 0.019) * 0.5), k = 1.0 - smoothstep(0.003, 0.01, btPx);
    c = vec3(0.075, 0.075, 0.078) * (0.7 + 0.6 * lrNoise(tx.xy * 30.0)) * (1.0 - 0.5 * k * max(smoothstep(0.22, 0.0, row), smoothstep(0.05, 0.0, jn)));
    c = mix(c, vec3(0.05, 0.062, 0.03), smoothstep(0.6, 0.78, lrNoise(lp.xz * 5.0)) * 0.4);
    // (snow lies over courses this thin; caught on each it read as rows of white holes)
    lfHt = smoothstep(0.0, 0.3, row) * 0.003 * k * (1.0 - 0.9 * clamp(uSnow * 1.6, 0.0, 1.0)); lfRough = 0.8;
  } else if (part == 78.0) {
    // mulberry paper: long fibres in it, oiled, gone the colour of tea toward its edges
    float fb = lrNoise(lp.yz * vec2(24.0, 90.0) + lp.x * 40.0) * 0.5 + lrNoise(lp.zy * vec2(31.0, 110.0)) * 0.5;
    c = vec3(0.5, 0.42, 0.29) * (0.82 + 0.3 * fb) * (0.86 + 0.24 * lrNoise(lp.yz * 3.0));
    btPaper = fb; lfRough = 0.85;
  } else if (part == 73.0 && stall < 0.5) {
    // paper on hoops: a rib of bamboo at every fold, the paper paler and tauter between; the palace lanterns' painted silk
    if (sd > 0.8) { c = vec3(0.62, 0.52, 0.36) * (0.9 + 0.2 * lrNoise(lp.xy * 80.0)); c = mix(c, vec3(0.25, 0.05, 0.03), smoothstep(0.52, 0.55, abs(tx.y))); }
    else {
      float hp = abs(fract(tx.y * 5.5) - 0.5) * 2.0;
      c = mix(vec3(0.33, 0.02, 0.013), vec3(0.4, 0.032, 0.018), hp) * (0.86 + 0.28 * lrNoise(vec2(tx.x * 24.0, tx.y * 40.0)));
      c *= 1.0 - 0.3 * smoothstep(0.25, 0.0, hp) * btNear;
    }
    lfRough = 0.62;
  } else if (part == 81.0) {
    c = mix(vec3(0.3, 0.02, 0.013), vec3(0.42, 0.045, 0.025), sd); lfRough = 0.7;
  } else if (part == 80.0) {
    vec2 e = vec2(1.3 - abs(tx.x), 0.65 - abs(tx.y)); float m = min(e.x, e.y);
    float mot = smoothstep(0.3, 0.2, length(fract(tx.xy / 0.16) - 0.5));
    c = m < 0.03 ? vec3(0.32, 0.24, 0.12) : (m < 0.13 ? mix(vec3(0.03, 0.05, 0.12), vec3(0.4, 0.3, 0.14), mot * 0.6) : mix(vec3(0.24, 0.035, 0.022), vec3(0.42, 0.27, 0.1), mot * 0.5));
    c *= 0.8 + 0.3 * lrNoise(tx.xy * 200.0); lfRough = 1.0;
  } else if (part == 54.0) {
    lfRough = 0.14; if (stall < 0.5) c = mix(c, vec3(0.05, 0.1, 0.32), step(0.6, lrNoise(lp.xz * 60.0 + lp.y * 90.0)) * step(abs(fract(lp.y * 11.0) - 0.5), 0.3));
  } else if (part == 66.0) {
    // sacking: a coarse open weave, stained where it has lain
    vec2 wq = tx.xy * 210.0; float k = 1.0 - smoothstep(0.3, 0.8, btPx * 210.0), ov = mod(floor(wq.x) + floor(wq.y), 2.0);
    vec2 wf = fract(wq) - 0.5;
    btN = normalize(vec3((ov > 0.5 ? vec2(0.0, wf.y) : vec2(wf.x, 0.0)) * 1.3 * k * btNear, 1.0));
    c *= (0.72 + 0.4 * lrNoise(wq * 0.9)) * (1.0 - 0.4 * k * smoothstep(0.25, 0.5, max(abs(wf.x), abs(wf.y))));
    c = mix(c, c * vec3(0.6, 0.54, 0.45), smoothstep(0.5, 0.8, lrNoise(tx.xy * 6.0 + sd * 20.0)) * 0.6);
    lfRough = 0.96;
  } else if (part == 67.0) {
    // a wine jar: brown glaze run down in tongues over the raw clay of its foot, a cap of mud over its mouth
    float a = atan(fract(tx.y * 1.7) - 0.5, 0.3), run = 0.045 + 0.05 * lrNoise(vec2(tx.y * 26.0, sd * 9.0));
    float gl = smoothstep(run, run + 0.006, tx.x) * step(tx.x, 0.4);
    c = tx.x > 0.4 ? vec3(0.3, 0.23, 0.15) * (0.7 + 0.5 * lrNoise(tx.xy * 90.0)) : mix(vec3(0.3, 0.2, 0.12) * (0.8 + 0.3 * lrNoise(tx.xy * 60.0)), mix(vec3(0.06, 0.028, 0.014), vec3(0.16, 0.08, 0.035), lrNoise(vec2(tx.y * 18.0, tx.x * 5.0))), gl);
    btN.x = sin(tx.x * 330.0) * 0.07 * btNear;
    lfRough = mix(0.92, 0.2, gl);
  } else if (part == 68.0) {
    if (abs(sd - 0.5) < 1e-3) {
      // 青菜: white fleshy stalks spreading into dark, blistered, veined blades
      float t = tx.x, v = abs(tx.y), bl = smoothstep(0.34, 0.52, t + v * 0.07);
      float rib = 1.0 - smoothstep(0.05, 0.16 + 0.1 * (1.0 - t), v), sv = 1.0 - smoothstep(0.06, 0.2, abs(fract(t * 7.0 - v * 1.6) - 0.5));
      float blst = lrNoise(vec2(t * 26.0, tx.y * 13.0) + lp.xz * 9.0);
      vec3 gr = mix(vec3(0.028, 0.075, 0.014), vec3(0.085, 0.17, 0.03), blst * 0.7 + 0.3 * t);
      gr = mix(gr, vec3(0.3, 0.38, 0.17), max(rib, sv * 0.35 * (1.0 - v)));
      c = mix(mix(vec3(0.52, 0.56, 0.42), vec3(0.34, 0.45, 0.2), t * 2.0) * (0.85 + 0.2 * lrNoise(vec2(tx.y * 24.0, t * 3.0))), gr, bl);
      btN = normalize(vec3((blst - 0.5) * 0.9 * bl * btNear, (lrNoise(vec2(t * 26.0 + 9.0, tx.y * 13.0)) - 0.5) * 0.9 * bl * btNear, 1.0));
      lfRough = mix(0.4, 0.5, bl);
    } else { float wv = step(0.5, fract(lp.y * 45.0)); c = vec3(0.32, 0.23, 0.11) * (0.55 + 0.5 * abs(sin(atan(lp.x, lp.z) * 60.0 + wv * 1.57))) ; lfRough = 0.8; }
  } else if (part == 72.0) {
    c = mix(vec3(0.68, 0.67, 0.6), vec3(0.3, 0.42, 0.14), smoothstep(0.06, 0.11, tx.x)) * (0.85 + 0.2 * lrNoise(vec2(tx.x * 80.0, tx.y * 20.0))); lfRough = 0.45;
  } else if (part == 69.0) {
    // split firewood: some faces bark, some the pale cleft wood
    vec3 tc = btWood(tx.xy, sd, 1.2);
    float bark = step(0.5, lrNoise(vec2(tx.y * 30.0, sd * 40.0)));
    c = mix(tc * vec3(1.9, 1.5, 1.05), tc * vec3(0.8, 0.68, 0.56), bark) * (0.8 + 0.5 * lrHash12(vec2(sd * 91.0, 2.0)));
    lfRough = 0.95;
  } else if (part == 82.0 || part == 83.0) {
    // bark in long ridges and patches, each log its own shade; the sawn ends with their rings
    if (part == 82.0) {
      // fir: long flat plates between dark furrows, flaked off here and there to the red under-bark
      vec2 bq = vec2(tx.x * 7.0 + sd * 40.0, tx.y * 38.0 + lrNoise(vec2(tx.x * 4.0, tx.y * 20.0) + sd * 50.0) * 1.6);
      float f1 = abs(lrNoise(bq) - 0.5) * 2.0, f2 = lrNoise(bq * vec2(4.0, 3.1)), pt = lrNoise(vec2(tx.x * 2.1, tx.y * 9.0) + sd * 31.0);
      // the plates flat on top, their faces all short fibres and scales, never smooth
      float plate = smoothstep(0.05, 0.17, f1);
      float f3 = lrNoise(vec2(tx.x * 60.0 + sd * 9.0, tx.y * 420.0)) * 0.55 + lrNoise(vec2(tx.x * 210.0, tx.y * 900.0 + sd * 17.0)) * 0.45;
      c = mix(vec3(0.026, 0.017, 0.012), mix(vec3(0.115, 0.082, 0.058), vec3(0.17, 0.135, 0.105), f2), plate) * (0.75 + 0.5 * sd) * mix(1.0, 0.62 + 0.76 * f3, btNear);
      c = mix(c, vec3(0.17, 0.075, 0.038) * (0.7 + 0.5 * f2), smoothstep(0.66, 0.74, pt) * 0.8);
      lfHt = (plate * 0.0032 + f2 * 0.0008 + f3 * 0.0016 * (1.0 - smoothstep(0.0008, 0.002, btPx))) * (1.0 - smoothstep(0.004, 0.012, btPx));
    } else {
      float r = length(tx.xy) + 0.004 * lrNoise(tx.xy * 40.0);
      c *= (0.75 + 0.3 * smoothstep(-0.4, 0.6, sin(r * 900.0))) * mix(0.72, 1.05, smoothstep(0.0, 0.08, r)) * (0.85 + 0.3 * sd);
      c = mix(c, vec3(0.1, 0.07, 0.045), smoothstep(0.108, 0.118, r));
    }
    lfRough = 0.97;
  } else if (part == 84.0 || part == 85.0) {
    // brick and tile: near, each its own piece, fired its own shade; far off, courses drawn on a stack
#ifndef LF_FAR
    c *= (part == 84.0 ? 0.6 : 0.9) * (0.62 + 0.6 * sd) * (0.8 + 0.35 * lrNoise(tx.xy * 90.0 + sd * 30.0)) * (0.85 + 0.25 * lrNoise(tx.xy * 14.0 + sd * 7.0));
    c = mix(c, c * vec3(1.12, 1.0, 0.88), step(0.86, sd));
#else
    float jy = part == 84.0 ? 0.058 : 0.016;
    float row = floor(lp.y / jy), along = vCore > 0.5 ? lp.z / 0.12 : (lp.x + lp.z) / 0.24 + row * 0.5;
    float joint = smoothstep(0.08, 0.0, abs(fract(lp.y / jy) - 0.5) - 0.42);
    if (part == 84.0) joint = max(joint, smoothstep(0.06, 0.0, abs(fract(along) - 0.5) - 0.44));
    if (vCore > 0.5) joint = part == 84.0 ? smoothstep(0.06, 0.0, abs(fract(lp.x / 0.24) - 0.5) - 0.44) : 0.0;
    c *= (1.0 - 0.55 * joint) * (0.7 + 0.45 * fract(sin(row * 91.7 + floor(along) * 13.1) * 437.5)) * (0.8 + 0.4 * lrNoise(lp.xz * 60.0 + lp.y * 70.0));
#endif
    lfRough = 0.9;
  } else if (part == 86.0) {
    // the sail's brown cloth bunched between its lashings
    float fd = lrNoise(vec2(tx.x * 3.0, tx.y * 38.0)) * 0.6 + lrNoise(vec2(tx.x * 14.0, tx.y * 90.0)) * 0.4;
    c *= 0.5 + 0.95 * fd; lfHt = fd * 0.012 * (1.0 - smoothstep(0.004, 0.014, btPx)); lfRough = 0.95;
  } else if (part == 87.0) {
    // straw, bundled or plaited flat
    float st = lrNoise(vec2(tx.x * 7.0, tx.y * 330.0 + sd * 9.0));
    if (sd > 0.85) { st = smoothstep(0.05, 0.4, abs(fract(tx.x * 70.0) - 0.5)) * (0.6 + 0.5 * lrNoise(vec2(tx.x * 70.0, tx.y * 9.0))); c = vec3(0.36, 0.29, 0.16); }
    c *= 0.45 + 0.85 * st; lfRough = 0.95;
  }
}
`;
export const BOAT_NORMAL = /* glsl */ `
#if LF_KIND == 2
  metalnessFactor = btMet;
  if (btNear > 0.0 && dot(btN.xy, btN.xy) > 1e-6) {
    // the frame of vTx on the surface, from its screen derivatives
    vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition), a1 = cross(q1, normal), a0 = cross(normal, q0);
    vec3 T = a1 * btX.x + a0 * btY.x, B = a1 * btX.y + a0 * btY.y;
    float m = max(dot(T, T), dot(B, B));
    if (m > 0.0) { m = inversesqrt(m); normal = normalize(T * (btN.x * m) + B * (btN.y * m) + normal * max(btN.z, 0.3)); }
  }
#endif
`;
// what burns in them. The bow lantern and the eaves' lanterns: a candle behind red paper, hottest where the eye looks
// straight in at it. The pleasure boat (role 2): its room lit by two palace lanterns, the paper of its lattice glowing by
// their light, the room itself seen through the open sashes; its eaves, posts and topsides lit by the lanterns under them
export const BOAT_LIGHT = /* glsl */ `
#if LF_KIND == 2
if (uLampOn > 0.001) {
  float on = uLampOn;
  vec3 V = geometryViewDir;
  if (vPart == 73.0 && vLife.w != 3.0) {
    float fc = saturate(dot(normal, V)), v = vTx.y, fl = 0.94 + 0.06 * sin(uTime * 6.3 + vLife.z * 40.0 + vLocal.z * 5.0) * sin(uTime * 2.9 + vLocal.z * 17.0);
    float hoop = 0.72 + 0.28 * smoothstep(0.05, 0.4, abs(fract(v * 5.5) - 0.5) * 2.0);
    if (vTx.z > 0.8) reflectedLight.indirectDiffuse += vec3(1.0, 0.6, 0.27) * (0.8 + 1.4 * fc * fc) * (1.0 - smoothstep(0.52, 0.55, abs(v)) * 0.9) * on * fl * 1.3;
    else reflectedLight.indirectDiffuse += (vec3(0.42, 0.016, 0.006) * (0.4 + 0.6 * fc) * (1.0 - 0.55 * v * v) + vec3(0.95, 0.15, 0.03) * pow(fc, 3.0) * exp(-(v + 0.1) * (v + 0.1) * 2.2) + vec3(1.0, 0.45, 0.14) * 1.2 * pow(fc, 12.0) * exp(-(v + 0.18) * (v + 0.18) * 6.0)) * hoop * on * fl * 1.3;
  } else if (vLife.w == 2.0) {
    vec3 lp = vLocal, nL = normalize(cross(dFdx(lp), dFdy(lp)));
    if (dot(nL, vec3(1.0)) != dot(nL, vec3(1.0))) nL = vec3(0.0, 1.0, 0.0);
    bool inside = abs(lp.x) < ${(CABIN.W / 2 - 0.012).toFixed(3)} && lp.z > ${CABIN.z0.toFixed(2)} && lp.z < ${CABIN.z1.toFixed(2)} && lp.y < ${(CABIN.ye + 0.75).toFixed(2)} && lp.y > 0.55;
    vec3 E = vec3(0.0);
    for (int i = 0; i < 2; i++) {
      vec3 d = vec3(0.0, 2.33, i == 0 ? -1.7 : 0.95) - lp;
      float r2 = dot(d, d) + 0.05;
      float nl = vPart == 78.0 ? 0.55 + 0.45 * abs(d.x) / sqrt(r2) : saturate(dot(nL, d) / sqrt(r2)) * 0.85 + 0.15;
      E += vec3(1.0, 0.56, 0.24) * nl / r2;
    }
    if (vPart == 78.0) reflectedLight.indirectDiffuse += diffuseColor.rgb * E * (0.7 + 0.6 * btPaper) * on * 1.05;
    else if (inside && vPart != 73.0) reflectedLight.indirectDiffuse += diffuseColor.rgb * E * on * 0.8;
    // under the eaves: the nearest lantern of the row on this side
    float sx = lp.x < 0.0 ? -1.5 : 1.5;
    if (!inside && lp.y > 0.2) {
      vec3 S = vec3(0.0);
      for (int i = 0; i < 5; i++) {
        float lz = i == 0 ? -3.2 : (i == 1 ? -1.6 : (i == 2 ? 0.0 : (i == 3 ? 1.6 : 2.95)));
        vec3 d = vec3(sx, 2.46, lz) - lp; float r2 = dot(d, d) + 0.04;
        S += vec3(1.0, 0.2, 0.06) * (saturate(dot(nL, d) / sqrt(r2)) * 0.9 + 0.1) / r2;
      }
      if (vPart != 58.0 && vPart != 79.0 || nL.y < 0.2) reflectedLight.indirectDiffuse += diffuseColor.rgb * S * on * 0.16;
    }
  }
}
#endif
`;
