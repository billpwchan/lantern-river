# 一、房子是一张清单

[目录](README.md) · [English](../01-a-house-is-a-list.md) · [动手看](https://denghe.billpwchan.art/?apart=house) · 下一章：[一种构件一张清单](02-one-list-to-a-kind.md)

![屋架立在台基上，檩条正往下落](../pictures/house-0.jpg)

整个仓库里找不到这座房子的模型。有的只是一个函数，给它种子、开间和层数，它写出一张清单：

```js
L.box('granite', x0, x1, 0, 0.42, z0, z1, at(0.1), stone);     // 台基
L.add('post', [x, y, z], [0, 0, 0], [0.24, h, 0.24], at(0.6), wood);
L.add('tile', [x, y, z], [pitch, 0, 0], [0.2, 0.06, len], at(2.4, 0.5, MODE.LAY), clay);
```

一行就是一件构件：属于哪一类，放在哪儿，多大，几时到位。图里这座宅子有 3,559 件。

## 起房子的动画不花钱

房子能一件件「长」起来，靠的是最后那个时间。摆下房子的那一刻，每件构件带着四个数字送进显卡，只送一次：

```glsl
attribute vec4 aBuild;   // 几时开始、多久、从多高落下、怎么来
uniform float uBuildT;   // 镇上的钟

float bp = clamp((uBuildT - aBuild.x) / aBuild.y, 0.0, 1.0);
if (bp <= 0.0) transformed *= 0.0;                                   // 还没到
else if (mode == DROP) transformed.y += aBuild.z * (1.0 - bp * bp);  // 正在落
```

之后 JavaScript 什么都不用管，每帧只把钟往前拨一格，几千根柱子、木板、瓦片自己找到自己的位置。演完了，还是同一段着色器接着画同一批构件，盖好的房子不需要另外处理。

![墙和瓦都上去了](../pictures/house-1.jpg)

画面只由钟决定，所以时间也能倒着走。网页上那个滑块，做的就是改 `uBuildT`。

## 为什么值得写成清单

- **改起来便宜。** 加个天井、加段廊棚、加一层楼，都是多写几行，起房子的动画也跟着有了。
- **别处都能读。** 影子、檐下的光、灯笼挂在哪儿，用的是同一张清单。
- **存档很小。** 只存种子和地块，打开时照着重新写一遍，每次都一模一样。

## 一个坑

瓦是从檐口往上一行行铺的。最顺手的写法是画出整行，再用 `discard` 丢掉还没铺到的像素。可这个词只要出现在着色器里，镇上每一片早就铺好的屋顶，显卡都没法提前剔除被挡住的面了。所以现在是在顶点着色器里把这一行缩短：超出铺设位置的顶点，拉回到那条线上。

## 代码在哪儿

- `src/town/house.js` 写房子，`src/town/house/part-list.js` 是清单本身
- `src/town/kit/materials/surface.js` 里有构件到位的动画（`mode` 0 到 5）
- `test/unit/buildings.test.js` 检查每种建筑用的构件都真实存在
- 想自己加一种？看 [CONTRIBUTING](../../../CONTRIBUTING.md)
