// The town's quarters: groups of the old town's buildings that are lit together. A quarter is complete when every one
// of its buildings burns; what it opens (pieces, storeys, festivals) comes with the people who move back into it.
import { PIECES } from '../town/pieces/index.js';

export const QUARTERS = [
  { id: 'landing', zh: '渡口', en: 'The Landing', subZh: '老桥两头的人家', subEn: 'The old bridge and the houses at either end of it', sites: ['s8', 's7', 's6', 's25', 's11', 's10', 's9'] },
  { id: 'stage', zh: '戏台里', en: 'Stage Lane', subZh: '桥西，一直到水上戏台', subEn: 'West of the bridge, as far as the water stage', sites: ['s5', 's4', 's3', 's2', 's32', 's23', 's24'] },
  { id: 'gallery', zh: '东廊', en: 'East Gallery', subZh: '廊棚东头的三家', subEn: 'Three houses past the end of the covered walk', sites: ['s20', 's21', 's22'] },
  { id: 'south', zh: '南浜', en: 'South Creek', subZh: '南浜两岸的八户人家', subEn: 'Eight houses on the two banks of the creek', sites: ['s12', 's13', 's14', 's15', 's16', 's17', 's18', 's19'] },
  { id: 'pagoda', zh: '塔下', en: 'Under the Pagoda', subZh: '宝塔，还有塔下的三户', subEn: 'The pagoda and the three houses below it', sites: ['s0', 's1', 's26', 's28'] },
  { id: 'fields', zh: '田家', en: 'The Farmsteads', subZh: '田里的三户，水边的凉亭', subEn: 'Three farmhouses, and a pavilion by the water', sites: ['s27', 's29', 's30', 's31'] },
];
export const NEAR_BANK = ['s12', 's13', 's14', 's15'];
export const FAR_BANK = ['s16', 's17', 's18', 's19'];

// what comes with each quarter once it is lit
export const UNLOCKS = {
  stage: { pieces: ['shop'], tiers: ['house3'], festivals: [] },
  gallery: { pieces: ['pavilion', 'peach', 'plum'], tiers: ['bridge2'], festivals: [] },
  south: { pieces: ['dye', 'embroidery'], tiers: [], festivals: ['duanwu'] },
  pagoda: { pieces: ['arch', 'osmanthus'], tiers: ['house4'], festivals: ['zhongqiu', 'yuanxiao'] },
  fields: { pieces: ['pagoda', 'stage'], tiers: ['bridge3'], festivals: ['chuxi'] },
};
for (const p of PIECES) if (p.after) UNLOCKS[p.after].pieces.push(p.id);
export const GATE = {};
for (const [q, U] of Object.entries(UNLOCKS)) for (const id of [...U.pieces, ...U.tiers, ...U.festivals.map((f) => 'fest:' + f)]) GATE[id] = q;
export const NEED = {
  stage: { zh: '戏台里亮了以后', en: 'Once Stage Lane is lit' },
  gallery: { zh: '东廊亮了以后', en: 'Once East Gallery is lit' },
  south: { zh: '南浜亮了以后', en: 'Once South Creek is lit' },
  pagoda: { zh: '塔下亮了以后', en: 'Once the pagoda is lit' },
  fields: { zh: '田家亮了以后', en: 'Once the farmsteads are lit' },
};

// old(): a town on the layout from before the quarters: its buildings are numbered otherwise, and all of it burns
export function createQuarters({ town, isLit, old = () => false }) {
  const done = new Set();
  return {
    done,
    isDone: (id) => done.has(id),
    // a house taken down no longer counts; a quarter once lit stays lit
    view(Q) {
      if (old()) return { id: Q.id, zh: Q.zh, en: Q.en, sites: [], lit: Q.sites.length, total: Q.sites.length, done: true };
      const sites = Q.sites.filter((id) => town.byId(id));
      return { id: Q.id, zh: Q.zh, en: Q.en, sites, lit: sites.filter(isLit).length, total: sites.length, done: done.has(Q.id) };
    },
    list() { return QUARTERS.map((Q) => this.view(Q)); },
    // the quarters completed since last asked. burnt(id): has every lamp of that building caught?
    check(burnt = () => true) {
      const out = [];
      for (const Q of QUARTERS) {
        if (done.has(Q.id)) continue;
        const v = this.view(Q);
        if (v.lit < v.total || !v.sites.every(burnt)) continue;
        done.add(Q.id);
        out.push({ ...v, done: true });
      }
      return out;
    },
  };
}
