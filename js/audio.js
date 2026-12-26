"use strict";

// Recorded sounds of weapons and synthesised sounds of everything else.
class Sound {
  init() {
    if (this.ctx) {
      this.ctx.resume();
      return;
    }

    // The game stays playable where sound is not available.
    if (!window.AudioContext) return;

    this.ctx = new AudioContext();
    this.out = this.ctx.createGain();
    this.out.gain.value = 0.55;
    this.out.connect(this.ctx.createDynamicsCompressor()).connect(this.ctx.destination);
    this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
    const data = this.noise.getChannelData(0);

    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    // Guns have their own path, so that they stay loud and clear.
    this.loud = this.ctx.createGain();
    this.loud.gain.value = 0.75;
    this.loud.connect(this.ctx.createDynamicsCompressor()).connect(this.ctx.destination);
    this.samples = {};

    for (const [name, list] of Object.entries(SAMPLES)) {
      this.samples[name] = [];
      list.forEach(async text => {
        const bytes = Uint8Array.from(atob(text), c => c.charCodeAt(0));
        this.samples[name].push(await this.ctx.decodeAudioData(bytes.buffer));
      });
    }
  }

  // Plays a random variant with a slightly different pitch.
  play(name, volume, delay = 0) {
    if (!this.ctx || !this.samples[name].length) return;

    const src = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    src.buffer = pick(this.samples[name]);
    src.playbackRate.value = rand(0.96, 1.04);
    gain.gain.value = volume;
    src.connect(gain).connect(this.loud);
    src.start(this.ctx.currentTime + delay);
  }

  gun(id) {
    this.play(id, id === "smg" ? 0.75 : 1);

    if (id === "rifle") this.play("bolt", 0.35, 0.05);

    if (id !== "smg" || Math.random() < 0.15) this.play("casing", 0.16, 0.5);
  }

  // Deep pop with a burst of air.
  pop(volume) {
    this.tone("sine", 230, 42, 0.24, 0.9 * volume);
    this.tone("triangle", 620, 90, 0.09, 0.5 * volume);
    this.hiss(2600, 380, 0.3, 0.8 * volume);
  }

  twinkle() {
    [1800, 2400, 3200].forEach((f, i) => this.tone("sine", f, f * 1.05, 0.18, 0.1, i * 0.06));
  }

  thud() {
    this.hiss(500, 180, 0.09, 0.5);
    this.hiss(3800, 2200, 0.16, 0.14);
  }

  tone(type, from, to, time, volume, delay = 0) {
    if (!this.ctx) return;

    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + time);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t + time);
    osc.connect(gain).connect(this.out);
    osc.start(t);
    osc.stop(t + time);
  }

  hiss(from, to, time, volume) {
    if (!this.ctx) return;

    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    src.buffer = this.noise;
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + time);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + time);
    src.connect(filter).connect(gain).connect(this.out);
    src.start(t, Math.random() * 0.5);
    src.stop(t + time);
  }

  shoot() {
    this.tone("triangle", 520, 130, 0.12, 0.35);
    this.hiss(900, 2600, 0.1, 0.2);
  }

  squawk(big) {
    const f = big ? 260 : rand(560, 720);
    this.tone("sawtooth", f, f * 1.6, 0.07, 0.16);
    this.tone("sawtooth", f * 1.5, f * 0.6, 0.2, 0.16, 0.06);
    this.hiss(1800, 500, 0.16, 0.4);
  }

  // Rude little noise when a pigeon lets go.
  release(big) {
    const n = big ? 7 : 4;
    const f = big ? 75 : rand(120, 170);

    for (let i = 0; i < n; i++) this.tone("sawtooth", f * rand(0.9, 1.2), f * 0.7, 0.055, 0.2, i * 0.042);
  }

  coo() {
    this.tone("sine", 330, 390, 0.2, 0.09);
    this.tone("sine", 400, 300, 0.34, 0.09, 0.2);
  }

  splat() {
    this.hiss(1100, 220, 0.2, 0.75);
    this.tone("sine", 190, 60, 0.12, 0.3);
  }

  alarm() {
    for (let i = 0; i < 6; i++) this.tone("square", i % 2 ? 620 : 830, i % 2 ? 615 : 825, 0.16, 0.09, i * 0.17);
  }

  wash() {
    this.hiss(700, 5000, 0.7, 0.45);
    [600, 800, 1050].forEach((f, i) => this.tone("sine", f, f * 1.4, 0.13, 0.13, i * 0.1));
  }

  tune(notes) {
    notes.forEach((f, i) => this.tone("triangle", f, f, 0.24, 0.24, i * 0.13));
  }
}
