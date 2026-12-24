# How a town of lanterns is drawn

[中文](zh/README.md)

Lantern River is a Jiangnan water town that runs in a browser tab. This guide takes its picture apart one layer at a time. Each chapter has a live page. Five of them have a line to drag across the view, and one layer goes missing to the left of it. The other two have a slider that turns back the clock.

**[Open the live version](https://denghe.billpwchan.art/?apart&lang=en)** (a recent phone or laptop will do), or run it here with `npm run dev` and `?apart`.

| | | |
|---|---|---|
| [![A house going up, its frame standing and the roof beams coming down](pictures/house-0.jpg)](01-a-house-is-a-list.md) | **[1. A house is a list](01-a-house-is-a-list.md)** | No building is a model file. A house is a few thousand pieces, each with the second it is put in place. |
| [![The left half of the town in flat colours, one to a surface](pictures/pools.jpg)](02-one-list-to-a-kind.md) | **[2. One list to a kind](02-one-list-to-a-kind.md)** | A hundred thousand pieces, twenty-three lists, and how to leave out what nobody can see. |
| [![The town from above, half of it lit](pictures/when-1.jpg)](03-the-town-remembers-when.md) | **[3. The town remembers when](03-the-town-remembers-when.md)** | The light runs through the streets because of one small picture that stores seconds. |
| [![A teahouse at night, with and without shadows](pictures/shadows.jpg)](04-every-lamp-casts-a-shadow.md) | **[4. Every lamp casts a shadow](04-every-lamp-casts-a-shadow.md)** | Hundreds of lamps, up to 240 of them with shadows, for under a millisecond. |
| [![The gallery by day, with and without its share of the sky](pictures/bounce.jpg)](05-how-much-sky.md) | **[5. How much sky an eave can see](05-how-much-sky.md)** | Why the space under a roof looks like a space: the town as columns of bits, and rays through them. |
| [![The canal at dusk, with and without its reflection](pictures/mirror.jpg)](06-the-town-in-the-water.md) | **[6. A second town in the water](06-the-town-in-the-water.md)** | A mirror pass that spends only what ripples can show, and lamps as long broken columns. |
| [![A misty night, with and without air](pictures/air.jpg)](07-air-and-film.md) | **[7. Between the lamps there is air](07-air-and-film.md)** | Mist, glow, distance and a film curve, for half a millisecond. |

You need some JavaScript, and it helps to have made a cube turn in three.js once. The shader excerpts are cut down to the lines that matter, and each chapter ends with the files where the whole thing lives.

Times are for the graphics card alone, on an Apple M4 Max at 1920 × 1080. `node test/passes.mjs URL` measures your own.
