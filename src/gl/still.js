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
  // (a look still laying paint is not still)
  if (r.busy) { r.stillKey = null; return false; }
  if (key === r.stillKey && now - (r.stillAt || 0) < STILL_MS) return true;
  r.stillKey = key;
  r.stillAt = now;
  return false;
}

/**
 * Draw the shader at fewer pixels when the machine cannot keep up, and at more
 * again when it can, as the flat renderer does for itself (Renderer2D.adapt).
 * Only frames drawn back to back are timed: a frame held at rest says nothing
 * about how fast the machine is. `r.renderScale` is read by the renderer's
 * resize(); the picture is stretched to fill the page, so a weak machine gets
 * a softer picture instead of a stuttering one.
 */
export function adapt(r, time, drawing) {
  const dt = r.callAt === undefined ? 0 : time - r.callAt;
  r.callAt = time;
  // (a frame of up to four seconds counts: on a weak machine a slow frame is the ordinary
  // frame, and it is the case this is for; longer is a pause, not a frame)
  const timed = drawing && r.drewLast && dt > 2 && dt < 4000;
  r.drewLast = drawing;
  // (held still on purpose, or asked not to: recordings run on a clock of their own)
  if (!timed || r.fixedScale || globalThis.__noAdapt) return;
  const d = Math.min(dt, 250);
  r.frameMs = r.frameMs === undefined ? d : r.frameMs * 0.8 + d * 0.2;
  r.sinceScale = (r.sinceScale || 0) + dt;
  if (r.sinceScale < 2000) return;
  const scale = r.renderScale ?? 1;
  let next = scale;
  if (r.frameMs > 26 && scale > 0.5) {
    next = Math.max(0.5, scale - 0.15);
    r.scaleCeiling = Math.max(0.5, scale - 0.05);
  } else if (r.frameMs < 17.5 && scale < (r.scaleCeiling ?? 1)) {
    next = Math.min(r.scaleCeiling ?? 1, scale + 0.1);
  }
  if (next !== scale) {
    r.renderScale = next;
    r.sinceScale = 0;
    r.stillKey = null;
  }
}
