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
