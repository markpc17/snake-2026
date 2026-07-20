# Online Leaderboard — Design

**Date:** 2026-07-20
**Status:** Approved

## Goal

Turn the current local-only (`localStorage`, top 5) leaderboard into a **global online leaderboard** shared across all players, while keeping the personal best score local. The game is a static GitHub Pages site with no server.

## Backend — Supabase

A dedicated Supabase project could not be created (org free-project limit reached), so the leaderboard reuses the existing active project **`stockport-things-to-do`** (`tzjlozsubqpriqdaaifc`) with a namespaced table.

- **Table `public.snake_scores`**: `id uuid`, `name text`, `score int`, `level int`, `created_at timestamptz`, with check constraints (name 1–12 chars, score 1–1,000,000, level 1–999) and an index on `(score desc, created_at asc)`.
- **RLS**: enabled. Public `SELECT` and public `INSERT` for `anon`/`authenticated`. No `UPDATE`/`DELETE`.
- The **publishable key** is committed to the repo (`src/config.js`) — this is its intended use; RLS is the security boundary.

### Security caveat

Scores are POSTed directly from the browser, so they are **spoofable** by a determined user via devtools. Acceptable for a casual arcade game. Check constraints + client-side name sanitising provide light guarding only; this is not cheat-proof. Hardening would require server-side validation/auth (out of scope).

## Client

- **`src/config.js`** — Supabase URL + publishable key.
- **`src/leaderboard.js`** — plain `fetch` against PostgREST (no new npm dependency). `fetchTop(limit=10)` and `submit({name, score, level})`.
- **`src/hud.js`** — the displayed board becomes the **global top 10**, fetched when the start overlay shows. Personal best stays in `localStorage` unchanged. On game-over, the existing name-entry UI is reused; on restart-commit the score is POSTed, then the board is re-fetched and re-rendered.
- **Graceful degradation**: if Supabase is unreachable, the game plays normally, best score still works, and the board shows a quiet "leaderboard offline" line. A failed submit never blocks restart.
- **`index.html`** — leaderboard title → "GLOBAL TOP 10", plus a loading placeholder.

## Untouched

`game.js` (pure simulation), `scene.js` (rendering), `main.js` (loop) — the rule set and visuals do not change.

## Verification

Run the dev server, submit a score, confirm the row lands in `snake_scores` (via SQL) and renders back in the board; then build, commit, push to `main` (triggers the Pages deploy).
