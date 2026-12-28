# Working on graphics and animation

## Editable sources

| Asset | Blender source | Builder | Runtime export |
| --- | --- | --- | --- |
| Band | `assets-src/musicians.blend` | `scripts/build-musicians.py` plus `scripts/band-details.py` and `scripts/band-heads.py` | `dist/models/musicians-v7.glb` |
| Reclining figures | `assets-src/reclining-women/reclining-women.blend` | `scripts/build-reclining-women.py` | `dist/models/reclining-women-v6.glb` |
| Sphynx | `assets-src/sphynx/sphynx.blend` | `scripts/build-sphynx.py` | `dist/models/sphynx-v7.glb` |

The Blender scenes embed their image data and keep both image paths and packed-resource source paths relative to the project tree. Keep those fields, render output paths, and any File Browser workspace paths free of workstation-specific directories before saving a source file. Source maps are also included for painting and rebuilding. The builders were tested with Blender 5.1.2; the band and Sphynx builders were last run with Blender 5.2.2 LTS (also usable as the `bpy==5.2.2` Python module with its bundled numpy). Use `blender -b --python <script>` from the project root. The band and Sphynx builders start from an empty factory scene and re-pack images with project-relative source paths before saving. They regenerate meshes and exports, so manual Blender edits should be preserved on a branch before rerunning a builder.

The spider, bed and much of the environment are procedural JavaScript geometry, so edit their runtime modules directly. Furniture comes from the credited Poly Haven models.

## Heads, hair and skin shading

`scripts/band-heads.py` gives each musician's head its own UV set (`HeadUV`): the face and temples are wrapped cylindrically around the skull, and the crown, nape, ears and hidden folds are packed above. It bakes per-member face albedo (1536 px), roughness and tangent normal maps from the facial atlas plus procedural relief (pores, expression creases), builds a strand-textured hair volume grown from the scalp with strand cards on top, replaces the proxy eyes with smooth eyeballs, a raised cornea and procedural irises, adds eyelash strips on MakeHuman's eyelash helpers, which close with the lids, and teeth and a tongue from its mouth helpers. Hair textures share one neutral strand map; `dist/musicians.js` applies each member's hair colour. At runtime the strand cards and lashes are drawn twice, an alpha-tested core plus a blended copy that softens the cut-out edges, and both are left out of the SSAO normal pass (flag `userData.noSSAO`, honoured in `dist/game.js`).

`dist/skin.js` patches the physical lighting of skin materials at runtime: a red-shifted wrapped diffuse approximates subsurface scattering, and an optional per-vertex `thin` mask (exported as the Sphynx's `Thin` colour attribute) lets backlit ears glow. Eyes become clear-coated physical materials.

## Clothes

`scripts/band-details.py` dresses the band. `cloth_folds` bakes a tangent normal map per costume: rings of cloth at elbows, knees and ankles, pulls from the armpits and the crotch, slack at the waist. Travis's T-shirt and trousers are painted over MakeHuman's own occlusion map, his suspenders are laid on the shirt and share its weights, and `tuck_under` sinks the body slightly below the garment so bent joints never show skin through cloth.

## The performance

The band GLB holds a rest pose and no animation. The show is written and posed in the browser:

| Module | What it does |
| --- | --- |
| `dist/performance.js` | Writes the whole song once (bass notes, chords, picking, drum strokes, glances, blinks, syllables) and, for any moment of it, places hands, feet, sticks, instruments, spine and gaze |
| `dist/anatomy.js` | Turns those targets into bone rotations: two-bone arms and legs, collarbone and forearm twist, fingertips solved onto a point, neck, eyes, lids and mouth |
| `dist/instruments.js` | Builds the upright bass, hollow-body guitar, drum kit and microphones at the size the hands expect |
| `dist/musicians.js` | Loads the model, joins the three and drapes the guitar strap |

Everything is in units of about 47 cm, relative to each man's spot in `PLACES`: x to his left, y up, z towards the room. Move a drum in `KIT` or a string in `BASS`/`GUITAR` and both the mesh and the hands follow; then update the matching shapes in `dist/solids.js`. The timeline keeps the record's tempo (110 BPM) and which man sings when. The notes, fills and looks are arranged to look played: they are not a transcription, motion capture or exact lip-sync.

`tests/performance.test.js` plays the whole song on the shipped skeletons and fails if a finger leaves its string, a stick misses its drum or any joint moves faster than a person can. Run it after changing a pose or rebuilding the model.

![The band before and after, from the same cameras in the running game](images/band-performance-before-after.jpg)

## Coordinates and animation

Blender uses Z-up; GLB export converts to the game's Y-up coordinates. The reclining figures lie along local X, heads toward +X; the Sphynx faces local +Z in glTF, with feet near Y=0. Inspect the loading groups in `dist/alcove.js` for placement. The band's bones are posed relative to their rest pose, so a rebuilt skeleton keeps working as long as MakeHuman's bone names stay.

Use self-contained GLBs with embedded textures. Preserve working skins, node names, clips and loop durations unless you update the corresponding loader/tests. Bake procedural Blender materials into textures for the browser. Include a normal map when it helps; avoid adding geometry that does not contribute at the actual game camera scale.

## Keep downloads small

Blender embeds many opaque images as PNG. After an export, run `python3 scripts/pack-textures.py dist/models/<file>.glb` (needs Pillow): it turns those into JPEG inside the GLB and leaves geometry, animation and transparent images untouched. The start button counts loading by file size, so update `SIZE` in `dist/progress.js` when a character file changes a lot.

## Verify a replacement

1. Run `npm test` and `npm run check`.
2. Inspect the asset in the running game, with its actual lighting and animation.
3. Check close-up contact, silhouettes, alpha edges, skinning, loops and shadows.
4. Test associated collisions, climbing and checkpoint behavior.
5. Record any change in model size, triangle count and frame rate; identify the test device.
6. Include the editable source and attribution with the exported file.

The current characters are approximations. The band faces come from an AI-generated likeness atlas projected onto CC0 MakeHuman heads; the Sphynx is an original procedural sculpture. Do not label improvements as exact scans or motion capture unless that is actually how they were produced and the source can be redistributed.
