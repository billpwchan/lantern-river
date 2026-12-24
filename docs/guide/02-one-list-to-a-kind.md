# 2. One list to a kind

[Guide](README.md) · [中文](zh/02-one-list-to-a-kind.md) · [Live page](https://denghe.billpwchan.art/?apart=pools&lang=en) · Before: [A house is a list](01-a-house-is-a-list.md) · Next: [The town remembers when](03-the-town-remembers-when.md)

![Left of the line every surface has a flat colour of its own; right of it the town as it is](pictures/pools.jpg)

The town in this picture stands on 101,704 pieces. Asking a graphics card for a hundred thousand things one by one keeps the processor busy long after the frame is due. Asking for one thing a hundred thousand times is a single request, and that is what instancing does.

So all pieces of one shape and one surface share a list, whichever house they belong to. The kit has 23: granite blocks, posts, beams, tile rows, lattice panels, lanterns and so on.

```js
const pools = {
  granite: new Pool('granite', GEO.box(), M.granite, 8192),
  post:    new Pool('post', GEO.postRound(), M.wood, 2048),
  tile:    new Pool('tile', GEO.strip(), M.tile, 16384, { far: { geometry: GEO.stripFar(), material: M.tileFar } }),
  …
};
```

Placing a house writes its pieces into free slots of these lists. Ten more houses make the lists longer and add none.

## Leaving out what nobody sees

Instancing has a catch: a list is drawn whole. Standing by the water, seven triangles in eight were behind the player or past the edge of the picture, and the card worked on every one.

The lists are therefore kept sorted by squares of ground, eight metres a side. When the eye has moved far enough, the squares in view are copied, in runs, into the buffers that are really drawn. Whatever is out of sight but still throws a shadow into the picture comes after them in the same buffer, so the shadow pass draws the list to a greater length than the main pass:

```
[ in view ……………………… | out of view, shadow in view …… ]
  main pass draws this far ↑                    shadow pass draws this far ↑
```

## Less detail, further off

Four of the lists carry a coarser twin for the distance, and two a finer one for the nearest few metres. A tile row a street away is a strip with its waves drawn on. Within fourteen metres of the eye, the ends of the eaves are carved.

A frame of the town comes to between 270 and 560 draw calls and 8 to 14 million triangles, with the people, trees, shadows and the mirror counted in. The card needs 8 to 16 milliseconds for it.

## A trap

The first version rebuilt every list whenever the view had changed enough. The arithmetic was fast. But it sent 13 MB to a card that was busy drawing a 4K picture, and that frame waited 30 to 50 milliseconds. Now the lists are made a little larger than the view needs, and the work of the next set starts before the room runs out, a few lists a frame.

## Read on in the code

- `src/town/kit.js` lists the pools, `src/town/kit/pool.js` lends out the slots
- `src/engine/cull.js` sorts, copies and spreads the work over frames
- `src/town/kit/shapes.js` has the shapes, near and far
