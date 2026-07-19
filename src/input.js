const KEYS = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
};

const SWIPE_PX = 24; // movement needed to register a swipe
const TAP_PX = 10; // movement allowed for a tap
const TAP_MS = 300;

export function attachInput({ onDirection, onRestart, onMute, onInteract, onPause, onBoost }) {
  window.addEventListener('keydown', (e) => {
    if (e.target.closest?.('input, button')) return; // typing a name, not steering
    onInteract?.();
    const dir = KEYS[e.code];
    if (dir) {
      e.preventDefault();
      onDirection(dir);
      return;
    }
    if (e.code === 'Space' || e.code === 'KeyR') {
      e.preventDefault();
      // Space doubles as hold-to-boost while running; onRestart no-ops there
      if (e.code === 'Space' && !e.repeat) onBoost?.(true);
      onRestart();
      return;
    }
    if (e.code === 'KeyP' || e.code === 'Escape') {
      e.preventDefault();
      onPause?.();
      return;
    }
    if (e.code === 'KeyM') onMute?.();
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') onBoost?.(false);
  });

  // If focus is lost mid-hold the keyup never arrives — fail safe to off
  window.addEventListener('blur', () => onBoost?.(false));

  // Swipe/tap steering (pointer events cover touch and mouse).
  // The reference point resets after each registered swipe, so one long
  // drag can steer through several turns without lifting the finger.
  let tracking = false;
  let trackingId = null;
  let refX = 0;
  let refY = 0;
  let moved = false;
  let downAt = 0;

  // A second finger held down boosts (touch equivalent of holding Space)
  const activePointers = new Set();
  function syncBoost() {
    onBoost?.(activePointers.size >= 2);
  }

  window.addEventListener('pointerdown', (e) => {
    if (e.target.closest('input, button')) return; // let controls handle their own clicks
    onInteract?.();
    activePointers.add(e.pointerId);
    syncBoost();
    if (activePointers.size > 1) return; // second finger boosts, doesn't steer
    tracking = true;
    trackingId = e.pointerId;
    moved = false;
    refX = e.clientX;
    refY = e.clientY;
    downAt = performance.now();
  });

  window.addEventListener('pointermove', (e) => {
    if (!tracking || e.pointerId !== trackingId) return;
    const dx = e.clientX - refX;
    const dy = e.clientY - refY;
    if (Math.abs(dx) < SWIPE_PX && Math.abs(dy) < SWIPE_PX) return;
    if (Math.abs(dx) > Math.abs(dy)) onDirection(dx > 0 ? 'right' : 'left');
    else onDirection(dy > 0 ? 'down' : 'up');
    refX = e.clientX;
    refY = e.clientY;
    moved = true;
  });

  window.addEventListener('pointerup', (e) => {
    activePointers.delete(e.pointerId);
    syncBoost();
    if (!tracking || e.pointerId !== trackingId) return;
    tracking = false;
    trackingId = null;
    const dx = e.clientX - refX;
    const dy = e.clientY - refY;
    const isTap =
      !moved &&
      Math.abs(dx) < TAP_PX &&
      Math.abs(dy) < TAP_PX &&
      performance.now() - downAt < TAP_MS;
    if (isTap) onRestart();
  });

  window.addEventListener('pointercancel', (e) => {
    activePointers.delete(e.pointerId);
    syncBoost();
    tracking = false;
  });
}
