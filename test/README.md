# Checks

`npm test` runs `test/unit`: half a second, no browser. Everything else opens a page, so start one first (`npm run dev`, or a build) and give its address as URL. The browser is the Google Chrome on this machine, or `CHROME=/path`.

## Did I break something?

| | |
|---|---|
| `node test/same.mjs OLD_URL NEW_URL [OUT]` | Do two builds draw the same town? Both run on one clock and one chance (`stage.mjs`), so every frame can be compared pixel by pixel: eight views, then building, raising, planting, rowing, lighting, the festivals and the ending. For a change that should change nothing |
| `node test/apart.mjs URL [desk\|phone\|wide]` | The pages of `?apart`, with a real pointer, finger and keyboard |
| `python3 test/oldsave.py PORT URL` | Does a town saved by the first version still open whole |
| `python3 test/play.py PORT URL [SECONDS]` | A new game from the title to the last wish, with real clicks. Says where it sticks. Some twenty minutes |
| `python3 test/clicks.py PORT URL OUT` | What would a click choose, all over the picture. Can the people in sight be clicked |
| `python3 test/phone.py PORT URL WIDTH` | Fingers: two quick strokes both light a house, a drag low on the picture moves the view |
| `python3 test/views.py PORT URL` | Does the wish for each house lead to a view in which its lamps can be seen |

PORT is a browser held open by `PORT=7801 node test/drive.mjs`, which takes real mouse, key and touch input over `POST /do`. Give it `W`, `H`, `DPR` and `TOUCH=1` for a phone.

`play.py` leaves four things to the game instead of the pointer: hanging the lantern at the bow, casting a net, setting lanterns on the water, and rowing to houses far off. Play those by hand.

## Is it fast?

| | |
|---|---|
| `node test/passes.mjs URL [W H DPR]` | What each pass costs on the graphics card, and each layer of the guide with and without it |
| `node test/perf.mjs URL OUT [W H DPR TOUCH]` | Frame times in a real window: dark, during a stroke, lit, near, far, by day |
| `test/ab.sh OLD_DIST NEW_DIST ROUNDS W H DPR [t]` | Two builds turn about, so that whatever else the machine is doing falls on both |
| `node test/stroke.mjs [-s SCALE] OLD_URL NEW_URL` | The same stroke in two builds: late frames, script time, triangles, calls |
| `test/cold.sh DIST` | Does it stall while the driver compiles shaders it has never seen |
| `node test/open.mjs URL OUT [W H DPR TOUCH]` | What a stranger lives through from opening the page to a minute of play: every stall, and what came down the wire before play. `NET=20` for a 20 Mbit/s line, `WARM=1` for a second visit |

If something else on your machine uses the graphics card, put `test/gpu.sh` in front of a command. It waits until the lock named in `test/gpu.local` is free, and without that file it simply runs.
