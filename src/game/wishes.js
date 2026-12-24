// What the people of the town ask for, one at a time, in the order the town comes back to life. Each is one person's
// wish in their own words; there is no task list behind it. The people are the town's own (residents.js: 's13.2' is
// the third of the family in s13; 'lu.0' the first of the Lu family of GUESTS).
//
// id, q: the quarter it belongs to in the chronicle; title: what the chronicle calls it
// by: who asks, the first of these who is about (else anyone of that age); say, thanks: what they say, asking and after
// up: what they say once the building stands and is still dark (STEP.lamp for anyone who has no words of their own)
// kind: light | build | upgrade | boat | net | lantern | festival | people | lamps | finale
// sites: the buildings it is about; link: a new building has to carry the light to them; way: 'boat', lit from the boat
// piece, tier: what is to be built or raised; hire: whoever asked goes to work there
// when(s), test(s) -> [so far, needed], can(s): false when the town as it stands has no way to do it (then it is let go)
// reward: goods; gift: what happens in the town (boat: a cargo boat comes with this good; opens: this house takes down
// its shutters and trades; tree: one planted by each of these doors)
import { QUARTERS, NEAR_BANK, FAR_BANK } from './quarters.js';

const Q = Object.fromEntries(QUARTERS.map((q) => [q.id, q.sites]));
const BY_BOAT = ['s0', 's1', 's28'];
const light = (sites) => ({ kind: 'light', sites, test: (s) => [s.lit(sites), s.standing(sites)] });
const carry = (sites) => ({ kind: 'build', piece: 'house', sites, link: true, test: (s) => [s.open(sites) || !s.standing(sites) ? 1 : 0, 1] });
const put = (piece) => ({ kind: 'build', piece, test: (s) => [s.stands(piece), 1] });
const hold = (id) => ({ kind: 'festival', festival: id, when: (s) => s.unlocked('fest:' + id), test: (s) => [s.festivals.has(id) ? 1 : 0, 1] });

export const WISHES = [
  // -------------------------------------------------------------- the first night
  {
    id: 'door', q: 'landing', ...light(['s8']), by: ['s8.0'],
    title: { zh: '邵家的门灯', en: "The Shaos' lanterns" },
    say: { zh: '那间就是我们家，你把灯笼点上，我们好进门。', en: "That one's ours. Light the lanterns and we'll go in." },
    thanks: { zh: '到家了。', en: "We're home." },
  },
  {
    id: 'street', q: 'landing', ...light(Q.landing), by: ['s8.1', 's7.1', 'adult'],
    title: { zh: '渡口的灯', en: 'Lamps along the landing' },
    say: { zh: '邻居的船就跟在我们后面，麻烦你把这一路的灯都点上，他们好认门。', en: 'The neighbours are coming in behind us. Could you light the rest of the street, so they can find their doors?' },
    thanks: { zh: '桥两头都亮了，人也到齐了。', en: "Both ends of the bridge are lit, and everybody's in." },
  },
  {
    id: 'lu', q: 'stage', ...carry(Q.stage), by: ['lu.0'],
    title: { zh: '陆家的屋', en: 'A house for the Lus' },
    say: { zh: '我们姓陆，在这儿还没有屋，桥头那块空地让我们住下吧，灯也好从我家门口传到戏台那边去。', en: "We're the Lus, and we've nowhere to live yet. Could we have that gap by the bridge? The light could pass our door on its way to the stage." },
    up: { zh: '屋是有了，就是里头黑着，谁也不肯头一个进去。', en: "We have a house! It's pitch dark inside, though, and nobody will go in first." },
    thanks: { zh: '行李还没解开，灯倒先亮了。', en: "The lamps are lit and we haven't even unpacked." },
  },
  {
    id: 'stage', q: 'stage', ...light(Q.stage), by: ['lu.2', 'elder'],
    title: { zh: '戏台里的灯', en: 'Lamps in Stage Lane' },
    say: { zh: '戏台就在西边，我年轻时候在台下看过戏，你带着灯往那边走走吧。', en: 'The stage is just west of here. I saw a play there when I was young. Take the light that way, would you?' },
    thanks: { zh: '还是那个台子，一点没变。', en: "The same old stage. It hasn't changed at all." },
  },

  // -------------------------------------------------------------- the first days
  {
    id: 'timber', q: 'stage', ...put('timber'), by: ['lu.0', 'adult'], hire: true,
    title: { zh: '木行', en: 'A timber yard' },
    say: { zh: '我扛过二十年木头，镇上要是开一爿木行，我就不用再出门寻活了。', en: "I hauled timber for twenty years. If the town had a yard, I wouldn't have to go away for work." },
    up: { zh: '木头都码好了，可这黑灯瞎火的，船找不着门。', en: "The wood's all stacked. But no boat will find us in the dark." },
    thanks: { zh: '我托人带了口信，山里的木船这就下来。', en: "I've sent word up to the hills. There's a timber boat on its way down." },
    reward: { brick: 8 }, gift: { boat: 'wood' },
  },
  {
    id: 'yu', q: 'gallery', ...carry(Q.gallery), by: ['yu.1'],
    title: { zh: '俞家的屋', en: 'A house for the Yus' },
    say: { zh: '我们从湖州摇船来的，廊棚东头还有块空地，屋起在那里，东廊就接得上灯了。', en: "We've rowed all the way from Huzhou. There's a plot past the east end of the covered walk, and from there the light would reach East Gallery." },
    up: { zh: '灯笼我都挂上了，就差你那点火。', en: "I've hung the lanterns myself. All they want is your flame." },
    thanks: { zh: '总算不用睡在船上了。', en: 'No more sleeping in the boat.' },
  },
  {
    id: 'gallery', q: 'gallery', ...light(Q.gallery), by: ['yu.0', 'adult'],
    title: { zh: '东廊的灯', en: 'Lamps in East Gallery' },
    say: { zh: '隔壁三家的门都关着，你把灯点上，他们远远看见了就会回来。', en: "The three doors next to ours are all shut. Light their lamps, and they'll see it from wherever they are and come back." },
    thanks: { zh: '汪家的船先到了，门板一卸，布庄明早就开张。', en: "The Wangs are in already. They've got the shutters down, and the cloth shop opens in the morning." },
    reward: { wood: 10, brick: 6 }, gift: { opens: 's20', trade: 'cloth' },
  },
  {
    id: 'wharf', q: 'gallery', ...put('wharf'), by: ['s21.0', 'adult'], hire: true,
    title: { zh: '渔家埠头', en: 'A wharf for the boats' },
    say: { zh: '人回来得多，米缸见底也快，修个埠头吧，我天不亮就去下网。', en: "The more people come home, the faster the rice jar empties. Build a wharf and I'll have my nets out before it's light." },
    up: { zh: '网晾上了，我天不亮就下水，门口总得有盏灯。', en: "The nets are up to dry. I go out before dawn, so I'll want a light at the door." },
    thanks: { zh: '头一网的鱼，先送到你船上。', en: "The first catch goes to your boat." },
    reward: { rice: 16 },
  },
  {
    id: 'bow', q: 'pagoda', kind: 'boat', by: ['s9.2', 'elder'], when: (s) => s.quarter('gallery') || s.quarter('south'), test: (s) => [s.has('boatlight') ? 1 : 0, 1],
    title: { zh: '船头的灯', en: 'A lantern on the bow' },
    say: { zh: '去塔下的路早断了，水路还通，你在船头挂盏灯，沿岸的人家一过就点得着。', en: "The path to the pagoda's long gone, but the water still goes there. Hang a lantern on your bow and you can light the houses as you pass." },
    thanks: { zh: '挂低一点，照得着水。', en: 'Hang it low, so it lights the water.' },
  },
  {
    id: 'below', q: 'pagoda', ...light(BY_BOAT), way: 'boat', by: ['s6.0', 'adult'], when: (s) => s.has('boatlight'),
    title: { zh: '塔下的人家', en: 'The houses below the pagoda' },
    say: { zh: '我阿哥文卿一家住在塔下，好几年没音信了，你的船从他门前过一过吧。', en: "My brother Wenqing lives below the pagoda, and I haven't heard from him in years. Would you row past his door?" },
    thanks: { zh: '他托人带了包茶叶来，还说有一船便宜的砖瓦要下来。', en: "He's sent me some tea. He says there's a boat of brick coming down, going cheap." },
    gift: { boat: 'brick' },
  },
  {
    id: 'kiln', q: 'gallery', ...put('kiln'), by: ['s22.0', 'adult'], hire: true,
    title: { zh: '窑', en: 'A kiln' },
    say: { zh: '我只会一样手艺，就是守窑，在镇边上搭一座，砖瓦我来烧。', en: "I only know one trade, and it's minding a kiln. Put one at the edge of town and I'll fire your brick and tile." },
    up: { zh: '窑搭好了，头一把火该你来点。', en: "The kiln's built. The first fire ought to be yours." },
    thanks: { zh: '火一点上，我夜里就不敢睡了。', en: "Now it's lit I won't dare sleep." },
    reward: { wood: 12 },
  },
  {
    id: 'jiang', q: 'south', ...carry(NEAR_BANK), by: ['jiang.0'],
    title: { zh: '蒋家的屋', en: 'A house for the Jiangs' },
    say: { zh: '我娘子快要生了，走不动远路，南浜口上让我们落个脚吧，灯也能往浜里传。', en: "My wife's near her time and can't travel any further. Could we settle at the mouth of the creek? The light would carry on up from there." },
    up: { zh: '她总算能坐下了，点个亮吧，说不定就是今晚。', en: "She's sitting down at last. Could we have some light? It may be tonight." },
    thanks: { zh: '她说就是这里，哪儿也不去了。', en: "She says this is the place, and she's not moving again." },
  },
  {
    id: 'creek', q: 'south', ...light(NEAR_BANK), by: ['s9.2', 'elder'],
    title: { zh: '南浜西岸的灯', en: 'Lamps up the creek' },
    say: { zh: '往浜里走还有几家黑着，施家阿婆眼睛不好，你先给她家点上。', en: "There are houses still dark up the creek. Old Granny Shi can't see well, so do hers first." },
    thanks: { zh: '她在门口站了好一会儿，说认得这个光。', en: 'She stood at her door a good while. She said she knew that light.' },
    reward: { wood: 10, brick: 10 },
  },
  {
    id: 'storey', q: 'stage', kind: 'upgrade', piece: 'house', tier: 2, home: 'lu', by: ['lu.2', 'elder'], test: (s) => [s.raised('house', 2), 1], can: (s) => s.canRaise('house', 2),
    title: { zh: '加一层楼', en: 'Another floor' },
    say: { zh: '两个小的挤一张床，夜里你踢我我踢你，屋上再加一层吧。', en: 'The little ones share a bed and kick each other all night. Could the house have another floor?' },
    thanks: { zh: '楼上看得见河，他们又抢起窗边的位子来了。', en: "You can see the river from up there. Now they're fighting over the window." },
  },
  {
    id: 'bridge', q: 'south', ...carry(FAR_BANK), piece: 'bridge', by: ['s13.2', 'elder'],
    title: { zh: '南浜的桥', en: 'A bridge on the creek' },
    say: { zh: '范家阿婆的屋就在对岸，我们小时候天天在一处，你搭座桥让灯过去，她看见了就会回来。', en: "Granny Fan's house is just across the water. We were girls together. Build a bridge for the light to cross, and when she sees it she'll come home." },
    up: { zh: '桥通了，我不敢摸黑过，你照一照，我就去敲她的门。', en: "The bridge is up, but I can't cross it in the dark. Light it for me and I'll go and knock on her door." },
    thanks: { zh: '我自己走过去的，一步都没歇。', en: "I walked across on my own, and I didn't stop once." },
  },
  {
    id: 'far', q: 'south', ...light(FAR_BANK), by: ['s13.3', 'child'],
    title: { zh: '对岸四家', en: 'The four across the creek' },
    say: { zh: '对岸范家也有个囡囡，跟我一样的名字，她家灯亮了，我就有伴了。', en: "There's a girl called Nannan over there too, the same as me. If her lamps were lit I'd have someone to play with." },
    thanks: { zh: '她说要在两家门口各种一棵树。', en: 'She wants us to plant a tree at each of our doors.' },
    gift: { tree: 'willow', at: ['s13', 's16'] },
  },
  {
    id: 'teahouse', q: 'stage', ...put('shop'), by: ['s2.0', 'adult'], hire: true, when: (s) => s.unlocked('shop'),
    title: { zh: '一爿新茶楼', en: 'A new teahouse' },
    say: { zh: '戏一散场，客人连个坐的地方都没有，再开一爿茶楼，我去跑堂。', en: "When the play lets out there's nowhere to sit. Open another teahouse and I'll wait on the tables." },
    up: { zh: '水都烧开了，灯一亮，戏台那边的人就过来了。', en: "The kettle's boiling. Once the lamps are on, they'll come over from the stage." },
    thanks: { zh: '里面坐，头一壶算我的。', en: "Come in, sit down. The first pot's on me." },
    reward: { silver: 8 },
  },

  // -------------------------------------------------------------- farther out
  {
    id: 'pagoda', q: 'pagoda', kind: 'build', piece: 'house', sites: ['s26'], link: true, by: ['s28.2', 'elder'], when: (s) => s.lit(BY_BOAT) > 0, test: (s) => [s.lit(['s26']), s.standing(['s26'])],
    title: { zh: '塔上的灯', en: 'The pagoda' },
    say: { zh: '塔离水太远，船上的灯照不到，你在塔边上起间屋，灯就过得去了。', en: "The pagoda's too far back for a boat to light. Put a house up beside it, and the light can get across." },
    thanks: { zh: '夜里行船的，老远就看得见家了。', en: "Now they'll see home from miles down the river." },
  },
  {
    id: 'catch', q: 'gallery', kind: 'net', by: ['s21.0', 'adult'], when: (s) => s.has('boat'), test: (s) => [s.notes.catch || 0, 1],
    title: { zh: '撒一网', en: 'Cast a net' },
    say: { zh: '你天天在船上，也不撒一网，鱼都要笑你了。', en: 'You are out in that boat every day and never cast a net. The fish are laughing at you.' },
    thanks: { zh: '手势还行，比我头一回强。', en: 'Not bad. Better than my first try.' },
    reward: { rice: 12 },
  },
  {
    id: 'fields', q: 'fields', ...light(Q.fields), way: 'boat', by: ['s14.0', 'adult'], when: (s) => s.has('boatlight'),
    title: { zh: '田里的人家', en: 'The farmhouses' },
    say: { zh: '北河边的周家，南浜尽头的戴家兄弟，都是种田的好手，你摇船过去，或者放盏河灯，让水把火带到他们门口。', en: 'The Zhous up the north canal and the Dai brothers at the end of the creek are the best farmers we had. Row out to them, or set a lantern on the water and let it carry the flame to their doors.' },
    thanks: { zh: '他们已经下田了，说今年有新米吃。', en: "They're out in the paddies already. They say there'll be new rice this year." },
    reward: { rice: 20 },
  },
  {
    id: 'dye', q: 'south', ...put('dye'), by: ['s17.1', 'adult'], hire: true, when: (s) => s.unlocked('dye'),
    title: { zh: '染坊', en: 'A dye works' },
    say: { zh: '我在苏州染过十年布，南浜的水清，在这里开间染坊正好。', en: "I dyed cloth in Suzhou for ten years. The creek runs clean, so this would be a good place for a dye works." },
    up: { zh: '染缸都满了，就是太暗，我分不出蓝和黑。', en: "The vats are full, but in this dark I can't tell blue from black." },
    thanks: { zh: '蓝布晾出来，你在桥上就看得见。', en: "You'll see the blue cloth from the bridge." },
    reward: { silver: 10 },
  },
  {
    id: 'adrift', q: 'south', kind: 'lantern', by: ['s13.2', 'elder'], when: (s) => s.quarter('south'), test: (s) => [s.notes.riverMax || 0, 20],
    title: { zh: '二十盏河灯', en: 'Twenty on the water' },
    say: { zh: '我老头子在这条河上摇了一辈子船，今晚替我给他放二十盏灯吧。', en: 'My old man rowed this river all his life. Set twenty lanterns on the water for him tonight, would you?' },
    thanks: { zh: '他看见了。', en: "He'll have seen them." },
  },

  // -------------------------------------------------------------- toward a thousand
  {
    id: 'yuanxiao', q: 'pagoda', ...hold('yuanxiao'), by: ['s3.0', 'adult'], when: (s) => s.unlocked('fest:yuanxiao') && s.all,
    title: { zh: '元宵灯会', en: 'The Lantern Festival' },
    say: { zh: '灯会停了好多年，我扎的兔子灯还压在箱底，今年办一回吧。', en: "There hasn't been a Lantern Festival in years, and my rabbit lamps are still packed in a chest. Let's hold one." },
    thanks: { zh: '兔子灯一盏都没剩下，叫小囡们抢光了。', en: "There isn't a rabbit lamp left. The children took every one." },
  },
  {
    id: 'thousand', q: 'river', kind: 'lamps', by: ['s10.2', 'child'], when: (s) => s.all, test: (s) => [s.peak, 1000], aloud: true,
    title: { zh: '一千盏灯', en: 'A thousand lamps' },
    say: { zh: '我每天夜里数灯，先生说从前有一千盏，我还没数到过。', en: "I count the lamps every night. Teacher says there used to be a thousand. I've never got that far." },
    thanks: { zh: '过节那晚，整整一千盏！我数了三遍。', en: 'The night of the festival there were a thousand! I counted three times.' },
  },

  // -------------------------------------------------------------- the end, as soon as the river is ready for it
  {
    id: 'river', q: 'river', kind: 'finale', by: ['s9.2', 'elder'], when: (s) => s.finaleReady, test: (s) => [s.notes.finale || 0, 1],
    title: { zh: '满河的灯', en: 'The whole river' },
    say: { zh: '我八岁那年，有一夜整条河都是灯，我想再看一回。', en: 'When I was eight there was a night the whole river was lit. I would like to see it once more.' },
    thanks: { zh: '就是这样，那年就是这样的。', en: "That's it. That's just how it was." },
  },

  // -------------------------------------------------------------- the town grows
  {
    id: 'peach', q: 'gallery', ...put('peach'), by: ['s21.1', 'adult'], when: (s) => s.unlocked('peach'),
    title: { zh: '一棵桃树', en: 'A peach tree' },
    say: { zh: '我家两个囡囡没见过桃花，你在镇上种一棵吧。', en: 'My two girls have never seen peach blossom. Would you plant a tree?' },
    thanks: { zh: '她们天天要去数花苞。', en: 'They go and count the buds every day.' },
  },
  {
    id: 'embroidery', q: 'gallery', ...put('embroidery'), by: ['yu.1', 'adult'], hire: true, when: (s) => s.unlocked('embroidery'),
    title: { zh: '绣庄', en: 'An embroidery house' },
    say: { zh: '绣花最要紧是光，给我一间临水的亮屋子，我就把绣庄开起来。', en: "What embroidery needs is light. Give me a bright room on the water and I'll open a workshop." },
    up: { zh: '线都理好了，没有灯，我一针也不敢下。', en: "My threads are all laid out. I won't put in a stitch until there's light." },
    thanks: { zh: '头一件，给你绣个荷包。', en: "The first thing I'll make is a purse for you." },
    reward: { silver: 10 },
  },
  {
    id: 'cousins', q: 'stage', kind: 'people', piece: 'house', by: ['lu.1', 'adult'], when: (s) => s.quarter('stage') && s.quarter('gallery'), test: (s, from) => [Math.max(0, s.homes - (from ?? s.homes)), 3], from: (s) => s.homes, guests: ['tang', 'zhu', 'jin'],
    title: { zh: '三户新来的', en: 'Three more families' },
    say: { zh: '我阿姐一家听说这里亮了灯，也想搬来，还有两家跟着她。', en: "My sister's heard the lamps are lit here and wants to come. There are two more families with her." },
    up: { zh: '那是我阿姐的船，正找门呢，给她照一照。', en: "That's my sister's boat coming in. Put a light on, so she can see which door." },
    thanks: { zh: '阿姐就住隔壁街，天天过来借盐。', en: "My sister's one street over. She's round every day to borrow salt." },
    gift: { boat: 'wood' },
  },
  {
    id: 'duanwu', q: 'south', ...hold('duanwu'), by: ['s18.0', 'adult'],
    title: { zh: '端午龙舟', en: 'The dragon boat' },
    say: { zh: '龙舟在我家棚里搁了六年，桐油都刷了两遍，让它下水吧。', en: "The dragon boat's been in my shed six years. I've oiled it twice. Let's put it in the water." },
    thanks: { zh: '就差半个船头，明年再比。', en: "Half a boat's length in it. We'll race again next year." },
    reward: { wood: 16, brick: 10 },
  },
  {
    id: 'covered', q: 'south', kind: 'upgrade', piece: 'bridge', tier: 3, by: ['s19.2', 'elder'], when: (s) => s.unlocked('bridge3') && s.unlocked('bridge2'), test: (s) => [s.raised('bridge', 3), 1], can: (s) => s.canRaise('bridge', 3),
    title: { zh: '一座廊桥', en: 'A covered bridge' },
    say: { zh: '落雨天过桥，我最怕脚下滑，给桥加个顶吧。', en: "I'm always afraid of slipping on the bridge when it rains. Couldn't one of them have a roof?" },
    thanks: { zh: '现在落雨我也去，坐在桥上听。', en: 'Now I go when it rains, and sit there and listen.' },
    reward: { wood: 14, brick: 14 }, gift: { boat: 'brick' },
  },
  {
    id: 'mansion', q: 'south', kind: 'upgrade', piece: 'house', tier: 4, home: 's16', by: ['s16.0', 'adult'], when: (s) => s.unlocked('house4'), test: (s) => [s.raised('house', 4), 1], can: (s) => s.canRaise('house', 4),
    title: { zh: '一个院子', en: 'A courtyard' },
    say: { zh: '一家三代，年夜饭要分两桌吃，有个院子就坐得下了。', en: "There are three generations of us, and we eat New Year's supper in two sittings. With a courtyard we could all sit down together." },
    thanks: { zh: '今年一桌就坐下了，还空着个位子，给你留的。', en: "We all fit round one table this year. There's a chair over. It's yours." },
    reward: { wood: 12, brick: 8 },
  },
  {
    id: 'pavilion', q: 'fields', ...put('pavilion'), by: ['s29.2', 'elder'], when: (s) => s.unlocked('pavilion') && s.quarter('fields'),
    title: { zh: '歇脚的亭子', en: 'Somewhere to sit' },
    say: { zh: '从田里走到镇上，半路连个歇脚的地方都没有，起座亭子吧。', en: "It's a long walk in from the fields, with nowhere to sit down on the way. A pavilion would do it." },
    up: { zh: '亭子起得真好，夜里也给走路的人留盏灯吧。', en: "It's a fine pavilion. Leave a lamp in it for whoever's out walking at night." },
    thanks: { zh: '我坐了一下午，忘了要去镇上做什么。', en: "I sat there all afternoon and forgot what I'd come in for." },
  },
  {
    id: 'zhongqiu', q: 'pagoda', ...hold('zhongqiu'), by: ['s0.1', 'adult'],
    title: { zh: '中秋赏月', en: 'The Mid-Autumn moon' },
    say: { zh: '月亮升到塔顶上最好看，中秋那晚，叫大家一起出来看吧。', en: "The moon's at its best when it comes up over the pagoda. Let's have everybody out to see it at Mid-Autumn." },
    thanks: { zh: '月饼切了一百多块，一块都没剩。', en: 'We cut more than a hundred slices of mooncake, and there are none left.' },
    reward: { brick: 24, silver: 10 },
  },
  {
    id: 'arch', q: 'pagoda', ...put('arch'), by: ['s1.0', 'adult'], when: (s) => s.unlocked('arch'),
    title: { zh: '镇口的牌坊', en: 'An arch at the edge of town' },
    say: { zh: '过路的船总问我这是什么镇，立座牌坊，省得我一遍遍讲。', en: 'Every boat that passes asks me what town this is. Put up an arch, and I can stop telling them.' },
    up: { zh: '立起来了，就是天一黑谁也看不见。', en: "It's up! But after dark nobody can see it." },
    thanks: { zh: '现在他们改问牌坊上的字怎么念了。', en: 'Now they ask me how to read it.' },
  },
  {
    id: 'chuxi', q: 'fields', ...hold('chuxi'), by: ['s11.0', 'adult'],
    title: { zh: '除夕', en: "New Year's Eve" },
    say: { zh: '今年人都回来了，除夕夜多放几挂鞭炮吧。', en: "Everybody's home this year. Let's have plenty of firecrackers on New Year's Eve." },
    thanks: { zh: '小囡都守到半夜，没一个肯睡。', en: 'The children sat up past midnight, every one of them.' },
  },
];

// what the same person says when only part of it is left
export const STEP = {
  // it stands, and is still dark
  lamp: { zh: '起好了，就等你来点灯。', en: "It's up. All it needs now is a light." },
  // the light has stopped at a gap
  gap: { zh: '灯到这里就断了，中间得再有间屋，才传得过去。', en: 'The light stops here. It needs another house in between to carry it on.' },
};
