// Emberline Survey — fully synthesized audio. No samples, no network:
// engine hum, wind, scan chimes, pod whistle, thermal shimmer and a slow
// marimba-ish survey theme are all built from oscillators and filtered noise.

export class SurveyAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.windGain = null;
    this.musicTimer = 0;
    this.noteIndex = 0;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55;
    this.master.connect(this.ctx.destination);

    // Twin-engine drone: two detuned saws through a lowpass, pitch follows
    // airspeed so boost is something you hear before you read it.
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 82;
    const engineOsc2 = this.ctx.createOscillator();
    engineOsc2.type = 'square';
    engineOsc2.frequency.value = 41;
    const engineFilter = this.ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.0;
    this.engineOsc.connect(engineFilter);
    engineOsc2.connect(engineFilter);
    engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
    engineOsc2.start();
    this.engineOsc2 = engineOsc2;

    // Wind: looping white noise, band-passed, gain follows speed and boost.
    const len = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 900;
    windFilter.Q.value = 0.6;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.0;
    noise.connect(windFilter);
    windFilter.connect(this.windGain);
    this.windGain.connect(this.master);
    noise.start();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.55;
  }

  // Called every frame with the sim state; cheap parameter ramps only.
  update(game, dt) {
    if (!this.ctx) return;
    const flying = game.mode === 'flying';
    const speed = flying ? game.player.speed : 0;
    const t = this.ctx.currentTime;
    this.engineOsc.frequency.setTargetAtTime(58 + speed * 0.85, t, 0.12);
    this.engineOsc2.frequency.setTargetAtTime(29 + speed * 0.43, t, 0.12);
    this.engineGain.gain.setTargetAtTime(flying ? 0.045 : 0.0, t, 0.2);
    this.windGain.gain.setTargetAtTime(
      flying ? 0.02 + speed * 0.0007 + (game.player.boost ? 0.035 : 0) : 0.0, t, 0.2);

    // Survey theme: a sparse pentatonic pluck pattern, one note at a time.
    this.musicTimer -= dt;
    if (flying && this.musicTimer <= 0) {
      this.musicTimer = 0.42;
      const scale = [220, 261.63, 329.63, 392, 493.88, 587.33, 493.88, 392];
      const pattern = [0, 2, 4, 3, 5, 4, 2, 1, 0, 2, 4, 6, 5, 4, 3, 2];
      this.pluck(scale[pattern[this.noteIndex % pattern.length]], 0.05);
      this.noteIndex += 1;
    }
  }

  tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  pluck(freq, gain) {
    this.tone(freq, 0.5, 'triangle', gain);
    this.tone(freq * 2, 0.22, 'sine', gain * 0.35);
  }

  noiseBurst(dur, gain, freq) {
    if (!this.ctx) return;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start();
  }

  event(type, data = {}) {
    if (!this.ctx) return;
    switch (type) {
      case 'ring':
        this.tone(data.centred ? 880 : 660, 0.28, 'sine', 0.14);
        this.tone(data.centred ? 1320 : 990, 0.34, 'sine', 0.10, null, 0.07);
        break;
      case 'ring-miss':
        this.tone(220, 0.25, 'triangle', 0.08, 164);
        break;
      case 'drop':
        this.tone(1180, 0.7, 'sine', 0.07, 320);
        break;
      case 'drop-hit':
        this.noiseBurst(0.18, 0.16, 700);
        this.tone(523, 0.3, 'triangle', 0.13);
        this.tone(784, 0.4, 'triangle', 0.13, null, 0.09);
        if (data.bullseye) this.tone(1046, 0.55, 'triangle', 0.14, null, 0.18);
        break;
      case 'drop-miss':
        this.noiseBurst(0.22, 0.10, 420);
        this.tone(196, 0.3, 'triangle', 0.08, 147);
        break;
      case 'damage':
        this.noiseBurst(0.35, 0.24, 900);
        this.tone(110, 0.4, 'sawtooth', 0.12, 55);
        break;
      case 'near-miss':
        this.noiseBurst(0.16, 0.10, 2400);
        break;
      case 'thermal':
        this.tone(392, 0.7, 'sine', 0.09, 784);
        this.tone(587, 0.7, 'sine', 0.06, 1174, 0.08);
        break;
      case 'pickup':
        this.tone(740, 0.16, 'square', 0.05);
        this.tone(1108, 0.24, 'square', 0.05, null, 0.07);
        break;
      case 'alarm':
        this.tone(988, 0.14, 'square', 0.06);
        this.tone(988, 0.14, 'square', 0.06, null, 0.18);
        break;
      case 'landing':
        [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.6, 'triangle', 0.13, null, i * 0.13));
        break;
      case 'crash':
        this.noiseBurst(0.9, 0.3, 500);
        this.tone(82, 1.0, 'sawtooth', 0.16, 36);
        break;
      default:
        break;
    }
  }
}
