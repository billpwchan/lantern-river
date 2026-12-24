// The people's names and their own words. Names are those of Jiangnan water towns a century ago (the 太湖 plain:
// 苏州, 嘉兴, 湖州); the lines are hand-written, two for each trade in each season. Nothing here is generated.

// [hanzi, pinyin]
export const SURNAMES = [
  ['沈', 'Shen'], ['陆', 'Lu'], ['顾', 'Gu'], ['钱', 'Qian'], ['朱', 'Zhu'], ['吴', 'Wu'], ['徐', 'Xu'], ['周', 'Zhou'],
  ['孙', 'Sun'], ['姚', 'Yao'], ['蒋', 'Jiang'], ['范', 'Fan'], ['潘', 'Pan'], ['施', 'Shi'], ['金', 'Jin'], ['俞', 'Yu'],
  ['汪', 'Wang'], ['叶', 'Ye'], ['严', 'Yan'], ['唐', 'Tang'], ['费', 'Fei'], ['褚', 'Chu'], ['戴', 'Dai'], ['邵', 'Shao'],
  ['盛', 'Sheng'], ['屠', 'Tu'], ['计', 'Ji'], ['柳', 'Liu'], ['凌', 'Ling'], ['倪', 'Ni'],
];
export const MEN = [
  ['水生', 'Shuisheng'], ['根生', 'Gensheng'], ['阿福', 'Afu'], ['金宝', 'Jinbao'], ['长庚', 'Changgeng'], ['德林', 'Delin'],
  ['永泉', 'Yongquan'], ['荣根', 'Ronggen'], ['林生', 'Linsheng'], ['宝根', 'Baogen'], ['阿四', 'Asi'], ['福生', 'Fusheng'],
  ['炳坤', 'Bingkun'], ['文卿', 'Wenqing'], ['仲良', 'Zhongliang'], ['茂林', 'Maolin'], ['桂生', 'Guisheng'], ['阿虎', 'Ahu'],
  ['友松', 'Yousong'], ['顺泉', 'Shunquan'], ['杏生', 'Xingsheng'], ['伯鸿', 'Bohong'],
];
export const WOMEN = [
  ['秀英', 'Xiuying'], ['杏娥', "Xing'e"], ['月娥', "Yue'e"], ['巧珍', 'Qiaozhen'], ['凤英', 'Fengying'], ['桂芳', 'Guifang'],
  ['菊英', 'Juying'], ['兰芬', 'Lanfen'], ['彩娥', "Cai'e"], ['银娣', 'Yindi'], ['金娣', 'Jindi'], ['阿娟', 'Ajuan'],
  ['素贞', 'Suzhen'], ['美娟', 'Meijuan'], ['翠宝', 'Cuibao'], ['惠芬', 'Huifen'], ['杏芳', 'Xingfang'], ['宝珠', 'Baozhu'],
];
export const BOYS = [['阿宝', 'Abao'], ['小毛', 'Xiaomao'], ['毛头', 'Maotou'], ['阿三', 'Asan'], ['小弟', 'Xiaodi'], ['来福', 'Laifu'], ['阿根', 'Agen'], ['龙官', 'Longguan']];
export const GIRLS = [['囡囡', 'Nannan'], ['小囡', 'Xiaonan'], ['阿珠', 'Azhu'], ['招娣', 'Zhaodi'], ['小凤', 'Xiaofeng'], ['阿莲', 'Alian'], ['巧囡', 'Qiaonan']];
export const OLD_MEN = [['德茂', 'Demao'], ['鸿生', 'Hongsheng'], ['寿康', 'Shoukang'], ['有财', 'Youcai'], ['松年', 'Songnian'], ['庆余', 'Qingyu']];

// what they say, by trade (or stage of life) and season (0 spring, 1 summer, 2 autumn, 3 winter): [zh, en]
export const LINES = {
  fish: [
    [['桃花水一涨，鳜鱼就肥了。', 'When the peach-blossom flood comes in, the mandarin fish fatten.'], ['鸬鹚今朝懒，蹲在船头不肯下水。', "The cormorants are lazy today. They sit on the prow and won't go in."]],
    [['天热，鱼都沉到桥洞底下去了。', 'In this heat the fish all sink down under the bridge arches.'], ['夜里撒网，月亮照在网眼上一闪一闪。', 'I cast at night, and the moon catches in the mesh.']],
    [['秋风起，蟹脚痒。今晚去湖口下蟹簖。', 'Autumn wind, and the crabs get itchy feet. Tonight I set the crab fence at the lake mouth.'], ['白露的鲈鱼送到茶楼，掌柜给的价钱好。', 'Perch at White Dew. The teahouse pays well for them.']],
    [['河面结了薄冰，船要慢慢撑。', "There's thin ice on the canal. You pole slowly."], ['腌了两缸鱼，过年不愁了。', 'Two crocks of salted fish. New Year is taken care of.']],
  ],
  farm: [
    [['清明前后，种瓜点豆，秧田要赶在雨前。', 'Around Qingming you sow melons and beans. The seedbeds must be in before the rain.'], ['田埂上的油菜花开了，蜜蜂比人还忙。', "The rapeseed's out on the dykes. The bees are busier than we are."]],
    [['插了一天秧，腰都直不起来。', "Transplanting all day. I can't straighten my back."], ['梅雨落了半个月，秧苗倒长得快。', 'Half a month of plum rain, and the seedlings love it.']],
    [['稻子黄了，镰刀磨了三遍。', "The rice is gold. I've ground the sickle three times."], ['新米下来，头一碗先供灶王爷。', 'The new rice is in. The first bowl goes to the Kitchen God.']],
    [['田歇了，我也歇了，晒晒太阳搓草绳。', 'The fields rest and so do I. Sun on my back, twisting straw rope.'], ['雪盖着麦苗，明年是个好年成。', 'Snow over the wheat shoots. Next year will be a good one.']],
  ],
  timber: [
    [['杉木从山里放排下来，走了七天水路。', 'The fir came down from the hills by raft. Seven days on the water.'], ['新木头要阴干，急不得。', "New timber dries in the shade. You can't hurry it."]],
    [['刨花香得很，蚊子都不来。', 'The shavings smell so sweet even the mosquitoes stay away.'], ['午后歇一歇，木头也怕晒裂。', 'We rest after noon. Wood cracks in the sun too.']],
    [['镇上起屋的人多，梁木都不够卖了。', "So many houses going up, we can't keep beams in stock."], ['这根榉木做门槛，能踩一百年。', 'This beech will make a threshold that lasts a hundred years.']],
    [['冬天的木头最干，做家什正好。', 'Winter timber is the driest. Just right for furniture.'], ['手冻僵了，锯子也拉不动。', "My hands are frozen. The saw won't move."]],
  ],
  kiln: [
    [['泥要踩足一千脚，砖才不会裂。', 'The clay needs a thousand treads, or the brick will crack.'], ['落雨天不开窑，坯子都晾在棚底下。', "We don't fire in the rain. The green bricks wait under the shed."]],
    [['窑门一开，热浪扑脸，像又多了一个太阳。', 'Open the kiln door and the heat hits your face like a second sun.'], ['一块金砖要烧一百三十天，急不得的。', 'A "golden brick" fires for a hundred and thirty days. No rushing it.']],
    [['这一窑瓦出得青，放在屋顶上五十年不坏。', 'A good blue batch of tiles. Fifty years on a roof.'], ['窑火不能断，夜里也要人守着。', "The kiln fire can't go out. Someone watches it all night."]],
    [['冬天守窑最舒服，别人冻手，我烤火。', "Winter's the best time to mind the kiln. Everyone else freezes; I get the fire."], ['烧完这一窑，就封窑过年。', 'One more firing, then we seal the kiln for New Year.']],
  ],
  tea: [
    [['明前的碧螺春，一两要好几钱银子。', 'Biluochun picked before Qingming. It costs silver by the ounce.'], ['客官里面坐，评弹马上开场。', 'Come in, sit. The pingtan singer starts in a moment.']],
    [['天热，凉茶卖得比热茶还快。', 'In this heat, cool tea goes faster than hot.'], ['靠窗的位子要早点来，看得见河。', 'Come early for the window seats. You can see the river.']],
    [['桂花开了，泡一壶桂花茶，满楼都香。', 'Osmanthus is out. One pot of it and the whole floor smells sweet.'], ['老茶客一坐一下午，一壶茶续八回水。', 'The old regulars sit all afternoon. Eight refills on one pot.']],
    [['炭炉上的水一直滚着，进来暖暖手。', 'The kettle on the brazier never stops. Come in and warm your hands.'], ['落雪天，茶楼里比过年还热闹。', 'On snow days the teahouse is busier than New Year.']],
  ],
  shop: [
    [['开门做生意，先把门板一块一块卸下来。', 'Opening up: the shutter boards come off one by one.'], ['春上人家都来扯布做新衣裳。', 'Everyone comes in spring for cloth for new clothes.']],
    [['账要记清爽，赊的也要记。', 'Keep the ledger straight. The credit too.'], ['下半天没人，打打算盘，听听河里的橹声。', 'Quiet afternoons. I work the abacus and listen to the oars.']],
    [['酱缸晒了一夏天，秋天开缸最香。', "The sauce vats sunned all summer. Autumn's when you open them."], ['收秋账了，东家欠的西家欠的，一笔一笔来。', 'Time to settle the autumn accounts, one debt at a time.']],
    [['年货要早点备，到了腊月船都挤不进来。', "Stock the New Year goods early. By the twelfth month the boats can't get in."], ['天一冷，黄酒就好卖了。', 'As soon as it turns cold, the yellow wine sells.']],
  ],
  dye: [
    [['靛青要发七天，闻着臭，染出来可好看。', 'Indigo ferments seven days. It stinks, but the blue is beautiful.'], ['晴天晾布，一竿一竿挂到天上去。', 'Clear days we hang the cloth, pole after pole, up into the sky.']],
    [['我这双手，洗不掉的蓝。', 'These hands of mine. The blue never washes out.'], ['茜草染红，栀子染黄，河水也跟着变颜色。', 'Madder for red, gardenia for yellow. The river changes colour with us.']],
    [['秋高气爽，布干得快，颜色也正。', 'High clear autumn. The cloth dries fast and the colour sets true.'], ['蓝印花布的这块版子，我刻了三个月。', 'This stencil for blue print cloth took me three months to cut.']],
    [['冬天染缸冷，颜色吃得慢。', 'Cold vats in winter. The colour takes its time.'], ['新娘子的红布，年前要赶出来。', "The bride's red cloth has to be done before New Year."]],
  ],
  embroidery: [
    [['绣一对鸳鸯，眼睛最难，一根丝要劈成十六股。', 'A pair of mandarin ducks. The eyes are hardest: one thread split sixteen ways.'], ['窗口光好，针脚才看得清。', "Good light at the window, or you can't see the stitches."]],
    [['手心出汗，丝线就毛了，要常常洗手。', 'Sweaty palms fray the silk. I wash my hands all day.'], ['这把团扇，是苏州来的客人订的。', 'This round fan was ordered by a customer from Suzhou.']],
    [['秋天绣桂花，金线要省着用。', 'Osmanthus for autumn. Go easy on the gold thread.'], ['一幅屏风绣了一年，还差一只蝴蝶。', "A year on this screen and it's still missing one butterfly."]],
    [['手冻了就捂一捂手炉，再绣两针。', 'When my fingers freeze I hold the hand-warmer, then two more stitches.'], ['过年要绣的帐檐，排到了腊月二十。', "Bed valances for New Year. I'm booked till the twentieth of the twelfth month."]],
  ],
  child: [
    [['我在桥上数船，数到三十七就乱了。', 'I count boats from the bridge. I get muddled at thirty-seven.'], ['阿婆说，风筝不能放到塔顶上去。', "Granny says the kite mustn't go up over the pagoda."]],
    [['我会在石阶上摸螺蛳，一摸一大把。', 'I can feel for snails on the water steps. Handfuls.'], ['夜里河上有河灯，我那盏漂得最远。', 'There are river lanterns at night. Mine went furthest.']],
    [['先生今朝教了「小桥流水人家」。', 'Teacher taught us "little bridge, flowing water, homes" today.'], ['桂花糖藕，我能吃三片。', 'Osmanthus lotus root. I can eat three slices.']],
    [['落雪了！屋檐上的冰凌比我手臂还长。', 'It snowed! The icicles on the eaves are longer than my arm.'], ['过年有新衣裳穿，还有压岁钱。', 'New clothes at New Year, and lucky money.']],
  ],
  elder: [
    [['我小时候，这条河上没有桥，要摆渡的。', 'When I was small there was no bridge here. You took the ferry.'], ['清明要上坟，青团已经蒸好了。', 'Qingming, we sweep the graves. The green rice cakes are steamed.']],
    [['夜快边在河边乘风凉，比什么都舒服。', 'Sitting by the water in the evening cool. Nothing better.'], ['这把蒲扇，跟了我四十年。', 'This palm fan has been with me forty years.']],
    [['中秋要斋月宫，月饼按人头切。', 'At Mid-Autumn we honour the moon and cut the mooncake for every one of us.'], ['重阳登塔，腿脚还来得。', 'Up the pagoda for Double Ninth. My legs still manage.']],
    [['冬至大如年，汤圆要吃一碗。', 'Winter Solstice is as big as New Year. A bowl of tangyuan.'], ['晒晒太阳，听听评弹，一天就过去了。', 'A little sun, a little pingtan, and the day is gone.']],
  ],
  idle: [
    [['镇上要是再开一爿木行，我就去扛木头。', "If the town opened another timber yard, I'd go carry logs."], ['家里事多，先帮阿娘晒被头。', "Lots to do at home. I'm helping mother air the quilts."]],
    [['哪里要人手，喊一声就是。', 'Anyone needs a hand, just call.'], ['听说窑上缺人，那边工钱好。', "They say the kiln's short of hands, and it pays well."]],
    [['秋收忙，帮隔壁打了三天稻。', 'Harvest. I threshed three days for the neighbours.'], ['想学染布，可镇上还没有染坊。', "I'd like to learn dyeing, but there's no dye works yet."]],
    [['冬天活少，补补渔网，修修门板。', 'Not much work in winter. I mend nets, fix shutters.'], ['开了春就去寻生活。', "Come spring I'll find work."]],
  ],
};
// the shop trades all speak as shopkeepers
export const LINE_SET = { tea: 'tea', wine: 'shop', rice: 'shop', cloth: 'shop', herb: 'shop', goods: 'shop', sauce: 'shop', fish: 'fish', farm: 'farm', timber: 'timber', kiln: 'kiln', dye: 'dye', embroidery: 'embroidery' };
// the first day home, by stage of life
export const BACK = {
  adult: [
    ['锁都锈住了，敲了半天才打开。', 'The lock had rusted shut. It took me an age to get in.'],
    ['先把灶头生起来，屋里就有人气了。', 'Get the stove going first. Then it feels like somebody lives here.'],
    ['被子都要拿出去晒，一股霉味。', 'All the quilts need airing. They smell of damp.'],
    ['门口的灯一亮，我老远就认出是自己家。', 'I knew the house from a long way off, once its lamp was lit.'],
  ],
  child: [
    ['我的床还在！', "My bed's still here!"],
    ['墙上那条线是我去年量的，我长高了。', "That line on the wall is where they measured me last year. I'm taller now."],
    ['阿娘说今晚可以晚点睡。', 'Mother says I can stay up late tonight.'],
  ],
  elder: [
    ['我就晓得这灯还会亮的。', "I knew they'd be lit again one day."],
    ['椅子还放在老地方，坐下去就不想起来了。', "My chair's where I left it. I may never get up again."],
    ['走的时候我还走得动，回来要人扶了。', 'I walked out of here on my own. This time I needed an arm.'],
  ],
};
