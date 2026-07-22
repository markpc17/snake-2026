# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm install       # install dependencies
npm run dev        # start Vite dev server (port 5173, fixed via vite.config.js)
npm run build       # production build to dist/ (gitignored)
npm run preview      # serve the production build locally
```

There is no lint or test setup in this repo — no linter config, no test framework. Verify changes by running the dev server and playing the game in a browser. Because `game.js` is pure (no DOM/Three.js imports), game-rule changes can also be sanity-checked headlessly with small Node scripts that import `createGame()` directly.

## Deployment

Pushing to `main` triggers `.github/workflows/deploy.yml`, which builds with Vite and publishes `dist/` to GitHub Pages. `vite.config.js` uses `base: './'` so the build works from the Pages subpath.

The global leaderboard is backed by a Supabase project (`snake_scores` table). `src/config.js` holds the project URL and a **publishable** anon key — this key is meant to be public; Row-Level Security on the table (public `SELECT` + `INSERT` only) is the security boundary, not the key. There is no other server component.

## Architecture

Snake 2026 is a single-page Three.js game with no framework and no build-time code generation. The only backend is a Supabase-hosted leaderboard reached over plain `fetch` (see Deployment); there is no app server. `src/main.js` is the only entry point (loaded as a module from `index.html`) and wires together the gameplay/rendering modules by passing plain callback objects, not a shared event bus or global store.

**Simulation/rendering split is the core design decision.** `game.js` is pure logic operating on a 17×17 grid (`GRID`), with zero rendering or DOM concerns — it's the piece to read first when changing rules (coin values, speed curve, bonus rounds, collision). `scene.js` never mutates game state; it only reads `game.snake`/`game.coin`/`game.bonus` and maps grid cells to world space via `cellToWorld`.

**Fixed-timestep loop with interpolated rendering**, driven from `renderer.setAnimationLoop` in `main.js`:
- Game logic advances in discrete ticks (`game.tickMs`, which shortens as `game.level` increases) via an accumulator, so gameplay speed is independent of frame rate.
- Every render frame (regardless of tick boundaries) calls `view.sync(game, alpha, time)`, where `alpha` is the fractional progress toward the next tick. `scene.js` lerps each snake segment between `game.prevSnake` and `game.snake` using `alpha` for smooth motion between discrete ticks.
- `game.js` sets transient one-shot flags (`justAte`, `justBonus`, `justStar`, `justHeartBurst`, `justDie`) that `main.js` reads once per tick to trigger score updates, audio, and particle bursts, then clears them — this is the only signal path from logic to effects, not a full event system.

**State machine**: `game.state` is `'ready' → 'running' → 'gameover'`, plus an orthogonal `game.bonus` object (non-null during a timed speed round between levels, spawned by `startBonus()` when the player levels up). Every fatal collision routes through the single `die()` helper in `game.js` (not five inline assignments), which awards the growth bonus and sets `justDie` before flipping to `'gameover'`. Direction input is buffered in `game.dirQueue` (max 2 queued turns) to keep steering responsive without allowing a 180° reversal into the snake's own neck. Pause is a `main.js`-only concern (a `paused` flag that gates the accumulator and real-time timers), not a `game.state` value — `game.js` knows nothing about it. P/Esc toggles it, tab-hide auto-pauses, Space or tap resumes.

**Gameplay systems layered on the core loop** (all tunable via constants at the top of `game.js` / `main.js`):
- **Combo** (`game.combo`): eating normal coins within `COMBO_WINDOW_MS` (3s) of each other multiplies their score ×2/×3/×4 (`COMBO_MAX`). `levelScore` only ever receives base coin values, so the multiplier never accelerates the level/speed curve. `main.js` decrements `combo.timeLeft` in real time; `game.lastEaten.multiplier` lets FX/audio escalate with the chain.
- **Obstacles** (`game.walls`): from `WALL_START_LEVEL` (3), each level-up calls `spawnWalls()` to lay out a fresh set of blocks (2 per level past 2, capped at `MAX_WALLS` 8). Placement keeps blocks off the border row, spaced apart (Manhattan > 2), and at least `WALL_HEAD_CLEARANCE` (4) cells from the head. Collision with a wall is fatal in every mode; `freeCells()` excludes walls so pickups never spawn on them.
- **Boost** (`main.js` only): holding Space (or a second finger) runs ticks at `BOOST_FACTOR` (0.5×) of `game.tickMs` and drains 1 point per `BOOST_COST_MS` (1s). Boost is purely a loop-speed/cost concern; `game.js` is unaware of it. `stepMs()` — not `game.tickMs` — is the effective tick length wherever the accumulator or `alpha` is computed.
- **Growth reward** (`game.growthBonus`): on death, `die()` adds `GROWTH_BONUS_PER_SEGMENT` (100) × grown segments (`snake.length − START.length`) to `game.score` and sets `justDie`. `main.js` reads `justDie` to fire `view.snakeExplode(game.snake)` (a burst at every segment) and passes the bonus to `hud.showGameOver()`, which shows the `#growth-bonus` line. Rewards growth even on the final crash without touching `levelScore`/speed.
- **Blue-heart round** (`game.bonus.type === 'heart'`): at `HEART_LEVEL` (3), `startBonus()` diverts to `startHeartBonus()` — a single blue heart flagged `fuse:true`. Eating the fuse scores nothing but explodes into `HEART_COINS` (20) scattered hearts (`justHeartBurst` → a confetti burst in `main.js`), each worth `HEART_VALUE` (250). `game.bonus` carries `type` and `value` so the tick's pickup branch is round-agnostic; all other levels keep the flat purple round (`BONUS_COINS` 10 × `BONUS_VALUE` 100). Points go to `score` only, never `levelScore`.

**Module responsibilities** (all factory functions returning plain objects, `src/`):
- `game.js` — grid-based simulation: snake movement, coin spawning/collision, scoring, leveling, speed rounds (normal + round-3 hearts), combo multiplier, obstacle layout, and the `die()` growth-bonus payout. No imports from other app modules.
- `scene.js` — Three.js scene graph, camera, lighting, board/wall meshes, obstacle pillar pool, snake segment pooling, coin visuals (cylinder + blue-heart bonus meshes), particle burst + color-ripple FX including `snakeExplode`. Imports `GRID` from `game.js` only.
- `effects.js` — post-processing chain (`EffectComposer` + `UnrealBloomPass` for the neon glow).
- `input.js` — keyboard (arrows/WASD, P/Esc pause, Space boost-hold) and pointer-based swipe/tap/two-finger-boost handling for touch; emits `onDirection`/`onRestart`/`onMute`/`onInteract`/`onPause`/`onBoost` callbacks, has no knowledge of game state.
- `hud.js` — DOM overlay updates (score/level/bonus timer, combo/boost/paused indicators, start/game-over panels), `localStorage`-backed personal best (key `snake2026.best`), and the global leaderboard UI. It loads the top scores via `leaderboard.js` on startup (`boardState`: `'loading' | 'ready' | 'offline'`), decides whether a game-over run qualifies against the loaded cutoff, and on restart submits the run fire-and-forget through `commitPending()` — a failed submit degrades to an "offline" board and never blocks the restart. Names are sanitised on submit and HTML-escaped on render.
- `leaderboard.js` — thin `fetch` wrapper over Supabase's PostgREST API (no SDK): `fetchTop()` reads the top `TOP_N` (10) scores ordered by score desc then oldest-first, and `submit()` records a run. Both reject on HTTP/network error so `hud.js` can degrade gracefully.
- `config.js` — Supabase project URL and publishable key for `leaderboard.js` (see Deployment).
- `audio.js` — all sound is synthesized via Web Audio oscillators (no audio assets); `unlock()` must be called from a user gesture before any tone plays (iOS autoplay restriction).
- `main.js` — bootstraps the renderer and all modules, owns the animation loop, and is the only place that connects game events to HUD/audio/view side effects. Also exposes `window.__game`, `window.__hud`, `window.__view` as debug hooks for driving the game from the console or e2e checks.

When adding a new coin type, pickup effect, or game rule, changes typically span three files in this order: `game.js` (rule/state), `scene.js` (visual mapping, e.g. `COIN_COLORS`), and `index.html`'s start-overlay rules list (player-facing legend) if the rule is visible to the player.
