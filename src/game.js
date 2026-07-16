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
    bonus: null, // { coins: [{x,y}], timeLeft, collected } during a speed round
    justBonus: false,
    star: null, // { x, y, timeLeft, bonusPoints } during the gold-star round
    justStar: false,
    lastEaten: null, // { x, y, name, value } of the most recent pickup (for FX)
    level: 1,
    tickMs: BASE_TICK_MS,
    state: 'ready', // 'ready' | 'running' | 'gameover'
    justAte: false,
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
    game.star = null;
    game.justStar = false;
    game.lastLevelUpScore = 0;
    game.level = 1;
    game.tickMs = BASE_TICK_MS;
    game.state = 'ready';
    game.justAte = false;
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
    const taken = new Set(game.snake.map((c) => `${c.x},${c.y}`));
    const free = [];
    for (let x = 0; x < GRID; x++) {
      for (let y = 0; y < GRID; y++) {
        if (!taken.has(`${x},${y}`)) free.push({ x, y });
      }
    }
    return free;
  }

  function startBonus() {
    const free = freeCells();
    const coins = [];
    while (coins.length < BONUS_COINS && free.length) {
      coins.push(free.splice(Math.floor(Math.random() * free.length), 1)[0]);
    }
    game.coin = null;
    game.bonus = { coins, timeLeft: BONUS_MS, collected: 0 };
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
      game.state = 'gameover';
      return;
    }

    // Speed round: no growth, purple coins are pure score
    if (game.bonus) {
      if (game.snake.slice(0, -1).some((c) => c.x === next.x && c.y === next.y)) {
        game.state = 'gameover';
        return;
      }
      game.snake.unshift(next);
      game.snake.pop();
      const hit = game.bonus.coins.findIndex((c) => c.x === next.x && c.y === next.y);
      if (hit >= 0) {
        game.bonus.coins.splice(hit, 1);
        game.bonus.collected += 1;
        game.score += BONUS_VALUE;
        game.justBonus = true;
        game.lastEaten = { x: next.x, y: next.y, name: 'purple', value: BONUS_VALUE };
        if (!game.bonus.coins.length) endBonus();
      }
      return;
    }

    // Gold star round: catching it doubles the level just finished; growth like a normal coin
    if (game.star) {
      const eating = next.x === game.star.x && next.y === game.star.y;
      const body = eating ? game.snake : game.snake.slice(0, -1);
      if (body.some((c) => c.x === next.x && c.y === next.y)) {
        game.state = 'gameover';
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
      game.state = 'gameover';
      return;
    }

    game.snake.unshift(next);
    if (growing) {
      const prevLevel = game.level;
      game.lastEaten = { ...game.coin };
      game.score += game.coin.value;
      game.levelScore += game.coin.value;
      game.justAte = game.coin.value; // truthy; main.js reads the value for audio
      game.level = 1 + Math.floor(game.levelScore / POINTS_PER_LEVEL);
      game.tickMs = Math.max(BASE_TICK_MS - (game.level - 1) * 10, MIN_TICK_MS);
      if (game.level > prevLevel) {
        const intervalPoints = game.levelScore - game.lastLevelUpScore;
        game.lastLevelUpScore = game.levelScore;
        startStarRound(intervalPoints);
      } else spawnCoin();
    } else {
      game.snake.pop();
    }
  }

  reset();
  return game;
}
