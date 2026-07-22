import { fetchTop, submit, TOP_N } from './leaderboard.js';

const BEST_KEY = 'snake2026.best';

// Names arrive from a shared remote board, so escape on render as defense in
// depth even though they're sanitised on submit.
function escapeHtml(s) {
  return String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])
  );
}

function sanitizeName(raw) {
  return raw.toUpperCase().replace(/[^A-Z0-9 ]/g, '').trim().slice(0, 8) || 'PLAYER';
}

export function createHUD() {
  const scoreEl = document.getElementById('score-value');
  const levelEl = document.getElementById('level-value');
  const bestEl = document.getElementById('best-value');
  const overlay = document.getElementById('overlay');
  const finalEl = document.getElementById('final-score');
  const growthEl = document.getElementById('growth-bonus');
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
  let boardState = 'loading'; // 'loading' | 'ready' | 'offline'
  let pending = null; // { score, level } awaiting a name, committed on restart

  // Keep typing in the name field away from the game's key handlers
  nameInput.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') nameInput.blur();
  });

  function renderBoard() {
    lbSection.style.display = '';
    if (boardState === 'loading') {
      lbList.innerHTML = '<li class="lb-note">Loading…</li>';
      return;
    }
    if (boardState === 'offline') {
      lbList.innerHTML = '<li class="lb-note">Leaderboard offline</li>';
      return;
    }
    if (!board.length) {
      lbList.innerHTML = '<li class="lb-note">No scores yet — be the first!</li>';
      return;
    }
    lbList.innerHTML = board
      .map(
        (entry, i) =>
          `<li><span>${i + 1}. ${escapeHtml(entry.name)}</span>` +
          `<span class="lb-score">${entry.score} · L${entry.level}</span></li>`
      )
      .join('');
  }

  async function refreshBoard() {
    boardState = 'loading';
    renderBoard();
    try {
      board = await fetchTop();
      boardState = 'ready';
    } catch (err) {
      console.warn('leaderboard unavailable', err);
      board = [];
      boardState = 'offline';
    }
    renderBoard();
  }
  refreshBoard();

  return {
    setScore(score) {
      scoreEl.textContent = score;
      if (score > best) {
        best = score;
        bestEl.textContent = best;
        localStorage.setItem(BEST_KEY, String(best));
      }
    },
    showGameOver(score, level, growthBonus = 0) {
      finalEl.textContent = `SCORE ${score} · BEST ${best}`;
      if (growthEl) {
        growthEl.textContent = growthBonus > 0 ? `+${growthBonus} GROWTH BONUS` : '';
      }
      // The global cutoff is only known once the board has loaded and is full;
      // otherwise offer the entry and let the server decide the ranking.
      const cutoff =
        boardState === 'ready' && board.length >= TOP_N ? board[board.length - 1].score : 0;
      const qualifies = score > 0 && score > cutoff;
      pending = qualifies ? { score, level } : null;
      if (qualifies) nameInput.value = '';
      nameEntry.style.display = qualifies ? 'block' : 'none';
      overlay.classList.add('visible');
    },
    commitPending() {
      if (!pending) return;
      const entry = { ...pending, name: sanitizeName(nameInput.value) };
      pending = null;
      nameInput.blur();
      // Fire-and-forget: submit to the global board, then reconcile the view.
      // A failed submit must never block the restart the player just triggered.
      submit(entry)
        .then(() => refreshBoard())
        .catch((err) => {
          console.warn('score submit failed', err);
          boardState = 'offline';
          renderBoard();
        });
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
      if (growthEl) growthEl.textContent = '';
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
