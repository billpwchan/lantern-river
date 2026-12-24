# 3. The town remembers when

[Guide](README.md) · [中文](zh/03-the-town-remembers-when.md) · [Live page](https://denghe.billpwchan.art/?apart=when&lang=en) · Before: [One list to a kind](02-one-list-to-a-kind.md) · Next: [Every lamp casts a shadow](04-every-lamp-casts-a-shadow.md)

![The town at night, the light halfway through its streets](pictures/when-0.jpg)

The game is about carrying light. Sweep the flame along the lanterns and they catch one after another, the windows behind them come up, the wall beside warms, and the river has it all a second time.

That is a lot of different things: lanterns, window lattices, shop signs, lamp posts, the light on the paving, the glow in the mist. Each has its own shader. Telling every one of them about every lamp would be a mess.

## Store the second, not the state

One texture lies over the site, 512 by 512, a texel for each 80 centimetres of ground. It does not say whether a place is lit. It says **at which second** it was lit.

```glsl
float lrWake(vec3 wp){
  vec2 w = texelFetch(tWake, cell(wp.xz), 0).rg;
  float a = uNow - w.x - w.y * max(wp.y - 3.0, 0.0);   // seconds since the light came here
  return a <= 0.0 ? 0.0 : (1.0 - exp(-a * 9.0)) * (1.0 + 9.0 * a * exp(-a * 5.0));
}
```

Anything that glows multiplies itself by `lrWake` of its own position. There are no events and no lists of listeners. From one number each surface works out its own flare and how it settles, and a lamp lit three seconds ago looks it.

The second channel says how much later each metre above the ground follows. That is the whole trick behind the pagoda, which lights from the foot up.

## Lighting a house is a stamp

When a lamp catches, JavaScript writes the present second into a small disc of that picture. When the house behind it takes the light, it writes a box, a little later towards the ends:

```js
field.box(x, z, hx, z0, z1, yaw, (along) => t + 0.09 * Math.abs(along - from));
```

So the windows come up outwards from the lamp you touched. Only the ground just changed is sent to the card, about 20 KB for a house where the whole sheet is 2 MB.

The same trick stores three more states in the same number. A second far in the future means *dark*. One further still means *dark, but the flame could reach it now*, and those lamps breathe a faint ember. The last means *the hand has passed*: a live coal that waits for somebody to open the lamp.

![A little later: the light has reached the pagoda](pictures/when-1.jpg)

## A trap

The lamps that light the walls ([next chapter](04-every-lamp-casts-a-shadow.md)) sit in a grid that is rebuilt when the next lamp is due. That is enough as long as time runs forwards. The page with the slider is the first place where it runs backwards, and there the windows went dark on cue while the walls stayed orange. The grid now remembers when the last lamp caught as well as when the next one will.

## Read on in the code

- `src/engine/lit-map.js` is the picture, `lrWake` is in `src/engine/glsl.js`
- `src/play/flame.js` decides who can take the light, and stamps it
- `test/unit/light.test.js` turns the clock back
