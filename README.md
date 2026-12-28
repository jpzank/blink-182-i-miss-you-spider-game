# I Miss You — A blink-182 Game

Explore a candlelit mansion **as a spider**, inspired by the atmosphere of blink-182’s *I Miss You* music video. Crawl on walls and ceilings, fly along your own silk, find three threads and reach the spider waiting at the window.

A night lasts as long as the song. Hunt moths in chains, stay out of the Sphynx cat's reach, and see what rank the morning brings. The first house of each day is the same for everyone; every one after it is new, a little harder and has a twist of its own. Twelve deeds unlock silk in other colours.

**[Play the game](https://blink-182-i-miss-you-spider-game.vercel.app/)** · **[Contribute](CONTRIBUTING.md)** · **[Roadmap](docs/ROADMAP.md)** · **[Asset credits](THIRD_PARTY_NOTICES.md)**

![The mansion, band and spider in the browser game](dist/share-en.png)

The playable adventure is called *Between the Threads*. This repository uses the more explicit `blink-182-i-miss-you-spider-game` name so fans can find it. It is an independent fan project, not an official blink-182 game.

## Help make it better

Artists, animators, game designers and developers are welcome. The biggest opportunities are more natural characters and animation, richer lighting and materials, better spider movement, clearer exploration and mobile performance. Fork the repository and open a pull request. For a large change, open an issue first so we can discuss the approach.

Editable Blender scenes, source textures, model-building scripts and the complete browser game are included. No account, API key, game engine subscription or backend is needed to run it.

## Play locally

Requirements: **Python 3** for the local server. **Node.js 22+** is needed for the checks and npm shortcuts.

```sh
git clone https://github.com/jpzank/blink-182-i-miss-you-spider-game.git
cd blink-182-i-miss-you-spider-game
python3 -m http.server 4173 -d dist
```

Open **http://localhost:4173**. `npm start` runs the same server. On Windows, use `py -3 -m http.server 4173 -d dist` if `python3` is unavailable.

Three.js is already vendored, so installation is unnecessary for playing or running tests. Serve the directory over HTTP instead of opening `index.html` as a file. The official YouTube player requires internet access; the game can still run when the video is unavailable.

```sh
npm test
npm run check
```

`npm ci` is only needed when working with the npm copy of Three.js. The browser imports the files in `dist/vendor/`; changing the npm dependency alone does not replace those files.

## Controls

| Control | Action |
| --- | --- |
| WASD / arrow keys | Crawl, on any surface |
| Shift | Run (the cat hears it) |
| Mouse | Look around; drag instead if mouse look is off |
| Click / F | Shoot silk and fly along it |
| Space | Jump, or let go of the silk; hold while falling to float |
| E | Weave a thread, cross, or finish the reunion |
| Q | Face the next objective and light up the moths |
| V / N | Show or hide the video / pause or play the music |
| Esc | Pause / resume |
| Touch: left stick | Crawl; push to the edge to run |
| Touch: drag, tap | Look around; shoot silk at what you tapped |
| Controller | Sticks to crawl and look, A jump, X or RT silk, Y weave, B sense, LT run, Start pause |

### Points

A moth is worth 50 and a golden one 200, more in mid-air, multiplied by a chain of up to ×5 while catches are less than five seconds apart. Threads, narrow escapes, an unseen night and the time left on the song add to the total. The time bonus grows with the moths caught and is paid in full from ten on. In the last chorus, the final thirty seconds of the song, every moth adds 50 more. Records, deeds and settings stay in the browser's local storage; nothing is sent anywhere.

The × in the video panel closes it while music continues. **Show video** reopens the same player. **Pause music** controls the soundtrack separately. The pause menu holds look speed, a steady camera (also used when the system asks for reduced motion), mouse look, sound effects, the deeds and the silk colours.

The reclining scene is on the right of the entrance, beneath the window. Climb the hanging cover to explore the bed. The Sphynx cat wakes to noise and closeness. Stand still when she stares, leap aside when she crouches: she lands where you were. If she gets you, you wake at your last thread.

## Project map

| Path | Purpose |
| --- | --- |
| `dist/game.js` | Game loop, camera, flow between screens |
| `dist/rules.js` | Objectives, progression, silk supply and completion rules |
| `dist/night.js` | One night: moths, cat, score and records together |
| `dist/score.js`, `dist/deeds.js`, `dist/moods.js`, `dist/coach.js` | Points and ranks, deeds and silk colours, the twist of each night, one-time hints (pure, tested) |
| `dist/moths.js`, `dist/cat.js` | What the spider hunts and what hunts the spider |
| `dist/crawler.js`, `dist/solids.js` | Movement on any surface, over signed distance fields |
| `dist/legs.js`, `dist/silk.js`, `dist/spider.js` | Planted feet, strands, spider geometry |
| `dist/input.js`, `dist/hud.js`, `dist/settings.js` | Keyboard, mouse, touch and controller; interface; saved options |
| `dist/world.js`, `dist/interior.js`, `dist/paintings.js`, `dist/garden.js` | Mansion, fire and window, portraits, garden |
| `dist/render.js`, `dist/batch.js` | Post-processing with adaptive quality, merging of static geometry |
| `dist/sfx.js` | Sound effects, synthesised in the browser |
| `dist/performance.js`, `dist/anatomy.js` | The band's performance, written for the whole song and posed bone by bone |
| `dist/musicians.js`, `dist/instruments.js` | Band loading, instruments, drum kit and microphones |
| `dist/alcove.js` | Bed, reclining figures and walkable textiles |
| `dist/music.js` | Official YouTube player and soundtrack clock |
| `dist/style.css`, `dist/index.html` | English interface and responsive layout |
| `dist/models/`, `dist/textures/` | Ready-to-use runtime assets |
| `assets-src/`, `scripts/` | Editable art sources and Blender builders |
| `tests/` | Progression, movement, cat, moths, score, sound, music and asset checks |

Local modules are imported with a `?v=` number. Raise it in every file at once when releasing: two different numbers load the same module twice.

This is a buildless static game. Vercel serves `dist/` and deploys the `main` branch. Pull requests can get preview deployments; changes from forks require owner authorization in Vercel. GitHub validation CI runs checks separately. See [deployment instructions](docs/DEPLOYMENT.md).

## Editing the art

See **[the asset workflow](docs/ASSET_WORKFLOW.md)** for Blender files, export conventions and model checks. Builders were developed with Blender 5.1.2 and use the sources included here.

```sh
blender -b --python scripts/build-musicians.py
blender -b --python scripts/build-reclining-women.py
blender -b --python scripts/build-sphynx.py
```

These commands overwrite the corresponding generated GLBs and some baked source maps. Commit your work first. You do not need Blender to play or change gameplay.

## Current limits

The mansion is an artistic interpretation of the video set. Faces, anatomy and performances are approximations; the band's playing is generated for the length of the song, not motion capture, a transcription or exact lip-sync, and the other characters use short authored loops. Close-up fabric and hair still need work. Desktop viewport tests do not replace testing on a physical phone, and frame rates on real graphics cards still need reports: development checks ran on a software renderer. Quality steps down by itself when frames take too long. These are good places to contribute.

## License and credits

Original project code and original project-authored materials are offered under the **[MIT license](LICENSE)**, subject to the component notices in **[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)**. Three.js retains its MIT notice. MakeHuman core assets and Poly Haven assets retain their CC0 status.

The *I Miss You* recording and music video are **not included or licensed by this repository**; playback uses the official YouTube embed. The project license does not grant rights to the band’s name, trademarks or likenesses. This project is not affiliated with or endorsed by blink-182.

The public baseline comes from playable revision 7; see [source provenance](docs/SOURCE_PROVENANCE.md).
