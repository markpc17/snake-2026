// Synthesized sound effects via Web Audio — no asset files.
// iOS keeps the AudioContext suspended until a user gesture, so unlock()
// is called from every input handler before any sound is needed.

export function createAudio() {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone({ freq, freqEnd, delay = 0, dur = 0.1, type = 'sine', vol = 0.2 }) {
    if (muted) return;
    const ac = ensure();
    const t0 = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (freqEnd) osc.frequency.exponentialRampToValueAtTime(freqEnd, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  return {
    unlock: ensure,
    toggleMute() {
      muted = !muted;
      return muted;
    },
    coin(value = 1, multiplier = 1) {
      // Higher-value coins chime higher; gold gets a third note.
      // An active combo nudges the whole chime up so chains feel escalating.
      const base = ([0, 659, 784, 988][value] || 659) * (1 + (multiplier - 1) * 0.12);
      tone({ freq: base, dur: 0.07, type: 'triangle', vol: 0.25 });
      tone({ freq: base * 1.33, delay: 0.07, dur: 0.12, type: 'triangle', vol: 0.25 });
      if (value >= 3) tone({ freq: base * 2, delay: 0.16, dur: 0.14, type: 'triangle', vol: 0.22 });
    },
    bonusCoin() {
      tone({ freq: 1319, dur: 0.06, type: 'triangle', vol: 0.2 });
      tone({ freq: 1760, delay: 0.05, dur: 0.1, type: 'triangle', vol: 0.2 });
    },
    starSpawn() {
      tone({ freq: 1568, dur: 0.05, type: 'sine', vol: 0.18 });
      tone({ freq: 2093, delay: 0.05, dur: 0.09, type: 'sine', vol: 0.16 });
    },
    starCatch() {
      tone({ freq: 784, dur: 0.08, type: 'triangle', vol: 0.22 });
      tone({ freq: 988, delay: 0.07, dur: 0.09, type: 'triangle', vol: 0.22 });
      tone({ freq: 1319, delay: 0.14, dur: 0.12, type: 'triangle', vol: 0.22 });
      tone({ freq: 1760, delay: 0.21, dur: 0.22, type: 'triangle', vol: 0.2 });
    },
    levelUp() {
      tone({ freq: 523, dur: 0.09, type: 'square', vol: 0.12 });
      tone({ freq: 659, delay: 0.09, dur: 0.09, type: 'square', vol: 0.12 });
      tone({ freq: 784, delay: 0.18, dur: 0.16, type: 'square', vol: 0.12 });
    },
    start() {
      tone({ freq: 523, freqEnd: 1047, dur: 0.12, type: 'square', vol: 0.1 });
    },
    gameOver() {
      tone({ freq: 330, freqEnd: 65, dur: 0.7, type: 'sawtooth', vol: 0.22 });
      tone({ freq: 110, freqEnd: 55, delay: 0.05, dur: 0.5, type: 'sine', vol: 0.25 });
    },
  };
}
