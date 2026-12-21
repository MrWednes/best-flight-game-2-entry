# Emberline — Aerial Firefighting: Scoop, Dive, Drop, Paint the Line — 10 Missions, 3 Scoopers, an AI Wingman and a Fire That Fights Back

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/MrWednes/best-flight-game-2-entry/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/MrWednes/best-flight-game-2-entry/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

**The loop: skim the lake to fill your tank, dive on the fire line, drop the
water where the ground reticle turns green — then do it again before the wind
walks the flames into town.** You fly an amphibious scooper plane over a
low-poly valley with a lake on your left wing, a wall of fire ahead and the
town right behind it. The fire is alive: it regrows, throws spot fires
downwind, leans with the wind and eats the town's integrity while you are
away refilling. Every drop is a resource decision — a full tank on a bullseye
kills a cluster, a half tank dribbled from too high just makes steam.

## What's in the game

- **10 missions** — First Smoke (a forgiving training fire), Canyon Line,
  Protect the Town, Tank Farm, Night Fire, Big Wind Day, Autumn Burn, Two
  Fronts, The Long Night and the Emberline finale. Each has its own palette
  and time of day (morning, canyon noon, dusk, full night, storm grey,
  autumn, dawn), wind direction and strength, fire count, regrowth rate,
  spot-fire tempo and timer, all readable on the mission cards. Finishing a
  mission unlocks the next.
- **3 scooper planes** unlocked with stars: the nimble **Sparrow** (60-unit
  tank), the twin-float **Pelican** workhorse (110) and the heavy
  **Albatross** water bomber (180) — bigger tanks hit harder and scoop
  faster but turn like the lake is small, because it is. The tank stripe on
  the fuselage shows your water level in the chase view.
- **An AI wingman and ground crews**: Juniper flies her own scoop-drop
  circuit on the fire line and calls her drops; five fire trucks hold the
  highway south of town, beacons flashing, hose arcs up. The minimap tracks
  all of it — wingman, trucks, retardant strips, pulsing fires.
- **Retardant firebreaks** (`X`, 30 tank units): paint a red line on the
  ground. Clusters it coats regrow at a third of the rate, and spot fires
  cannot ignite across the line — spend tank now to buy the town time later.
- **A fire that fights back**: clusters regrow, spot fires ignite downwind,
  flames lean with the wind, smoke columns drift, embers rise, and any fire
  that gets near town drains its integrity with an alarm under 45%. Water
  drops bend with the wind too — on Big Wind Day you aim off to compensate.
- **Readable flight**: chase view over a projected heightfield valley —
  patchwork farm fields, a river, the highway, pine forest, rock outcrops,
  snow-capped ridges, cumulus, birds fleeing the smoke, a lit-window town,
  fuel-depot tanks, a runway and a sparkling lake, with a ground shadow
  that sells your altitude. The HUD keeps altitude, speed and heading
  instruments top-left with combo and wingman status under them, a compass
  strip top-centre, a live minimap top-right, the water tank bottom-left
  and fire-left / town / wind bottom-right. A beacon pillar marks your objective — blue for the lake,
  orange for the nearest fire — and the dashed ground reticle predicts
  exactly where a drop released now would land, turning green over flames.
- **Scoring and grades**: suppression points, combo bonuses for consecutive
  on-target drops, +300 per cluster extinguished, time and town bonuses;
  S/A/B/C grades and 1–3 stars from town integrity, hull, drop accuracy and
  time to spare. Best score and stars per mission persist in `localStorage`.
- **Generated everything**: hand-written software-3D renderer (heightfield
  terrain, painter's algorithm) on Canvas 2D, vector-drawn plane, trees,
  houses, flames and weather; WebAudio engine, wind, scoop spray, drop
  whoosh, steam hiss and alarms. No libraries, no assets, no network —
  fully offline static files.

## Controls

| Input | Action |
| --- | --- |
| `W`/`S` or `↑`/`↓` | Climb / dive |
| `A`/`D` or `←`/`→` | Bank and turn |
| `Space` / `F` | **Drop water** on the fire line |
| `X` | **Retardant firebreak** (30 tank units) |
| `Shift` | Boost |
| Hold mouse | Steer toward the pointer |
| `P` / `Esc` | Pause (shows help) |
| `R` | Restart mission |
| `Q` | Quit to mission map |
| `M` | Mute |

## How to play

Open `game/index.html` in a desktop browser (or serve the folder with any
static server). You start airborne with a part-full tank, the fire line
ahead and the town behind it: dive, and press **Space** when the dashed
reticle on the ground turns green over the flames. Then follow the blue
beacon to the lake, descend until the spray kicks up and the tank bar fills
— low and steady, a hull slap costs integrity — and come back for the next
pass. Watch the wind arrow: it pushes both the fire and your falling water.
Put every cluster out before the timer or the town gives out. The first
mission is forgiving (no timeout, the crew fishes you out of a crash);
later ones are not.

## Tech notes

- Plain scripts under `game/src/` (`data.js`, `audio.js`, `world.js`,
  `render.js`, `ui.js`, `main.js`) — no build step, works from `file://`
  or any static host.
- Deterministic seeded terrain and fire layouts; screenshot scenes are the
  real game rendered via `?shot=1..4` hooks.
- `main.ts` copies `game/` and `screenshots/` to the output directory and
  writes `dossier.json` with the vendored make.fun library.

## License

MIT — see [LICENSE](LICENSE).
