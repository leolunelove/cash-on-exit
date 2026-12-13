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
// The leading edge stays centred. Only the wall returns and late wash
// diverge between ears, keeping the initial hit intact in mono.
// Close-mic cloth drag, metal chatter and a short resonant stop. Generate
// once when the sound bank opens, then reuse these one-shots.
export function handlingPCM(cue, rate = 22050) {
  const [seed, duration, stop, pitch, drag, level] = {
    slideBack: [203, 0.22, 0.132, 384, 0.17, 0.34],
    slideForward: [104, 0.24, 0.134, 252, 0.12, 0.52],
    insert: [326, 0.125, 0.019, 566, 0.035, 0.32],
    release: [499, 0.15, 0.028, 625, 0.06, 0.33],
    catch: [711, 0.19, 0.012, 311, 0.05, 0.5],
    settle: [824, 0.135, 0.026, 191, 0.055, 0.17],
  }[cue];
  const rnd = random(seed);
  const out = new Float32Array(Math.ceil(duration * rate));
  let low = 0,
    body = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate,
      u = t - stop,
      air = rnd() * 2 - 1;
    low += 0.62 * (air - low);
    body += 0.12 * (low - body);
    const scrape =
      (low - body) *
      Math.sin(Math.PI * Math.min(t / stop, 1)) *
      (1 + 0.38 * Math.sin(330 * t + 1620 * t * t));
    const knock = (v) =>
      v < 0
        ? 0
        : (1.6 * (air - low) + 1.2 * low) * Math.exp(-v * 226) +
          (0.51 * Math.sin(TAU * pitch * v) +
            0.24 * Math.sin(TAU * pitch * 3.72 * v) +
            body * 2.3) *
            Math.exp(-v * 79);
    out[i] =
      Math.tanh(
        drag * scrape +
          level * (0.42 * knock(t) + knock(u) + 0.35 * knock(u - 0.013)),
      ) * Math.min(1, (out.length - 1 - i) / 120);
  }
  return out;
}

export function reportPCM(
  kind,
  rate = 22050,
  take = 0,
  side = 0,
  space = "room",
) {
  const [duration, pitch, crack, weight, seed] = {
    marker: [0.14, 190, 0.23, 0.28, 137],
    pistol: [0.49, 102, 1.15, 0.86, 119],
    carbine: [0.35, 104, 1.52, 0.84, 39],
    shotgun: [0.75, 72, 1.33, 1.23, 93],
  }[kind];
  const hall = space === "hall",
    street = space === "street";
  const span = duration * (hall ? 1.42 : street ? 0.78 : 1);
  const out = new Float32Array(Math.ceil(span * rate));
  const dry = new Float32Array(out.length);
  const rand = random(seed + take * 5081);
  const scatter = random(seed * 5557 + take * 873 + side * 45689);
  const bounce = street
    ? [0.054, 0.105, 0.157]
    : hall
      ? [0.021, 0.039, 0.067, 0.104, 0.151]
      : [0.011, 0.019, 0.032, 0.046, 0.072];
  const delays = bounce.map((t) =>
    Math.round(rate * t * (0.87 + scatter() * 0.25)),
  );
  const fundamental = pitch * (0.97 + 0.07 * rand());
  let low = 0,
    body = 0,
    phase = 0,
    grit = 0,
    wash = 0,
    wall = 0,
    bass = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate,
      air = rand() * 2 - 1;
    low += 0.48 * (air - low);
    body += 0.11 * (low - body);
    bass += 0.037 * (body - bass);
    phase += (TAU * fundamental * (0.68 + 2.9 * Math.exp(-t * 99))) / rate;
    const snap =
      crack *
      ((air - low * 0.55) * Math.exp(-t * 189) +
        low * 0.82 * Math.exp(-t * 78));
    const sub = 0.78 * Math.sin(phase) * Math.exp((-t * 32) / weight);
    const knock = 0.4 * Math.sin(phase * 2.32 + 0.2) * Math.exp(-t * 69);
    const tear =
      (body * 3.3 + low * 0.42 + bass * 4.8) * Math.exp((-t * 17) / weight);
    let mix = snap + weight * (sub + knock + tear);
    if (kind === "carbine") {
      // Leave a gap in the wash for a crisp double tick between beats.
      const ms = t - 0.036;
      mix *= 0.59 + 0.41 * Math.exp(-t * 45);
      if (ms >= 0)
        mix +=
          (air - low + body + 0.22 * Math.sin(TAU * 631 * ms)) *
          (0.51 * Math.exp(-ms * 132) +
            (ms < 0.014 ? 0 : 0.24 * Math.exp(-(ms - 0.014) * 218)));
    } else if (kind === "shotgun") {
      const ms = t - 0.009;
      if (ms >= 0)
        mix +=
          (bass * 5.8 + 0.54 * Math.sin(phase * 0.82) + low * 0.45) *
          Math.exp(-ms * 23);
    }
    dry[i] = Math.tanh(1.65 * mix);
    let echo = 0;
    for (let k = 0; k < delays.length; k++) {
      if (i >= delays[k]) echo += dry[i - delays[k]] * (0.38 / (1 + k * 0.42));
    }
    wall += 0.42 * (echo - wall);
    grit += 0.18 * (scatter() * 2 - 1 - grit);
    wash += 0.049 * (grit - wash);
    const tail =
      (grit * 0.56 + wash * 2.85) *
      weight *
      Math.exp((-5.1 * t) / span) *
      Math.min(1, Math.max(0, (t - delays[0] / rate) * 25));
    const wet =
      (street ? 0.35 : hall ? 1.12 : 0.91) *
      (kind === "carbine" ? 0.72 : kind === "shotgun" ? 1.09 : 1);
    out[i] =
      Math.tanh(1.32 * dry[i] + wet * (wall + tail)) *
      Math.min(1, (out.length - i - 1) / 220);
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

// Location cues recorded on the same clock as the failing light. No
// dialogue or creature samples here, so those remain identifiable by ear.
export function locationPCM(site, seed, rate = 22050) {
  if (site === "overhead") return roomPCM(seed, rate);
  const rng = random(seed),
    span = site === "mic" ? 1.88 : site === "approach" ? 4.2 : 4.75;
  const out = new Float32Array(Math.round(span * rate));
  const tune = 0.965 + rng() * 0.07;
  const timing = rng() * 0.31;
  let air = 0,
    low = 0,
    hum = 0,
    whine = 0,
    drag = 0;
  const a = Math.round(rate * 0.044),
    b = Math.round(rate * 0.098);
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    const noise = 2 * rng() - 1;
    air += 0.29 * (noise - air);
    low += 0.027 * (air - low);
    drag += 0.006 * (low - drag);
    const thud = (at, hz, decay = 16) => {
      const u = t - at;
      return u < 0
        ? 0
        : (Math.sin(TAU * hz * tune * u) + low * 3.8 + air * 0.41) *
            Math.exp(-u * decay);
    };
    const swell = (at, w) => Math.exp(-(((t - at) / w) ** 2));
    const power =
      1 -
      0.91 *
        Math.min(1, Math.max(0, (t - 0.86) * 10)) *
        Math.min(1, Math.max(0, (2.13 - t) * 2.6));
    hum += (TAU * tune * (48 + 0.46 * Math.sin(t * 4.2))) / rate;
    whine +=
      (TAU * (314 + 7 * Math.cos(t * 5.6) + 19 * Math.sin(t * 2.3))) / rate;
    const motor =
      (Math.sin(hum) * 0.25 + Math.sin(2.02 * hum + 0.14) * 0.11 + low) * power;
    const cut = thud(0.89, 162, 37) * 0.32 + thud(1.92, 131, 42) * 0.19;
    let tone = 0;
    switch (site) {
      case "mic":
        tone =
          (low * 2.55 + air * 0.47) * swell(0.37, 0.17) +
          (low * 1.97 + drag * 4 + air * 0.11) * swell(0.98 + timing, 0.34) +
          drag * 5.1 * swell(0.74, 0.11);
        break;
      case "market":
        tone =
          motor +
          cut +
          0.63 * swell(2.28, 0.34) * (air * 0.56 + Math.sin(hum * 1.1) * 0.4) +
          0.19 * thud(3.1 + timing, 770, 7) +
          0.12 * thud(3.25 + timing, 612, 9);
        break;
      case "wash": {
        const drum = 0.5 + 0.5 * Math.cos(t * 17 + 2 * Math.sin(2 * t));
        tone =
          0.53 * motor +
          cut +
          (0.3 + drum) * power * (low + 0.17 * Math.sin(whine * 0.31)) +
          0.37 * thud(0.74, 80) +
          0.5 * thud(1.16, 63) +
          0.29 * thud(1.85, 55);
        break;
      }
      case "clinic":
        tone =
          0.38 * motor +
          cut +
          0.13 *
            Math.sin(whine * 2.54) *
            (swell(0.42, 0.072) + swell(2.74 + timing, 0.16)) +
          swell(3.21, 0.55) * (air * 0.45 + low * 1.65) +
          0.3 * thud(3.75, 190);
        break;
      case "motel":
        tone =
          motor * 0.34 +
          cut +
          0.38 * thud(0.94, 86) +
          0.42 * thud(1.25, 83) +
          0.51 * thud(3.65 + timing, 64, 6) +
          swell(2.59, 0.41) * air * 0.31;
        break;
      case "diner":
        tone =
          motor * 0.83 +
          cut +
          (0.39 * thud(2.63, 1260, 9) + 0.28 * thud(2.79, 814, 13)) +
          0.54 * thud(3.51, 56);
        break;
      case "storage":
        tone =
          low * 0.61 +
          (0.82 * air + Math.sin(whine) * 0.11) * swell(1.87, 0.52) +
          0.71 * thud(2.36, 91, 6) +
          0.34 * thud(2.48, 180);
        break;
      case "chapel":
        tone =
          0.32 * low +
          0.12 * Math.sin(hum * 2.31) * swell(1.52, 0.58) +
          0.27 * thud(2.76, 103, 7) +
          0.4 * thud(3.61, 91, 6);
        break;
      case "studio":
        tone =
          motor * 0.28 +
          cut +
          air * 0.34 * swell(2.26, 0.66) +
          Math.sin(whine * 1.24) *
            (0.1 * swell(1.38, 0.081) +
              0.065 * swell(2.04, 0.085) +
              0.041 * swell(2.7, 0.089));
        break;
      case "pool":
        tone =
          low * 0.67 +
          air * 0.25 * swell(2.56, 1.09) +
          0.21 * thud(0.48, 781, 6) +
          0.13 * thud(0.71, 781, 7) +
          0.24 * thud(2.47, 610, 6) +
          0.41 * thud(3.72, 66, 5);
        break;
      case "press":
        tone =
          motor * 0.73 +
          cut +
          power * swell(2.87, 0.59) * (air * 0.94 + Math.sin(whine) * 0.077) +
          0.57 * thud(2.24, 75) +
          0.32 * thud(2.43, 133) +
          0.51 * thud(3.16, 75);
        break;
      case "relay":
        tone =
          motor * 0.61 +
          cut +
          (air * 0.5 + drag * 2) * swell(2.88, 0.9) +
          Math.sin(whine * 1.4) *
            (0.12 * swell(2.63, 0.1) + 0.11 * swell(2.93, 0.23)) +
          0.59 * thud(3.74, 49, 5);
        break;
      case "flat":
        tone =
          low * 0.51 +
          0.47 * thud(0.88, 82, 8) +
          0.38 * thud(1.18, 85, 10) +
          0.32 * thud(2.59 + timing, 77, 7) +
          swell(3.16, 0.54) * (0.13 * Math.sin(whine * 0.7) + low);
        break;
      case "approach":
        tone =
          (low * 1.27 + 0.11 * Math.sin(hum * 1.24)) * swell(1.91, 1.38) +
          0.56 * thud(0.48, 91, 9) +
          0.42 * thud(0.95, 80, 9) +
          0.58 * thud(2.32 + timing, 63, 6);
        break;
      default:
        tone =
          (low * 2.3 + 0.12 * Math.sin(whine * 0.46)) * swell(1.14, 0.44) +
          0.14 * thud(1.96, 420, 6) +
          0.42 * thud(3.31 + timing, 75, 9);
    }
    const reflections =
      (i >= a ? out[i - a] * 0.27 : 0) + (i >= b ? out[i - b] * 0.15 : 0);
    out[i] =
      Math.tanh(tone + reflections) * Math.min(1, t * 3.6, (span - t) * 1.65);
  }
  return out;
}

// Heel contact, softer toe roll and a short trailing rustle of webbing.
export function bootPCM(seed, rate = 22050) {
  const noise = random(181 + seed * 23),
    out = new Float32Array(Math.ceil(0.285 * rate));
  let low = 0,
    mid = 0;
  const pitch = 87 + noise() * 21;
  const toe = 0.064 + noise() * 0.018;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate,
      n = noise() * 2 - 1;
    low += 0.058 * (n - low);
    mid += 0.39 * (n - mid);
    const thump = Math.sin(TAU * t * (pitch - 63 * t)) * 0.31 + low * 1.62;
    const scuff = (mid - low) * 0.59 + low * 0.77;
    const pad = Math.max(0, t - toe);
    const shoe =
      thump * Math.exp(-t * 36) +
      scuff * Math.exp(-t * 58) +
      (t > toe ? (0.26 * thump + 0.61 * scuff) * Math.exp(-pad * 38) : 0);
    const rustle =
      (n - mid) *
      (0.065 + 0.022 * Math.sin(101 * t)) *
      Math.sin((Math.PI * t) / 0.285) ** 3;
    out[i] =
      Math.tanh(1.4 * (shoe + rustle)) *
      Math.min(1, t * 228, (out.length - i - 1) / 360);
  }
  return out;
}
