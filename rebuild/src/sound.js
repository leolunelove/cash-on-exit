export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.lastStep = 0;
  }
  start() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.35;
      this.master.connect(this.ctx.destination);
    }
    this.ctx.resume();
  }
  mute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.35;
  }
  tone(
    frequency,
    duration = 0.1,
    volume = 0.1,
    type = "sine",
    end = frequency,
  ) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime,
      o = this.ctx.createOscillator(),
      g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(frequency, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(10, end), t + duration);
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + duration);
  }
  noise(duration = 0.15, volume = 0.25, cutoff = 1400) {
    if (!this.ctx || this.muted) return;
    const n = Math.ceil(this.ctx.sampleRate * duration),
      b = this.ctx.createBuffer(1, n, this.ctx.sampleRate),
      v = b.getChannelData(0);
    for (let i = 0; i < n; i++)
      v[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
    const s = this.ctx.createBufferSource(),
      g = this.ctx.createGain(),
      f = this.ctx.createBiquadFilter();
    s.buffer = b;
    f.type = "lowpass";
    f.frequency.value = cutoff;
    g.gain.value = volume;
    s.connect(f);
    f.connect(g);
    g.connect(this.master);
    s.start();
  }
  shot(kind) {
    this.noise(
      kind === "shotgun" ? 0.48 : 0.22,
      kind === "marker" ? 0.15 : 0.9,
      kind === "marker" ? 650 : 3200,
    );
    this.tone(kind === "shotgun" ? 100 : 145, 0.15, 0.32, "triangle", 35);
    setTimeout(() => this.noise(0.18, 0.12, 900), 75);
  }
  step(material = "floor", run = false) {
    this.noise(0.09, run ? 0.15 : 0.085, material === "outside" ? 800 : 450);
    this.tone(90, 0.055, 0.07, "sine", 45);
  }
  latch() {
    this.noise(0.13, 0.2, 1700);
    this.tone(180, 0.05, 0.08, "triangle", 110);
  }
  shell() {
    this.noise(0.07, 0.15, 2400);
    this.tone(470, 0.035, 0.045, "triangle", 240);
  }
  door() {
    this.noise(0.65, 0.11, 350);
    this.tone(110, 0.3, 0.025, "triangle", 75);
  }
  hit() {
    this.noise(0.12, 0.17, 450);
    this.tone(85, 0.15, 0.1, "sine", 30);
  }
  infected() {
    this.noise(0.65, 0.13, 320);
    this.tone(78, 0.45, 0.028, "sawtooth", 48);
  }
}
