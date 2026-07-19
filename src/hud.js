const BEST_KEY = 'snake2026.best';
const LB_KEY = 'snake2026.leaderboard';
const LB_SIZE = 5;

export function createHUD() {
  const scoreEl = document.getElementById('score-value');
  const levelEl = document.getElementById('level-value');
  const bestEl = document.getElementById('best-value');
  const overlay = document.getElementById('overlay');
  const finalEl = document.getElementById('final-score');
  const restartHint = document.getElementById('restart-hint');
  const bonusEl = document.getElementById('bonus');
  const starEl = document.getElementById('star');
  const comboEl = document.getElementById('combo');
  const pausedEl = document.getElementById('paused');
  const boostEl = document.getElementById('boost');
  const startOverlay = document.getElementById('start-overlay');
  const startBestEl = document.getElementById('start-best');
  const muteButton = document.getElementById('mute-button');

  const touch = window.matchMedia('(pointer: coarse)').matches;
  document.body.classList.toggle('touch', touch);
  restartHint.textContent = touch ? 'TAP TO PLAY AGAIN' : 'PRESS SPACE TO PLAY AGAIN';

  let best = Number(localStorage.getItem(BEST_KEY)) || 0;
  bestEl.textContent = best;
  startBestEl.textContent = best;

  const lbSection = document.getElementById('lb-section');
  const lbList = document.getElementById('leaderboard');
  const nameEntry = document.getElementById('name-entry');
  const nameInput = document.getElementById('player-name');
  let board = [];
  try {
    board = JSON.parse(localStorage.getItem(LB_KEY)) || [];
  } catch {
    board = [];
  }
  let pending = null; // { score, level } awaiting a name, committed on restart

  // Keep typing in the name field away from the game's key handlers
  nameInput.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') nameInput.blur();
  });

  function renderBoard() {
    lbSection.style.display = board.length ? '' : 'none';
    lbList.innerHTML = board
      .map(
        (entry, i) =>
          `<li><span>${i + 1}. ${entry.name}</span>` +
          `<span class="lb-score">${entry.score} · L${entry.level}</span></li>`
      )
      .join('');
  }
  renderBoard();

  return {
    setScore(score) {
      scoreEl.textContent = score;
      if (score > best) {
        best = score;
        bestEl.textContent = best;
        localStorage.setItem(BEST_KEY, String(best));
      }
    },
    showGameOver(score, level) {
      finalEl.textContent = `SCORE ${score} · BEST ${best}`;
      const qualifies =
        score > 0 && (board.length < LB_SIZE || score > board[board.length - 1].score);
      pending = qualifies ? { score, level } : null;
      if (qualifies) nameInput.value = '';
      nameEntry.style.display = qualifies ? 'block' : 'none';
      overlay.classList.add('visible');
    },
    commitPending() {
      if (!pending) return;
      const name =
        nameInput.value.toUpperCase().replace(/[^A-Z0-9 ]/g, '').trim().slice(0, 8) || 'PLAYER';
      board.push({ ...pending, name, date: new Date().toISOString().slice(0, 10) });
      board.sort((a, b) => b.score - a.score);
      board = board.slice(0, LB_SIZE);
      localStorage.setItem(LB_KEY, JSON.stringify(board));
      pending = null;
      nameInput.blur();
      renderBoard();
    },
    setLevel(level) {
      levelEl.textContent = level;
    },
    setBonus(msLeft) {
      if (msLeft === null) {
        bonusEl.classList.remove('visible');
        return;
      }
      bonusEl.textContent = `SPEED ROUND ${Math.max(0, Math.ceil(msLeft / 1000))}`;
      bonusEl.classList.add('visible');
    },
    setCombo(multiplier) {
      // Only worth showing once a chain is actually going
      if (multiplier === null || multiplier < 2) {
        comboEl.classList.remove('visible');
        return;
      }
      comboEl.textContent = `COMBO ×${multiplier}`;
      comboEl.classList.add('visible');
    },
    setPaused(paused) {
      pausedEl.classList.toggle('visible', paused);
    },
    setBoost(active) {
      boostEl.classList.toggle('visible', active);
    },
    setStar(msLeft) {
      if (msLeft === null) {
        starEl.classList.remove('visible');
        return;
      }
      starEl.textContent = `GOLD STAR ${Math.max(0, Math.ceil(msLeft / 1000))}`;
      starEl.classList.add('visible');
    },
    reset() {
      scoreEl.textContent = '0';
      levelEl.textContent = '1';
      overlay.classList.remove('visible');
    },
    setReady(ready) {
      if (ready) startBestEl.textContent = best;
      startOverlay.classList.toggle('visible', ready);
    },
    setMuted(muted) {
      muteButton.textContent = muted ? '🔇' : '🔊';
    },
  };
}
