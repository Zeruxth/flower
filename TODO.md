# What is left

Kept by hand; last checked against `main` on 2026-12-25.

## Done
- The game: 80 prompts in seasons, six hidden values, growth, vitality, wilting,
  the three endings, naming, reflection.
- Cultivar names (`src/names.js`) and the journey text (`src/journey.js`),
  on the reflection screen and the specimen card.
- Returning questions: from answer 23, a question answered 12 or more answers
  ago comes back now and then; the journey text tells what changed.
- Looks: 3D, Illustrated, ASCII, Crochet, Riso, Clay, Collage, Aura, Pixel
  Gothic, Cast Iron, Coloured Pencil, Oil Paint. All closed as far as the
  design goes except Coloured Pencil.
- Tools: `node tools/test.js` (50 passing), `tools/simulate.js`
  (signal / noise 1.63x, wants > 1.3), `bench.html`, `shaders.html`, `?stats`.

## Open
- **Coloured Pencil** was built again on 25 Dec from real strokes (the earlier versions guessed them per pixel, and read as scribble). The flowers were then redrawn with far fewer marks (they looked generated), with more bare paper and the sheet's grain visible. Waiting for the verdict. Not yet seen on a real graphics card: check how it runs, above all while the camera moves.
- **The design is not closed.** The working file is "Visual Development" in
  Figma (https://www.figma.com/design/lXuTIkNilpR0Wnvh8ewYyJ/Visual-Developement,
  page "UI"): the looks board is there, and below it nine screens of the game
  as it is now, as live text and layers (question with two and four choices,
  slider, action, condition note, history, ending, reflection, specimen card).
  Nothing in the code follows that file yet; redesign there, then bring it back.
- **Specimen gallery (the archive).** Finished plants are already written to
  `localStorage` (`flower.archive.v1`, last 60: name, reflection, journey
  text, facts) but nothing shows them. To be built after the UI is designed,
  with its own screen in the Figma file.

## Decided against
- Condition override (Shedding questions more likely as the plant wilts): it
  would tie the questions to growth luck and make the answers-versus-luck
  measurement meaningless.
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
The tests cover rules, not pictures. The returning-question wording in the
journey text has been read on a few generated games, not on real play.
