# Community roadmap

These are contribution directions, not promised release dates. Open an issue with a small, demonstrable improvement and discuss larger replacements first.

## Graphics

- Improve facial likeness and skin shading without relying on baked directional shadows.
- Refine hair silhouettes, fabric that moves with the body, and contact with pillows.
- Arrange the band's parts in `dist/performance.js` closer to the record, by ear.
- Give the Sphynx more natural anatomy and grooming, with fewer triangles where possible.
- Improve mansion lighting and materials under the low spider camera, and compare the quality steps in `dist/render.js` on real graphics cards.
- Explore mesh/texture compression and level of detail while measuring loading and rendering on real phones.

## Gameplay

- Tune points, chains and ranks (`dist/score.js`) with people who have not seen the code.
- Add moth perches, deeds and hints that reward the alcove, the gallery and the far corners of the garden.
- Play against the cat on later nights and report where she feels unfair.
- Try touch and controller play on real devices: look speed, button reach, aim help.
- Test camera comfort and accessibility with people who play the game.

## Good first contributions

- Document a reproducible visual or collision issue with a location and short capture.
- Improve one material or small prop, showing before/after views in the game.
- Test on a physical mobile device and report loading time, frame rate, browser and hardware.
- Improve English instructions where a new player gets lost.
- Add a focused regression test for a confirmed progression or music-control bug.
