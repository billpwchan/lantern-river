// Everything in town that is written: shop boards, wine flags, the characters on lanterns, the boards of the stage.
// Drawn once with a brush font into three sheets.
import * as THREE from 'three';

// shop signs (read right to left, as the old boards do) and the one-character shop flags, in the sign atlas
export const SIGNS = ['茶樓', '酒家', '米行', '布莊', '藥鋪', '南貨', '醬園', '茶館'];
export const FLAGS = ['酒', '茶', '米', '布', '當', '藥', '麵', '油'];
// the bottom row of the sign atlas: 福 for the doors, then what lanterns carry (vVar.x 9-16 on a lantern)
const LANTERN_CHARS = ['福', '沈', '周', '陳', '王', '顧', '吉', '張'];

// the sign atlas: shop boards (512x128 cells, two columns, four rows) over the shop flags (128x384 cells, a row of
// eight), white on black. Drawn once with the page's serif and again when its glyphs have loaded.
let atlas = null;
export function signAtlas() {
  if (atlas) return atlas;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 1024;
  const ctx = cv.getContext('2d');
  atlas = new THREE.CanvasTexture(cv);
  atlas.colorSpace = THREE.NoColorSpace;
  atlas.anisotropy = 8;
  const fam = '"Noto Serif SC Variable", "Songti SC", "STSong", serif';
  const draw = () => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 1024, 1024);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 92px ${fam}`;
    SIGNS.forEach((s, i) => {
      const cx = (i % 2) * 512, cy = Math.floor(i / 2) * 128;
      const ch = [...s].reverse();
      const gap = 512 / (ch.length + 0.9);
      ch.forEach((c, k) => ctx.fillText(c, cx + gap * (k + 0.95), cy + 66));
    });
    ctx.font = `700 104px ${fam}`;
    FLAGS.forEach((c, i) => ctx.fillText(c, i * 128 + 64, 512 + 150));
    // the 福 pasted on doors at New Year, in the cell under the flags (x 0-128, y 896-1024); after it the characters
    // lanterns carry: luck and the households' names
    ctx.font = `700 100px ${fam}`;
    LANTERN_CHARS.forEach((c, i) => ctx.fillText(c, i * 128 + 64, 896 + 66));
    atlas.needsUpdate = true;
  };
  draw();
  document.fonts?.load(`700 92px ${fam}`, SIGNS.join('') + FLAGS.join('') + LANTERN_CHARS.join('')).then(draw).catch(() => {});
  return atlas;
}

// what lanterns carry (vVar.x 1-16), four by four, large enough to be read a few metres from the eye
let lanTex = null;
export function lanternAtlas() {
  if (lanTex) return lanTex;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 1024;
  const ctx = cv.getContext('2d');
  lanTex = new THREE.CanvasTexture(cv);
  lanTex.colorSpace = THREE.NoColorSpace;
  lanTex.anisotropy = 8;
  const fam = '"Noto Serif SC Variable", "Songti SC", "STSong", serif', all = [...FLAGS, ...LANTERN_CHARS];
  const draw = () => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 1024, 1024);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 218px ${fam}`;
    all.forEach((c, i) => ctx.fillText(c, (i % 4) * 256 + 128, Math.floor(i / 4) * 256 + 134));
    lanTex.needsUpdate = true;
  };
  draw();
  document.fonts?.load(`800 218px ${fam}`, all.join('')).then(draw).catch(() => {});
  return lanTex;
}

// the water stage's boards, white on black: its plaque 鏡花水月 (x 0-512, y 0-128), the door boards 出將 and 入相
// (256 x 128 each after it), and its couplets down two columns (128 x 896 each, under the plaque); then down the right
// half (512 x 128 each, from y 128) the trades' boards and the arch's plaque: sign index 13 + their order
const STAGE_TEXT = { plaque: '鏡花水月', doors: ['出將', '入相'], couplet: ['一曲清歌留月色', '滿河燈影動春聲'] };
const BOARDS = ['漁家', '木行', '窯坊', '染坊', '繡莊', '燈河古鎮'];
let stageTex = null;
export function stageAtlas() {
  if (stageTex) return stageTex;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 1024;
  const ctx = cv.getContext('2d');
  stageTex = new THREE.CanvasTexture(cv);
  stageTex.colorSpace = THREE.NoColorSpace;
  stageTex.anisotropy = 8;
  const fam = '"Noto Serif SC Variable", "Songti SC", "STSong", serif';
  const draw = () => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 1024, 1024);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // read from the right, as a plaque is
    ctx.font = `700 96px ${fam}`;
    [...STAGE_TEXT.plaque].reverse().forEach((c, k) => ctx.fillText(c, 64 + k * 128, 66));
    ctx.font = `700 92px ${fam}`;
    STAGE_TEXT.doors.forEach((d, i) => [...d].reverse().forEach((c, k) => ctx.fillText(c, 512 + i * 256 + 64 + k * 128, 66)));
    ctx.font = `700 100px ${fam}`;
    STAGE_TEXT.couplet.forEach((l, i) => [...l].forEach((c, k) => ctx.fillText(c, i * 128 + 64, 128 + k * 128 + 66)));
    ctx.font = `700 92px ${fam}`;
    BOARDS.forEach((b, i) => {
      const ch = [...b].reverse(), gap = 512 / (ch.length + 0.9);
      ch.forEach((c, k) => ctx.fillText(c, 512 + gap * (k + 0.95), 128 + i * 128 + 66));
    });
    stageTex.needsUpdate = true;
  };
  draw();
  const all = STAGE_TEXT.plaque + STAGE_TEXT.doors.join('') + STAGE_TEXT.couplet.join('') + BOARDS.join('');
  document.fonts?.load(`700 96px ${fam}`, all).then(draw).catch(() => {});
  return stageTex;
}
