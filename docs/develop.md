# Working on it

```sh
npm ci
npm run dev        # http://127.0.0.1:5196
npm test           # half a second, no browser
npm run build      # into dist/
npm run preview    # dist/ at http://127.0.0.1:5197
```

## Switches in the address

| switch | what it does |
|---|---|
| `title=0` | straight into the town |
| `fresh` | a new town that neither reads nor writes a save |
| `h=18.5` `s=0..3` `w=clear` | hour, season and weather (`clear`, `mist`, `rain`, `storm`, `snow`) |
| `yaw` `dist` | where the eye starts |
| `speed` `rate` | how fast the day goes; `rate=0` holds it still |
| `lang=en` `lang=zh` | the language, kept for the next visit |
| `apart` `apart=mirror` | the town taken apart, or one page of it |
| `apart=house&piece=well` | any building on the bench; add `h=20.5` for the night |
| `lite` | the lighter picture that phones get |
| `check` | report shaders that do not compile (slow) |

In the console, `__river` holds the whole game: `game`, `town`, `flame`, `rig` (the camera), `env`, `pipe`, `life`, `audio`, `hud`.

## Where to change what

| | |
|---|---|
| rules, prices, what unlocks when, the chronicle, saves | `src/game/`, which never touches the page |
| the flame, and how light passes from lamp to lamp | `src/play/flame.js`, and `src/engine/lit-map.js`, which remembers when |
| quarters, wishes, who knows whom | `src/game/quarters.js` `src/game/wishes.js` `src/game/links.js` |
| the ending: its order, its camera, the river, the scroll | `src/game/finale.js` `src/play/finale-camera.js` `src/play/finale-river.js` `src/ui/finale-scroll.js` |
| rowing, the net, river lanterns, festivals | `src/play/` |
| tunes, instruments, the note of a stroke | `src/audio/` |
| anything on paper | `src/ui/`, which owns every DOM element |
| buildings, and the parts they are made of | `src/town/`, with the parts in `src/town/kit.js` |
| plots, streets, covered walks | `src/town/town.js` |
| ground, canals, water, trees, hills | `src/land/` |
| people, animals, boats | `src/folk/` |
| the pipeline, light, camera, the hour, the weather | `src/engine/` |
| the order in which everything starts | `src/main.js` |

## Four things to know first

- **A building is a list, not a model.** Its pieces are instances in shared lists, and the building show runs in the vertex shader. See [the guide](guide/01-a-house-is-a-list.md).
- **Light is a time, not a switch.** Every place knows the second it was lit, and materials, lamps and water work out their brightness from that. See [the guide](guide/03-the-town-remembers-when.md).
- **Warm up, then draw.** `Pipeline.prewarm` compiles in parallel, asks for every program once without drawing, sends the textures, and then draws two new programs a frame. While `hold` is true no proper frame may be drawn: one that slips in freezes the page for seconds. A graphics card that has never seen the shaders needs some 25 seconds; the page stays alive meanwhile, and the name lighting up from the top is the progress bar.
- **You can play while it loads.** `public/opening.js` shows two pictures of the first view, one dark and one with only the lamps' light, and the flame already works on them. When the town is ready the real river takes over. If you change the title's view or the old streets, take the pictures again with `node tools/pictures/opening.mjs`.

## Pictures

```sh
node tools/pictures/shot.mjs OUT views.json       # any view, any hour (format at the top of the file)
node tools/pictures/guide.mjs URL                 # the pictures of the guide
node tools/pictures/film.mjs URL FRAMES           # the film at the top of the README, frame by frame
tools/pictures/film.sh FRAMES                     # …and cut together
node tools/pictures/shelf.mjs URL [ID …]          # the pieces as the build bar shows them
```

They use the Google Chrome installed on the machine. `CHROME=/path/to/chrome` names another. `shelf` also needs `cwebp`, `film.sh` needs ffmpeg, `cwebp` and `webpmux`, and `opening` needs ImageMagick (`brew install webp ffmpeg imagemagick`).

## Checks

`npm test` covers what can be known without a picture: every building is made of pieces that exist, light goes on and off with the clock, every wish names real houses, and every link in these pages leads somewhere. [test/README.md](../test/README.md) lists the rest, which open a browser: a whole game played with real clicks, old saves, frame times, two builds compared pixel by pixel. They do not say whether it looks good. For that, look at it.

## Releasing

```sh
npm run build && DIST=dist ./deploy/deploy.sh
```

First let the robot play a whole game on this very build. The script sends the build into a new folder on the server and switches to it in one step, so pages already open are not disturbed. The host goes in `deploy/local.conf`, which is not in the repository; `deploy/gateway.caddy.example` shows the site's configuration. Any static file server will do.

## Where the sound comes from

The finished files are in `public/assets/audio/`; none of this is needed to run the game.

- **The quarters' tunes, the ending, the instruments:** written in `src/audio/tunes.js` and played by a band of our own making. `tools/music/band/build.py [bank] [water] [songs]` makes the mp3 files and `src/audio/bank.js` again.
- **The four festival tracks:** `tools/music/festivals.py NAME` makes candidates with a local ACE-Step 1.5, and `tools/music/score.py` helps to choose.

People are made in Blender by the scripts in `tools/people`, in the order given in [its README](../tools/people/README.md).

## What the browser keeps

| key | |
|---|---|
| `denghe.town.<n>` | one town each |
| `denghe.now` | which of them is open |
| `denghe.save` | a town from before the lamps, read and never written; `denghe.kept.*` is its full copy |
| `denghe.lang` `denghe.sound` … | settings |

Saves belong to the address, so another port is another town. (灯河, *Dēnghé*, is the game's Chinese name.)

## Traps

- **There are two old towns.** Saves from before the quarters stand on a layout of 34 buildings (`k0kbm3:34`, with one bridge more), new ones on 33. `src/main.js` lays out whichever the save names in `town.seeded`, and both have to open. Before touching the layout or `SAVE_VERSION`, run `test/oldsave.py`.
- **Only plain data goes into the undo history.** A live tree object once got in, the save outgrew what a browser allows, and from then on every save failed without a word. After adding an action, look at how long `denghe.town.*` is.
- **Test a new player with `fresh`.** Clearing localStorage is not enough: the page saves once more as it closes.
- **Give Vite a second after saving a file,** or it may still serve the old module.
