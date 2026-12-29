"use strict";

/**
 * Zero-dependency Web Audio API Sound Effects Synthesizer
 * - Safely unlocks on first user gesture.
 * - Synthesizes crisp sci-fi chimes for target captures, victory fanfare,
 *   failure power-down, and subtle UI clicks.
 */
(function () {
  class LabAudio {
    constructor() {
      this.ctx = null;
      this.enabled = true;
    }

    _ensureContext() {
      if (!this.enabled) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    _tone(freq, endFreq, duration, type = "sine", volume = 0.12, delay = 0) {
      const ctx = this._ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq && endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
      }

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    playCapture() {
      this._tone(520, 780, 0.18, "triangle", 0.12, 0);
      this._tone(780, 1040, 0.22, "sine", 0.09, 0.08);
    }

    playVictory() {
      this._tone(440, 440, 0.18, "triangle", 0.12, 0);
      this._tone(554.37, 554.37, 0.18, "triangle", 0.12, 0.1);
      this._tone(659.25, 659.25, 0.22, "triangle", 0.13, 0.2);
      this._tone(880, 880, 0.55, "sine", 0.15, 0.32);
    }

    playFailure() {
      this._tone(260, 190, 0.28, "sawtooth", 0.08, 0);
      this._tone(185, 95, 0.45, "sawtooth", 0.09, 0.2);
    }

    playClick() {
      this._tone(620, 420, 0.06, "sine", 0.06, 0);
    }
  }

  window.LabAudio = new LabAudio();
})();
