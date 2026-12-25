# What is left

Kept by hand; last checked against `main` on 2026-12-25.

## Done
- The game: 80 prompts in seasons, six hidden values, growth, vitality, wilting,
  the three endings, naming, reflection.
- Cultivar names (`src/names.js`) and the journey text (`src/journey.js`),
  both on the reflection screen and the specimen card.
- Looks: 3D, Illustrated, ASCII, Crochet, Riso, Clay, Collage, Aura, Pixel
  Gothic, Cast Iron, Coloured Pencil, Oil Paint. Crochet, Collage, Riso and
  Aura are closed as far as the design goes.
- Tools: `node tools/test.js` (49 passing), `tools/simulate.js`
  (signal / noise 1.62x, wants > 1.3), `bench.html`, `shaders.html`, `?stats`.

## Waiting on the design
- **Oil Paint** is not closed: it is waiting on its finishing. Pixel Gothic,
  Cast Iron and Coloured Pencil have not been called closed either.
- **Returning questions.** From the second cycle on, re-ask a question the
  player answered at least 12 answers earlier, so the journey text can show a
  change ("at answer 3 you said this, at answer 31 you said that"). Needs a
  decision; the journey text has a place for it.
- **Condition override.** Once the plant is wilting or worse, make Shedding
  questions much more likely. The catch: the question sequence now depends only
  on the answers, which is what lets the tests tell answers from luck, and the
  plant's condition depends on growth luck. Either steer by something the
  answers alone decide, or leave the sequence as it is.
- **Specimen gallery.** Finished plants are already written to `localStorage`
  (`flower.archive.v1`, last 60) but nothing shows them. Needs a decision on
  whether the game gets a page that lists them.

## Design
The design is not closed. The screens and a screenshot of every look are in
Figma, to be redesigned there: https://www.figma.com/design/K9tBjmem98OwQ8pLp6836n
(page "UI screens (editable)": nine screens as live text and layers over the
game world; page "Looks (reference screenshots)": the twelve looks, one plant).
Nothing in the code follows the Figma file yet.

## Not planned
- Sound.

## Known limits (from the README, unchanged)
- Reloading does not reproduce an uninterrupted session (stream positions are
  not saved).
- Very long games get heavy: the per-section cache has no total cap.
- Framing can still land low on a sparse plant and on a seedling.
- Nothing casts a shadow onto anything else.
- Values rarely leave 0.25 to 0.75.
- Mobile gesture polish.

## Not checked by eye
The tests cover rules, not pictures. The newest work on Crochet, Collage, Clay,
Riso and Aura has not been looked at in a browser by the tests.
