// The town is made in the page's own time. A long piece of making is cut wherever it says so: once a slice is used up
// the page draws a frame and takes the hand's moves (there is a flame to play with meanwhile, public/opening.js).
// In a loop: if (due()) await breathe();
let at = 0, slice = 14;
export const breathe = () => new Promise((r) => {
  const t = performance.now();
  // (where the card is busy finishing programs a frame is slow to come round: as long is worked as was waited, so the
  // making is not strung out behind it)
  const go = () => setTimeout(() => { at = performance.now(); slice = Math.max(14, Math.min(60, at - t)); r(); });
  if (document.hidden) go(); else requestAnimationFrame(go); // (a page opened behind another draws no frames)
});
export const due = () => performance.now() - at > slice;
