// Seconds within each take. Contact, light and sound use the same clock.
export const taps = [2.1, 2.54, 3.69];
export const reply = 6.14,
  dropout = 4.68,
  bell = 3.16,
  hinge = 1.47;
const takes = [
  [
    "sleeve",
    8,
    [
      [1.68, "cloth"],
      [2.13, "choke"],
      [2.76, "choke"],
      [4.52, "inhale"],
      [6.49, "cloth"],
    ],
  ],
  [
    "visitor",
    9,
    [
      [1.02, "coat"],
      ...taps.map((t) => [t, "knock"]),
      [reply, "answer"],
      [reply + 0.44, "answer"],
      [7.16, "coat"],
    ],
  ],
  [
    "broadcast",
    8,
    [
      [0.48, "hiss"],
      [dropout, "relay"],
      [dropout + 0.68, "snow"],
      [6.63, "throat"],
    ],
  ],
  [
    "queue",
    8,
    [
      [1.51, "shift"],
      [bell, "chime"],
      [bell + 0.48, "coat"],
      [bell + 0.81, "cloth"],
      [5.65, "shift"],
    ],
  ],
  [
    "inside",
    8,
    [
      [hinge, "creak"],
      [3.02, "inhale"],
      [5.37, "throat"],
      [6.22, "throat"],
      [7.08, "bolt"],
    ],
  ],
];
export const period = takes.reduce((sum, [, d]) => sum + d, 0);
export function shotAt(time) {
  const loop = Math.floor(time / period);
  let seconds = time - loop * period;
  for (const [id, duration, cues] of takes) {
    if (seconds < duration) return { loop, id, duration, cues, seconds };
    seconds -= duration;
  }
}

// Do not queue audio across stalls, hidden tabs, edits or a reduced-motion still.
export function soundtrack(bus) {
  let previous,
    playing = new Set();
  function stop() {
    for (const source of playing) bus.fade(source, 0.14);
    playing.clear();
  }
  return {
    stop,
    follow(shot, enabled) {
      if (!bus) return;
      if (
        !enabled ||
        shot.id !== previous?.id ||
        shot.loop !== previous?.loop ||
        shot.seconds < previous.seconds ||
        shot.seconds - previous.seconds > 0.24
      )
        stop();
      else
        for (const [at, name] of shot.cues) {
          if (previous.seconds < at && shot.seconds >= at) {
            const source = bus.play(name, foley);
            if (source) playing.add(source);
          }
        }
      previous = shot;
    },
  };
}

// Short mono performances placed across the stereo mic. Early reflections
// on the opposite channel give hard sounds a narrow corridor around them.
export function foley(name) {
  const rate = 22050,
    tau = 2 * Math.PI;
  const [length, pan, volume] = {
    cloth: [0.54, 0.53, 0.21],
    coat: [0.65, -0.51, 0.23],
    choke: [0.52, 0.54, 0.18],
    inhale: [1.25, 0.49, 0.18],
    knock: [0.46, -0.35, 0.21],
    answer: [0.53, 0.31, 0.14],
    hiss: [4.21, -0.53, 0.078],
    snow: [2.31, -0.53, 0.083],
    relay: [0.38, -0.51, 0.16],
    throat: [0.66, 0.51, 0.104],
    shift: [0.57, -0.19, 0.24],
    chime: [2.64, 0.24, 0.063],
    creak: [1.54, -0.24, 0.105],
    bolt: [0.34, -0.33, 0.26],
  }[name];
  const n = Math.round(rate * length);
  const l = new Float32Array(n),
    r = new Float32Array(n);
  let seed = 892,
    low = 0,
    mid = 0,
    phase = 0;
  const hit = name === "knock" || name === "answer",
    far = name === "answer";
  const tv = name === "hiss" || name === "snow";
  for (let i = 0; i < n; i++) {
    const t = i / rate,
      p = i / n;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const noise = seed / 2147483648 - 1;
    low += 0.052 * (noise - low);
    mid += 0.39 * (noise - mid);
    const air = mid - low,
      env = Math.sin(Math.PI * p);
    let x;
    if (hit) {
      const f = tau * (far ? 94 : 146) * t;
      x =
        (Math.sin(f) + 0.4 * Math.sin(f * 1.76) + 0.15 * Math.sin(f * 2.86)) *
          Math.exp(-t * (far ? 18 : 27)) +
        (far ? low : air) * 1.1 * Math.exp(-94 * t);
    } else if (tv) {
      x =
        (0.56 * air +
          0.36 * low +
          0.14 * Math.sin(tau * 99.3 * t) +
          0.09 * noise) *
        (0.86 + 0.052 * Math.cos(26 * t) + 0.041 * Math.cos(67 * t)) *
        Math.min(1, t * 3);
    } else if (name === "chime") {
      const f = tau * 593 * t;
      x =
        (Math.sin(f) +
          0.64 * Math.sin(f * 1.005) +
          0.45 * Math.sin(f * 2.63) * Math.exp(-5 * t) +
          0.56 * Math.sin(f * 3.77) * Math.exp(-7 * t)) *
          Math.exp(-2.15 * t) +
        (4 * low + mid) * Math.exp(-92 * t);
    } else if (name === "creak") {
      phase +=
        (tau * (181 + 82 * env + 8 * Math.sin(42 * t) + noise * 11)) / rate;
      x =
        env *
        (0.4 * Math.sin(phase) + 0.17 * Math.sin(phase * 2.03) + low * 0.72) *
        (0.7 + 0.3 * Math.sin(76 * t)) ** 2;
    } else if (name === "relay" || name === "bolt") {
      const d = Math.abs(t - (name === "bolt" ? 0.091 : 0.035));
      x =
        (air + 0.53 * Math.sin(tau * 827 * t)) * Math.exp(-89 * t) +
        (mid + 0.71 * Math.sin(tau * 193 * d)) * Math.exp(-46 * d);
    } else if (name === "choke" || name === "throat" || name === "inhale") {
      const cough = name === "choke",
        breath = name === "inhale";
      phase +=
        (tau *
          (breath
            ? 113
            : cough
              ? 157 - 86 * p
              : 82 + 12 * env + 3 * Math.sin(37 * t))) /
        rate;
      const voice =
        Math.sin(phase) +
        0.58 * Math.sin(phase * 2.01) +
        0.31 * Math.sin(phase * 3.12);
      x =
        (low + 0.43 * air + voice * (breath ? 0.038 : cough ? 0.39 : 0.53)) *
        (0.83 + 0.17 * Math.sin(68 * t + 1.05 * Math.sin(t * 18))) *
        (cough ? Math.min(1, t * 42) * Math.exp(-6 * t) : env ** 1.5);
    } else {
      x =
        (low + 0.29 * air) *
        env *
        (0.49 + 0.16 * Math.sin(22 * t) + 0.18 * Math.cos(49 * t));
      if (name === "shift")
        x =
          x * 0.47 +
          (0.48 * Math.sin(tau * 73 * t) + 1.9 * low) * Math.exp(-18 * t);
    }
    x *= volume * Math.min(1, i / 36, (n - 1 - i) / 420);
    l[i] = x * (1 - pan) + (i >= 397 ? r[i - 397] * 0.17 : 0);
    r[i] = x * (1 + pan) + (i >= 632 ? l[i - 632] * 0.16 : 0);
  }
  for (let i = 0; i < 300; i++) {
    l[n - 1 - i] *= i / 300;
    r[n - 1 - i] *= i / 300;
  }
  return [l, r];
}
