import * as T from "three";

// The same piece of hired equipment turns up at different installations.
// Static hardware batches with the room. Only its pilot lamp changes.
function instrument(w, at, mark, power, raised) {
  const [x, z] = at,
    y = raised ? 0.23 : 0.002;
  const width = power ? 0.52 : 0.23,
    h = power ? 0.39 : 0.18,
    d = power ? 0.33 : 0.19;
  const box = (dx, dy, dz, a, b, c, m) =>
    w.box(x + dx, y + dy, z + dz, a, b, c, m);
  const shell = power ? "#595948" : "#b79649",
    rim = "#222626";
  if (raised)
    w.box(x, 0.115, z, 0.65, 0.23, 0.46, w.library.materials.timber, true);
  box(0, h / 2, 0, width, h, d, shell);
  for (const side of [-1, 1]) {
    box(0, h * 0.51, side * d * 0.5, width * 0.91, h * 0.78, 0.009, rim);
    box(
      side * width * 0.45,
      h * 0.5,
      0,
      0.024,
      h + 0.006,
      d + 0.018,
      "#343834",
    );
    box(side * width * 0.24, h + 0.035, 0, 0.019, 0.071, 0.022, rim);
    for (let n = 0; n < 6; n++)
      box(
        side * width * 0.497,
        h * 0.48,
        (n - 2.5) * d * 0.112,
        0.01,
        h * 0.54,
        0.009,
        rim,
      );
    w.label(
      mark,
      x,
      y + h * 0.5,
      z + side * (d / 2 + 0.006),
      width * 0.69,
      side === 1 ? 0 : Math.PI,
      "#aba78d",
      "#191d1d",
    );
  }
  box(0, h + 0.068, 0, width * 0.55, 0.025, 0.026, rim);
  const lamp = w.own(
    new T.MeshStandardMaterial({
      color: "#432312",
      emissive: "#ff5119",
      emissiveIntensity: 2.6,
    }),
  );
  box(0, h + 0.005, d * 0.31, width * 0.41, 0.012, 0.024, lamp);
  // Old black tape over a torn service sticker.
  box(
    -width * 0.26,
    h + 0.002,
    -d * 0.26,
    0.061,
    0.005,
    0.041,
    "#a4a394",
  ).rotation.y = 0.18;
  box(
    -width * 0.31,
    h + 0.004,
    -d * 0.26,
    0.032,
    0.006,
    0.074,
    rim,
  ).rotation.y = -0.19;
  if (power) {
    // Slack lead drops behind the crate and coils on the dusty floor.
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5;
      box(
        0.19 * Math.cos(a),
        0.014 - y,
        0.26 + 0.107 * Math.sin(a),
        0.018,
        0.016,
        0.13,
        "#201e1d",
      ).rotation.y = -a;
    }
    box(0.11, 0.08 - y * 0.5, 0.205, 0.022, y + 0.16, 0.022, rim);
  }
  return { pos: new T.Vector3(x, y + h + 0.034, z), lamp };
}
export function prepareSite(w, job) {
  const mode = job.condition ?? 0;
  if (w.rain)
    w.rain.material.uniforms.density.value =
      mode === 2 ? 1.38 : mode === 1 ? 0.57 : 1;
  w.street = {
    ...w.street,
    mist: w.street.mist * (mode === 2 ? 1.18 : mode === 1 ? 0.9 : 1),
  };
  // Amber emergency fittings and tired fluorescent banks vary by shift.
  for (const [i, l] of w.lights.entries()) {
    if (l.position.z >= 0 || !l.tube) continue;
    const poor = mode === 2 && i % 2 === 0;
    l.supply = poor ? 0.32 : 1;
    if (mode) {
      const tint = new T.Color(
        poor ? "#e87646" : mode === 1 ? "#9cbdcd" : "#ffdaaa",
      );
      l.color.lerp(tint, 0.38);
      l.tube.material.emissive.lerp(tint, 0.38);
    }
  }
  if (job.id === "power") {
    w.instruments = [instrument(w, job.goal, job.panel, true, true)];
    switchSupply(w, !job.restore);
  } else if (job.id === "survey")
    w.instruments = job.checkpoints.map(({ at }, i) =>
      instrument(w, at, "AIR 0" + (i + 1), false, i === 1),
    );
}
export function switchSupply(w, on) {
  w.mains = on;
  for (const l of w.lights) {
    if (l.position.z >= 0 || !l.tube) continue;
    l.supply = on ? 1.15 : 0.085;
  }
}
