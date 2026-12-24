// The words of the interface in both languages, and how numbers and hours are said in each.


export const RING = 92, RING_S = 64;
const SHICHEN = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
export const TERMS = [['清明', 'Qingming'], ['小暑', 'Lesser Heat'], ['白露', 'White Dew'], ['大雪', 'Great Snow']];
export const SEASONS = [['春', 'Spring'], ['夏', 'Summer'], ['秋', 'Autumn'], ['冬', 'Winter']];
export const WEATHER = [['clear', '晴', 'Clear'], ['rain', '雨', 'Rain'], ['mist', '雾', 'Mist'], ['snow', '雪', 'Snow']];
export const RES = ['rice', 'wood', 'brick', 'silver'];
export const CATS = ['home', 'trade', 'way', 'landmark', 'plant'];
export const CAT_ICON = { home: 'home', trade: 'trade', way: 'bridge', landmark: 'pagoda', plant: 'plant' };
export const FEST_ICON = { yuanxiao: 'skylantern', duanwu: 'dragonboat', zhongqiu: 'mooncake', chuxi: 'firecracker' };

const CN = '〇一二三四五六七八九';
export function cnNum(n) {
  n = Math.floor(n);
  if (n < 10) return CN[n];
  if (n < 20) return '十' + (n % 10 ? CN[n % 10] : '');
  if (n < 100) return CN[Math.floor(n / 10)] + '十' + (n % 10 ? CN[n % 10] : '');
  return String(n);
}
export function shichen(h) { return SHICHEN[Math.floor(((h + 1) % 24) / 2)]; }
export const clock = (h, lang) => {
  const H = Math.floor(h), M = Math.floor((h % 1) * 60);
  if (lang === 'zh') return `${shichen(h)}时 · ${H}:${String(M).padStart(2, '0')}`;
  const h12 = ((H + 11) % 12) + 1;
  return `${h12}:${String(M).padStart(2, '0')} ${H < 12 ? 'am' : 'pm'}`;
};

export const STR = {
  zh: {
    res: { rice: '米', wood: '木', brick: '砖瓦', silver: '银', people: '人' },
    from: { rice: '渔家与稻田', wood: '木行', brick: '窑', silver: '茶楼、染坊、绣庄', people: '住进新屋的人家' },
    bare: '来多少吃多少，没有余粮；添个埠头渔家就宽裕了', cargo: (g, n, p) => `货船靠岸，${g} ${n} 换银 ${p}`, cargoGo: '去看看', perDay: '每日', lampLabel: '全镇的灯',
    cats: { home: '居', trade: '业', way: '通', landmark: '景', plant: '植' },
    catNames: { home: '民居', trade: '百业', way: '桥路', landmark: '景致', plant: '花木' },
    stripHint: '轻点书签，选一件来造',
    trader: '过路货船', traderMoored: '泊在埠头，用银子换货', traderSoon: '就要开船了', purse: '现有', traderBuy: '买下', traderSold: '卖完了', traderBulk: '整船', traderLeft: (n) => `余${n}`,
    why: { tied: '连着邻家', bridge: '桥随河道', turn: '转不开', bank: '要面水', dark: '先点灯', short: '缺', after: (c) => `${c}后` },
    speed: ['停', '1×', '3×', '定格'], speedTip: ['停下时间', '常速', '三倍速', '把时辰定住'],
    day: (n) => `第${cnNum(n)}日`,
    undo: '撤销', redo: '重做', album: '镇志', photo: '画卷', boat: '摇船', lantern: '河灯',
    sound: '有声', muted: '静音', lang: 'EN',
    hint: '点击河岸，起一座民居',
    blocked: '这里放不下', short: '还缺', locked: (s) => s,
    built: (n) => `起了一座${n}`, removed: (n) => `拆了${n}`, moved: (n) => `${n}挪好了`,
    board: '再点一下，上船', nothingUndo: '没有可撤销的', nothingRedo: '没有可重做的',
    autoFace: '临河的房子会自己朝水', turn: 'R 转向', lanternDay: '等天黑下来，就能放河灯', lanternWater: '点河面放一盏河灯',
    moveTip: '点新的位置放下，Esc 作罢', moveTouch: '点新的位置，再点它放下', moveKeep: '不搬了',
    acts: { details: '详情', upgrade: '升级', move: '移动', rotate: '旋转', retrade: '换业', demolish: '拆除', follow: '跟随', unfollow: '不跟了' },
    refund: '退还', makes: '每日出', lamps: '灯', family: '人家', works: '在此做工', lives: '住着', trade: '营生', doing: '正在', home: '家', work: '做工处',
    tiers: '营造', current: '现在', next: '下一级',
    movein: (f) => `${f}搬进了新屋`, unlock: (n) => `可以造${n}了`,
    chapter: (c) => `${c}`,
    boatKeys: [['row', 'W S', '划船'], ['steer', 'A D', '转向'], ['look', '拖动', '看四周'], ['net', 'F', '撒网'], ['lantern', 'L', '放河灯'], ['ashore', 'Esc', '上岸']],
    beckon: { net: '去摇船，到鱼群那里撒网', lantern: '点河面，放一盏河灯', festival: '节庆备好时，这里会亮起来', festReady: '今晚可以办节庆了，点这里', upgrade: '点「升级」' },
    leave: '上岸', net: '撒网', netFine: '满满一网鱼，换米', netGood: '一网鱼，换米', netMiss: '空网',
    festLeave: '回到镇上', festReady: (n) => `${n}，今晚可办`,
    shoot: '拍下', back: '返回', clean: '隐去', photoKeys: '拖动取景 · 滚轮远近 · 右键转向 · 空格拍下 · H 隐去按钮',
    saved: '已存下', share: '分享', open: '打开',
    hourAria: '时辰，拖动来改',
  },
  en: {
    res: { rice: 'Rice', wood: 'Timber', brick: 'Brick & tile', silver: 'Silver', people: 'Residents' },
    from: { rice: 'fishers and paddies', wood: 'the timber yard', brick: 'the kiln', silver: 'teahouse, dye works, embroidery', people: 'families in new homes' },
    bare: 'eaten as fast as it comes in. A fisher wharf would help', cargo: (g, n, p) => `A cargo boat is in: ${n} ${g.toLowerCase()} for ${p} silver`, cargoGo: 'Go and see', perDay: 'a day', lampLabel: 'Lanterns lit in town',
    cats: { home: 'Homes', trade: 'Trades', way: 'Ways', landmark: 'Sights', plant: 'Trees' },
    catNames: { home: 'Homes', trade: 'Trades', way: 'Bridges & paths', landmark: 'Sights', plant: 'Trees' },
    stripHint: 'Tap a bookmark to choose a piece',
    trader: 'Passing cargo boat', traderMoored: 'Moored at the landing', traderSoon: 'About to cast off', purse: 'You have', traderBuy: 'Buy', traderSold: 'Sold out', traderBulk: 'Boatload', traderLeft: (n) => `${n} left`,
    why: { tied: 'Shares a wall', bridge: 'Set by canal', turn: 'No room', bank: 'Faces the water', dark: 'Light it first', short: 'Need', after: (c) => `After ${c}` },
    speed: ['Pause', '1×', '3×', 'Hold'], speedTip: ['Stop time', 'Normal speed', 'Three times as fast', 'Hold the hour'],
    day: (n) => `Day ${n}`,
    undo: 'Undo', redo: 'Redo', album: 'Chronicle', photo: 'Scroll', boat: 'Boat', lantern: 'Lantern',
    sound: 'Sound', muted: 'Muted', lang: '中文',
    hint: 'Click a canal bank to raise a house',
    blocked: 'No room here', short: 'Short of', locked: (s) => s,
    built: (n) => `${n} going up`, removed: (n) => `${n} taken down`, moved: (n) => `${n} moved`,
    board: 'Again, to go aboard', nothingUndo: 'Nothing to undo', nothingRedo: 'Nothing to redo',
    autoFace: 'On the bank it faces the water by itself', turn: 'R to turn', lanternDay: 'Wait for the dark, then set them down', lanternWater: 'Click the water to float a lantern',
    moveTip: 'Click where it should go, Esc to keep it', moveTouch: 'Tap a new spot, then the house itself', moveKeep: 'Leave it',
    acts: { details: 'Details', upgrade: 'Upgrade', move: 'Move', rotate: 'Rotate', retrade: 'Trade', demolish: 'Demolish', follow: 'Follow', unfollow: 'Stop following' },
    refund: 'Refund', makes: 'Makes daily', lamps: 'Lanterns', family: 'Family', works: 'Works here', lives: 'Lives here', trade: 'Trade', doing: 'Now', home: 'Home', work: 'Works at',
    tiers: 'Tiers', current: 'Now', next: 'Next',
    movein: (f) => `${f} moved in`, unlock: (n) => `${n} unlocked`,
    chapter: (c) => c,
    boatKeys: [['row', 'W S', 'row'], ['steer', 'A D', 'steer'], ['look', 'Drag', 'look around'], ['net', 'F', 'cast the net'], ['lantern', 'L', 'float a lantern'], ['ashore', 'Esc', 'go ashore']],
    beckon: { net: 'Take the boat out and cast where the fish are', lantern: 'Click the water to float a lantern', festival: 'This lights up when a festival is ready', festReady: 'A festival can be held tonight: start it here', upgrade: 'Choose Upgrade' },
    leave: 'Ashore', net: 'Cast', netFine: 'A full net, sold for rice', netGood: 'A catch, sold for rice', netMiss: 'Empty net',
    festLeave: 'Back to town', festReady: (n) => `${n} tonight`,
    shoot: 'Take', back: 'Back', clean: 'Hide', photoKeys: 'Drag to frame · wheel to zoom · right-drag to turn · Space to take · H hides the buttons',
    saved: 'Saved', share: 'Share', open: 'Open',
    hourAria: 'Hour of day, drag to change',
  },
};
