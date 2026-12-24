# 1. A house is a list

[Guide](README.md) · [中文](zh/01-a-house-is-a-list.md) · [Live page](https://denghe.billpwchan.art/?apart=house&lang=en) · Next: [One list to a kind](02-one-list-to-a-kind.md)

![The frame of a house standing on its plinth while the roof beams come down](pictures/house-0.jpg)

There is no model of this house anywhere in the repository. There is a function that takes a seed, a width and a number of storeys, and writes a list:

```js
L.box('granite', x0, x1, 0, 0.42, z0, z1, at(0.1), stone);     // the plinth
L.add('post', [x, y, z], [0, 0, 0], [0.24, h, 0.24], at(0.6), wood);
L.add('tile', [x, y, z], [pitch, 0, 0], [0.2, 0.06, len], at(2.4, 0.5, MODE.LAY), clay);
```

Every line is one piece: which list it belongs to, where it stands, how large it is, and when it arrives. The mansion in the picture has 3,559 of them.

## The building show costs nothing

The last part is what makes the house go up. Four numbers travel to the graphics card with each piece, once, when the building is placed:

```glsl
attribute vec4 aBuild;   // start second, duration, height it falls from, how it arrives
uniform float uBuildT;   // the town's clock

float bp = clamp((uBuildT - aBuild.x) / aBuild.y, 0.0, 1.0);
if (bp <= 0.0) transformed *= 0.0;                                   // not here yet
else if (mode == DROP) transformed.y += aBuild.z * (1.0 - bp * bp);  // still falling
```

After that JavaScript touches nothing. It moves one number forward each frame, and thousands of posts, boards and tiles find their own places. When the show is over the same shader goes on drawing the same pieces, so a finished house is no special case.

![The same house with its walls and roof on](pictures/house-1.jpg)

Because the picture depends only on the clock, time can also run backwards. The slider on the live page does nothing but set `uBuildT`.

## Why a list is worth it

- **Changes are cheap to write.** A courtyard, a covered walk or a second storey is a few more lines, and it comes with its own building show.
- **Everything else can read it.** The shadows, the light under the eaves and the places where lanterns hang all come from the same list.
- **A save is tiny.** It stores the seed and the plot. The house is written out again from those, the same every time.

## A trap

Tiles are laid in rows, from the eave up. The obvious way is to draw the whole row and throw away the pixels past the front with `discard`. That one word, sitting in the shader of every finished roof in town, switches off the graphics card's early removal of hidden surfaces. The row is shortened in the vertex shader instead: the vertices past the front are pulled back to it.

## Read on in the code

- `src/town/house.js` writes the house, `src/town/house/part-list.js` is the list itself
- `src/town/kit/materials/surface.js` has the arrival animation (`mode` 0 to 5)
- `test/unit/buildings.test.js` checks that every building is made of pieces that exist
- Want to add one? See [CONTRIBUTING](../../CONTRIBUTING.md)
