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

export function attachInput({ onDirection, onRestart, onMute, onInteract }) {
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
      onRestart();
      return;
    }
    if (e.code === 'KeyM') onMute?.();
  });

  // Swipe/tap steering (pointer events cover touch and mouse).
  // The reference point resets after each registered swipe, so one long
  // drag can steer through several turns without lifting the finger.
  let tracking = false;
  let refX = 0;
  let refY = 0;
  let moved = false;
  let downAt = 0;

  window.addEventListener('pointerdown', (e) => {
    if (e.target.closest('input, button')) return; // let controls handle their own clicks
    onInteract?.();
    tracking = true;
    moved = false;
    refX = e.clientX;
    refY = e.clientY;
    downAt = performance.now();
  });

  window.addEventListener('pointermove', (e) => {
    if (!tracking) return;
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
    if (!tracking) return;
    tracking = false;
    const dx = e.clientX - refX;
    const dy = e.clientY - refY;
    const isTap =
      !moved &&
      Math.abs(dx) < TAP_PX &&
      Math.abs(dy) < TAP_PX &&
      performance.now() - downAt < TAP_MS;
    if (isTap) onRestart();
  });

  window.addEventListener('pointercancel', () => {
    tracking = false;
  });
}
