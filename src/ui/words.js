// The words of the new pieces of interface, side by side in both languages.
import { TOUCH } from './parts.js';

export const W = {
  zh: {
    guide: '按住，从灯笼上划过去',
    guideMore: '接着点旁边那家',
    guideKind: { bridge: '把灯火带过桥去', stage: '把戏台点亮', pagoda: '把宝塔点亮', corridor: '顺着廊子点过去' },
    byDay: '天还亮着，拿起灯火，天就黑下来', flame: '灯火', flameDown: '放下灯火', scroll: '营造', scrollUp: '收起',
    clock: '时辰', goods: '家当',
    // what a thing is, said once as it arrives
    arrive: { counter: '亮着的灯', goods: '家当', shelf: '营造', clock: '时辰', chronicle: '镇志', lanterns: '河灯', photo: '画卷', boat: '摇船', flame: '灯火' },
    far: {
      near: '先把近处的灯点上', water: '隔着水，搭座桥灯才过得去', gap: '中间空着，起间屋灯才传得到', boat: '这里要坐船来点',
    },
    lit: (q) => `${q}的灯都亮了`,
    wishAt: (n) => `去看${n}`, wishGo: '去那里', begin: '开始', later: '先不急',
    lampsOf: '盏', of: (a, b) => `${a} / ${b}`,
    finale: { hint: '点亮一盏', along: '火还在手里，路过的灯都能点', save: '存成图片', share: '分享', back: '回到镇上', name: '给镇子取个名', making: '正在装裱', day: '日', lamps: '盏灯', families: '户人家', people: '口人', wait: '稍等' },
    finaleSay: '满镇的灯都点上了，再从头亮一回吧。',
    tell: { gust: '起风了。一家的灯都点齐，风就吹不灭', river: '河灯漂到门口，把那家的灯点着了' },
  },
  en: {
    guide: TOUCH ? 'Press, and slide across the lanterns' : 'Hold, and sweep across the lanterns',
    guideMore: 'Now the house next door',
    guideKind: { bridge: 'Carry the light over the bridge', stage: 'Now light the stage', pagoda: 'Now light the pagoda', corridor: 'On along the covered walk' },
    byDay: 'Still daylight. Take up the flame and evening comes on', flame: 'Flame', flameDown: 'Put down the flame', scroll: 'Build', scrollUp: 'Roll up',
    clock: 'Hour', goods: 'Stores',
    arrive: { counter: 'Lanterns lit', goods: 'Stores', shelf: 'Build', clock: 'The hour', chronicle: 'Chronicle', lanterns: 'River lanterns', photo: 'Picture', boat: 'Boat', flame: 'Flame' },
    far: {
      near: 'Light the lamps nearer to you first', water: 'Water in the way. A bridge would carry the light', gap: 'Too far to reach. A house in the gap would carry the light', boat: 'You can only light this from a boat',
    },
    lit: () => 'Every lamp is lit',
    wishAt: (n) => `Go to ${n}`, wishGo: 'Go there', begin: 'Begin', later: 'Not yet',
    lampsOf: '', of: (a, b) => `${a} / ${b}`,
    finale: { hint: 'Light one lamp', along: 'The flame is still yours: light what you pass', save: 'Save picture', share: 'Share', back: 'Back to town', name: 'Name your town', making: 'Mounting the scroll', day: 'days', lamps: 'lanterns', families: 'families', people: 'people', wait: 'One moment' },
    finaleSay: 'Every lamp in town is lit. Shall we light them all again, from the first?',
    tell: { gust: 'The wind is up. A house with all its lamps lit keeps them', river: 'The lantern drifted to a door, and lit the house' },
  },
};

// what is seen of a family the evening its lamps are lit. who: whom it needs to be true of them (elder: anyone old;
// granny, grandpa; child; small: a child under six; many: five or more; any)
const SEEN = [
  ['small', '小的在门槛上跌了一跤，没哭', 'The little one tripped on the step and didn\'t cry'],
  ['small', '孩子抱在怀里睡着了', 'The little one is asleep on a shoulder'],
  ['child', '孩子趴在窗口数灯', 'A child at the window, counting lamps'],
  ['child', '孩子跑在最前头', 'The children ran in first'],
  ['child', '墙上还有孩子画的船', 'There\'s still a boat drawn on the wall'],
  ['child', '孩子不肯睡', 'The children won\'t go to bed'],
  ['child', '门边挂着一只纸兔子', 'A paper rabbit hangs by the door'],
  ['granny', '阿婆先去看灶头', 'Grandmother went straight to the stove'],
  ['granny', '阿婆把钥匙缝在衣襟里', 'Grandmother kept the key sewn in her coat'],
  ['granny', '阿婆坐在门口剥豆', 'Grandmother is on the step, shelling beans'],
  ['grandpa', '阿爹还坐那把竹椅', 'Grandfather has his old bamboo chair back'],
  ['grandpa', '阿爹在门口站了很久', 'Grandfather stood at the door a long while'],
  ['elder', '老人摸黑也认得路', 'The old one knew the way in the dark'],
  ['many', '一张桌子坐不下', 'Too many of them for one table'],
  ['many', '一排鞋摆在门口', 'A row of shoes by the door'],
  ['any', '灶上煮着粥', 'There\'s porridge on the stove'],
  ['any', '今晚吃荠菜馄饨', 'Shepherd\'s purse wontons tonight'],
  ['any', '窗纸是新糊的', 'The window paper is new'],
  ['any', '门轴响了三声', 'The door creaked three times'],
  ['any', '水缸里落了花瓣', 'Petals in the water jar'],
  ['any', '船就系在后门', 'Their boat is tied up at the back door'],
  ['any', '燕子窝还在梁上', 'The swallows\' nest is still up in the beam'],
  ['any', '桌上那本历书是前年的', 'The almanac on the table is two years old'],
  ['any', '先把被子抱出来晒', 'The quilts will be out in the morning'],
  ['any', '蓑衣挂回了老钉子', 'The rain cape is back on its old nail'],
  ['any', '酒坛还埋在墙角', 'The wine is still buried by the wall'],
  ['any', '茶已经泡上了', 'The tea is already made'],
  ['any', '猫从屋顶下来了', 'The cat has come down off the roof'],
  ['any', '隔壁送来一碗腌菜', 'Next door sent round a bowl of pickles'],
];
// places nobody lives in
const PLACE = {
  bridge: [['桥上的灯照见了水', 'You can see the water under it now']],
  stage: [['锣一响，戏就开了', 'One stroke of the gong, and the play is on']],
  pagoda: [['塔铃响了', 'The bells on the eaves are ringing']],
  pavilion: [['凳子上有人刻过棋盘', 'Somebody carved a chessboard on the bench']],
  gallery: [['下雨也走得过去', 'You can walk it dry in the rain']],
  temple: [['香炉还是温的', 'The incense burner is still warm']],
  wharf: [['渔网晾在竿上', 'Nets are drying on the poles']],
};
// what can be seen from where the player stands: a tree by the house (in flower when it is), washing upstairs, a shop.
// { trees: species near the door, season 0..3, laundry, shop, tea }
const BLOOM = { peach: [0, '门口的桃花开了', 'The peach by the door is out'], magnolia: [0, '玉兰开了一树', 'The magnolia is all flower'], crab: [0, '海棠开在窗下', 'Crab apple in flower under the window'], osmanthus: [2, '桂花香进了屋', 'You can smell the osmanthus indoors'], maple: [2, '枫叶落在门槛上', 'Maple leaves on the doorstep'], plum: [3, '腊梅开了', 'The wintersweet is out'], wisteria: [0, '紫藤开满了山墙', 'Wisteria all down the gable'] };
const STANDS = { willow: ['门前的柳树还在', 'The willow by the door is still there'], camphor: ['樟树又高了一截', 'The camphor tree has grown'], pomegranate: ['石榴树没有枯', 'The pomegranate tree has lived'], bamboo: ['竹子长到窗口了', 'The bamboo has reached the window'], peach: ['桃树还在门口', 'The peach tree is still by the door'], osmanthus: ['桂花树还在', 'The osmanthus is still there'], maple: ['枫树还在墙边', 'The maple is still by the wall'], wisteria: ['紫藤还攀在山墙上', 'The wisteria still has the gable'], ivy: ['墙上的藤没人剪过', 'Nobody has cut back the ivy'] };
function seenThere(f) {
  if (!f) return [];
  const L = [];
  for (const k of f.trees ?? []) { const b = BLOOM[k]; if (b && b[0] === f.season) L.push([k, b[1], b[2]]); else if (STANDS[k]) L.push([k, ...STANDS[k]]); }
  if (f.laundry) L.push(['laundry', '楼上的衣裳还没收', 'The washing is still out upstairs']);
  if (f.tea) L.push(['tea', '茶炉先点着了', 'The tea stove was lit first']); else if (f.shop) L.push(['shop', '铺板已经卸下来了', 'The shop shutters are down already']);
  return L;
}
const hash = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h >>> 0; };
const recent = [];
const toldOf = new Set();
export function detailOf({ id, people = [], kind, facts = null }) {
  let L;
  if (people.length) {
    // half the time something the player can look up and see for themselves, each kind of it once
    const there = seenThere(facts).filter((q) => !toldOf.has(q[0]));
    if (there.length && hash(id) % 3) { const q = there[(hash(id) >>> 3) % there.length]; toldOf.add(q[0]); return { zh: q[1], en: q[2] }; }
    const has = {
      any: true, many: people.length >= 5, child: people.some((p) => p.stage === 'child' && (p.age ?? 9) >= 5), small: people.some((p) => p.stage === 'child' && (p.age ?? 9) < 6 && (p.age ?? 9) > 1),
      elder: people.some((p) => p.stage === 'elder'), granny: people.some((p) => p.stage === 'elder' && p.sex === 'f'), grandpa: people.some((p) => p.stage === 'elder' && p.sex === 'm'),
    };
    // two times in three something about the people themselves, when there is something to say
    const own = SEEN.filter((s) => s[0] !== 'any' && has[s[0]]), h = hash(id);
    // (and only while there is something not just said of a neighbour: few lines fit a small child, many families have one)
    const fresh = own.filter((s) => !recent.includes(s));
    L = fresh.length && h % 3 ? fresh : SEEN.filter((s) => s[0] === 'any');
    let i = Math.floor(h / 3) % L.length;
    for (let k = 0; k < L.length && recent.includes(L[i]); k++) i = (i + 1) % L.length;
    recent.push(L[i]); if (recent.length > 14) recent.shift();
    return { zh: L[i][1], en: L[i][2] };
  }
  L = PLACE[kind];
  if (!L) return null;
  const p = L[hash(id) % L.length];
  return { zh: p[0], en: p[1] };
}
