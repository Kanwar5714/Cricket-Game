# Crown Series Cricket — 3D Cricket Simulator

An original, physics-driven 3D cricket simulator built with **React 18**, **TypeScript**, **Three.js / React Three Fiber**, **Zustand**, and **Web Audio API**.

See [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) for the complete multi-stage AAA architecture and roadmap.

## Stage 1 — Playable Features
- **240 Hz Sub-stepped Cricket Physics Engine**: Quadratic air drag, Magnus swing & spin drift, conventional swing, anisotropic pitch bounce (Green Seamer, Hard & Bouncy, Dry Turner, Flat Road), seam deviation, swept bat-ball sweet-spot/edge impact solver, and zero-tunneling swept stump + bail rigid-body collisions.
- **Procedural 3D Cricket Stadium**: Mowed striped/concentric outfield, 22-yard pitch with creases & footmarks, 30-yard circle, padded boundary rope, twin sight screens, LED sponsor boards (original fictional brands), heritage Pavilion, cantilevered bowl roof, live dynamic jumbotron scoreboard, 4 floodlight pylons, and instanced animated crowd.
- **Dynamic Weather & Lighting**: Sunny, Cloudy, Overcast, Evening, and Night conditions with Low / Medium / High / Ultra graphics presets.
- **Articulated 3D Cricketers**: Striker, non-striker, bowler (fast/spin run-ups & actions), wicketkeeper, and standing umpires with helmets, grilles, pads, gloves, English willow bats, and procedural animations.
- **Cinematic Opening & Broadcast UI**: Aerial flyover intro with progressive floodlights, live broadcast scorebug, speed radar, timing meter, wagon wheel mini-map, Practice Nets delivery selector, and procedural Web Audio sound effects.

## Controls
- `SPACE`: Bowl next delivery / Swing selected shot
- `1–9` / `E`: Select batting shot (or instant swing when ball is in flight)
- `A / D` or `← / →`: Adjust manual shot aim angle
- `C`: Cycle TV Broadcast / Batsman / Side-On / Bowler / Orbit cameras
- `ESC`: Open Settings & Environment modal

## Development
```bash
npm install
npm test        # Headless physics verification suite
npm run dev     # Start local Vite dev server
npm run build   # Type-check & production bundle

to run 

cd /home/local/Workspace/cricket/Cricket-Game
export PATH="/home/local/.local/share/fnm/node-versions/v20.20.2/installation/bin:$PATH"
npm run dev
```
