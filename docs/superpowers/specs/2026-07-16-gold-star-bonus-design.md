# Gold Star Bonus — Design Spec

**Date:** 2026-07-16
**Status:** Approved

## Summary

Once per level-up, a gold star appears on the board for 5 seconds. Catching it
doubles the score the player earned during the level just completed, grows the
snake by one segment (like a normal coin), and triggers a confetti burst. The
existing purple speed round still fires every level-up, but is deferred until
the star round resolves (catch or timeout).

## Trigger

Fires on every level-up, in place of the speed round starting immediately.
Sequence per level-up: gold star round (5s) → speed round (unchanged, 20s).

## Scoring

`game.js` tracks `lastLevelUpScore` — the value of `levelScore` at the previous
level-up. On a new level-up:

```
intervalPoints = levelScore - lastLevelUpScore
lastLevelUpScore = levelScore
```

`intervalPoints` is the score earned during the level just finished. This
value is stored as the star's `bonusPoints`. Catching the star adds
`bonusPoints` to `score` — since `intervalPoints` was already scored via
normal coin pickups, adding it again doubles that level's contribution.

## Game state (`src/game.js`)

- Constant: `STAR_MS = 5000`.
- New field: `game.star` — `null`, or `{ x, y, timeLeft, bonusPoints }` while
  active.
- New field: `game.justStar` — one-shot flag, same pattern as `justAte` /
  `justBonus`; read once by `main.js` then cleared.
- New field: `game.lastLevelUpScore` — internal bookkeeping, reset to `0` in
  `reset()`.
- New function `startStarRound(bonusPoints)`: picks a random free cell,
  sets `game.star`. If no free cells, skips straight to `startBonus()`.
- New function `endStar()` (exposed on the game object, mirrors `endBonus()`):
  clears `game.star` and calls `startBonus()`. Called by `main.js` when the
  timer runs out, or internally when the star is caught.
- `tick()` changes:
  - The level-up branch (`if (game.level > prevLevel) startBonus();`) becomes
    `if (game.level > prevLevel) startStarRound(intervalPoints);`.
  - While `game.star` is set: `game.coin` stays `null` (no normal coin
    spawns), snake moves at the current (post-level-up) tick speed, normal
    wall/self-collision applies.
    - On catch: `score += game.star.bonusPoints`, snake grows (unshift only,
      no pop — same growth mechanics as a normal coin), `justStar = true`,
      `lastEaten = { x, y, name: 'star', value: bonusPoints }`, then
      `endStar()` (which starts the speed round).
    - No catch: snake moves normally (unshift + pop, no growth).
- `reset()` additions: `game.star = null`, `game.justStar = false`,
  `game.lastLevelUpScore = 0`.

## Visuals (`src/scene.js`)

- Star mesh: 5-pointed star profile built via `THREE.Shape` +
  `ExtrudeGeometry`, bright gold/white emissive material, brighter point
  light and faster spin than the normal gold coin — must read as visually
  distinct from `COIN_COLORS.gold`.
- Visible/positioned only while `game.star` is non-null, following the same
  `cellToWorld` + bob/spin pattern as the existing coin.
- New `starBurst(cell)` function: reuses the existing `THREE.Points` particle
  buffer (`particles` array, `particleGeo`) as a distinct "confetti" preset —
  ~70 particles, multi-color palette (gold/red/blue/green/purple/white chosen
  randomly per particle) instead of `coinBurst`'s single color, longer
  lifetime and softer gravity than `coinBurst` so it reads as a shower. No new
  geometry/material system — same buffer, same draw call.

## HUD (`src/hud.js`, `index.html`)

- New DOM element and CSS, styled consistently with the existing `#bonus`
  "SPEED ROUND" banner (gold-tinted instead of purple).
- New `hud.setStar(msLeft)` method: shows `GOLD STAR N` (seconds, ceil'd) while
  `game.star` is active, hidden (`msLeft === null`) otherwise. Mirrors
  `setBonus()`.

## Audio (`src/audio.js`)

- `starSpawn()`: short bright chime, played once when the star appears.
- `starCatch()`: a fuller fanfare (more/longer layered tones than `levelUp()`)
  distinct from `coin()` and `bonusCoin()`.

## Wiring (`src/main.js`)

- Per-frame: decrement `game.star.timeLeft -= dt` when `game.star` is set
  (mirrors the existing `game.bonus.timeLeft` handling); call
  `game.endStar()` when it reaches zero.
- Play `audio.starSpawn()` once, at the moment `game.star` transitions from
  `null` to set (detected by comparing against previous frame's state, same
  way `lastLevel` is tracked today).
- In the tick loop, handle `game.justStar` alongside `justAte`/`justBonus`:
  update `hud.setScore`, play `audio.starCatch()`, call
  `view.starBurst(game.lastEaten)`, clear the flag.
- Call `hud.setStar(game.state === 'running' && game.star ? game.star.timeLeft : null)`
  each frame, alongside the existing `hud.setBonus(...)` call.

## Out of scope

- No changes to the speed round's own mechanics or duration.
- No persistence/leaderboard changes — the doubled points just flow into the
  existing `score`/best-score/leaderboard pipeline unchanged.
- No penalty or animation differentiation for a missed (timed-out) star beyond
  it disappearing.
