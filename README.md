# HIGHER

A complete deadpan 3D vertical precision platformer: a chubby raccoon on a chrome unicycle climbs a brutalist megastructure through four altitude biomes.

Built with Vite, TypeScript, Three.js, and Rapier3D. All textures, models, audio, level geometry, and UI are procedural. No external art or sound files.

## Authorship

This game was coded absolutely by AI. Every source file, the logo, and this README were written by AI. No human wrote the code by hand.

## Play online

GitHub Pages hosts the production build: https://twist-code1.github.io/higher/ . Every push to `main` rebuilds and redeploys the game through GitHub Actions.

## Run

```bash
npm install
npm run dev
```

Open the printed local URL. A desktop browser with WebGL2 is required.

Production build:

```bash
npm run build
npm run preview
```

## Controls

| Input | Action |
| --- | --- |
| `W` / `S` or `↑` / `↓` | Pedal and brake |
| `A` / `D` or `←` / `→` | Steer |
| `Space` | Hold to charge, release to hop |
| `Shift` | Sprint burst while pedalling forward |
| `Q` / `E` | Balance trim |
| `R` | Recover from a wipeout; hold to reset to the last spawn |
| `Esc` | Pause or resume |
| `M` | Mute |
| Title / Pause: `RAIN ON / OFF` | Turn the rain, puddle ripples, and rain sound on or off |
| `Enter` | Climb from the title screen |
| `L` | Lock the mouse cursor for orbit dragging |
| Drag | Orbit the chase camera |

## Modes and quality

- **Purist**: no checkpoints. Every fall returns you to the start.
- **Checkpoints**: glowing lanterns at 35 m, 90 m, and 145 m become respawn points once reached. Switch mode on the title or pause screen.
- **Quality**: `ULTRA` (default), `HIGH`, and `BALANCED`, choosing shadow map size 4096 / 2048 / 1024, pixel-ratio cap, GTAO, and particle density. The chosen quality is stored in `localStorage`. Add `?quality=BALANCED` to force a preset.
- **Rain**: `ON` (default) or `OFF`. Turning rain off removes the rain streaks, the puddle ripples, and the rain sound. The choice is stored in `localStorage`. Add `?rain=0` to the URL to start with rain off.

## Biomes

| Altitude | Biome |
| --- | --- |
| 0–35 m | Rainy Courtyard |
| 35–90 m | Rust & Neon Scaffold |
| 90–145 m | Above the Cloudline |
| 145 m+ | Golden Dawn Summit (205.3 m payoff deck with armchair, floor lamp, and golden trash can) |

The level has 113 platforms and is validated at startup: every required gap and rise stays inside 75% of the computed jump reach.

## QA debug helper

Append `?debug=1` to the URL. This stays hidden in normal play.

- `F1` / `F2` / `F3` / `F4` teleport to the Courtyard start, Scaffold checkpoint, Cloudline checkpoint, and Dawn Summit deck.
- `window.__debugTeleport(0..3)` does the same.
- `window.__higher` exposes `{ state, teleport, validation }`.

## Browser QA

`npm run qa` uses `playwright-core` with the system Chrome at `/usr/bin/google-chrome`. Start the dev server first, then run:

```bash
npm run qa
```

Set `QA_URL` to point at another URL. Screenshots and console logs are written to `qa/`. The current QA set covers the title screen, all four biomes, the summit screen, and the pause screen.

## Project map

| File | Role |
| --- | --- |
| `src/main.ts` | Bootstrap, state machine, input, HUD, UI bindings, debug helper |
| `src/config.ts` | Physics and jump metrics, quality presets, altitude biome keyframes |
| `src/renderer.ts` | Renderer, composer chain, PMREM environment, shadow tracking, quality switching |
| `src/textures.ts` | 1024² procedural PBR texture sets |
| `src/shaders.ts` | Sky dome, cloud sea, god rays, rain and wind streaks, ripples, steam, pollen motes, cables |
| `src/props.ts` | Materials and procedural props, neon signs, summit set |
| `src/level.ts` | Platform generation, 75% jump validation, biomes, set pieces, lights, effects |
| `src/physics.ts` | Fixed-step controller, hop, balance, wipeout, reset, checkpoints, props, summit |
| `src/models/raccoonUnicycle.ts` | Articulated raccoon and unicycle with pedal-following leg IK and spring tail |
| `src/camera.ts` | Title flyaround, chase spring, orbit drag, vertigo, shake, FOV |
| `src/audio.ts` | Procedural Web Audio ambience and sound effects |
| `src/style.css` | HUD, title, loading, pause, and summit UI |
| `public/logo.svg` | HIGHER logo and favicon |
