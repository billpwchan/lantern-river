# Design notes

一座灭了灯的水乡。你把它一盏一盏点亮，灯到哪儿，人就回到哪儿。
A water town gone dark. You light it lamp by lamp, and wherever the light reaches, the families come home.

## The one idea

Everything the player does carries the light. The town stands whole and beautiful in the dusk, its lanterns hung but dark, its people gone. The player holds a flame.

- **By hand.** Press and sweep along the lanterns: each one catches as the flame passes, with a note. A house whose lamp has caught lights the rest of itself, its windows come up, and its family comes home. The eye rides low over the water beside the stroke, so one stroke lights a street and its reflection.
- **By building.** The light passes from house to house, 10 m at most, along a bank or over a bridge. Where a gap is too wide, a new house carries it across. That is why the player builds.
- **By bridge.** The far bank of the south creek stays dark until a bridge stands.
- **By boat.** Once a lantern hangs at the player's bow, the houses along both banks catch as the boat passes.
- **At the end,** the whole river: 灯河.

The score is the number of lamps burning. It starts at 0.

What this replaces: a town that was already full (485 lamps, 135 people) when the player arrived, where a first house changed nothing on screen, and a quest list of chores.

## Bar

- **The frame:** a AAA 江南 frame at play size, day and night. Half-lit streets are the signature image: warm fronts and their reflections against blue dusk.
- **The hand:** every input answers at once, the way it reads. Compare with Tiny Glade, Townscaper, ACNH. One verb finished is worth three half-made.
- **The stranger:** someone who has never seen it knows what to do from the picture alone, within five seconds, and wants the next lamp.
- **Calm chrome:** nothing is on screen before it is needed.

## What still separates this from a AAA game

Written on 24 December 2026 after playing the build against the best of its kind, with an art director's and a game director's review. Four gaps are about craft and can be closed here; two are about scale and cannot, so the game is designed to not need them.

1. **The light had no logic.** A frame reads as real when every bright thing has a cause and every solid thing stops light. Lamps now cast shadows, a roof stops the lamp under it, a wet stone mirrors a lamp and not a hard white dash, and a boat's lamp that is out sheds nothing. *Rule: before adding light to a frame, name what gives it.*
2. **The town was one row deep.** Behind the street stood fields, so any high view said "set". Plain back houses now stand behind the seeded ones (`town.behind`) and give way when the player builds there.
3. **The verb never grew.** One good stroke, then the same stroke forty times. Every quarter now answers it differently (below), the ending is played by hand, and nothing repeats the first lesson.
4. **Detail that falls apart at a distance.** Far hills were cones, roofs crawled with rings as the view moved, a bridge post ended in a cube. The hills are now woods with paths and tea terraces on them; tile rows narrower than eight pixels are drawn as rows and not as tiles; the stones by the bridge are carved. *Rule: judge a surface at the size it is seen most, and in motion.*
5. **Performance and faces.** Captured acting, hundreds of unique people, voiced scenes. Not reachable by one person. So the people are seen at the distance of a street, are given one true sentence each, and are never asked to act in close-up.
6. **Quantity.** Hours of hand-made content. So the game is short, about an hour and a half to the ending, and every part of it is meant to be somebody's favourite.

## The first ten minutes

1. **Title.** Late sun over the canal. The lanterns are dark; the only light is the lamp at a boatman's bow. The name, one line, 点灯.
2. **Dusk.** The sun goes down, the eye settles low over the water before the first house (`s8`). No interface. The flame is in the hand, the house's lanterns breathe an ember, one line says how: 按住，从灯笼上划过去.
3. **The first stroke.** Corridor, teahouse, the old bridge, the far bank. The lamp counter appears with the first lamp. Each house that lights: its family's name on a slip of paper, its people walking home.
4. **渡口 is lit.** The first quarter is complete: its tune plays through once with the band, the eye rises a little to take in the lit water, the quarter's name is stamped with a seal. Three seconds, never taking control for longer.
5. **A family without a home.** 陆家 stands on the landing with their bundles. The light cannot reach the next street: there is a gap. The build scroll slides in for the first time, with the goods it costs. The player builds a house in the gap, lights it, and the light runs on into 戏台里.
6. **Dawn.** Only now does the clock start. The street the player lit wakes up: shutters, smoke, people at work.

Night is for lighting, day for building, but nothing is forbidden: taking up the flame by day brings the dusk on.

## Quarters

Sites are building ids of the seeded town (`town.sealSeeded()`).

| id | 名 | en | sites | how the light gets there |
|---|---|---|---|---|
| landing | 渡口 | The Landing | s8 s7 s6 s25(bridge) s11 s10 s9 | by hand from the start |
| stage | 戏台里 | Stage Lane | s5 s4 s3 s2 s32(water stage) s23 s24 | one house in the gap east of s5 |
| gallery | 东廊 | East Gallery | s20 s21 s22 | one house in the gap east of s8 |
| south | 南浜 | South Creek | s12 s13 s14 s15, s16 s17 s18 s19 | a house at the creek mouth; a bridge for the far bank |
| pagoda | 塔下 | Under the Pagoda | s0 s1 s26(pagoda) s28 | by boat, or by building out to it |
| fields | 田家 | The Farmsteads | s27(pavilion) s29 s30 s31 | by boat, or by building out to it |

### What each quarter does to the light

The stroke is always the same stroke. What the place does with it is different, and is found by doing, never announced.

- **渡口** teaches it.
- **戏台里**: the stage's last lamp strikes the gong, and the play begins there and then, whatever the hour.
- **东廊** (`habits.js`, chase): lamps only wake to an ember under the hand, and two children run down the lane after them and open each one. However fast the stroke, the street lights at a run.
- **南浜** (`habits.js`, wind): every so often a gust comes up the creek and takes the lamps of any house that is not yet whole. A whole house keeps its lamps. Nothing is ever lost for good.
- **塔下**: the light arrives by water, on the bow of the player's boat, and climbs; the pagoda answers with its bell.
- **田家**: by boat, or set a lantern on the water and let it drift to the door.

The habits hold only until the quarter is lit; afterwards its houses are like any others. Dawn waits while the flame is in the hand and there is still a house for it.

A lit quarter stays lit. Its lamps come on by themselves every dusk after that.

## People and wishes

- Dark houses are empty. A house's family exists in the town only once the house is lit (or, for a house the player builds, once built and lit).
- The current goal is somebody's wish, never a task from the system: one person, one plain sentence in their voice, a place on the map where they stand. One wish is shown at a time.
- Goods, trades, tiers, festivals and unlocks stay, re-hung on the wishes.

- A slip names the family and one thing about them. Half the time that thing is in front of the player: the peach by the door, the washing upstairs, the ivy on the gable (`seenThere` in `words.js`). A line that the eye can check is worth ten that it cannot, and one it can disprove costs more than it gives.
- A slip never lies on the count, the wish or the corner buttons: it steps to their left, their right or under them, whichever is nearest (`clear` in `slips.js`).
- When a wish can only be granted by boat, a small lantern hangs over the water to be rowed (`ui/row-hint.js`): from the boat there is no map and no wish on the screen.

## The eye while the hand is lighting

- The view does not turn in the middle of a stroke. The next house of the same row is ridden on to; a lamp of another place waits until the hand is lifted or the lamp is about to leave the frame (`took` in `flame.js`).
- With a finger, a stroke near dark lamps is a stroke wherever it comes down, for the first seven houses and for four seconds after any stroke; further off it drags the view (`reach` in `flame.js`). A mouse sees its flame first and keeps to what is under it.
- The count of lamps is the score, and what the player pays for never lowers it: a raised house or a bridge roofed over burns at least as many as before, and while the work is on the count stands (`held` in `town.js`).
- A wish leads to a view in which its lamps are seen, wherever the player has put the house. One shut in behind others is looked at over the roofs in front, or from the lane's end (`peek` in `flame.js`), and the view is judged once more when it has arrived. The game itself never suggests a plot whose door faces a back wall (`suggestSpot`).
- A tall screen shows a deep strip of whatever lies under the eye, so there a view is also judged by how much of its lower half is roof (`underfoot`).
- A hint is for a hand that is stuck. While a stroke is lighting lamps, or while one in view can be lit, nothing is said.

## The end

When every quarter burns and the count passes a thousand, the river is ready: 灯河, the finale, at the player's own signal. Every lamp in town goes out but one; the player lights it; the light runs down the whole river from house to house to the top of the pagoda, with the full score and the river covered in lanterns. The wind that takes the lamps is the one from South Creek. The flame stays in the hand all the way: the view belongs to the music, but whatever the hand passes catches at once, up to nine seconds ahead of the families (`AHEAD` in `game/finale.js`), and the pagoda is the player's to light if they are first. It closes on a scroll of the player's own town, with its name, day and count, to keep and share. The town goes on afterwards.

## Resources

米 rice, 木 timber, 砖瓦 brick and tile, 银 silver, 人 residents, and 灯, which stands apart because it is the score.

## Art bible

- **Values:** walls are the brightest large surface and roofs the darkest; the water sits between them and mirrors both. One warm accent, lantern red. Everything else comes from the material.
- **Light:** by day a low sun, long soft shadows, haze that cools with distance; by night a deep blue moonlit sky where every roofline reads, and warm pools only where the player has lit them.
- **The interface** speaks the game's own language: ink, gold leaf, the red seal, paper slips and silk mounting, painted objects as icons. No web components. Text over the scene sits on paper.
- **Words:** plain and short. No slogans, no parallel couplets, no system voice.

## Architecture

- three.js r186, WebGL2, Vite. `src/main.js` starts it and joins the parts. `src/engine` draws: pipeline, light, water's mirror, weather, camera. `src/land` ground, water, trees, hills. `src/town` buildings and the kit of parts they are made of. `src/folk` people, animals, boats. `src/game` rules and save, no DOM. `src/play` what the player does in the world (flame, boat, net, river lanterns, festivals). `src/ui` all DOM. `src/audio` all sound. [How the picture is made](guide/README.md) has a chapter to each layer.
- **The lit town.** `src/play/flame.js` owns what is lit. `src/engine/lit-map.js` holds one texture over the site with the second each spot was lit; every shader that glows after dusk multiplies by `lrWake(vLrWP)`; the light grid skips a lamp whose `wake` lies in the future.

- **What is sent to the card.** Uploads in one frame are what makes a frame long here, not arithmetic: a card busy drawing 4K holds a 13 MB frame for 30 to 50 ms. `Lists` in `src/engine/cull.js` therefore remakes the drawn lists a few pools a frame, with room that grows with the speed of the eye; the lit town sends only the ground just touched (`WakeField.flush`). A coarse twin of a piece needs no shader of its own: give its pool `far: { geometry, material, at }`.

### flame (src/play/flame.js)

- State: `flame.sites` (Map id → `{ id, kind, rec, nodes, lit, ready, built, done }`), `flame.isLit(id)`, `flame.isReady(id)`, `flame.passes(a, b)`, `flame.REACH`, `flame.around(x, z, r)`.
- Actions: `flame.take(on)`, `flame.lightSite(id, { x, z, by })`, `flame.serialize()`, `flame.load(ids | null)` (null = everything lit), `flame.reset()`.
- Events, `flame.on(name, fn)`:
  - `ember { node, … }`, `out { x, y, z, site }`: a lamp woken but not open; a lamp the wind took (quarter habits)
  - `catch { x, y, z, lamps, by: 'hand'|'chain'|'boat'|'chase', site, k }`: one lamp caught, k is its place in the stroke
  - `site { site, rec }`: every lamp of a building burns
  - `built { site, rec }`: a new building can take the light
  - `far { site, x, y, z, shown }`: a press on a lamp the light cannot reach (shown: another in view can be lit and glows instead, so nothing is said)
  - `stroke { n }`, `change {}`

### game (src/game/game.js), beside what it already has

- `game.quarters` → `[{ id, zh, en, sites, lit, total, done }]`; event `quarter { quarter }`.
- `game.lamps` counts burning lamps only; event `lamps { count }` when it changes.
- `game.has(id)` and event `reveal { id }` for ids `counter`, `goods`, `shelf`, `goal`, `clock`, `chronicle`, `photo`, `boat`, `lanterns`, `boatlight`: what the player has met. The ui shows nothing before its id is revealed.
- The current goal's view also has `by: { pid, zh, en, trade }`, `say: { zh, en }`, `at: { x, z } | null`, `kind` (now also `light`), `sites`.
- `game.linkSpots(id, opts)`: spots for a piece where the light would pass on to a dark building.
- `game.dusk()`: eases the hour on to blue hour if it is day. Called when the flame is taken up.
- `game.finaleReady`, `game.finale()`; events `finale { phase }`.
- Event `homecoming { rec, family, people, from: { x, z } }` when a dark house's family returns.

### Calls main.js makes when they exist

`audio.lamp(catch)`, `audio.site(e)`, `audio.quarter(e)`, `audio.setLit(share)`, `audio.far(e)`; `fx.lamp(catch)`; `life.homecoming(e)`, `life.setLit(isLit)`; `hud.lamp(catch)`, `hud.site(e)`, `hud.quarter(e)`, `hud.far(e)`, `hud.reveal(e)`; `play.setFlame(flame)`.

## Checks

- Play from the title as a stranger, with real input, at 1920×1000, 390×844 touch and 844×390 touch, in 中文 and English.
- Each stroke, gap, bridge and boat pass filmed and looked at frame by frame.
- No frame over 50 ms while lighting a street; a cold first load that never freezes on screen.
- Bytes sent per frame while a street is lit: under 5 MB at the 95th percentile. Nothing in view missing from the lists while the eye swings (compare the lists with every piece inside the frustum).
- The stroke in both builds at one fixed scale, triangles counted (`test/stroke.mjs`): late frames no more than before. The picture alone hides it: once a list with too much room drew the close-up eaves nine times over, every still looked right, and one frame in eight of a stroke came late.
- Every house, asked for by a wish: at least one of its lamps in the picture, on all three screens (`test/views.py`).
- A clean console. The save survives a reload at every stage.
- Nothing on the water outshines a lamp: read the mirror's pixels (`pipe.reflection.rt`) while a street is lit and people go in at their doors. One wild pixel becomes a white pillar.
