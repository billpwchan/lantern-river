# 一座灯火里的镇子，是怎么画出来的

[English](../README.md)

《灯河》是一座在浏览器里跑的江南水镇。这份指南把它的画面一层一层拆开，每章都有一页可以动手的。其中五页有一条线，左右拖，线左边就少掉一层；另外两页是一个滑块，往回拖，时间就倒着走。

**[打开网页版](https://denghe.billpwchan.art/?apart)**（近几年的手机、电脑都行），或者在本机 `npm run dev`，网址后面加 `?apart`。

| | | |
|---|---|---|
| [![一座宅子正在起：屋架立好了，檩条正往下落](../pictures/house-0.jpg)](01-a-house-is-a-list.md) | **[一、房子是一张清单](01-a-house-is-a-list.md)** | 没有一座房子是模型文件。它是几千件构件，每件只记着自己几时落位。 |
| [![左半边镇子一种颜色一种料](../pictures/pools.jpg)](02-one-list-to-a-kind.md) | **[二、一种构件一张清单](02-one-list-to-a-kind.md)** | 十万件构件，二十三张清单，以及怎样不画看不见的那些。 |
| [![俯瞰，镇子亮了一半](../pictures/when-1.jpg)](03-the-town-remembers-when.md) | **[三、镇子记得几时亮的](03-the-town-remembers-when.md)** | 灯能顺着街一路亮过去，靠的是一张存着「秒」的小图。 |
| [![夜里的茶楼，有影子和没影子](../pictures/shadows.jpg)](04-every-lamp-casts-a-shadow.md) | **[四、每盏灯都有影子](04-every-lamp-casts-a-shadow.md)** | 几百盏灯，最多 240 盏带影子，不到一毫秒。 |
| [![白天的廊棚，分到天光和没分到](../pictures/bounce.jpg)](05-how-much-sky.md) | **[五、檐下看得见多少天](05-how-much-sky.md)** | 屋檐下为什么像个「里面」：把镇子变成一柱一柱的二进制，再往里射线。 |
| [![黄昏的河，有倒影和没倒影](../pictures/mirror.jpg)](06-the-town-in-the-water.md) | **[六、水里还有一座镇子](06-the-town-in-the-water.md)** | 倒影只花波纹看得出来的那点钱；灯在水里是一条断断续续的光柱。 |
| [![起雾的夜，有空气和没空气](../pictures/air.jpg)](07-air-and-film.md) | **[七、灯与灯之间是空气](07-air-and-film.md)** | 雾、光晕、远近，再加一条胶片曲线，一共半毫秒。 |

会一点 JavaScript，用 three.js 转过一个方块，就看得下去。文中的着色器只留了要紧的几行，完整的在哪个文件，每章最后都写着。

时间只算显卡那部分，在 Apple M4 Max 上按 1920 × 1080 量的。想知道自己机器上是多少，跑 `node test/passes.mjs 网址`。
