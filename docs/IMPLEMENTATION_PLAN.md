# AAA Cricket Simulator — Master Architecture & Implementation Plan

> Original IP working title: **TEST MATCH: CROWN SERIES** (*Inspired by the simulation depth and broadcast presentation of modern Ashes-era cricket simulators. 100% original branding, fictional teams, stadiums, sponsors, and procedural assets.*)

---

## 1. Repository Inspection Summary

| Property | Finding |
| --- | --- |
| Workspace | `/home/local/Workspace/cricket/Cricket-Game` |
| Remote | `https://github.com/Kanwar5714/Cricket-Game.git` |
| Existing files | Empty repository (`main` branch, no commits yet) |
| Runtime detected | Node.js `v20.20.2` (`fnm`), `npm` & `pnpm` available |
| Strategy | Clean greenfield scaffold using **React 18 + TypeScript + Vite + Three.js + React Three Fiber + Drei + Zustand + Web Audio API** |

---

## 2. Engine & System Architecture

```
src/
├── main.tsx                        # Entry point
├── App.tsx                         # Top-level screen router (Cinematic Intro -> Menu -> Match)
├── index.css                       # Design system tokens, broadcast typography, HUD animations
│
├── types/
│   └── cricket.ts                  # Shared domain types (Ball, Delivery, Shot, Player, Pitch, Match)
│
├── data/
│   ├── teams.ts                    # Original fictional national squads & player ratings
│   ├── pitches.ts                  # Pitch archetypes (Green Seam, Dry Turn, Bouncy Pace, Flat Road)
│   └── constants.ts                # ICC-authentic cricket ground dimensions (meters)
│
├── engine/
│   ├── physics/
│   │   ├── constants.ts            # Ball mass, radius, air density, gravity, stump/bat specs
│   │   ├── vector.ts               # Allocation-free 3D math helpers
│   │   ├── ballPhysics.ts          # 240 Hz RK4/semi-implicit aerodynamics (drag, Magnus, seam)
│   │   ├── batCollision.ts         # Swept oriented-box contact solver + sweet-spot & edge physics
│   │   ├── wicketCollision.ts      # Swept capsule collision for 3 stumps + 2 bails impulse physics
│   │   ├── trajectory.ts           # Predictive landing solver (used by bowling marker & Fielding AI)
│   │   └── simulation.ts           # Orchestrates complete delivery lifecycle (release → dead ball)
│   ├── batting/
│   │   └── battingEngine.ts        # Shot catalog, timing window, footwork, bat-plane generator
│   ├── bowling/
│   │   └── bowlingEngine.ts        # Fast & spin delivery physics presets, swing/seam/spin curves
│   ├── match/
│   │   └── rulesEngine.ts          # Scoring, boundaries, extras, wickets, strike rotation (Stage 1→3)
│   ├── audio/
│   │   └── audioEngine.ts          # Procedural Web Audio API synthesizer (ambience, bat crack, crowd)
│   └── __tests__/
│       └── physics.test.ts         # Headless Node test suite verifying ball, bounce, bat & wicket math
│
├── store/
│   └── gameStore.ts                # Zustand store (mode, phase, camera, pitch, weather, scorecard, logs)
│
├── game/
│   ├── textures/
│   │   └── proceduralTextures.ts   # Offscreen Canvas PBR-style textures (mowed turf, pitch cracks, ads)
│   ├── scene/
│   │   ├── CricketStadium.tsx      # Outfield, 30-yard circle, boundary rope, pitch, creases, sight screens,
│   │   │                           # pavilion, seating bowl, instanced animated crowd, floodlights, ads
│   │   ├── Wickets.tsx             # Authentic 3-stump + 2-bail assemblies with physics-driven dislodgement
│   │   ├── BallRenderer.tsx        # High-seam rotating cricket ball, motion trail & pitch marker
│   │   └── EnvironmentRig.tsx      # Dynamic lighting/sky/fog for Sunny, Overcast, Evening, Night, Rain
│   ├── characters/
│   │   ├── CricketerModel.tsx      # Articulated hierarchical human rig (torso, head, helmet+grille,
│   │   │                           # arms, forearms, gloves, thighs, shins, pads, shoes, bat)
│   │   └── animations.ts           # Procedural animation curves (idle, run-up, gather, release,
│   │                               # stance, front/back foot shots, loft, follow-through, running)
│   ├── camera/
│   │   └── CameraDirector.tsx      # Smooth damped broadcast, bowler-end, side-on, ball-follow & intro flyover
│   └── CricketCanvas.tsx           # R3F Canvas + central `useFrame` fixed-timestep simulation loop
│
└── ui/
    ├── CinematicMenu.tsx           # AAA flyover opening sequence + main menu overlay
    ├── BroadcastHUD.tsx            # Bottom broadcast ticker, ball speed radar, timing meter, shot selector
    └── PauseSettingsModal.tsx      # Weather, pitch, graphics preset (Low/Med/High/Ultra), controls guide
```

### Engineering Decision: Custom 240 Hz Swept CCD Cricket Physics Solver
Generic rigid-body engines (e.g., default Rapier/Ammo step sizes at 60 Hz) struggle with cricket's extreme speeds: a 150 km/h (41.7 m/s) delivery travels **~0.7 m per frame**, easily tunneling straight through a 36 mm stump or a 108 mm × 40 mm bat blade. They also lack native aerodynamic drag, Magnus lift/swing, reverse swing, seam deviation impulses, and spin-grip anisotropic pitch bounce.

We implement a **deterministic 240 Hz sub-stepped physics solver with swept Continuous Collision Detection (CCD)**:
- **Gravity & Aerodynamic Drag**: $F_d = -\frac{1}{2}\rho C_d A |v| v$
- **Magnus Force (Swing & Spin Drift)**: $F_m = \frac{1}{2}\rho C_L A (\omega \times v) \hat{\cdot}$
- **Seam / Swing Lateral Acceleration**: Asymmetric boundary-layer force in flight + stochastic/angled seam kick on bounce
- **Anisotropic Pitch Bounce**: Restitution $e$, sliding/rolling friction $\mu$, and spin-to-velocity transfer coefficient $\sigma$ determined by the active `PitchProfile` (`green`, `bouncy`, `dry`, `flat`)
- **Swept Oriented-Blade Bat Collision**: Evaluates ball position relative to bat sweet-spot offset, blade face normal, swing velocity vector, footwork alignment, and timing quality to produce realistic drives, lofts, thick edges, nicks, and defensive dead bats
- **Swept Stump & Bail Impulse**: Tests all 3 stumps and 2 bails per wicket assembly; computes knockback angular velocity and triggers `BOWLED` / bail scatter physics
- **Zero-WASM Runtime Reliability**: Runs identically inside React Three Fiber and headless Node unit tests (`npm test`).

---

## 3. Authentic ICC Spatial Dimensions (1 unit = 1 meter, Y-up)

- Pitch center at `(0, 0, 0)`
- Batting (striker) crease runs along `-Z` end at `z = +8.84 m` (stumps at `z = +10.06 m`, `20.12 m` total stump-to-stump)
- Bowling (non-striker) crease at `z = -8.84 m` (stumps at `z = -10.06 m`)
- Pitch surface: `3.05 m` wide × `22.56 m` long
- Stumps: `0.711 m` high, `0.2286 m` total width across 3 stumps (`r = 0.018 m`)
- 30-yard inner circle: `27.4 m` radius
- Boundary oval: `68 m` (square) × `74 m` (straight)
- Ball: `m = 0.163 kg`, `r = 0.036 m` (ICC men's regulation)

---

## 4. Staged Delivery Roadmap

### STAGE 1 (Implemented — Build & Physics Verified) — Core Playable 3D Cricket Simulation
- [x] Repository inspection & architecture blueprint
- [x] Full Vite + React + TypeScript + R3F + Drei + Zustand setup
- [x] Deterministic 240 Hz cricket physics engine (`ballPhysics`, `batCollision`, `wicketCollision`, `trajectory`, `simulation`) + headless unit tests (`npm test`: 7/7 passing)
- [x] Detailed procedural 3D stadium with mowed turf, cracks pitch, creases, stumps & physics-flying bails, boundary rope, 30-yard circle, sight screens, fictional sponsor LED boards, pavilion, seating tiers, instanced animated crowd, floodlight towers, and dynamic weather/lighting (Sunny, Cloudy, Overcast, Evening, Night)
- [x] Articulated 3D striker batsman, non-striker batsman, bowler, wicketkeeper, and standing umpires with layered procedural uniforms, helmets+grilles, pads, gloves, bats, and procedural animations (run-up, delivery stride, stance, defensive, front-foot drive, back-foot punch, pull/hook, cut, sweep, lofted drive)
- [x] Responsive batting & delivery loop: interactive aerodynamic pitch landing marker, timing gauge, keyboard + click controls, realistic bat-ball contact (sweet spot, mistime, edge, missed/bowled), live run scoring, boundaries (4/6), bowled dismissals, strike rotation
- [x] Cinematic flyover opening sequence + AAA main menu (all 8 modes presented; Stage 1 live modes playable: **Play Match** & **Practice Nets**, plus **Settings**; upcoming modes cleanly badged `STAGE 5`)
- [x] Dynamic Web Audio synthesizer (stadium ambience, crowd roar/ooh, bat crack scaled by contact quality, pitch bounce, stump timber rattle)
- [x] Broadcast HUD (live scoreboard, speed gun, delivery type, timing feedback, shot selector, wagon wheel mini-map, camera switcher, graphics preset selector)
- [ ] Live Chrome visual inspection (blocked on remote debugging port — user can open `http://localhost:5173` directly or enable `chrome://inspect/#remote-debugging`)

### STAGE 2 — Bowling Variations, Fielding AI, Catches & Running Between Wickets
- Full player-controlled bowling HUD (line/length cursor, swing/seam/spin meter, pace & accuracy release minigame)
- All fast variations (Yorker, Bouncer, Slower, Inswing, Outswing, Reverse) & spin variations (Off-spin, Leg-spin, Googly, Doosra, Top-spinner, Arm ball)
- 11-player intelligent Fielding AI: intercept trajectories, dive catches, ground stops, relays, wicket throws, backing up
- Manual running between wickets (`W`/`S` or button) with crease detection, run-outs, stumpings, and dives

### STAGE 3 — Complete Match Rules, AI Opponents & Broadcast Presentation
- Full Test / ODI / T20 / Custom match engine (2 innings, overs, powerplays, free hits, wide/no-ball/byes/leg-byes, LBW ball-tracking review, partnerships, fall of wickets)
- Adaptive AI batsman & bowler across 5 difficulties (Beginner → Legendary)
- Ball-by-ball commentary engine, pitch map, Hawkeye trajectory overlay, Wagon Wheel modal, cinematic slow-motion replay buffer

### STAGE 4 — Stadium Depth, Advanced Motion & Full Audio Production
- Expanded stadium architecture (dressing rooms, media boxes, jumbotron live text, animated flags, rain particles & wet pitch reflection)
- Keyframe/pose-blended skeletal animation polish, umpire animated signals, wickets/century celebrations
- Spatialized crowd chants, footsteps, commentary speech synthesis cues

### STAGE 5 — Career Mode, Tournaments, Academy & Multiplayer Architecture
- Persistent Career Mode (custom cricketer, domestic → international progression, attributes, unlocks, achievements)
- Tournament Engine (World Cup, T20 League, Knockout, group tables, NRR)
- Team Management & Player Academy editors
- Authoritative client-server WebSocket state-sync multiplayer architecture
