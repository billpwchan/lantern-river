<div align="center">

<a href="https://denghe.billpwchan.art/"><img src="docs/lantern-river.webp" width="800" alt="一点火沿着河边的暗街划过去，灯笼一盏接一盏着起来，窗亮了，光过了石桥，往宝塔去"></a>

# 灯河 · Lantern River

河上的灯都灭了，火在你手里。

**[打开就能玩](https://denghe.billpwchan.art/)** &nbsp;·&nbsp; [拆开看它怎么画的](https://denghe.billpwchan.art/?apart) &nbsp;·&nbsp; [English](README.md)

</div>

拿着火沿灯笼划过去，一盏接一盏着起来，每盏一个音。点亮一家，这家人就回来了。光过不去的地方，你给它搭路：添一座房子，架一座桥，或者在船头挂盏灯摇过去。六片街区都亮了，整条河就等你一笔点完。

一个晚上玩得完，进度自动存着。不用注册，不用下载，也没有服务器。用到的库只有 three.js。

## 把镇子拆开看

上面那段就是游戏本身，由一张网页画出来。画面的每一层在游戏里都有一页，拖一条线，那一层就没了，或者拖一个滑块，时间就倒回去；另外有[一份图解指南](docs/guide/zh/README.md)，讲清楚每层怎么来的、代码在哪儿。

| | |
|---|---|
| <a href="docs/guide/zh/01-a-house-is-a-list.md"><img src="docs/guide/pictures/house-0.jpg" width="400" alt="屋架立好了，檩条正往下落"></a><br>**[房子是一张清单](docs/guide/zh/01-a-house-is-a-list.md)**<br>房子没有模型文件。一座宅子是 3,559 件构件，每件记着自己几时落位，所以它会自己盖起来，也能倒着拆回去。 | <a href="docs/guide/zh/02-one-list-to-a-kind.md"><img src="docs/guide/pictures/pools.jpg" width="400" alt="左半边一种颜色一种料"></a><br>**[一种构件一张清单](docs/guide/zh/02-one-list-to-a-kind.md)**<br>101,704 件构件排成 23 张清单。再盖十座房子，还是这几张。 |
| <a href="docs/guide/zh/03-the-town-remembers-when.md"><img src="docs/guide/pictures/when-1.jpg" width="400" alt="俯瞰，灯火走到一半"></a><br>**[镇子记得几时亮的](docs/guide/zh/03-the-town-remembers-when.md)**<br>一张小图存着每个地方是第几秒亮的，灯笼、窗、石板、雾，都从它读。 | <a href="docs/guide/zh/04-every-lamp-casts-a-shadow.md"><img src="docs/guide/pictures/shadows.jpg" width="400" alt="夜里的茶楼，有灯影和没灯影"></a><br>**[每盏灯都有影子](docs/guide/zh/04-every-lamp-casts-a-shadow.md)**<br>最多 240 盏灯同时带影子，不到一毫秒。 |
| <a href="docs/guide/zh/05-how-much-sky.md"><img src="docs/guide/pictures/bounce.jpg" width="400" alt="白天的廊棚，分到天光和没分到"></a><br>**[檐下看得见多少天](docs/guide/zh/05-how-much-sky.md)**<br>把镇子变成一柱柱的二进制，往里射线。光会反弹，全在浏览器里现算。 | <a href="docs/guide/zh/06-the-town-in-the-water.md"><img src="docs/guide/pictures/mirror.jpg" width="400" alt="黄昏的河，有倒影和没倒影"></a><br>**[水里还有一座镇子](docs/guide/zh/06-the-town-in-the-water.md)**<br>倒影只花波纹看得出来的那点钱。 |
| <a href="docs/guide/zh/07-air-and-film.md"><img src="docs/guide/pictures/air.jpg" width="400" alt="起雾的夜，有空气和没空气"></a><br>**[灯与灯之间是空气](docs/guide/zh/07-air-and-film.md)**<br>雾、光晕、远近，一共半毫秒。 | **数字都是量出来的**<br>只算显卡的时间，Apple M4 Max，1920 × 1080。跑 `node test/passes.mjs 网址`，就能逐项看到你自己机器上的。 |

## 在本机跑

需要 Node 22 以上。

```sh
git clone https://github.com/billpwchan/lantern-river
cd lantern-river
npm ci
npm run dev        # http://127.0.0.1:5196
```

第一次打开最慢，显卡驱动要编译着色器。请用正经的浏览器窗口看，编辑器里的预览常常用不上显卡。

## 往里面盖点什么

一种建筑就是一个五十来行的文件。最小的是 [`src/town/pieces/well.js`](src/town/pieces/well.js)，一座井亭：

```js
// 井圈：八块石头
for (let i = 0; i < 8; i++) {
  const a = (i / 8) * Math.PI * 2;
  L.add('granite', [Math.sin(a) * 0.5, base + 0.27, Math.cos(a) * 0.5], [0, a, 0], [0.43, 0.54, 0.17], H.at(0.6 + i * 0.07, 0.3, MODE.DROP, 0.5), H.granV(0.7));
}
```

打开 `?apart=house&piece=well`，它就在你眼前盖起来，工匠和脚手架都有，时间由滑块管。改完存盘，再看一眼。

你家乡的街上有什么？把它盖到镇上来，[CONTRIBUTING.md](CONTRIBUTING.md) 一步步带着做（英文写的，用中文提也行）。

## 仓库里有什么

| | |
|---|---|
| `src/engine` | 画面：渲染管线、光、倒影、天气、镜头 |
| `src/town` | 房子，和拼房子的那套构件 |
| `src/land` `src/folk` | 水、树、山；人、动物、船 |
| `src/game` `src/play` | 规则，和你在镇上能做的事 |
| `src/audio` | 乐班：每支曲子，每盏灯的那个音 |
| `src/ui` | 所有写在纸上的东西 |
| [docs/develop.md](docs/develop.md) | 网址参数、检查、发布，还有值得知道的坑（英文） |
| [docs/design.md](docs/design.md) | 为什么做成这样（英文） |

## 出处和授权

代码是 [MIT](LICENSE)。材质来自 Poly Haven，人物底模来自 Blender Studio 的 Human Base Meshes，弦乐采样来自 Versilian Community Sample Library，几段声音来自 freesound；人脸和界面插图用 OpenAI 图像生成画的，四首节庆曲用 ACE-Step 做的。各有各的授权，都写在 [CREDITS.md](CREDITS.md)。
