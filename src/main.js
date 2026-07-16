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

attachInput({
  onInteract: () => audio.unlock(),
  onMute: () => hud.setMuted(audio.toggleMute()),
  onDirection: (dir) => {
    const wasReady = game.state === 'ready';
    game.queueDirection(dir);
    if (wasReady && game.state === 'running') audio.start();
  },
  onRestart: () => {
    if (game.state !== 'gameover') return;
    hud.commitPending();
    game.reset();
    hud.reset();
    lastLevel = 1;
    accumulator = 0;
    starWasActive = false;
  },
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

renderer.setAnimationLoop((now) => {
  const dt = Math.min(now - last, 250);
  last = now;

  if (game.state === 'running') {
    if (game.bonus) {
      game.bonus.timeLeft -= dt;
      if (game.bonus.timeLeft <= 0) game.endBonus();
    }
    if (game.star) {
      game.star.timeLeft -= dt;
      if (game.star.timeLeft <= 0) game.endStar();
    }
    accumulator += dt;
    while (accumulator >= game.tickMs && game.state === 'running') {
      accumulator -= game.tickMs;
      game.tick();
      if (game.star && !starWasActive) audio.starSpawn();
      starWasActive = !!game.star;
      if (game.justAte) {
        hud.setScore(game.score);
        audio.coin(game.justAte);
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
      if (game.justStar) {
        hud.setScore(game.score);
        audio.starCatch();
        view.starBurst(game.lastEaten);
        game.justStar = false;
      }
      if (game.state === 'gameover') {
        hud.showGameOver(game.score, game.level);
        audio.gameOver();
      }
    }
  }

  hud.setReady(game.state === 'ready');
  hud.setBonus(game.state === 'running' && game.bonus ? game.bonus.timeLeft : null);
  hud.setStar(game.state === 'running' && game.star ? game.star.timeLeft : null);
  const alpha = game.state === 'running' ? Math.min(accumulator / game.tickMs, 1) : 1;
  view.sync(game, alpha, now / 1000);
  fx.render();
});
