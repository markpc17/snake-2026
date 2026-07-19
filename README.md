# Snake 2026

A neon 3D take on classic Snake, built with Three.js and Vite.

## Getting started

```bash
npm install
npm run dev
```

Then open the printed local URL in your browser.

## Scripts

- `npm run dev` — start the Vite dev server
- `npm run build` — build for production into `dist/`
- `npm run preview` — preview the production build locally

## Project structure

```
index.html        entry HTML / start screen markup
src/main.js        app bootstrap
src/game.js         core game loop and state
src/scene.js        Three.js scene, camera, lighting
src/input.js         keyboard/touch input handling
src/hud.js            HUD, leaderboard, on-screen UI
src/effects.js         particle and visual effects
src/audio.js            sound effects/music
```

## Tech stack

- [Three.js](https://threejs.org/) for 3D rendering
- [Vite](https://vitejs.dev/) for dev server and bundling
