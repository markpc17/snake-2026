import * as THREE from 'three';
import { createGame } from './game.js';
import { attachInput } from './input.js';
import { createSceneView } from './scene.js';
import { createEffects } from './effects.js';
import { createHUD } from './hud.js';
import { createAudio } from './audio.js';

const container = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
container.appendChild(renderer.domElement);

const game = createGame();
const view = createSceneView(renderer);
const fx = createEffects(renderer, view.scene, view.camera);
const hud = createHUD();
const audio = createAudio();

// Debug hooks for driving the game from the console / e2e checks
window.__game = game;
window.__hud = hud;
window.__view = view;

let paused = false;
let boosting = false; // held input; only takes effect while running & unpaused
let boostDrainMs = 0; // accumulates toward the 1-point-per-second boost cost
const BOOST_FACTOR = 0.5; // effective tickMs multiplier while boosting
const BOOST_COST_MS = 1000; // drain 1 point per this many boosted ms

function setPaused(next) {
  if (game.state !== 'running') next = false;
  paused = next;
  hud.setPaused(paused);
}

attachInput({
  onInteract: () => audio.unlock(),
  onMute: () => hud.setMuted(audio.toggleMute()),
  onPause: () => setPaused(!paused),
  onBoost: (held) => {
    boosting = held;
    if (!held) boostDrainMs = 0;
  },
  onDirection: (dir) => {
    if (paused) return;
    const wasReady = game.state === 'ready';
    game.queueDirection(dir);
    if (wasReady && game.state === 'running') audio.start();
  },
  onRestart: () => {
    if (paused) {
      setPaused(false); // tap/space resumes on touch and keyboard alike
      return;
    }
    if (game.state !== 'gameover') return;
    hud.commitPending();
    game.reset();
    hud.reset();
    lastLevel = 1;
    accumulator = 0;
    starWasActive = false;
  },
});

// Auto-pause when the tab is hidden so a backgrounded game never dies unseen
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.state === 'running') setPaused(true);
});

document.getElementById('start-button').addEventListener('click', () => {
  audio.unlock();
  game.start();
  audio.start();
});

document.getElementById('mute-button').addEventListener('click', () => {
  hud.setMuted(audio.toggleMute());
});

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h);
  view.resize(w, h);
  fx.setSize(w, h);
}
window.addEventListener('resize', resize);
resize();

let last = performance.now();
let accumulator = 0;
let lastLevel = 1;
let starWasActive = false;

// Effective ms per game tick — halved while boost is held
const stepMs = () => (boosting ? game.tickMs * BOOST_FACTOR : game.tickMs);

renderer.setAnimationLoop((now) => {
  const dt = Math.min(now - last, 250);
  last = now;

  if (game.state === 'running' && !paused) {
    if (game.bonus) {
      game.bonus.timeLeft -= dt;
      if (game.bonus.timeLeft <= 0) game.endBonus();
    }
    if (game.star) {
      game.star.timeLeft -= dt;
      if (game.star.timeLeft <= 0) game.endStar();
    }
    if (game.combo.timeLeft > 0) game.combo.timeLeft -= dt;
    if (boosting) {
      boostDrainMs += dt;
      while (boostDrainMs >= BOOST_COST_MS) {
        boostDrainMs -= BOOST_COST_MS;
        if (game.score > 0) {
          game.score -= 1;
          hud.setScore(game.score);
        }
      }
    }
    accumulator += dt;
    while (accumulator >= stepMs() && game.state === 'running') {
      accumulator -= stepMs();
      game.tick();
      if (game.star && !starWasActive) audio.starSpawn();
      starWasActive = !!game.star;
      if (game.justAte) {
        hud.setScore(game.score);
        audio.coin(game.justAte, game.combo.multiplier);
        view.coinBurst(game.lastEaten);
        if (game.level !== lastLevel) {
          lastLevel = game.level;
          hud.setLevel(game.level);
          audio.levelUp();
        }
        game.justAte = false;
      }
      if (game.justBonus) {
        hud.setScore(game.score);
        audio.bonusCoin();
        view.coinBurst(game.lastEaten);
        game.justBonus = false;
      }
      if (game.justHeartBurst) {
        view.starBurst(game.justHeartBurst); // big confetti explosion at the trigger heart
        audio.starCatch();
        game.justHeartBurst = null;
      }
      if (game.justStar) {
        hud.setScore(game.score);
        audio.starCatch();
        view.starBurst(game.lastEaten);
        game.justStar = false;
      }
      if (game.state === 'gameover') {
        if (game.justDie) {
          view.snakeExplode(game.snake); // reward blast at every segment
          game.justDie = false;
        }
        hud.showGameOver(game.score, game.level, game.growthBonus);
        audio.gameOver();
      }
    }
  }

  hud.setReady(game.state === 'ready');
  hud.setBonus(game.state === 'running' && game.bonus ? game.bonus.timeLeft : null);
  hud.setStar(game.state === 'running' && game.star ? game.star.timeLeft : null);
  hud.setCombo(
    game.state === 'running' && game.combo.timeLeft > 0 ? game.combo.multiplier : null
  );
  hud.setBoost(boosting && game.state === 'running' && !paused);
  const alpha = game.state === 'running' ? Math.min(accumulator / stepMs(), 1) : 1;
  view.sync(game, alpha, now / 1000);
  fx.render();
});
