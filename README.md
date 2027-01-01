# Rustbloom

A side-view 3D sandbox for phones and computers. Small robots land on a rusty planet, dig, craft, build and fight, and bring it to life with Bloom beacons. Play alone or host a game and share a five-letter code.

Everything is generated in code: terrain, models, sky, sound and music. There are no image, model or audio files.

## Run it

It is a static site with no build step:

```sh
npx serve .
```

Opening `index.html` straight from disk will not work, because browsers block JavaScript modules there.

## Put it on GitHub Pages

Push these files to a repository, then choose **Settings > Pages > Deploy from a branch**, branch `main`, folder `/ (root)`.

## Controls

| | Touch | Keyboard and mouse |
|---|---|---|
| Move | Left stick | A and D |
| Jump, hold to fly | Arrow button | Space |
| Dig, build, attack | Right stick, or tap the ground | Aim and click |
| Drop through girders | Left stick down | S |
| Quick bar | Tap | 1 to 7, or the wheel |
| Bag and crafting | Yellow button | E |
| Full screen | Corner button, top right | Corner button, top right |
| Repair kit | Tap it twice | Q |

## How co-op works

Player 1's browser runs the planet. Friends connect to it directly over WebRTC, and the free public PeerJS broker only introduces them. Up to 8 friends can join. The planet closes when the host leaves, and it is saved in the host's browser. Each player keeps their own robot and bag.

Some strict office or school networks block direct connections. For those, run your own broker and TURN server and pass them to `new Peer()` in `js/net.js`.

## Where things are

| File | What it does |
|---|---|
| `js/data.js` | Blocks, items, recipes, goals and balance numbers |
| `js/worldgen.js` | Builds a planet from a seed |
| `js/world.js` | Live tiles, water, objects, saving, and the light map |
| `js/sim.js` | Physics, creatures, the Wurm, turrets and growth. Runs on the host |
| `js/net.js` | Hosting, joining and message transport |
| `js/game.js` | Input, the local robot, digging, building, combat and menus |
| `js/terrain.js` | Bevelled 3D ground and its PBR materials |
| `js/shade.js` | Shared lighting and reflections |
| `js/view.js` | Camera, sky, water, props, particles and bloom |
| `js/models.js` | Robots, creatures, machines and item icons |
| `js/ui.js`, `js/audio.js` | Screens and sound |
| `js/lib/` | three.js r180 and PeerJS 1.5.5, both MIT |
