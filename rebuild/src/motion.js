import { clamp, damp } from "./math.js";

// Exact spring integration keeps timing independent of rendering cadence.
export class Spring {
  constructor(rate, decay) {
    this.rate = rate;
    this.decay = decay;
    this.reset();
  }
  reset() {
    this.x = this.v = 0;
  }
  step(dt, goal = 0) {
    const { rate: w, decay: k } = this,
      offset = this.x - goal;
    const a = Math.exp(-k * dt),
      b = Math.cos(w * dt),
      c = Math.sin(w * dt) / w;
    this.x = goal + a * (offset * b + (this.v + k * offset) * c);
    this.v = a * (this.v * b - (k * this.v + (w * w + k * k) * offset) * c);
    return this.x;
  }
}
export const smooth = (t, from = 0, to = 1) => {
  const x = clamp((t - from) / (to - from), 0, 1);
  return x * x * (3 - 2 * x);
};
export const envelope = (t, start, inEnd, outStart, end) =>
  smooth(t, start, inEnd) * (1 - smooth(t, outStart, end));
export const profiles = {
  pistol: {
    rise: 0.089,
    push: 0.035,
    rate: 37,
    settle: 23,
    mass: 1,
    bank: 0.018,
  },
  shotgun: {
    rise: 0.127,
    push: 0.053,
    rate: 27,
    settle: 15,
    mass: 1.48,
    bank: -0.053,
  },
  carbine: {
    rise: 0.059,
    push: 0.025,
    rate: 48,
    settle: 28,
    mass: 1.24,
    bank: 0.024,
  },
  marker: {
    rise: 0.018,
    push: 0.009,
    rate: 42,
    settle: 27,
    mass: 1.1,
    bank: 0.009,
  },
};
export const gestures = {
  headlight: { contact: 0.172, hold: 0.217, end: 0.44 },
  door: { contact: 0.31, hold: 0.38, end: 0.68 },
  collect: { contact: 0.43, hold: 0.51, end: 0.89 },
  case: { contact: 0.37, hold: 0.72, end: 1.04 },
  wipe: { contact: 0.21, hold: 0.61, end: 0.88 },
  board: { contact: 0.41, hold: 0.46, end: 0.64 },
};
export function reloadPose(plan) {
  if (!plan) return { tilt: 0, palm: 0, lift: 0, grip: 0.78, withdraw: 0 };
  const t = plan.elapsed,
    p = t / plan.duration;
  if (plan.shell) {
    // The visible fingertip press and the inventory cue share the same clock.
    const first = 0.7,
      last = first + (plan.count - 1) * 0.48;
    const beat =
      t -
      Math.min(
        last,
        Math.max(first, first + Math.round((t - first) / 0.48) * 0.48),
      );
    return {
      tilt: envelope(t, 0, 0.32, last + 0.06, plan.duration),
      palm: envelope(t, 0.045, 0.3, last + 0.08, plan.duration - 0.08),
      lift: envelope(beat, -0.235, -0.015, 0.018, 0.235),
      grip: 0.34 + 0.5 * envelope(beat, -0.22, -0.12, 0.006, 0.135),
      withdraw: 0,
    };
  }
  return {
    tilt: envelope(p, 0, 0.23, 0.73, 1),
    palm: envelope(p, 0.04, 0.21, 0.76, 0.96),
    lift: envelope(p, 0.48, 0.69, 0.74, 0.86),
    grip: 0.36 + 0.57 * envelope(p, 0.09, 0.21, 0.71, 0.85),
    withdraw: envelope(p, 0.24, 0.415, 0.51, 0.68),
    latch: envelope(p, 0.625, 0.68, 0.688, 0.744),
  };
}
export class Handling {
  constructor() {
    this.turn = new Spring(15, 14);
    this.pitch = new Spring(16, 15);
    this.heave = new Spring(19, 16);
    this.reset("pistol");
  }
  reset(id) {
    this.profile = profiles[id];
    const { rate, settle } = this.profile;
    this.kick = new Spring(rate, settle);
    this.follow = new Spring(18, 13);
    this.roll = new Spring(27, 18);
    this.round = 0;
    this.pressure = 0;
    this.turn.reset();
    this.pitch.reset();
    this.heave.reset();
    this.focus = 0;
    this.run = 0;
    this.walk = 0;
    this.travel = 0;
    this.breath = 0;
    this.stride = 0;
    this.cant = 0;
    this.clearance = 0;
  }
  impulse() {
    const { rate, settle } = this.profile;
    // First frame transmits the strike. A slower spring carries the weight back.
    if (this.profile === profiles.carbine)
      this.pressure = Math.min(1, this.pressure + 0.41);
    this.kick.x += 0.24;
    this.follow.v += 21;
    this.roll.v += Math.sin(++this.round * 2.4) * 24;
    const t = Math.atan(rate / settle) / rate;
    this.kick.v += (rate * Math.exp(settle * t)) / Math.sin(rate * t);
  }
  update(
    dt,
    {
      speed = 0,
      quiet = false,
      aim = false,
      run = false,
      turn = 0,
      pitch = 0,
      strafe = 0,
      forward = 0,
      phase = 0,
      breathing,
      wall = 0,
      reduced = false,
    },
  ) {
    const strength = reduced ? 0.18 : 1,
      mass = this.profile.mass;
    this.focus = damp(this.focus, aim ? 1 : 0, 18 / mass, dt);
    this.run = damp(this.run, run && !aim ? 1 : 0, 11 / mass, dt);
    this.walk = damp(
      this.walk,
      Math.min(1.4, speed / 1.8) * (quiet ? 0.48 : 1) * strength,
      14,
      dt,
    );
    this.clearance = damp(this.clearance, wall, 16, dt);
    this.cant = damp(this.cant, strafe * strength, 11, dt);
    this.travel += dt;
    this.pressure *= Math.exp(-dt * 3.85);
    const f = this.focus,
      scale = (1 - f * 0.78) * mass,
      stride = this.walk * scale;
    const lag = this.turn.step(
      dt,
      clamp(turn, -4, 4) * 0.012 * scale * strength,
    );
    const lift = this.pitch.step(
      dt,
      clamp(pitch, -4, 4) * 0.011 * scale * strength,
    );
    const push = this.heave.step(dt, forward * 0.013 * strength);
    // Hands ride the same breath as the chest mount with a short delay.
    this.breath = damp(
      this.breath ?? 0,
      breathing ?? Math.sin(this.travel * 1.64) * 0.004,
      6,
      dt,
    );
    const breath = this.breath * 0.54 * scale * strength;
    const pulse =
      clamp(this.kick.step(dt), -0.22, 1.32) *
      (1 - f * 0.25) *
      (reduced ? 0.5 : 1);
    return {
      lag,
      lift,
      push,
      breath,
      pulse,
      follow: this.follow.step(dt) * strength,
      roll: this.roll.step(dt) * strength,
      sway: Math.sin(phase) * 0.009 * stride,
      bob: -Math.cos(phase * 2 - 0.62) * 0.005 * stride,
    };
  }
}
