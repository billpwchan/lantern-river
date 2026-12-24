# 7. Between the lamps there is air

[Guide](README.md) · [中文](zh/07-air-and-film.md) · [Live page](https://denghe.billpwchan.art/?apart=air&lang=en) · Before: [A second town in the water](06-the-town-in-the-water.md)

![Left: every roof equally sharp. Right: mist on the water, glow around the lamps, the pagoda pale in the distance](pictures/air.jpg)

The left side has everything the earlier chapters built. It still looks like a model in a glass case, because nothing lies between the eye and the pagoda. This last layer costs the least of all, around half a millisecond, and changes the picture the most.

## Distance

Every material ends with the same few lines. They work out how much air lies on the way to the surface and mix in its colour:

```glsl
float haze = density * dist * dist / (dist + 120.0);
vec3 air = mix(coolAwayFromSun, warmTowardsSun, facingSun);
color = mix(air, color, exp(-haze - mist));
```

`dist / (dist + 120.0)` keeps the first hundred metres clear. The town stays crisp, and the ridges behind it still fade one after another.

The mist is a second, thin layer that lies on the water and thins out with height. Its density drifts with slow noise, so it comes in banks. Its colour is whiter than the haze: droplets scatter all colours alike.

## Lit air

Air near a lamp is bright. A pass at a quarter of the resolution walks from the eye into the scene in twenty steps and collects lamp light and sunlight on the way. Both are looked up, as in [chapter 5](05-how-much-sky.md): the sun in a mask of what it reaches, the lamps in a coarse volume that holds the light of all of them together. It is laid back over the full picture from the neighbours that lie at the same depth, or the glow behind a roof would leak over its edge.

## Glow, and what must not glow

Bloom usually turns into a veil over everything bright. Here the threshold follows the exposure, and it is set above a white wall in full sun. Only lanterns, the sun and its glints on water pass it.

## Film

The picture so far is in real proportions of light, where a lantern is hundreds of times brighter than the wall next to it. The last pass brings that on to a screen: exposure measured from the picture itself and eased like an eye getting used to the dark, a curve that rolls bright values off gently, slightly different tints for lights and shadows, a little grain.

## A trap

Light that is right for a street is wrong from above. Down by the water the moon has to be strong enough to show the eaves. From a height the same moon lies on every roof and field, and the lit streets, the reason for going up there, drown in it. So as the eye rises at night the moon and the sky step back in favour of the lamps, by as much as the town is lit. While it is still dark they come forward, since there is nothing else to see it by. A photographer would expose the two pictures differently too.

## Read on in the code

- `ATMOS` in `src/engine/glsl.js` is the haze and the mist
- `src/engine/post.js` has the lit air, the glow and the last pass
- `src/engine/environment.js` sets the colours for each hour, season and weather, `uAloft` in `src/main.js` is the view from above

---

That is the whole frame. If you change something in it, `node test/same.mjs OLD_URL NEW_URL` tells you, pixel by pixel, what else you changed.
