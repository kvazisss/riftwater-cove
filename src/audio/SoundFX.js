// Retro 16-Bit Chiptune / GBA WebAudio Sound Effect Synthesizer
export class SoundFX {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  ensureContext() {
    if (!this.enabled) return false;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return Boolean(this.ctx);
  }

  toggle() {
    this.enabled = !this.enabled;
    return this.enabled;
  }

  playTone(freq, duration = 0.08, type = 'square', gainVal = 0.06, slideTo = null, delay = 0) {
    if (!this.ensureContext()) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    }
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  playStep() {
    this.playTone(135 + Math.random() * 25, 0.035, 'triangle', 0.025, 95);
  }

  playCast() {
    this.playTone(240, 0.16, 'triangle', 0.07, 620);
  }

  playSplash(heavy = false) {
    if (!this.ensureContext()) return;
    const dur = heavy ? 0.24 : 0.12;
    const bufferSize = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = heavy ? 520 : 920;

    const gain = this.ctx.createGain();
    gain.gain.value = heavy ? 0.09 : 0.05;

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start();
  }

  playNibble() {
    this.playTone(520, 0.05, 'sine', 0.04, 410);
  }

  playBite(isHighTier = false) {
    if (isHighTier) {
      this.playTone(587, 0.08, 'square', 0.08, 784, 0);
      this.playTone(784, 0.09, 'square', 0.08, 1046, 0.08);
      this.playTone(1046, 0.14, 'square', 0.09, 1318, 0.16);
    } else {
      this.playTone(660, 0.07, 'square', 0.07, 880, 0);
      this.playTone(880, 0.1, 'square', 0.07, 1174, 0.07);
    }
  }

  playReelTick(inZone = true) {
    this.playTone(inZone ? 460 : 210, 0.025, 'triangle', 0.02);
  }

  playCatch(rarityIndex = 0) {
    if (rarityIndex >= 4) {
      // Dramatic Legendary / Mythic / Ancient / Relic fanfare
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((n, idx) => {
        this.playTone(n, 0.14, 'square', 0.075, null, idx * 0.08);
      });
    } else {
      const notes = [440, 554.37, 659.25, 880];
      notes.forEach((n, idx) => {
        this.playTone(n, 0.1, 'triangle', 0.07, null, idx * 0.065);
      });
    }
  }

  playEscape() {
    this.playTone(330, 0.12, 'sawtooth', 0.05, 180, 0);
    this.playTone(210, 0.18, 'sawtooth', 0.05, 110, 0.1);
  }

  playCoin() {
    this.playTone(987.77, 0.06, 'square', 0.055, null, 0);
    this.playTone(1318.51, 0.14, 'square', 0.06, null, 0.06);
  }

  playPortal() {
    const chord = [293.66, 440, 587.33, 880];
    chord.forEach((n, idx) => {
      this.playTone(n, 0.32, 'sine', 0.06, n * 1.25, idx * 0.06);
    });
  }

  playChestOpen() {
    const notes = [392.0, 493.88, 587.33, 783.99, 987.77, 1174.66];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.14, 'square', 0.07, null, idx * 0.065);
    });
  }

  playCraft() {
    this.playTone(280, 0.06, 'triangle', 0.07, 420, 0);
    this.playTone(520, 0.09, 'square', 0.06, 680, 0.07);
  }

  playOarRow() {
    this.playTone(175 + Math.random() * 25, 0.09, 'sine', 0.035, 115);
  }

  playThrashWarn() {
    this.playTone(310, 0.08, 'sawtooth', 0.06, 220, 0);
    this.playTone(290, 0.09, 'sawtooth', 0.06, 190, 0.09);
  }
}
