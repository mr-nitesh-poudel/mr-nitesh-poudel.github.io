/**
 * Lightweight zero-dependency Web Audio synthesizer for game SFX.
 * Respects a shared mute setting stored in localStorage.
 */

import { createStorage } from './storage.js';

const prefs = createStorage('_prefs');
let audioCtx = null;

function getContext() {
  if (audioCtx) return audioCtx;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  audioCtx = new Ctor();
  return audioCtx;
}

function playTone(freq, duration = 0.08, type = 'sine', gainLevel = 0.08, delay = 0) {
  const ctx = getContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }

  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(gainLevel, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration);
}

const PRESETS = {
  move: () => playTone(320, 0.05, 'triangle', 0.06),
  tick: () => playTone(520, 0.03, 'sine', 0.04),
  match: () => {
    playTone(440, 0.07, 'sine', 0.07, 0);
    playTone(660, 0.09, 'sine', 0.07, 0.06);
  },
  win: () => {
    playTone(523.25, 0.09, 'sine', 0.08, 0);
    playTone(659.25, 0.09, 'sine', 0.08, 0.08);
    playTone(783.99, 0.16, 'sine', 0.08, 0.16);
  },
  lose: () => {
    playTone(280, 0.11, 'sawtooth', 0.05, 0);
    playTone(190, 0.18, 'sawtooth', 0.05, 0.1);
  },
};

export function createSound() {
  let muted = Boolean(prefs.get('muted', false));

  return {
    get muted() {
      return muted;
    },

    setMuted(next) {
      muted = Boolean(next);
      prefs.set('muted', muted);
      return muted;
    },

    toggle() {
      return this.setMuted(!muted);
    },

    /**
     * Play a preset ('move' | 'tick' | 'match' | 'win' | 'lose') or custom tone.
     * @param {string} name
     * @param {{ freq?: number, duration?: number, type?: OscillatorType, gain?: number }} [opts]
     */
    play(name, opts) {
      if (muted) return;
      if (name === 'tone' && opts?.freq) {
        playTone(opts.freq, opts.duration ?? 0.12, opts.type ?? 'sine', opts.gain ?? 0.08);
        return;
      }
      const preset = PRESETS[name];
      if (preset) preset();
    },
  };
}
