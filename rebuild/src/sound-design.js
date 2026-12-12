// Procedural source audio, no recordings or intelligible generated dialogue.
const TAU = Math.PI * 2;
function random(seed) {
  let n = seed >>> 0;
  return () => {
    n ^= n << 13;
    n ^= n >>> 17;
    n ^= n << 5;
    return (n >>> 0) / 4294967296;
  };
}
export function syllablePCM(cue, tone, rate = 22050) {
  const duration = cue.duration + 0.018;
  const out = new Float32Array(Math.ceil(rate * duration));
  const noise = random(tone.seed + cue.index * 997 + 1);
  const formants = [
    [430, 1100],
    [370, 1600],
    [720, 1250],
    [480, 1900],
    [360, 820],
  ][cue.phoneme];
  const harmonics = Array.from({ length: 22 }, (_, i) => {
    const h = i + 1,
      hz = cue.pitch * h;
    const resonance = formants.reduce(
      (v, f) => v + Math.exp(-(((hz - f * tone.formant) / 250) ** 2)),
      0,
    );
    return 0.045 / h + (resonance * 0.17) / Math.sqrt(h);
  });
  let phase = 0,
    filtered = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate,
      p = t / duration;
    const pitch = cue.pitch * (1 - p * 0.12) * (1 + 0.012 * Math.sin(t * 117));
    phase += (TAU * pitch) / rate;
    let voice = 0;
    for (let h = 1; h <= 22; h++) {
      voice += Math.sin(phase * h) * harmonics[h - 1];
    }
    filtered = filtered * 0.76 + (noise() * 2 - 1) * 0.24;
    const envelope =
      Math.min(1, t / 0.006) * Math.min(1, (duration - t) / 0.024);
    const flutter = 0.8 + 0.2 * Math.sin(t * 190 + cue.index);
    out[i] =
      Math.tanh((voice + filtered * tone.grain) * 2) * envelope * flutter * 0.7;
  }
  return out;
}
export function infectedPCM(kind, seed = 1, rate = 22050) {
  const duration =
    {
      breath: 0.92,
      call: 1.22,
      attack: 0.47,
      hurt: 0.34,
      death: 0.85,
      step: 0.18,
    }[kind] ?? 0.92;
  const out = new Float32Array(Math.ceil(rate * duration)),
    noise = random(seed + 1);
  let low = 0,
    mid = 0,
    phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate,
      p = t / duration,
      n = noise() * 2 - 1;
    low += (n - low) * 0.045;
    mid += (n - mid) * 0.32;
    phase +=
      (TAU * (kind === "attack" ? 110 - p * 54 : 57 + (seed % 31) - p * 19)) /
      rate;
    const throat =
      Math.sin(phase) * 0.12 +
      Math.sin(phase * 2.03) * 0.075 +
      Math.sin(phase * 5.11) * 0.035;
    const rattle = Math.max(0, Math.sin(t * (kind === "call" ? 48 : 71))) ** 5;
    let envelope = Math.sin(Math.PI * p) ** 0.8,
      value;
    if (kind === "breath")
      value = (mid - low) * (0.36 + rattle * 0.3) + low * 0.9 + throat * 0.17;
    else if (kind === "step") {
      envelope = Math.min(1, t / 0.008) * (1 - p) ** 2;
      value = low * 1.8 + (mid - low) * 0.25;
    } else {
      const choke =
        kind === "call" ? 0.26 + 0.74 * Math.max(0, Math.sin(p * 10 - 0.5)) : 1;
      value = (throat + low * 0.8 + (mid - low) * rattle * 0.28) * choke;
      if (kind === "hurt") envelope *= Math.exp(-p * 2.5);
      if (kind === "death") envelope *= 1 - p;
    }
    out[i] = Math.tanh(value * 2.3) * envelope * 0.82;
  }
  return out;
}
export function spatialMix(origin, listener, yaw = 0, blocked = false) {
  if (!origin || !listener) return { volume: 1, pan: 0, cutoff: 3400 };
  const dx = origin.x - listener.x,
    dz = origin.z - listener.z;
  const distance = Math.hypot(dx, dz);
  return {
    volume:
      Math.min(1, 1 / (1 + Math.max(0, distance - 1) ** 1.45 * 0.24)) *
      (blocked ? 0.36 : 1),
    pan: Math.max(
      -0.92,
      Math.min(
        0.92,
        (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(1, distance),
      ),
    ),
    cutoff: blocked ? 520 : Math.max(1100, 3600 - distance * 130),
  };
}
export function impactPCM(
  kind,
  speed,
  material = "concrete",
  seed = 1,
  rate = 22050,
) {
  const glass = kind === "bottle",
    heavy = speed > 2.5;
  const duration = glass && heavy ? 1.05 : kind === "can" ? 0.55 : 0.32;
  const out = new Float32Array(Math.ceil(duration * rate)),
    noise = random(seed + 103);
  const modes = glass
    ? [1673, 2521, 3417, 4933, 6127]
    : kind === "can"
      ? [217, 481, 913, 1523, 2389]
      : [1427, 2347, 3833, 5219];
  const damp = material === "wood" ? 0.64 : 1,
    strength = Math.min(0.85, 0.14 + speed * 0.075);
  let low = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate,
      n = noise() * 2 - 1;
    low += (n - low) * 0.22;
    let value = (n - low) * Math.exp(-t * (glass ? 65 : 100)) * 0.35;
    for (let m = 0; m < modes.length; m++) {
      const onset = glass && heavy && m > 1 ? 0.045 + m * 0.027 : 0;
      const age = t - onset;
      if (age >= 0)
        value +=
          Math.sin(age * TAU * modes[m] * (1 + (seed % 9) * 0.003)) *
          Math.exp(
            -age *
              (glass ? 10 + m * 2 : kind === "can" ? 12 + m * 5 : 24 + m * 6),
          ) *
          (0.22 / (1 + m * 0.45)) *
          Math.min(1, age / 0.0015);
    }
    if (glass && heavy) {
      const rattle =
        Math.max(0, Math.sin(t * 143 + seed)) * Math.max(0, Math.sin(t * 71));
      value += (n - low) * rattle * Math.exp(-t * 4) * 0.18;
    }
    out[i] =
      Math.tanh(value * 2) *
      strength *
      damp *
      Math.min(1, t / 0.0015) *
      Math.min(1, (duration - t) / 0.025);
  }
  return out;
}

// A dry transient, a pitched body and short, damped room reflections.
// Build one reusable mono buffer per sound and vary playback subtly per event.
export function reportPCM(kind, rate = 22050) {
  const [duration, fundamental, edge, weight, seed] = {
    marker: [0.14, 190, 0.23, 0.28, 137],
    pistol: [0.34, 100, 1, 0.8, 119],
    carbine: [0.29, 116, 1.15, 0.7, 39],
    shotgun: [0.55, 72, 1.3, 1, 93],
  }[kind];
  const out = new Float32Array(Math.ceil(duration * rate)),
    rand = random(seed);
  let low = 0,
    body = 0,
    phase = 0;
  const a = Math.round(rate * 0.031),
    b = Math.round(rate * 0.068);
  for (let i = 0; i < out.length; i++) {
    const t = i / rate,
      air = rand() * 2 - 1;
    low += 0.42 * (air - low);
    body += 0.108 * (low - body);
    phase += (TAU * fundamental * (0.73 + 1.9 * Math.exp(-t * 92))) / rate;
    const snap = (air * 0.67 + low) * edge * Math.exp(-t * 102);
    const punch = weight * Math.sin(phase) * Math.exp(-t * 38);
    const room =
      weight * (body * 2.75 + 0.42 * low) * Math.exp((-6 * t) / duration);
    const reflections =
      (i >= a ? out[i - a] * 0.235 : 0) + (i >= b ? out[i - b] * 0.12 : 0);
    out[i] =
      Math.tanh(1.62 * (punch + snap + room) + reflections) *
      Math.min(1, (out.length - i) / 240);
  }
  return out;
}

// Short reflections and material resonances share the spatial character bus.
export function contactPCM(kind, seed = 71, rate = 22050) {
  const [length, freq, bright, pitch] = {
    wood: [0.32, 173, 0.54, 440],
    metal: [0.58, 895, 0.76, 2140],
    body: [0.22, 89, 0.19, 125],
    plaster: [0.24, 370, 0.89, 1210],
    case: [0.32, 2400, 0.62, 3910],
    bot: [0.31, 116, 0.94, 187],
  }[kind];
  const out = new Float32Array(Math.ceil(rate * length)),
    rand = random(seed);
  const steel = kind === "metal" || kind === "case";
  let lp = 0,
    phase = 0;
  const shift = 0.94 + rand() * 0.12;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate,
      u = t / length,
      n = rand() * 2 - 1;
    lp += (n - lp) * 0.17;
    phase +=
      (TAU * freq * shift * (steel ? 1 : 1 + 0.8 * Math.exp(-t * 82))) / rate;
    const ring =
      (Math.sin(phase) + 0.42 * Math.sin(TAU * t * pitch * shift)) *
      Math.exp(-u * (steel ? 6 : 16));
    const grit = (lp * 1.8 + bright * n) * Math.exp(-u * 11);
    let y = ring * (steel ? 0.32 : 0.52) + grit;
    if (kind === "case" && t > 0.105)
      y += 0.32 * out[i - Math.round(0.105 * rate)];
    if (t > 0.047) y += 0.18 * out[i - Math.round(0.047 * rate)];
    out[i] = Math.tanh(y * 1.55) * Math.min(1, (out.length - i) / 175);
  }
  return out;
}
export function roomPCM(seed, rate = 22050) {
  const rand = random(seed),
    out = new Float32Array(rate * 4);
  const hz = 44 + rand() * 16;
  let low = 0,
    hiss = 0,
    phase = 0;
  const spacing = 0.33 + rand() * 0.2;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate,
      air = rand() * 2 - 1;
    low += (air - low) * 0.023;
    hiss += (air - hiss) * 0.27;
    phase += (TAU * (hz + Math.sin(t * 2) * 2)) / rate;
    const wind =
      Math.sin((t * Math.PI) / 4) ** 2 *
      (Math.sin(phase) * 0.29 + Math.sin(phase * 1.027) * 0.27 + low * 0.85);
    const tick = t - 1.14,
      beat = tick % spacing;
    const footsteps =
      tick > 0 && tick < spacing * 3
        ? (low * 2.3 + Math.sin(t * 440) * 0.4) * Math.exp(-beat * 24)
        : 0;
    const hinge =
      (hiss * 0.27 + Math.sin(phase * 6 + 0.6 * Math.sin(t * 16)) * 0.1) *
      Math.exp(-((t - 2.85) ** 2) * 10);
    out[i] =
      Math.tanh(wind + footsteps + hinge) * Math.min(1, (out.length - i) / 200);
  }
  return out;
}
