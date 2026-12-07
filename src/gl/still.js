// Whether a frame would be the same picture as the last one drawn.
//
// The looks drawn from the flat sketch (collage, the soft looks, pixel) redraw
// the whole world and the plant onto sheets, upload them to the GPU and run a
// heavy shader over every pixel, every frame — and most of a game is spent
// with nothing changing: a question being read, the camera at rest. A canvas
// that is not drawn to keeps showing what it last showed, so a still frame is
// simply not drawn. What does move at rest (birds, fish) is kept alive at a
// low rate, which in a picture made of paper or pixels reads as its own.

/** Milliseconds between frames when nothing but the creatures is moving. */
const STILL_MS = 125;

/**
 * True if `r` need not draw this frame. Keeps its own key on `r`; anything
 * that must force a frame (a resize, a new look, a capture) clears `r.stillKey`.
 */
export function unchanged(r, plant, cam, reveal) {
  const s = r.sketch;
  const key = [
    r.pw, r.ph, Math.round(cam.x * 4), Math.round(cam.y * 4), Math.round(cam.zoom * 2000),
    plant?.sections?.length, reveal ? `${reveal.step}:${reveal.progress.toFixed(4)}` : '-',
    s?.worldKind, Math.round((s?.nightness ?? 0) * 200), r.mode ?? '',
  ].join('|');
  const now = performance.now();
  if (key === r.stillKey && now - (r.stillAt || 0) < STILL_MS) return true;
  r.stillKey = key;
  r.stillAt = now;
  return false;
}
