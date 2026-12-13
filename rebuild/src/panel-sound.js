// Sound picked up by the recorder itself. Render each take once at the
// same rate as the spatial effects. No external samples or streaming.
const rate = 22050,
  tau = 2 * Math.PI;
const lengths = {
  opening: 2.34,
  room: 8,
  move: 0.082,
  confirm: 0.22,
  back: 0.19,
  enter: 0.78,
  live: 0.32,
};
export function panelPCM(name, take = 0) {
  const n = Math.round(rate * lengths[name]);
  const channels = [new Float32Array(n), new Float32Array(n)];
  let seed = 167 + take * 79;
  const noise = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2147483648 - 1;
  function layer(at, duration, volume, pan, sample, stride = 1) {
    const offset = Math.round(at * rate);
    const count = Math.min(n - offset, Math.round(duration * rate));
    // Evaluate the sub-250 Hz room tones at a lower rate, interpolating
    // to keep the two channels and their loop boundaries sample-aligned.
    let a = 0,
      b = sample(0, 0);
    for (let i = 0; i < count; i++) {
      if (i % stride === 0) {
        a = b;
        b = sample((i + stride) / rate, (i + stride) / count);
      }
      const value =
        (a + ((b - a) * (i % stride)) / stride) *
        volume *
        Math.min(i / 9, 1, (count - 1 - i) / 128);
      channels[0][offset + i] += value * (1 - pan);
      channels[1][offset + i] += value * (1 + pan);
    }
  }
  function ring(at, hz, duration, level, pan = 0, bend = 0) {
    layer(
      at,
      duration,
      level,
      pan,
      (t, x) =>
        Math.sin(tau * (hz * t + bend * 0.012 * (1 - Math.exp(-t / 0.012)))) *
        Math.exp(-6 * x),
    );
  }
  function rub(at, duration, level, pan, cut, attack) {
    let low = 0,
      floor = 0;
    layer(at, duration, level, pan, (t, x) => {
      low += cut * (noise() - low);
      floor += 0.17 * cut * (low - floor);
      return (
        (low - floor) *
        Math.min(1, x / attack) *
        Math.pow(1 - x, 2) *
        (1 + 0.16 * Math.sin(177 * t))
      );
    });
  }
  // The snap of a switch, resonance of the plastic housing, then its return.
  function latch(at, level, pitch, pan = 0) {
    rub(at, 0.023, level, pan, 0.8, 0.018);
    ring(at, 1780 * pitch, 0.029, 0.37 * level, pan, 320);
    ring(at, 564 * pitch, 0.052, 0.51 * level, pan, 78);
    ring(at + 0.002, 198 * pitch, 0.071, 0.34 * level, pan, 88);
    rub(at + 0.009, 0.022, level * 0.38, -pan, 0.56, 0.025);
  }
  switch (name) {
    case "room":
      // Integer cycle counts and a tapered noise floor meet at the loop seam.
      for (const side of [-1, 1]) {
        layer(
          0,
          8,
          0.018,
          side * 0.6,
          (t, x) =>
            Math.sin(tau * (459 + side * 2) * x + 0.25 * Math.sin(tau * x)) *
              (0.64 + 0.24 * Math.sin(2 * tau * x)) +
            0.32 * Math.sin(tau * (922 + side) * x) +
            0.13 * Math.sin(tau * (1815 + side) * x),
          8,
        );
        let wind = 0;
        layer(0, 8, 0.09, side * 0.7, (t, x) => {
          wind += 0.057 * (noise() - wind);
          return (
            wind *
            (0.73 + 0.25 * Math.cos(tau * (3 + side) * x)) *
            Math.min(t, 8 - t, 1)
          );
        });
      }
      rub(2.12, 1.76, 0.041, 0.55, 0.16, 0.36);
      ring(5.52, 141, 0.75, 0.016, -0.57, -25);
      ring(5.67, 138, 0.55, 0.009, -0.58, -22);
      break;
    case "opening":
      // Follow the shaft, the two word reveals, then the mark docking.
      latch(0.082, 0.46, 1.04, -0.14);
      rub(0.094, 0.59, 0.25, -0.28, 0.31, 0.52);
      rub(0.23, 0.39, 0.17, 0.36, 0.49, 0.34);
      ring(0.39, 84, 0.91, 0.29, 0, 139);
      ring(0.396, 166, 0.43, 0.108, -0.22, 68);
      latch(0.454, 0.34, 0.64, 0.18);
      ring(0.463, 60, 1.59, 0.22, 0.03, 54);
      // A distant bent overtone hangs in the gap before the move.
      for (const side of [-1, 1]) {
        layer(0.38, 1.68, 0.03, side * 0.63, (t, x) => {
          const phase =
            tau * (t * (236 + side * 1.4 - 11 * x) + 0.046 * Math.sin(t * 22));
          return (
            Math.sin(Math.PI * x) ** 2 *
            (Math.sin(phase) + 0.39 * Math.sin(phase * 1.49))
          );
        });
      }
      ring(0.63, 940, 0.134, 0.072, 0.13);
      ring(0.697, 1410, 0.126, 0.042, 0.12);
      rub(1.29, 0.89, 0.33, 0.22, 0.09, 0.44);
      rub(1.44, 0.65, 0.14, -0.38, 0.28, 0.33);
      ring(1.88, 91, 0.43, 0.13, 0, 104);
      latch(1.934, 0.32, 0.86);
      latch(1.983, 0.14, 1.27, 0.2);
      break;
    case "move":
      latch(
        0,
        0.16,
        [1.21, 1.09, 1.17, 1.04][take % 4],
        (take % 2 ? 1 : -1) * 0.085,
      );
      break;
    case "confirm":
      latch(0, 0.38, 0.96);
      latch(0.048, 0.24, 1.33, 0.12);
      ring(0.047, 323, 0.17, 0.083);
      ring(0.056, 940, 0.113, 0.042);
      break;
    case "back":
      latch(0, 0.25, 1.13);
      latch(0.068, 0.24, 0.57, -0.13);
      ring(0.063, 143, 0.125, 0.108, -0.13, 97);
      rub(0.023, 0.16, 0.16, -0.13, 0.24, 0.14);
      break;
    case "enter":
      latch(0, 0.46, 0.76);
      latch(0.061, 0.31, 1.11, 0.12);
      ring(0.064, 78, 0.64, 0.23, 0, 102);
      rub(0.053, 0.68, 0.4, -0.26, 0.1, 0.32);
      rub(0.18, 0.57, 0.21, 0.25, 0.21, 0.23);
      break;
    case "live":
      rub(0, 0.29, 0.25, 0.14, 0.21, 0.16);
      latch(0.033, 0.24, 0.81, -0.1);
      ring(0.052, 940, 0.12, 0.052, 0.06);
      break;
  }
  return channels;
}

export class PanelSound {
  constructor(sound) {
    this.sound = sound;
    this.buffers = new Map();
    this.take = 0;
    this.lastMove = -1;
    this.active = new Map();
  }
  play(name, render = panelPCM) {
    const { ctx, muted, master } = this.sound;
    if (!ctx || ctx.state !== "running" || muted || document.hidden) return;
    let take = 0;
    if (name === "move") {
      if (ctx.currentTime - this.lastMove < 0.052) return;
      this.lastMove = ctx.currentTime;
      take = this.take++ % 4;
    }
    const key = name + take;
    if (!this.buffers.has(key))
      this.buffers.set(key, this.sound.stereo(render(name, take)));
    const source = ctx.createBufferSource(),
      gain = ctx.createGain();
    source.buffer = this.buffers.get(key);
    source.loop = name === "room";
    source.connect(gain).connect(master);
    if (source.loop) {
      gain.gain.value = 0;
      gain.gain.setTargetAtTime(1, ctx.currentTime, 0.32);
    }
    this.active.set(source, { gain, name });
    source.onended = () => this.active.delete(source);
    source.start();
    return source;
  }
  fade(source, seconds) {
    const entry = this.active.get(source);
    if (!entry) return;
    const now = this.sound.ctx.currentTime;
    entry.gain.gain.setTargetAtTime(0, now, seconds / 6);
    source.stop(now + seconds);
    this.active.delete(source);
  }
  ambience(on) {
    if (on) this.room ??= this.play("room");
    else {
      this.fade(this.room, 0.95);
      this.room = null;
    }
  }
  silence() {
    for (const source of this.active.keys()) this.fade(source, 0.04);
    this.room = null;
  }
}
