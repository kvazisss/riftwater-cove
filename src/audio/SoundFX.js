// Warm, Lively Organic WebAudio Sound Effect Synthesizer (Cozy Fishing RPG)
export class SoundFX {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.noiseBuffer = null;
    this.enabled = true;
    this.musicEnabled = (() => {
      try {
        const saved = localStorage.getItem('riftwater_music_enabled_v1');
        if (saved === '0') return false;
      } catch { /* ignore */ }
      return true;
    })();
    this._adDucked = false;
    this._systemPaused = false;
    this._musicTimer = null;
    this._musicStep = 0;
    this._lastUiClick = 0;
  }

  ensureContext(allowWhenSfxMuted = false) {
    if (!this.enabled && !allowWhenSfxMuted) return false;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      this.ctx = new AudioCtx();

      // Master bus with gentle compressor so layered chimes & splashes stay warm and never clip
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 4;
      comp.attack.value = 0.004;
      comp.release.value = 0.16;

      this.master = this.ctx.createGain();
      this.master.gain.value = 0.88;
      this.master.connect(comp);

      // Dedicated background music bus (independent of SFX mute, warm low volume)
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicEnabled && !this._adDucked ? 0.24 : 0.0001;
      this.musicGain.connect(comp);

      comp.connect(this.ctx.destination);

      // Pre-build 2s reusable white-noise buffer (zero per-SFX GC overhead)
      const len = Math.floor(this.ctx.sampleRate * 2.0);
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        ch[i] = Math.random() * 2 - 1;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return Boolean(this.ctx && this.master);
  }

  toggle() {
    this.enabled = !this.enabled;
    return this.enabled;
  }

  isMusicEnabled() {
    return Boolean(this.musicEnabled);
  }

  setAdDucking(isAdActive) {
    this._adDucked = Boolean(isAdActive);
    this._syncSystemAudioState();
  }

  setSystemPaused(paused) {
    this._systemPaused = Boolean(paused);
    this._syncSystemAudioState();
  }

  _syncSystemAudioState() {
    if (!this.ctx) return;
    const paused = Boolean(this._systemPaused || this._adDucked);
    if (this.musicGain) {
      const now = this.ctx.currentTime;
      const target = this.musicEnabled && !paused ? 0.24 : 0.0001;
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setTargetAtTime(target, now, 0.05);
    }
    if (paused) {
      if (this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      }
    } else if (this.musicEnabled || this.enabled) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }
  }

  toggleMusic() {
    this.musicEnabled = !this.musicEnabled;
    try {
      localStorage.setItem('riftwater_music_enabled_v1', this.musicEnabled ? '1' : '0');
    } catch { /* ignore */ }
    if (this.musicEnabled) {
      this.startMusic();
    } else {
      this.stopMusic();
    }
    return this.musicEnabled;
  }

  _createPluckedStringBuffer(freq, durationSec = 2.6, brightness = 0.42) {
    if (!this.ctx) return null;
    const sr = this.ctx.sampleRate;
    const totalSamples = Math.floor(sr * durationSec);
    const period = Math.max(2, Math.round(sr / Math.max(55, freq)));
    const buf = this.ctx.createBuffer(1, totalSamples, sr);
    const data = buf.getChannelData(0);

    // Warm nylon-string pluck excitation (low-passed noise burst)
    let lp = 0;
    for (let i = 0; i < period; i++) {
      const white = Math.random() * 2 - 1;
      lp = lp * (1 - brightness) + white * brightness;
      data[i] = lp * 0.85;
    }

    // Karplus-Strong physical string damping with warm wooden body decay
    const damp = 0.9945 - Math.min(0.008, freq / 90000);
    for (let i = period; i < totalSamples; i++) {
      const prev = data[i - period];
      const prev2 = data[i - period + 1 < totalSamples ? i - period + 1 : i - period];
      data[i] = 0.5 * (prev + prev2) * damp;
    }

    // Soft attack & tail fade so there are zero clicks
    const fadeIn = Math.min(Math.floor(sr * 0.006), totalSamples);
    for (let i = 0; i < fadeIn; i++) data[i] *= i / fadeIn;
    const fadeOut = Math.min(Math.floor(sr * 0.25), totalSamples);
    for (let i = 0; i < fadeOut; i++) {
      data[totalSamples - 1 - i] *= i / fadeOut;
    }
    return buf;
  }

  _playAcousticString({ freq, dur = 2.5, gain = 0.16, delay = 0, brightness = 0.38, pan = 0 }) {
    if (!this.ctx || !this.musicGain || !this.musicEnabled || this._adDucked) return;
    const key = `${Math.round(freq * 2)}_${Math.round(brightness * 10)}`;
    if (!this._stringBufCache) this._stringBufCache = new Map();
    let buf = this._stringBufCache.get(key);
    if (!buf) {
      buf = this._createPluckedStringBuffer(freq, dur, brightness);
      if (this._stringBufCache.size < 48) this._stringBufCache.set(key, buf);
    }
    if (!buf) return;

    const now = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    // Warm acoustic wooden-body resonance EQ
    const bodyFilter = this.ctx.createBiquadFilter();
    bodyFilter.type = 'lowpass';
    bodyFilter.frequency.setValueAtTime(1650 + brightness * 900, now);
    bodyFilter.Q.setValueAtTime(0.65, now);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, now);

    src.connect(bodyFilter);
    bodyFilter.connect(g);
    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-0.55, Math.min(0.55, pan)), now);
      g.connect(panner);
      panner.connect(this.musicGain);
    } else {
      g.connect(this.musicGain);
    }

    src.start(now);
    src.stop(now + dur + 0.05);
  }

  _startNatureAmbience() {
    if (!this.ctx || !this.musicGain || !this.noiseBuffer || this._ambienceNode) return;
    // Gentle shoreline water lapping & soft pine breeze (slow breathing brown/pink-tinted noise)
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 340;
    lp.Q.value = 0.6;

    const waveGain = this.ctx.createGain();
    waveGain.gain.value = 0.095;

    // Slow natural ocean/lake wave swell LFO (~0.13 Hz = 1 gentle wave every 7.5s)
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 0.13;
    lfoGain.gain.value = 0.045;
    lfo.connect(lfoGain);
    lfoGain.connect(waveGain.gain);

    src.connect(lp);
    lp.connect(waveGain);
    waveGain.connect(this.musicGain);

    src.start();
    lfo.start();
    this._ambienceNode = { src, lfo, waveGain };
  }

  _stopNatureAmbience() {
    if (!this._ambienceNode) return;
    try { this._ambienceNode.src.stop(); } catch { /* ignore */ }
    try { this._ambienceNode.lfo.stop(); } catch { /* ignore */ }
    this._ambienceNode = null;
  }

  _playDistantBird() {
    if (!this.ctx || !this.musicGain || !this.musicEnabled || this._adDucked) return;
    const now = this.ctx.currentTime + this._rand(0.05, 0.35);
    const base = this._rand(2150, 2950);
    const notes = Math.random() < 0.5 ? 2 : 3;
    const pan = this._rand(-0.55, 0.55);

    for (let i = 0; i < notes; i++) {
      const t0 = now + i * this._rand(0.11, 0.16);
      const dur = this._rand(0.08, 0.13);
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      const fStart = base * (i === 0 ? 1.0 : this._rand(0.88, 1.12));
      const fEnd = fStart * (i === notes - 1 ? 0.82 : 1.14);
      osc.frequency.setValueAtTime(fStart, t0);
      osc.frequency.exponentialRampToValueAtTime(fEnd, t0 + dur);

      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.022, t0 + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0002, t0 + dur);

      osc.connect(env);
      if (typeof this.ctx.createStereoPanner === 'function') {
        const panner = this.ctx.createStereoPanner();
        panner.pan.setValueAtTime(pan, t0);
        env.connect(panner);
        panner.connect(this.musicGain);
      } else {
        env.connect(this.musicGain);
      }
      osc.start(t0);
      osc.stop(t0 + dur + 0.03);
    }
  }

  startMusic() {
    if (!this.musicEnabled) return;
    if (!this.ensureContext(true)) return;
    if (this.ctx && this.musicGain) {
      const now = this.ctx.currentTime;
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setTargetAtTime(this._adDucked ? 0.0001 : 0.34, now, 0.18);
    }
    this._startNatureAmbience();
    if (this._musicTimer) return;

    // Organic fingerstyle acoustic nylon-guitar voicings (Gmaj7 -> Em7 -> Cmaj9 -> D6add9)
    // Sparse, breathing folk phrasing with natural strum roll and human pauses!
    const voicings = [
      { strum: [196.00, 246.94, 293.66, 369.99], picks: [493.88, 440.00, 392.00, 293.66] }, // Gmaj7
      { strum: [164.81, 246.94, 293.66, 392.00], picks: [440.00, 392.00, 329.63, 293.66] }, // Em7
      { strum: [130.81, 196.00, 246.94, 329.63], picks: [392.00, 440.00, 493.88, 329.63] }, // Cmaj9
      { strum: [146.83, 220.00, 293.66, 369.99], picks: [440.00, 392.00, 369.99, 293.66] }, // D6
    ];

    const schedulePhrase = () => {
      if (!this.musicEnabled || this._adDucked || (typeof document !== 'undefined' && document.hidden)) return;
      if (!this.ctx || this.ctx.state !== 'running') return;

      const bar = this._musicStep % voicings.length;
      const v = voicings[bar];

      // 1. Soft finger-rolled acoustic chord strum (humanized timing & velocity)
      v.strum.forEach((freq, idx) => {
        const roll = idx * this._rand(0.038, 0.058);
        this._playAcousticString({
          freq,
          dur: 2.9,
          gain: (idx === 0 ? 0.21 : 0.13) * this._rand(0.88, 1.10),
          delay: roll,
          brightness: idx === 0 ? 0.24 : 0.34,
          pan: -0.18 + idx * 0.12,
        });
      });

      // 2. Gentle fingerpicked melody notes with breathing space (never mechanical!)
      const pickCount = Math.random() < 0.35 ? 2 : 3;
      let tOff = this._rand(0.85, 1.15);
      for (let i = 0; i < pickCount; i++) {
        const note = v.picks[(i + (this._musicStep % 2)) % v.picks.length];
        this._playAcousticString({
          freq: note,
          dur: 2.2,
          gain: this._rand(0.11, 0.15),
          delay: tOff,
          brightness: this._rand(0.32, 0.44),
          pan: this._rand(-0.22, 0.28),
        });
        tOff += this._rand(0.68, 0.98);
      }

      // 3. Occasional distant harbor bird chirp between guitar bars
      if (Math.random() < 0.42) {
        setTimeout(() => this._playDistantBird(), Math.round(this._rand(1400, 3200)));
      }

      this._musicStep = (this._musicStep + 1) % 32;
    };

    schedulePhrase();
    this._musicTimer = setInterval(schedulePhrase, 4400);
  }

  stopMusic() {
    if (this._musicTimer) {
      clearInterval(this._musicTimer);
      this._musicTimer = null;
    }
    this._stopNatureAmbience();
    if (this.ctx && this.musicGain) {
      const now = this.ctx.currentTime;
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setTargetAtTime(0.0001, now, 0.1);
    }
  }

  _rand(min, max) {
    return min + Math.random() * (max - min);
  }

  _tone({
    freq = 440,
    endFreq = null,
    dur = 0.12,
    type = 'sine',
    gain = 0.08,
    delay = 0,
    attack = 0.006,
    filterFreq = null,
    filterType = 'lowpass',
    q = 1.0,
    detune = 0,
  }) {
    if (!this.ensureContext()) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), now);
    if (detune) osc.detune.setValueAtTime(detune, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
    }

    const atk = Math.min(attack, dur * 0.45);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(Math.max(0.0005, gain), now + atk);
    env.gain.exponentialRampToValueAtTime(0.0004, now + dur);

    if (filterFreq) {
      const flt = this.ctx.createBiquadFilter();
      flt.type = filterType;
      flt.frequency.setValueAtTime(filterFreq, now);
      flt.Q.setValueAtTime(q, now);
      osc.connect(flt);
      flt.connect(env);
    } else {
      osc.connect(env);
    }

    env.connect(this.master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  _noise({
    dur = 0.12,
    gain = 0.06,
    delay = 0,
    attack = 0.006,
    filterType = 'bandpass',
    startFreq = 900,
    endFreq = null,
    q = 1.2,
  }) {
    if (!this.ensureContext() || !this.noiseBuffer) return;
    const now = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const flt = this.ctx.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.setValueAtTime(Math.max(40, startFreq), now);
    if (endFreq !== null) {
      flt.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
    }
    flt.Q.setValueAtTime(q, now);

    const env = this.ctx.createGain();
    const atk = Math.min(attack, dur * 0.45);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(Math.max(0.0005, gain), now + atk);
    env.gain.exponentialRampToValueAtTime(0.0004, now + dur);

    src.connect(flt);
    flt.connect(env);
    env.connect(this.master);

    const offset = Math.random() * Math.max(0.05, this.noiseBuffer.duration - dur - 0.05);
    src.start(now, offset, dur + 0.02);
  }

  // Organic wooden marimba / kalimba strike (warm fundamental + overtone + brief mallet tap)
  _marimba(freq, dur = 0.24, gain = 0.09, delay = 0, sparkle = 0.35) {
    this._tone({ freq, dur, type: 'sine', gain, delay, attack: 0.004 });
    this._tone({
      freq: freq * 2.0,
      dur: dur * 0.52,
      type: 'triangle',
      gain: gain * 0.26 * sparkle,
      delay,
      attack: 0.003,
      filterFreq: 3400,
    });
    this._tone({
      freq: freq * 3.98,
      dur: Math.min(0.055, dur * 0.22),
      type: 'sine',
      gain: gain * 0.14 * sparkle,
      delay,
      attack: 0.002,
    });
  }

  // Plucked acoustic harp / cozy bell chord note
  _harp(freq, dur = 0.42, gain = 0.08, delay = 0) {
    this._tone({ freq, dur, type: 'triangle', gain, delay, attack: 0.006, filterFreq: freq * 3.4 });
    this._tone({ freq: freq * 2.0, dur: dur * 0.65, type: 'sine', gain: gain * 0.30, delay, attack: 0.008, detune: 4 });
    this._tone({ freq: freq * 3.0, dur: dur * 0.30, type: 'sine', gain: gain * 0.10, delay, attack: 0.004, detune: -5 });
  }

  // Legacy-compatible helper (kept in case any caller invokes playTone directly)
  playTone(freq, duration = 0.08, type = 'triangle', gainVal = 0.06, slideTo = null, delay = 0) {
    this._tone({
      freq,
      endFreq: slideTo,
      dur: duration,
      type,
      gain: gainVal,
      delay,
      filterFreq: type === 'square' || type === 'sawtooth' ? 2400 : null,
    });
  }

  playStep() {
    const pitch = this._rand(88, 118);
    // Soft earthy footstep thud + tiny grass/wood brush
    this._tone({ freq: pitch, endFreq: pitch * 0.56, dur: 0.055, type: 'sine', gain: 0.038, attack: 0.003 });
    this._noise({ dur: 0.048, gain: 0.024, filterType: 'bandpass', startFreq: this._rand(650, 1050), endFreq: 320, q: 1.4 });
  }

  playCast() {
    // Dynamic bamboo rod whip + whistling line cast
    this._noise({ dur: 0.17, gain: 0.085, filterType: 'bandpass', startFreq: 420, endFreq: 1850, q: 2.1, attack: 0.02 });
    this._noise({ dur: 0.11, gain: 0.05, delay: 0.09, filterType: 'bandpass', startFreq: 1750, endFreq: 680, q: 1.8 });
    this._tone({ freq: 210, endFreq: 560, dur: 0.13, type: 'triangle', gain: 0.045, attack: 0.01, filterFreq: 1600 });
    this._tone({ freq: 720, endFreq: 390, dur: 0.06, type: 'sine', gain: 0.032, delay: 0.08 });
  }

  playSplash(heavy = false) {
    if (!this.ensureContext()) return;
    const base = heavy ? 175 : 265;
    // 1. Resonant water-plop bubble (dips then pops upward)
    this._tone({ freq: base, endFreq: base * 0.55, dur: heavy ? 0.075 : 0.05, type: 'sine', gain: heavy ? 0.10 : 0.07, attack: 0.004 });
    this._tone({ freq: base * 0.72, endFreq: base * 1.95, dur: heavy ? 0.13 : 0.09, type: 'sine', gain: heavy ? 0.085 : 0.06, delay: 0.032, attack: 0.005 });

    // 2. Layered splash spray (filtered water noise)
    this._noise({
      dur: heavy ? 0.34 : 0.18,
      gain: heavy ? 0.13 : 0.075,
      filterType: 'bandpass',
      startFreq: heavy ? 1250 : 1650,
      endFreq: heavy ? 320 : 520,
      q: 0.9,
      attack: 0.006,
    });
    if (heavy) {
      this._noise({ dur: 0.24, gain: 0.09, filterType: 'lowpass', startFreq: 480, endFreq: 180, q: 0.8 });
    }

    // 3. Tiny sparkling water droplets landing after the splash
    const drops = heavy ? 3 : 2;
    for (let i = 0; i < drops; i++) {
      const df = this._rand(680, 1280);
      this._tone({
        freq: df,
        endFreq: df * 1.38,
        dur: 0.048,
        type: 'sine',
        gain: 0.028,
        delay: 0.075 + i * this._rand(0.045, 0.075),
        attack: 0.003,
      });
    }
  }

  playNibble() {
    // Gentle cork-bobber tug & water bloop
    const f = this._rand(410, 490);
    this._tone({ freq: f, endFreq: f * 1.38, dur: 0.065, type: 'sine', gain: 0.055, attack: 0.004 });
    this._tone({ freq: f * 0.86, endFreq: f * 1.2, dur: 0.055, type: 'sine', gain: 0.038, delay: 0.075, attack: 0.004 });
    this._noise({ dur: 0.06, gain: 0.028, filterType: 'bandpass', startFreq: 1200, endFreq: 600, q: 1.8 });
  }

  playBite(isHighTier = false) {
    // Immediate water plunge + vibrant marimba/chime alert!
    this.playSplash(isHighTier);
    if (isHighTier) {
      this._marimba(587.33, 0.18, 0.10, 0.0, 0.85);
      this._marimba(783.99, 0.20, 0.11, 0.065, 0.95);
      this._marimba(1046.5, 0.26, 0.12, 0.13, 1.0);
      this._harp(1567.98, 0.42, 0.075, 0.18);
    } else {
      this._marimba(587.33, 0.16, 0.095, 0.0, 0.7);
      this._marimba(880.0, 0.22, 0.10, 0.065, 0.85);
    }
  }

  playReelTick(inZone = true) {
    // Crisp tactile fishing-reel ratchet click (brass pawl + wooden spool)
    if (inZone) {
      const f = this._rand(980, 1180);
      this._noise({ dur: 0.018, gain: 0.042, filterType: 'bandpass', startFreq: f * 1.8, endFreq: f, q: 3.4, attack: 0.001 });
      this._tone({ freq: f, endFreq: f * 0.68, dur: 0.022, type: 'triangle', gain: 0.026, attack: 0.001 });
    } else {
      const f = this._rand(320, 380);
      this._noise({ dur: 0.020, gain: 0.032, filterType: 'bandpass', startFreq: 540, endFreq: 260, q: 2.2, attack: 0.001 });
      this._tone({ freq: f, endFreq: f * 0.72, dur: 0.026, type: 'sine', gain: 0.024, attack: 0.001 });
    }
  }

  playCatch(rarityIndex = 0) {
    // Water lift splash + warm acoustic celebration scaled by rarity tier
    this._noise({ dur: 0.15, gain: 0.055, filterType: 'bandpass', startFreq: 1300, endFreq: 540, q: 1.1 });

    if (rarityIndex >= 4) {
      // Epic (4) / Mythic (5) / Legendary (6) — grand sparkling harp & marimba fanfare
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
      this._tone({ freq: 261.63, dur: 0.72, type: 'triangle', gain: 0.065, delay: 0.0, attack: 0.02, filterFreq: 900 });
      notes.forEach((n, idx) => {
        this._marimba(n, 0.34, 0.095, idx * 0.068, 0.9);
        this._harp(n, 0.56, 0.06, idx * 0.068 + 0.015);
      });
      this._harp(2093.0, 0.65, 0.05, 0.44);
    } else if (rarityIndex >= 3) {
      // Rare (3) / Epic (4) — lively pentatonic celebration
      const notes = [440.0, 554.37, 659.25, 880.0, 1108.73];
      notes.forEach((n, idx) => {
        this._marimba(n, 0.28, 0.09, idx * 0.06, 0.8);
        if (idx >= 3) this._harp(n, 0.45, 0.05, idx * 0.06 + 0.01);
      });
    } else {
      // Common / Uncommon — warm cozy major chime
      const notes = [392.0, 493.88, 587.33, 783.99];
      notes.forEach((n, idx) => {
        this._marimba(n, 0.22, 0.082, idx * 0.058, 0.65);
      });
    }
  }

  playEscape() {
    // Taut line-snap twang + gentle descending wooden sigh
    this._noise({ dur: 0.045, gain: 0.075, filterType: 'highpass', startFreq: 1600, q: 1.5, attack: 0.002 });
    this._tone({ freq: 390, endFreq: 195, dur: 0.16, type: 'triangle', gain: 0.07, delay: 0.0, filterFreq: 1400 });
    this._tone({ freq: 245, endFreq: 132, dur: 0.24, type: 'sine', gain: 0.068, delay: 0.11 });
    this._tone({ freq: 185, endFreq: 112, dur: 0.26, type: 'triangle', gain: 0.04, delay: 0.11, filterFreq: 680 });
  }

  playCoin() {
    // Authentic metallic gold-coin clink with bright bell partials
    const det = this._rand(-15, 15);
    this._tone({ freq: 1760, dur: 0.16, type: 'sine', gain: 0.07, delay: 0.0, attack: 0.002, detune: det });
    this._tone({ freq: 2637, dur: 0.12, type: 'sine', gain: 0.042, delay: 0.0, attack: 0.002, detune: det + 8 });
    this._tone({ freq: 2349.3, dur: 0.26, type: 'sine', gain: 0.075, delay: 0.055, attack: 0.002, detune: det });
    this._tone({ freq: 3520, dur: 0.18, type: 'sine', gain: 0.038, delay: 0.055, attack: 0.002, detune: det - 6 });
    this._noise({ dur: 0.022, gain: 0.026, delay: 0.052, filterType: 'bandpass', startFreq: 4200, q: 3.5, attack: 0.001 });
  }

  playPortal() {
    // Ethereal swirling rift pad + twinkling arcane chimes
    const chord = [293.66, 440.0, 587.33, 739.99, 880.0];
    this._noise({ dur: 0.55, gain: 0.048, filterType: 'bandpass', startFreq: 320, endFreq: 1650, q: 2.2, attack: 0.08 });
    chord.forEach((n, idx) => {
      this._tone({
        freq: n,
        endFreq: n * 1.12,
        dur: 0.52,
        type: 'sine',
        gain: 0.05,
        delay: idx * 0.05,
        attack: 0.05,
        detune: (idx % 2 === 0 ? 6 : -6),
      });
      this._harp(n * 2, 0.36, 0.032, 0.12 + idx * 0.055);
    });
  }

  playChestOpen() {
    // Cozy wooden chest lid unlatch + glittering treasure arpeggio
    this._tone({ freq: 155, endFreq: 215, dur: 0.09, type: 'triangle', gain: 0.065, filterFreq: 520 });
    this._noise({ dur: 0.08, gain: 0.045, filterType: 'bandpass', startFreq: 580, endFreq: 980, q: 2.0 });
    const notes = [392.0, 493.88, 587.33, 783.99, 987.77, 1174.66];
    notes.forEach((n, idx) => {
      this._marimba(n, 0.28, 0.08, 0.07 + idx * 0.055, 0.85);
      this._harp(n, 0.44, 0.048, 0.085 + idx * 0.055);
    });
  }

  playCraft() {
    // Crisp workbench wooden/metal tap + bright satisfying completion chime
    this._tone({ freq: 240, endFreq: 115, dur: 0.065, type: 'triangle', gain: 0.08, attack: 0.002, filterFreq: 1100 });
    this._noise({ dur: 0.035, gain: 0.06, filterType: 'bandpass', startFreq: 1850, endFreq: 750, q: 2.2, attack: 0.001 });
    this._marimba(523.25, 0.18, 0.085, 0.07, 0.8);
    this._marimba(659.25, 0.20, 0.09, 0.135, 0.9);
    this._harp(1046.5, 0.36, 0.065, 0.195);
  }

  playOarRow() {
    // Soft wooden oarlock creak + smooth water glide swoosh
    const f = this._rand(145, 178);
    this._tone({ freq: f, endFreq: f * 0.72, dur: 0.12, type: 'sine', gain: 0.04, attack: 0.015 });
    this._noise({ dur: 0.24, gain: 0.055, filterType: 'lowpass', startFreq: 540, endFreq: 210, q: 1.0, attack: 0.04 });
  }

  playThrashWarn() {
    // Taut rod-line strain buzz + urgent double warning ping
    this._tone({ freq: 265, endFreq: 210, dur: 0.10, type: 'sawtooth', gain: 0.045, delay: 0.0, filterFreq: 950, q: 2.2 });
    this._tone({ freq: 620, endFreq: 490, dur: 0.08, type: 'triangle', gain: 0.05, delay: 0.0, filterFreq: 1800 });
    this._tone({ freq: 245, endFreq: 185, dur: 0.11, type: 'sawtooth', gain: 0.045, delay: 0.10, filterFreq: 900, q: 2.2 });
    this._tone({ freq: 580, endFreq: 440, dur: 0.09, type: 'triangle', gain: 0.05, delay: 0.10, filterFreq: 1800 });
  }

  playUiClick(kind = 'tap') {
    const nowMs = performance.now();
    if (nowMs - this._lastUiClick < 32) return;
    this._lastUiClick = nowMs;
    if (kind === 'tab') {
      this._marimba(this._rand(510, 560), 0.075, 0.045, 0, 0.45);
    } else if (kind === 'lock') {
      this._tone({ freq: 680, endFreq: 920, dur: 0.05, type: 'triangle', gain: 0.045, attack: 0.002 });
    } else {
      this._tone({ freq: this._rand(410, 470), endFreq: 280, dur: 0.036, type: 'triangle', gain: 0.036, attack: 0.002, filterFreq: 1600 });
      this._noise({ dur: 0.016, gain: 0.018, filterType: 'bandpass', startFreq: 1500, q: 2.4, attack: 0.001 });
    }
  }
}
