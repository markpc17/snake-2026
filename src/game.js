// Pure game logic on a 2D grid. No rendering concerns — scene.js maps this
// state into 3D, using prevSnake to interpolate movement between ticks.

export const GRID = 17;

const DIRS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

const START = [
  { x: 8, y: 8 },
  { x: 8, y: 9 },
  { x: 8, y: 10 },
];

const COIN_TYPES = [
  { name: 'green', value: 1, weight: 55 },
  { name: 'red', value: 2, weight: 30 },
  { name: 'gold', value: 3, weight: 15 },
];

const BASE_TICK_MS = 140;
const MIN_TICK_MS = 70;
const POINTS_PER_LEVEL = 10;

// Speed round between levels: collect purple coins against the clock.
// Bonus points go to score only — leveling tracks normal-coin points.
const BONUS_COINS = 10;
const BONUS_MS = 20000;
const BONUS_VALUE = 100;
const STAR_MS = 5000;
const STAR_VALUE = 1000;

// Round 3's speed round is special: a single blue heart that, when eaten,
// explodes and scatters HEART_COINS hearts across the board, each worth
// HEART_VALUE. The trigger heart is a non-scoring fuse.
const HEART_LEVEL = 3;
const HEART_COINS = 20;
const HEART_VALUE = 250;
// The heart round gets a little extra time on the clock vs the normal round.
const HEART_BONUS_MS = BONUS_MS + 3000;

// Reward for growing the snake: at game over the snake explodes and awards
// this many points per segment it grew beyond its starting length.
const GROWTH_BONUS_PER_SEGMENT = 100;

// Combo: chaining normal coins inside the window multiplies their score
// (up to COMBO_MAX×). Leveling still tracks base coin values only, so the
// speed curve is unaffected. main.js decrements combo.timeLeft in real time.
const COMBO_WINDOW_MS = 3000;
const COMBO_MAX = 4;

// Obstacles: neon blocks appear from WALL_START_LEVEL, a fresh random layout
// each level-up. Placement keeps them off the border (no dead-end corridors
// against the rim), non-adjacent to each other (no long barriers), and well
// clear of the snake's head so a layout never drops in front of the player.
const WALL_START_LEVEL = 3;
const WALLS_PER_LEVEL = 2;
const MAX_WALLS = 8;
const WALL_HEAD_CLEARANCE = 4; // Chebyshev distance from the head

function pickCoinType() {
  let r = Math.random() * 100;
  for (const t of COIN_TYPES) {
    if ((r -= t.weight) < 0) return t;
  }
  return COIN_TYPES[0];
}

export function createGame() {
  const game = {
    snake: [], // head first
    prevSnake: [],
    coin: null,
    score: 0,
    levelScore: 0,
    bonus: null, // { type, coins: [{x,y}], timeLeft, collected, value, fuse? } during a speed round
    justBonus: false,
    justHeartBurst: null, // { x, y } one-shot when the round-3 trigger heart explodes
    star: null, // { x, y, timeLeft, bonusPoints } during the gold-star round
    justStar: false,
    lastEaten: null, // { x, y, name, value, multiplier? } of the most recent pickup (for FX)
    combo: { multiplier: 1, timeLeft: 0 },
    walls: [], // [{x,y}] obstacle blocks, refreshed each level-up from level 3
    level: 1,
    tickMs: BASE_TICK_MS,
    state: 'ready', // 'ready' | 'running' | 'gameover'
    justAte: false,
    growthBonus: 0, // points awarded for grown segments at game over
    justDie: false, // one-shot: snake should explode this frame
    dir: DIRS.up,
    dirQueue: [],
    reset,
    queueDirection,
    start,
    tick,
    endBonus,
    endStar,
  };

  function start() {
    if (game.state !== 'ready') return;
    game.state = 'running';
  }

  function reset() {
    game.snake = START.map((c) => ({ ...c }));
    game.prevSnake = game.snake.map((c) => ({ ...c }));
    game.dir = DIRS.up;
    game.dirQueue = [];
    game.score = 0;
    game.levelScore = 0;
    game.bonus = null;
    game.justBonus = false;
    game.justHeartBurst = null;
    game.star = null;
    game.justStar = false;
    game.combo = { multiplier: 1, timeLeft: 0 };
    game.walls = [];
    game.level = 1;
    game.tickMs = BASE_TICK_MS;
    game.state = 'ready';
    game.justAte = false;
    game.growthBonus = 0;
    game.justDie = false;
    spawnCoin();
  }

  function queueDirection(name) {
    const next = DIRS[name];
    if (!next) return;
    if (game.state === 'ready') {
      // First keypress starts the game (any direction but straight back)
      if (next.x === -game.dir.x && next.y === -game.dir.y) return;
      game.dir = next;
      game.state = 'running';
      return;
    }
    if (game.state !== 'running') return;
    const last = game.dirQueue[game.dirQueue.length - 1] || game.dir;
    if (next === last) return;
    if (next.x === -last.x && next.y === -last.y) return; // no 180° reversal
    if (game.dirQueue.length < 2) game.dirQueue.push(next);
  }

  function spawnCoin() {
    const free = freeCells();
    if (!free.length) {
      game.coin = null;
      return;
    }
    const cell = free[Math.floor(Math.random() * free.length)];
    const type = pickCoinType();
    game.coin = { x: cell.x, y: cell.y, name: type.name, value: type.value };
  }

  function freeCells() {
    const taken = new Set(
      [...game.snake, ...game.walls].map((c) => `${c.x},${c.y}`)
    );
    const free = [];
    for (let x = 0; x < GRID; x++) {
      for (let y = 0; y < GRID; y++) {
        if (!taken.has(`${x},${y}`)) free.push({ x, y });
      }
    }
    return free;
  }

  function spawnWalls() {
    const count = Math.min(
      Math.max(game.level - (WALL_START_LEVEL - 1), 0) * WALLS_PER_LEVEL,
      MAX_WALLS
    );
    const head = game.snake[0];
    const taken = new Set(game.snake.map((c) => `${c.x},${c.y}`));
    const walls = [];
    const ok = (x, y) =>
      x >= 1 &&
      x < GRID - 1 && // off the border — no dead ends against the rim
      y >= 1 &&
      y < GRID - 1 &&
      !taken.has(`${x},${y}`) &&
      Math.max(Math.abs(x - head.x), Math.abs(y - head.y)) >= WALL_HEAD_CLEARANCE &&
      !walls.some((w) => Math.abs(w.x - x) + Math.abs(w.y - y) <= 2); // spaced out
    let guard = 500;
    while (walls.length < count && guard--) {
      const x = 1 + Math.floor(Math.random() * (GRID - 2));
      const y = 1 + Math.floor(Math.random() * (GRID - 2));
      if (ok(x, y)) walls.push({ x, y });
    }
    game.walls = walls;
  }

  // Single game-over choke point: award the growth reward and flag the
  // explosion. Called before the head advances, so game.snake is still the
  // pre-crash body the explosion bursts from.
  function die() {
    const grown = Math.max(0, game.snake.length - START.length);
    game.growthBonus = grown * GROWTH_BONUS_PER_SEGMENT;
    game.score += game.growthBonus;
    game.state = 'gameover';
    game.justDie = true;
  }

  function startBonus() {
    game.coin = null;
    if (game.level === HEART_LEVEL) {
      startHeartBonus();
      return;
    }
    const free = freeCells();
    const coins = [];
    while (coins.length < BONUS_COINS && free.length) {
      coins.push(free.splice(Math.floor(Math.random() * free.length), 1)[0]);
    }
    game.bonus = { type: 'normal', coins, timeLeft: BONUS_MS, collected: 0, value: BONUS_VALUE };
  }

  // Round-3 speed round: one blue heart that explodes into HEART_COINS on pickup.
  function startHeartBonus() {
    const free = freeCells();
    const cell = free.length ? free[Math.floor(Math.random() * free.length)] : null;
    game.bonus = {
      type: 'heart',
      coins: cell ? [cell] : [],
      timeLeft: HEART_BONUS_MS,
      collected: 0,
      value: HEART_VALUE,
      fuse: true,
    };
  }

  function endBonus() {
    if (!game.bonus) return;
    game.bonus = null;
    spawnCoin();
  }

  function startStarRound(bonusPoints) {
    game.coin = null;
    const free = freeCells();
    if (!free.length) {
      startBonus();
      return;
    }
    const cell = free[Math.floor(Math.random() * free.length)];
    game.star = { x: cell.x, y: cell.y, timeLeft: STAR_MS, bonusPoints };
  }

  function endStar() {
    if (!game.star) return;
    game.star = null;
    startBonus();
  }

  function tick() {
    if (game.state !== 'running') return;
    game.prevSnake = game.snake.map((c) => ({ ...c }));
    if (game.dirQueue.length) game.dir = game.dirQueue.shift();

    const head = game.snake[0];
    const next = { x: head.x + game.dir.x, y: head.y + game.dir.y };

    if (next.x < 0 || next.x >= GRID || next.y < 0 || next.y >= GRID) {
      die();
      return;
    }

    if (game.walls.some((w) => w.x === next.x && w.y === next.y)) {
      die();
      return;
    }

    // Speed round: no growth, bonus coins are pure score
    if (game.bonus) {
      if (game.snake.slice(0, -1).some((c) => c.x === next.x && c.y === next.y)) {
        die();
        return;
      }
      game.snake.unshift(next);
      game.snake.pop();
      const hit = game.bonus.coins.findIndex((c) => c.x === next.x && c.y === next.y);
      if (hit >= 0) {
        if (game.bonus.type === 'heart' && game.bonus.fuse) {
          // Trigger heart: a non-scoring fuse that explodes into HEART_COINS hearts
          game.bonus.coins.splice(hit, 1);
          game.bonus.fuse = false;
          const free = freeCells(); // already excludes the snake and walls
          const coins = [];
          while (coins.length < HEART_COINS && free.length) {
            coins.push(free.splice(Math.floor(Math.random() * free.length), 1)[0]);
          }
          game.bonus.coins = coins;
          game.justHeartBurst = { x: next.x, y: next.y };
        } else {
          game.bonus.coins.splice(hit, 1);
          game.bonus.collected += 1;
          game.score += game.bonus.value;
          game.justBonus = true;
          game.lastEaten = {
            x: next.x,
            y: next.y,
            name: game.bonus.type === 'heart' ? 'blue' : 'purple',
            value: game.bonus.value,
          };
          if (!game.bonus.coins.length) endBonus();
        }
      }
      return;
    }

    // Gold star round: catching it doubles the level just finished; growth like a normal coin
    if (game.star) {
      const eating = next.x === game.star.x && next.y === game.star.y;
      const body = eating ? game.snake : game.snake.slice(0, -1);
      if (body.some((c) => c.x === next.x && c.y === next.y)) {
        die();
        return;
      }
      game.snake.unshift(next);
      if (eating) {
        game.score += game.star.bonusPoints;
        game.justStar = true;
        game.lastEaten = { x: next.x, y: next.y, name: 'star', value: game.star.bonusPoints };
        endStar();
      } else {
        game.snake.pop();
      }
      return;
    }

    const growing = game.coin && next.x === game.coin.x && next.y === game.coin.y;
    // The tail cell vacates this tick unless the snake grows into a coin.
    const body = growing ? game.snake : game.snake.slice(0, -1);
    if (body.some((c) => c.x === next.x && c.y === next.y)) {
      die();
      return;
    }

    game.snake.unshift(next);
    if (growing) {
      const prevLevel = game.level;
      game.combo.multiplier =
        game.combo.timeLeft > 0 ? Math.min(game.combo.multiplier + 1, COMBO_MAX) : 1;
      game.combo.timeLeft = COMBO_WINDOW_MS;
      game.lastEaten = { ...game.coin, multiplier: game.combo.multiplier };
      game.score += game.coin.value * game.combo.multiplier;
      game.levelScore += game.coin.value; // leveling ignores the multiplier
      game.justAte = game.coin.value; // truthy; main.js reads the value for audio
      game.level = 1 + Math.floor(game.levelScore / POINTS_PER_LEVEL);
      game.tickMs = Math.max(BASE_TICK_MS - (game.level - 1) * 10, MIN_TICK_MS);
      if (game.level > prevLevel) {
        spawnWalls(); // fresh layout before the star/bonus rounds begin
        startStarRound(STAR_VALUE);
      } else spawnCoin();
    } else {
      game.snake.pop();
    }
  }

  reset();
  return game;
}
