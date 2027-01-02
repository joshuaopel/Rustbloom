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
| Dig, chop, attack | Right stick, or tap | Aim and click |
| Build | Tap or drag on the screen | Click or drag. B changes the tool, right-click takes back |
| Open lockers and stations | Green button | F |
| Drop through girders | Left stick down | S |
| Quick bar | Tap | 1 to 7, or the wheel |
| Bag and crafting | Yellow button | E |
| Full screen | Corner button, top right | Corner button, top right |
| Repair kit | Tap it twice | Q |

## Gathering and building

Chop rust trees for wood and sap, cut bushes and cactus for fiber, pick up scrap, and dig rock, clay, sand, coal and ore. A Workbench opens the first recipes, a Smelter turns ore into bars, clay into brick and sand into glass, and a Fabricator makes machines and gear.

While you hold a block, four tools appear: **Tap** places one, **Line** drags out a floor or wall, **Room** drags out a whole room with a back wall and a door if you carry them, and **Take** removes things. There are two kinds of wall. **Backdrops** go behind you and close a room in visually. **Walls** are thin slabs that block robots, creatures and shots. Creatures pound on walls and doors to reach you, so material matters:

| Wall | Glass | Wood | Stone | Brick | Iron | Cobalt | Prism |
|---|---|---|---|---|---|---|---|
| Strength | 25 | 40 | 100 | 150 | 300 | 550 | 900 |

**Floors** are the same slabs lying flat, in the same seven materials and strengths. They work as floors, ceilings or paving set into the ground.

The starter drill only reaches the tile next to you. Each better drill reaches one tile further, up to five.

Damaged walls mend slowly, or quickly with a Mender in town. A closed room with a backdrop, a door, a light, a table and a chair counts as a home, where robots recharge fast.

## Townsfolk

Each free home can bring in a neighbor: a Trader first, then a Mender, Gardener, Miner and Builder as you progress. They trade in cogs, which creatures and chests drop and the Trader pays for your finds. The Town tab shows who is coming and what your room still needs.

## How co-op works

Player 1's browser runs the planet. Friends connect to it directly over WebRTC, and the free public PeerJS broker only introduces them. Up to 8 friends can join. The planet closes when the host leaves. Each player keeps their own robot and bag.

## Saved planets

Planets save by themselves in the browser of whoever plays or hosts them, up to 12 at a time. Tap the planet's name on the title screen to switch, rename, delete or start another. Each planet keeps its own invite code, so friends can press **Rejoin** next time it is open. Clearing the browser's site data deletes saves, so use **Save a copy as a file** for planets you care about. **Open a saved file** brings one back, on any device.

Some strict office or school networks block direct connections. For those, run your own broker and TURN server and pass them to `new Peer()` in `js/net.js`.

## Where things are

| File | What it does |
|---|---|
| `js/data.js` | Blocks, items, recipes, goals and balance numbers |
| `js/worldgen.js` | Builds a planet from a seed |
| `js/world.js` | Live tiles, water, objects, saving, and the light map |
| `js/sim.js` | Physics, creatures, wall damage, townsfolk, the Wurm, turrets and growth. Runs on the host |
| `js/planets.js` | Saved planets, invite codes that last, and backup files |
| `js/net.js` | Hosting, joining and message transport |
| `js/game.js` | Input, the local robot, digging, building, combat and menus |
| `js/terrain.js` | Bevelled 3D ground and its PBR materials |
| `js/shade.js` | Shared lighting and reflections |
| `js/view.js` | Camera, sky, water, props, particles and bloom |
| `js/models.js` | Robots, creatures, machines and item icons |
| `js/ui.js`, `js/audio.js` | Screens and sound |
| `js/lib/` | three.js r180 and PeerJS 1.5.5, both MIT |
