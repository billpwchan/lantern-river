# Contributing

You can write in English or Chinese, in issues and pull requests alike. 用中文提 issue 和 PR 都可以。

## Bring a building from where you live

The town has houses, a teahouse, bridges, a pagoda, and a well. It would like a tea pavilion from Fujian, a watchtower from Kaiping, a covered bridge from Dong country, or whatever stands at the end of your street. A building is one file.

No building in mind? [These are wanted](https://github.com/billpwchan/lantern-river/issues?q=is%3Aissue+is%3Aopen+label%3Abuilding).

### 1. Copy the well

```sh
cp src/town/pieces/well.js src/town/pieces/drum-tower.js
```

Give it an id of its own, a name and one line of advice in Chinese and English, and a price. Then add it to `src/town/pieces/index.js`:

```js
import well from './well.js';
import drumTower from './drum-tower.js';

export const PIECES = [well, drumTower];
```

That is all the wiring there is. The build bar, the saves, the lamps, the workers who put it up and the tests all read this list.

### 2. Put it on the bench

```sh
npm run dev
```

Open `http://127.0.0.1:5196/?apart=house&piece=drum-tower`. The building stands on a plot by the water, and the slider is the time: drag it to see each piece arrive. The page reloads when you save the file.

### 3. Write the list

`parts(spec, speed)` returns a `PartList`. Metres, x to the right, y up, z to the front, the ground at 0.

```js
L.box('granite', x0, x1, y0, y1, z0, z1, H.at(0.1), H.granV());               // a box between two corners
L.add('post', [x, y, z], [0, 0, 0], [0.2, 3, 0.2], H.at(0.6), H.postV());     // any piece: centre, turn, size
gableRoof(L, H, x0, x1, zFront, zBack, eaveHeight, pitch, 2.3, { speed });    // a whole tiled roof
lantern(L, H, x, yTop, z, 0.36, 0.42, 3.4, [9, 1, 2, H.r()]);                 // a lantern the flame can light
```

- The pieces are the lists in `src/town/kit.js`: `granite`, `plaster`, `wood`, `post`, `drum`, `tile`, `ridge`, `curl`, `lattice`, `lantern`, `cloth`, `sign` and more. `src/town/carpentry.js` has what builders make of them: roofs, boards, logs, brick walls, bamboo.
- `H.at(second, duration, mode, drop)` says when a piece comes and how. `MODE.DROP` lowers it in, `RISE` grows it from the ground, `LAY` runs tiles up a slope, `POP` lets it appear.
- Build in the order people do: stone, frame, walls, roof, then what hangs. Three to six seconds is a good length.
- Take everything that may vary from the seed in `spec(seed)`. A save keeps the seed only, so the same seed has to give the same building. Use `H.r()` or `seeded()`, never `Math.random()`.
- A lantern belongs on it somewhere. That is how the light passes through your building to the next one.

### 4. Look at it

By day and at night: add `&h=20.5` to the bench's address and the lamps burn. Turn the view and come close, as a player would. Then:

```sh
npm test                                                             # half a second
node tools/pictures/shelf.mjs http://127.0.0.1:5196/ drum-tower      # its two pictures for the build bar (needs cwebp)
PIECE=drum-tower node tools/pictures/guide.mjs http://127.0.0.1:5196/ shots   # four pictures of it going up
```

Put those four pictures in the pull request, and tell us where the building stands and what it is for. A photograph you took yourself helps.

## Anything else

- **Something broke?** Say what you did, on which device and browser, and what the console said. A screenshot is worth a page.
- **Changing the picture or the code under it?** `node test/same.mjs OLD_URL NEW_URL` draws both builds on the same clock and compares them pixel by pixel. If it says THE SAME TOWN, nothing moved that should not have.
- **Making it faster?** `node test/passes.mjs URL` times every pass on the graphics card. Put both sets of numbers in the pull request.
- **Something larger?** Open an issue first, so we can talk about it before you spend a weekend.

The code has no formatter and no framework. Follow the file you are in. Comments say why, in plain words.

By sending a change you agree to release it under the [MIT licence](LICENSE). Only send pictures, sounds and textures that you made or that are free to use, and add them to [CREDITS.md](CREDITS.md).
