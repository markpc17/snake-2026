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
index.html          entry HTML / start screen markup
src/main.js          app bootstrap
src/game.js          core game loop and state
src/scene.js         Three.js scene, camera, lighting
src/input.js         keyboard/touch input handling
src/hud.js           HUD, on-screen UI, leaderboard display
src/leaderboard.js   global leaderboard (Supabase REST client)
src/config.js        Supabase project URL + publishable key
src/effects.js       particle and visual effects
src/audio.js         sound effects/music
```

## Leaderboard

Scores are stored on a global leaderboard backed by [Supabase](https://supabase.com/)
(a `snake_scores` table). `src/leaderboard.js` talks to it over plain `fetch`
(PostgREST) with no SDK; `src/config.js` holds the project URL and a **publishable**
key that is safe to ship in the client — Row-Level Security on the table (public
read + insert only) is the security boundary. If the board can't be reached the
game still plays and falls back to a `localStorage` personal best.

## Tech stack

- [Three.js](https://threejs.org/) for 3D rendering
- [Vite](https://vitejs.dev/) for dev server and bundling
