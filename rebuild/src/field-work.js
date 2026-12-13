import * as T from "three";
const p = (x, y, z) => new T.Vector3(x, y, z);
const dark = "#292f30",
  tin = "#777970",
  paper = "#bfb69f",
  ironColor = "#414441";

function indicator(w) {
  return w.own(
    new T.MeshStandardMaterial({
      color: "#53311e",
      emissive: "#ff571d",
      emissiveIntensity: 1.4,
    }),
  );
}

// Put evidence on the original stand so the clutter doesn't obstruct a
// walkable route. The document / reel itself has to be in camera view.
function evidence(w, job) {
  const [x, z] = job.goal,
    b = w.box.bind(w);
  b(x, 0.36, z, 0.64, 0.72, 0.45, w.library.materials.timber, true);
  b(x, 0.744, z, 0.663, 0.048, 0.47, dark);
  if (job.location === "studio") {
    b(x, 0.799, z, 0.44, 0.057, 0.29, "#37393a");
    for (const s of [-1, 1]) {
      w.cylinder(x + 0.102 * s, 0.843, z, 0.094, 0.022, tin);
      w.cylinder(x + 0.102 * s, 0.856, z, 0.026, 0.01, dark);
      for (let i = 0; i < 3; i++)
        w.cylinder(
          x + 0.102 * s + 0.054 * Math.cos(i * 2.094),
          0.856,
          z + 0.054 * Math.sin(i * 2.094),
          0.021,
          0.01,
          dark,
        );
    }
  } else {
    const count = job.location === "press" ? 5 : 1;
    for (let j = 0; j < count; j++) {
      const cx = x + j * 0.046 - (count - 1) * 0.023,
        y = 0.778 + j * 0.009;
      b(cx, y, z, 0.21, 0.008, 0.318, paper);
      for (let i = 0; i < 9; i++)
        b(
          cx - 0.012,
          y + 0.005,
          z - 0.096 + 0.021 * i,
          0.145 - 0.017 * (i % 3),
          0.001,
          0.005,
          dark,
        );
      b(
        cx + 0.042,
        y + 0.005,
        z + 0.112,
        0.084,
        0.002,
        0.031,
        "#8a3723",
      ).rotation.y = -0.17;
    }
  }
  const tag = w.label(
    job.proof.toUpperCase(),
    x,
    0.781,
    z + 0.189,
    0.241,
    0,
    "#4a3921",
    paper,
  );
  tag.rotation.x = -Math.PI / 2;
  w.field.proof = p(x, 0.81, z);
}

export function missionProps(w, job) {
  w.field = {};
  if (job.proof) evidence(w, job);
  if (job.pager) {
    const [x, z] = job.pager;
    const led = indicator(w);
    w.box(x, 0.068, z, 0.34, 0.13, 0.224, "#514635");
    w.box(x, 0.143, z, 0.312, 0.024, 0.204, "#332f25");
    w.box(x, 0.167, z, 0.236, 0.036, 0.113, dark);
    for (let i = 0; i < 5; i++)
      w.box(x + 0.078, 0.189, z - 0.031 + i * 0.015, 0.049, 0.005, 0.007, tin);
    w.box(x - 0.052, 0.192, z, 0.068, 0.011, 0.048, led);
    const fob = new T.Group();
    fob.position.set(x + 0.112, 0.156, z + 0.065);
    w.root.add(fob);
    w.box(0, 0.015, 0, 0.045, 0.029, 0.081, "#b04d29", false, fob);
    w.box(-0.038, 0.015, 0, 0.055, 0.014, 0.019, tin, false, fob);
    w.field.pager = { at: p(x, 0.19, z), led, fob, next: 0.7, pulses: 0 };
  }
  if (job.feeds) {
    w.field.feeds = job.feeds.map(([x, z], i) => {
      const code = i ? "B7" : "A4",
        led = indicator(w);
      w.box(x, 0.109, z, 0.358, 0.218, 0.25, "#514f3c");
      for (const side of [-1, 1]) {
        w.box(x + 0.149 * side, 0.12, z, 0.032, 0.24, 0.27, dark);
        w.box(x + 0.117 * side, 0.253, z, 0.014, 0.085, 0.022, tin);
      }
      w.box(x, 0.288, z, 0.25, 0.024, 0.024, ironColor);
      w.box(x, 0.221, z - 0.08, 0.201, 0.014, 0.018, led);
      const label = w.label(
        code,
        x,
        0.223,
        z + 0.064,
        0.215,
        0,
        "#211f17",
        "#efd9a6",
      );
      label.rotation.x = -Math.PI / 2;
      w.cable(
        [
          [x - 0.11, 0.142, z],
          [x - 0.209, 0.078, z],
          [x - 0.209, 0.023, z + 0.107],
          [x - 0.08, 0.02, z + 0.24],
          [x + 0.108, 0.019, z + 0.194],
          [x + 0.161, 0.097, z],
        ],
        0.014,
        dark,
      );
      return { at: p(x, 0.263, z), led, code };
    });
  }
}

// Flash and chirp both originate on the device. A single remote recall
// after leaving it behind is much louder than its locator.
const chirp = Float32Array.from({ length: 5780 }, (_, i) => {
  const t = i / 22050,
    beat = t % 0.14;
  return beat > 0.078
    ? 0
    : Math.sin(t * 2 * Math.PI * 1130) *
        Math.sin((Math.PI * beat) / 0.078) ** 2 *
        0.61;
});
export function callPager(s, w) {
  if (
    s.phase !== "inside" ||
    s.dead ||
    !s.hasFob ||
    s.recall ||
    !w.field?.pager
  )
    return false;
  s.recall = true;
  Object.assign(w.field.pager, { pulses: 4, next: 0 });
  return true;
}
export function recordEvidence(s, held, dt) {
  s.evidenceTime =
    held && s.step === 1 && !s.dead && !s.complete
      ? (s.evidenceTime ?? 0) + dt
      : 0;
  return s.evidenceTime >= 1.85;
}
export function fieldObjective(s, w) {
  if (s.complete) return;
  const block = w.block;
  if (block?.entry.locked) {
    if (s.spare) return ["Unlock 3B at the end of the hall", block.release];
    if (!s.logRead)
      return ["Read the porter’s register · right office", block.book];
    return [
      "Spare key · " + s.job.keyRoom + "   /   or buzz 3B",
      block.keys.position,
    ];
  }
  if (s.job.proof && s.step === 1)
    return [
      "Film the " + s.job.proof.toLowerCase() + " · " + s.job.proofRoom,
      w.field.proof,
    ];
  if (s.job.pager && !s.hasFob)
    return ["Find the chirping fob · " + s.job.pagerHint, w.field.pager.at];
  if (s.job.feeds && s.verifying) {
    const feed = w.field.feeds[s.job.feed];
    return ["Confirm circuit " + feed.code + " · " + s.job.feedRoom, feed.at];
  }
}

export function unlockBlock(w, s, actors, sound) {
  const b = w.block;
  b.entry.locked = false;
  b.sign.emissive.set("#6ecd8b");
  sound.latch();
  if (!s.spare) {
    actors.noise("release", b.release);
    sound.tone(371, 0.85, 0.092, "triangle", 322);
    b.alarm = 2.85;
  }
}

export function updateField(s, w, actors, player, sound, dt) {
  const pager = w.field?.pager;
  if (pager) {
    pager.next -= dt;
    if (pager.next <= 0 && (!s.hasFob || pager.pulses)) {
      const loud = pager.pulses > 0;
      sound.character(chirp, {
        origin: pager.at,
        volume: loud ? 0.86 : 0.35,
        blocked: !w.sightClear(player.pos, pager.at),
        group: "objects",
      });
      if (loud) {
        actors.noise("release", pager.at);
        pager.pulses--;
      }
      pager.next = loud ? 0.86 : 3.22;
      pager.flash = 0.29;
    }
    pager.flash = Math.max(0, (pager.flash ?? 0) - dt);
    pager.led.emissiveIntensity =
      pager.flash > 0 ? 3.2 : s.hasFob ? 0.06 : 0.64;
  }
  const b = w.block;
  if (!b) return;
  if (!b.knock && player.pos.z < -2.4) {
    b.knock = true;
    sound.unease(p(-2.56, 1.14, -5), true, "overhead");
  }
  if (b.alarm > 0) {
    const old = b.alarm;
    b.alarm -= dt;
    if (Math.floor(old) !== Math.floor(b.alarm) && b.alarm > 0)
      sound.tone(371, 0.64, 0.045, "triangle", 323);
  }
  // The second resident is already in the stalled lift. Its door can
  // release early on the alarm or when the tenant's job is complete.
  if (b.service.locked && (s.complete || b.alarm > 0)) {
    b.service.locked = false;
    const inside = p(-2.83, 0, -4.93);
    w.toggle(b.service, inside);
    sound.unease(inside, true, "settling");
    actors.noise("clatter", inside);
    b.lights[0].supply = 0.11;
    b.lights[2].supply = 0.18;
  }
}
