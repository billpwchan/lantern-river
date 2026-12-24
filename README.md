<div align="center">

<a href="https://denghe.billpwchan.art/?lang=en"><img src="docs/lantern-river.webp" width="800" alt="A hand sweeps a flame along a dark street by a canal; lantern after lantern catches, the windows come up, and the light runs over a stone bridge towards a pagoda"></a>

# Lantern River · 灯河

A river town has gone dark. You carry the flame.

**[Play it in your browser](https://denghe.billpwchan.art/?lang=en)** &nbsp;·&nbsp; [See how it is made](https://denghe.billpwchan.art/?apart&lang=en) &nbsp;·&nbsp; [中文](README.zh-CN.md)

</div>

Sweep along the lanterns and they catch one after another, each with a note. Light a house and its family comes home. Where the light cannot reach the next street, you build it a way: a house, a bridge, a boat with a lantern at its bow. When all six quarters burn, the whole river is yours to light in one stroke.

One evening is enough to reach the end. It saves by itself and wants nothing from you: no account, no download, no server. three.js is the only library in it.

## The town, taken apart

The clip above is the game itself, drawn by a web page. It has a page for each layer of the picture, with a line to drag that takes the layer away or a slider that turns back the clock, and [an illustrated guide](docs/guide/README.md) that explains it and points at the code.

| | |
|---|---|
| <a href="docs/guide/01-a-house-is-a-list.md"><img src="docs/guide/pictures/house-0.jpg" width="400" alt="The frame of a house stands and its roof beams come down"></a><br>**[A house is a list](docs/guide/01-a-house-is-a-list.md)**<br>There are no model files for the buildings. A mansion is 3,559 pieces, each with the second it is put in place, so it builds itself, forwards or backwards. | <a href="docs/guide/02-one-list-to-a-kind.md"><img src="docs/guide/pictures/pools.jpg" width="400" alt="The left half of the town in flat colours"></a><br>**[One list to a kind](docs/guide/02-one-list-to-a-kind.md)**<br>101,704 pieces in 23 lists. Ten more houses add no lists. |
| <a href="docs/guide/03-the-town-remembers-when.md"><img src="docs/guide/pictures/when-1.jpg" width="400" alt="The town from above, the light halfway through it"></a><br>**[The town remembers when](docs/guide/03-the-town-remembers-when.md)**<br>One small texture holds the second each spot was lit. Lanterns, windows, paving and mist all read it. | <a href="docs/guide/04-every-lamp-casts-a-shadow.md"><img src="docs/guide/pictures/shadows.jpg" width="400" alt="A teahouse at night, with and without lamp shadows"></a><br>**[Every lamp casts a shadow](docs/guide/04-every-lamp-casts-a-shadow.md)**<br>Up to 240 lamps with shadows at once, for under a millisecond. |
| <a href="docs/guide/05-how-much-sky.md"><img src="docs/guide/pictures/bounce.jpg" width="400" alt="A covered walk by day, with and without its share of the sky"></a><br>**[How much sky an eave can see](docs/guide/05-how-much-sky.md)**<br>The town as columns of bits, and rays through them: light that bounces, all worked out in the browser. | <a href="docs/guide/06-the-town-in-the-water.md"><img src="docs/guide/pictures/mirror.jpg" width="400" alt="The canal at dusk, with and without its reflection"></a><br>**[A second town in the water](docs/guide/06-the-town-in-the-water.md)**<br>A mirror that spends only what ripples can show. |
| <a href="docs/guide/07-air-and-film.md"><img src="docs/guide/pictures/air.jpg" width="400" alt="A misty night, with and without air"></a><br>**[Between the lamps there is air](docs/guide/07-air-and-film.md)**<br>Mist, glow and distance, for half a millisecond. | **Measured, not guessed**<br>Times are for the graphics card alone on an Apple M4 Max at 1920 × 1080. `node test/passes.mjs URL` prints yours, pass by pass. |

## Run it

Node 22 or later.

```sh
git clone https://github.com/billpwchan/lantern-river
cd lantern-river
npm ci
npm run dev        # http://127.0.0.1:5196
```

The first start takes longest, while the graphics driver compiles the shaders. Use a real browser window; previews inside an editor often run without the graphics card.

## Build something in it

A building is one file of about fifty lines. [`src/town/pieces/well.js`](src/town/pieces/well.js) is the smallest, a well under a tiled roof:

```js
// the ring of the well: eight stones, and the dark inside
for (let i = 0; i < 8; i++) {
  const a = (i / 8) * Math.PI * 2;
  L.add('granite', [Math.sin(a) * 0.5, base + 0.27, Math.cos(a) * 0.5], [0, a, 0], [0.43, 0.54, 0.17], H.at(0.6 + i * 0.07, 0.3, MODE.DROP, 0.5), H.granV(0.7));
}
```

Open `?apart=house&piece=well` and it goes up in front of you, workers and scaffolding included, with a slider for the time. Save the file and look again.

What does a street look like where you come from? [CONTRIBUTING.md](CONTRIBUTING.md) walks you through adding a building of it.

## Around the repository

| | |
|---|---|
| `src/engine` | the picture: pipeline, light, mirror, weather, camera |
| `src/town` | the buildings, and the kit of parts they are made of |
| `src/land` `src/folk` | water, trees and hills; people, animals and boats |
| `src/game` `src/play` | the rules, and what you do in the world |
| `src/audio` | the band: every tune, and the note each lantern makes |
| `src/ui` | everything on paper |
| [docs/develop.md](docs/develop.md) | switches in the address, checks, releases, and traps worth knowing |
| [docs/design.md](docs/design.md) | why the game is the way it is |

## Credits and licence

The code is [MIT](LICENSE). Textures are from Poly Haven, bodies from Blender Studio's Human Base Meshes, strings from the Versilian Community Sample Library, and a few sounds from freesound; faces and interface pictures were painted with OpenAI image generation, and the four festival tracks were made with ACE-Step. Each with its own terms, in [CREDITS.md](CREDITS.md).
