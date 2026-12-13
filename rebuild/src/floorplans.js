import * as T from "three";
import { linen } from "./finishes.js";

// Exterior wall, frontage extent, wing bounds (x0, z0, x1, z1) and
// openings along the shared wall. Positions are metres in world space.
export const plans = {
  flat: { side: 0, wing: [1.46, -11.92, 4.5, -10], open: [[2.33, 1.39]] },
  market: { side: 1, wing: [4.5, -10, 7.61, -5.33], open: [[-8.91, 1.78]] },
  wash: {
    side: -1,
    wing: [-6.62, -9.94, -4.5, -3.82],
    open: [
      [-8.62, 1.44],
      [-6.63, 1.06],
    ],
  },
  clinic: { side: 0, wing: [-4.5, -12.73, -0.68, -10], open: [[-2.79, 1.25]] },
  press: {
    side: 0,
    wing: [-4.5, -12.25, 4.02, -10],
    open: [
      [-3.65, 1.25],
      [3.39, 1.03],
    ],
  },
  motel: {
    side: 0,
    wing: [-3.98, -12.6, 4.08, -10],
    open: [
      [-2, 1.26],
      [2.64, 1.39],
    ],
  },
  diner: {
    side: -1,
    depth: 6.84,
    wing: [-7.72, -6.84, -4.5, -3.34],
    open: [[-6, 1.14]],
  },
  storage: { side: 1, wing: [4.5, -9.48, 9.39, -7.11], open: [[-8.32, 2.17]] },
  chapel: {
    side: -1,
    depth: 7.14,
    wing: [-7.86, -7.14, -4.5, -1.76],
    open: [[-6.26, 1.26]],
  },
  studio: { side: -1, wing: [-7.2, -10, -4.5, -6.64], open: [[-8.25, 1.09]] },
  pool: {
    side: 1,
    wing: [4.5, -9.91, 7.34, -0.28],
    open: [
      [-8.22, 1.61],
      [-1.12, 1.12],
    ],
  },
};
const steel = "#545c5c",
  black = "#222625",
  ivory = "#c9c1a8",
  oxide = "#823e2f",
  pi = Math.PI;
function shared(w, side, depth, open) {
  const run = (lo, hi) => {
    if (hi - lo < 0.001) return;
    if (side) w.wall(4.5 * side, (hi + lo) * 0.5, 0.18, hi - lo);
    else w.wall((hi + lo) * 0.5, -depth, hi - lo, 0.18);
  };
  let edge = side ? -depth : -4.5;
  for (const [at, size] of open) {
    run(edge, at - size * 0.5);
    edge = at + size * 0.5;
    const x = side ? side * 4.5 : at,
      z = side ? at : -depth;
    w.box(
      x,
      2.449,
      z,
      side ? 0.22 : size,
      0.5,
      side ? size : 0.22,
      w.library.materials.plaster,
      true,
    );
    for (const k of [-1, 1])
      w.box(
        x + (side ? 0 : k * size * 0.5),
        1.102,
        z + (side ? k * size * 0.5 : 0),
        side ? 0.213 : 0.055,
        2.204,
        side ? 0.055 : 0.213,
        steel,
      );
    w.box(
      x,
      2.18,
      z,
      side ? 0.23 : size + 0.08,
      0.078,
      side ? size + 0.08 : 0.23,
      steel,
    );
    w.box(
      x,
      0.01,
      z,
      side ? 0.23 : size,
      0.02,
      side ? size : 0.23,
      w.library.materials.metal,
    );
  }
  run(edge, side ? 0 : 4.5);
}
export function insidePlan(plan, x, z) {
  if (z >= 0) return Math.abs(x) < 5.4;
  const [l, b, r, f] = plan.wing;
  return (
    (z >= -(plan.depth ?? 10) && Math.abs(x) <= 4.5) ||
    (x >= l && x <= r && z <= f && z >= b)
  );
}
export function shell(w, id) {
  const plan = (w.plan = plans[id]),
    {
      side,
      depth = 10,
      open,
      wing: [l, b, r, f],
    } = plan;
  const width = r - l,
    length = f - b,
    x = (l + r) / 2,
    z = (f + b) / 2;
  for (const s of [-1, 1]) {
    if (s === side) {
      shared(w, s, depth, open);
      continue;
    }
    const windows = {
      flat: [-8.31, -2.57],
      wash: [-8.23, -1.67],
      clinic: [-8.56, -2.04],
      press: [-8.15, -2.77],
      diner: [-4.21, -1.45],
      pool: [-4.64, -1.57],
    }[id];
    if (!windows) {
      w.wall(4.5 * s, -depth * 0.5, 0.18, depth);
      continue;
    }
    w.windowWall(s * 4.5, -depth, 0, windows);
    for (const slot of windows) {
      w.window(4.39 * s, 1.65, slot, 1.65, 1.2, (-s * pi) / 2, true, true);
      if (s === (["wash", "clinic", "diner"].includes(id) ? 1 : -1))
        w.windowLight(
          5 * s,
          2.36,
          slot,
          1.9 * s,
          slot + 0.65,
          id === "clinic" ? 9 : 14,
        );
    }
  }
  if (!side) shared(w, 0, depth, open);
  else w.wall(0, -depth, 9, 0.18);
  if (side !== 1) w.wall(l, z, 0.18, length);
  if (side !== -1) w.wall(r, z, 0.18, length);
  w.wall(x, b, width, 0.18);
  if (side) w.wall(x, f, width, 0.18);
  w.floor(
    x,
    z,
    width,
    length,
    ["flat", "studio"].includes(id)
      ? "wood"
      : id === "storage"
        ? "damagedFloor"
        : "concrete",
  );
  w.ceiling(x, z, width, length, 2.62);
  w.wall(-2.55, 0, 3.9, 0.22, 3.2);
  w.wall(2.55, 0, 3.9, 0.22, 3.2);
  w.grime(
    x,
    1.31,
    b + 0.103,
    Math.min(2.65, width - 0.22),
    2.47,
    0,
    "leaking006",
    0.46,
  );
  w.grime(
    side === 1 ? r - 0.103 : l + 0.103,
    1.22,
    z,
    Math.min(length - 0.2, 3),
    2.38,
    side === 1 ? -pi / 2 : pi / 2,
    "leaking003",
    0.49,
  );
}
// Frame a crop directly on the shared sheet. The map stays resident once.
function print(w, cell, x, y, z, size, yaw = 0) {
  if (!w.library.coast) return;
  const [u, v, width, height] = cell;
  const art = w.own(new T.PlaneGeometry(size, (size * height) / width)),
    uv = art.attributes.uv;
  for (let i = 0; i < uv.count; i++)
    uv.setXY(
      i,
      (u + width * uv.getX(i)) / 1254,
      (v + height * (1 - uv.getY(i))) / 1254,
    );
  const mount = w.box(
    x,
    y,
    z,
    size + 0.055,
    (size * height) / width + 0.056,
    0.042,
    "#38332a",
  );
  mount.rotation.y = yaw;
  const panel = new T.Mesh(
    art,
    w.own(
      new T.MeshStandardMaterial({
        map: w.library.coast,
        roughness: 0.49,
        emissiveMap: w.library.coast,
        emissive: 0xffffff,
        emissiveIntensity: 0.063,
      }),
    ),
  );
  panel.position.set(x + 0.024 * Math.sin(yaw), y, z + 0.024 * Math.cos(yaw));
  panel.rotation.y = yaw;
  panel.receiveShadow = true;
  w.root.add(panel);
}
const glow = (w, color, power) =>
  w.own(
    new T.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: power,
    }),
  );
function event(w, at, radius, kind, animate) {
  const origin = new T.Vector3(...at);
  let age = -1;
  w.incident = {
    origin,
    update(dt, p, sound, reduced) {
      if (age < 0) {
        if (p.z >= -0.31 || Math.hypot(p.x - origin.x, p.z - origin.z) > radius)
          return;
        age = 0;
        sound.unease?.(origin, !w.sightClear(p, origin), kind);
      }
      if (age > 4) return;
      age += dt;
      animate(reduced ? 4 : age);
    },
  };
}
function slide(w, x, y, z, width, height, depth, colour) {
  const piece = w.box(x, y, z, width, height, depth, colour);
  piece.castShadow = false;
  piece.userData.moving = true;
  return piece;
}
function crates(w, x, z, n) {
  for (let i = 0; i < n; i++) {
    const y = 0.19 + i * 0.38;
    w.box(x, y, z, 0.72, 0.376, 0.56, i % 2 ? "#836f55" : "#987e59", true);
    w.box(x, y, z, 0.084, 0.38, 0.564, "#bdaa86");
    w.box(x + 0.15, y + 0.035, z + 0.283, 0.17, 0.067, 0.004, ivory);
  }
}
function strip(w, x, z, color, strength, size = 0.87) {
  const lamp = w.light(x, 2.445, z, color, strength, size);
  // Let the spill reach the vertical surfaces in these narrow rooms.
  lamp.powerLevel *= 1.48;
  lamp.angle = 1.31;
  lamp.penumbra = 0.46;
  lamp.castShadow = false;
  return lamp;
}
function rack(w, x, z, n, step = 0.72) {
  const m = w.library.materials.metal;
  for (let i = 0; i <= n; i++)
    for (const s of [-1, 1])
      w.box(x + s * 0.222, 1.02, z + step * i, 0.038, 2.04, 0.038, m);
  for (let j = 0; j < 5; j++)
    w.box(x, 0.14 + j * 0.46, z + n * step * 0.5, 0.51, 0.04, n * step, m);
  w.boxes.push({
    x,
    z: z + n * step * 0.5,
    w: 0.51,
    d: n * step,
    minY: 0.1,
    maxY: 2.04,
  });
}
// Glazed half-height courses with a bullnose cap on the back wall.
function tile(w, tone) {
  const [l, b, r] = w.plan.wing,
    span = r - l - 0.194,
    x = (l + r) / 2;
  const count = Math.round(span / 0.209);
  w.box(x, 0.645, b + 0.102, span, 1.29, 0.016, tone);
  for (let j = 0; j < 6; j++)
    w.box(x, 0.201 + j * 0.207, b + 0.113, span, 0.005, 0.005, steel);
  for (let j = 1; j < count; j++)
    w.box(
      l + 0.097 + (span * j) / count,
      0.64,
      b + 0.113,
      0.005,
      1.28,
      0.006,
      steel,
    );
  w.box(x, 1.293, b + 0.117, span, 0.046, 0.046, tone);
  w.box(x, 0.055, b + 0.119, span, 0.11, 0.035, black);
}
function flat(w) {
  const b = w.box.bind(w);
  // A short hall forces a turn past the hanging coats.
  w.wall(0.971, -1.19, 0.13, 2.38);
  w.wall(0.195, -2.315, 1.552, 0.14);
  print(w, [183, 315, 222, 309], 0.04, 1.47, -2.208, 0.62);
  for (let j = 0; j < 3; j++) {
    const z = -0.63 - 0.511 * j;
    b(0.855, 1.721, z, 0.223, 0.038, 0.045, steel);
    linen(
      w,
      0.774,
      1.161,
      z,
      0.14,
      1.072,
      0.37,
      ["#423f30", "#383d44", "#635044"][j],
    );
  }
  w.window(2.93, 1.566, -11.811, 1.78, 1.253, 0, true, true);
  w.radiator(3.92, -11.61, 0);
  for (let i = 0; i < 7; i++) {
    const x = 1.651 + 0.061 * i;
    b(x, 1.289, -11.701, 0.095, 2.56, 0.154, i % 2 ? "#654e40" : "#45352c");
  }
  w.cylinder(2.31, 0.934, -11.551, 0.054, 0.126, ivory);
  b(2.83, 0.836, -11.599, 1.935, 0.053, 0.333, w.library.materials.wood);
  for (let i = 0; i < 4; i++)
    w.paper(2.47 + 0.033 * i, 0.872 + 0.005 * i, -11.57, 0.11 * i);
  strip(w, 2.54, -10.58, "#f8b679", 2.3, 0.32);
  const phone = glow(w, "#96e5ff", 0);
  b(3.619, 0.532, -8.429, 0.073, 0.007, 0.124, phone).rotation.y = -0.19;
  event(
    w,
    [3.62, 0.53, -8.42],
    2.51,
    "flat",
    (t) => (phone.emissiveIntensity = t < 2.54 ? 1.6 : 0),
  );
}
function market(w) {
  const b = w.box.bind(w);
  print(w, [2, 319, 147, 296], -1.59, 1.575, -7.628, 0.67);
  b(6.035, 1.114, -5.46, 2.77, 2.22, 0.093, w.library.materials.metal, true);
  for (let j = 0; j < 23; j++)
    b(6.035, 0.151 + 0.087 * j, -5.527, 2.75, 0.012, 0.029, steel);
  for (let j = 0; j < 4; j++)
    crates(w, 7.091, -9.414 + j * 0.741, j === 3 ? 1 : 3 + (j % 2));
  rack(w, 4.918, -7.766, 3, 0.64);
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 7; i++) {
      if ((i * 7 + j * 3) % 5 === 0) continue;
      const z = -7.606 + i * 0.26,
        y = 0.162 + j * 0.46,
        h = 0.162 + 0.041 * (i % 3);
      w.cylinder(5.011, y + h / 2, z, 0.096, h, steel);
      w.cylinder(
        5.011,
        y + h / 2,
        z,
        0.097,
        h - 0.034,
        [oxide, ivory, "#936d33"][j % 3],
      );
    }
  for (let j = 0; j < 3; j++) {
    b(6.85, 0.31 + j * 0.46, -9.393, 0.023, 0.17, 0.214, ivory);
    b(6.849, 0.33 + j * 0.46, -9.39, 0.025, 0.039, 0.183, black);
  }
  for (const x of [5.41, 6.71])
    b(x, 0.007, -7.65, 0.073, 0.012, 3.94, "#9a692f");
  w.label("RECEIVING", 6.15, 1.82, -5.574, 1.41, pi);
  w.label("DOCK  2", 3.94, 1.54, -9.88, 0.73);
  strip(w, 6.25, -7.43, "#bfcdda", 5);
  const glowLine = glow(w, "#f2bd87", 0.08);
  b(6.03, 0.044, -5.578, 2.64, 0.053, 0.021, glowLine);
  event(
    w,
    [6.03, 0.044, -5.58],
    3.46,
    "market",
    (t) =>
      (glowLine.emissiveIntensity =
        0.095 + 2.1 * Math.max(0, Math.sin(t * 1.58))),
  );
}
function wash(w) {
  const b = w.box.bind(w);
  print(w, [421, 320, 404, 298], 2.231, 1.594, -7.292, 1.51);
  // A narrow steam run reconnects with the end of the washing aisle.
  for (let i = 0; i < 5; i++) {
    const x = -6.241 + 0.263 * i;
    w.cylinder(x, 2.237, -6.88, 0.048, 5.87, i % 2 ? oxide : steel).rotation.x =
      pi / 2;
    for (const z of [-4.38, -7.12, -9.39])
      w.cylinder(x, 2.237, z, 0.062, 0.075, black).rotation.x = pi / 2;
    b(x, 1.153, -4.02, 0.069, 2.2, 0.071, steel);
  }
  for (let i = 0; i < 4; i++) {
    const z = -5.306 - 0.77 * i;
    w.cylinder(-6.223, 0.852, z, 0.192, 1.704, w.library.materials.metal);
    for (const y of [0.122, 1.519])
      w.cylinder(-6.223, y, z, 0.203, 0.048, oxide);
    w.cylinder(-6.223, 1.786, z, 0.025, 0.173, oxide);
    w.cylinder(-6.223, 1.88, z, 0.082, 0.023, oxide);
    w.boxes.push({ x: -6.223, z, w: 0.384, d: 0.384, minY: 0, maxY: 1.71 });
  }
  w.label("HOT RETURN", -5.556, 1.55, -4.073, 0.99, pi);
  strip(w, -5.387, -5.89, "#edaa64", 4.8);
  const valve = slide(w, -5.986, 1.11, -5.32, 0.041, 0.064, 0.32, oxide);
  event(
    w,
    [-5.98, 1.11, -5.32],
    1.83,
    "wash",
    (t) => (valve.rotation.x = Math.min(1.12, t * 2.1)),
  );
}
function clinic(w) {
  tile(w, "#839992");
  const b = w.box.bind(w);
  print(w, [848, 317, 401, 304], -3.106, 1.51, -12.595, 1.423);
  for (let i = 0; i < 4; i++) {
    const z = -12.22 + 0.58 * i;
    b(-1.052, 1.081, z, 0.504, 2.15, 0.552, "#69847c", true);
    for (let j = 0; j < 5; j++) {
      b(-1.322, 0.281 + j * 0.393, z, 0.052, 0.361, 0.534, "#a9b5a6");
      b(-1.361, 0.344 + j * 0.393, z, 0.028, 0.024, 0.213, steel);
    }
  }
  b(-3.982, 0.442, -11.29, 0.72, 0.884, 1.58, steel, true);
  b(-3.982, 0.899, -11.29, 0.76, 0.068, 1.638, ivory);
  for (let i = 0; i < 8; i++)
    w.cylinder(
      -3.801,
      0.997,
      -11.72 + 0.089 * i,
      0.031,
      0.13,
      i === 4 ? oxide : "#cadbd9",
    );
  for (let i = 0; i < 8; i++)
    w.cylinder(
      -3.801,
      1.066,
      -11.72 + 0.089 * i,
      0.033,
      0.022,
      i === 4 ? black : oxide,
    );
  w.prop("trash", -4.057, 0, -12.298, { height: 0.513 });
  w.label("SPECIMENS", -2.78, 2.36, -9.879, 0.984);
  strip(w, -2.342, -11.274, "#b6e7cf", 6.61);
  const light = glow(w, "#f66a33", 0.04);
  for (const z of [-4.38, -6.15, -7.17])
    b(0.579, 1.438, z, 0.025, 0.049, 0.067, light);
  event(
    w,
    [0.56, 1.43, -6.15],
    2.91,
    "clinic",
    (t) => (light.emissiveIntensity = t < 3.4 ? 2.3 : 0.048),
  );
}
function press(w) {
  const b = w.box.bind(w);
  print(w, [3, 632, 304, 302], -1.317, 1.654, -1.765, 1.27, pi / 2);
  for (let i = 0; i < 9; i++) {
    const x = -2.724 + i * 0.618;
    b(x, 1.003, -11.847, 0.604, 2.01, 0.561, steel, true);
    for (let j = 0; j < 5; j++) {
      if (i === 2 && j === 2) continue;
      const y = 0.253 + 0.38 * j;
      b(x, y, -11.537, 0.567, 0.353, 0.061, "#635f4e");
      b(x, y + 0.091, -11.493, 0.189, 0.024, 0.038, black);
      b(x, y - 0.04, -11.498, 0.132, 0.052, 0.013, ivory);
    }
  }
  for (let i = 0; i < 7; i++)
    w.paper(
      -1.096 + 0.06 * i,
      0.012 + 0.002 * i,
      -11.127 + 0.051 * i,
      2.27 * i,
    );
  w.label("A – L", -1.12, 2.239, -12.134, 1.34);
  w.label("M – Z", 1.91, 2.239, -12.134, 1.34);
  strip(w, 0.284, -10.854, "#e0c088", 6.47, 1.73);
  const drawer = new T.Group();
  drawer.position.set(-1.488, 1.013, -11.537);
  drawer.userData.moving = true;
  w.root.add(drawer);
  b(0, 0, -0.14, 0.566, 0.35, 0.34, "#6f6858", false, drawer);
  b(0, 0.091, 0.044, 0.189, 0.024, 0.038, black, false, drawer);
  b(0, -0.04, 0.039, 0.132, 0.052, 0.013, ivory, false, drawer);
  event(
    w,
    [-1.49, 1, -11.54],
    2.57,
    "settling",
    (t) =>
      (drawer.position.z =
        -11.537 + 0.16 * T.MathUtils.smoothstep(t, 0.24, 0.87)),
  );
}

function motel(w) {
  tile(w, "#795a55");
  const b = w.box.bind(w);
  print(w, [318, 630, 302, 302], 0.911, 1.531, -4.266, 0.812, -pi / 2);
  // Service passage serving both rear bathrooms. Privacy wall breaks
  // the sightline from 103 to 104 without blocking the way back.
  w.wall(-0.44, -10.544, 0.118, 1.09);
  for (const s of [-1, 1]) {
    const x = s * 3.424;
    b(x, 0.392, -11.74, 0.861, 0.784, 1.296, "#665448", true);
    b(x, 0.803, -11.74, 0.914, 0.073, 1.342, ivory);
    b(x, 0.843, -11.74, 0.63, 0.015, 0.54, "#676c67");
    w.cylinder(x, 0.958, -11.976, 0.023, 0.246, steel);
    b(x, 1.079, -11.891, 0.039, 0.039, 0.18, steel);
    b(x, 1.54, -12.463, 0.946, 0.782, 0.045, "#696f6b");
    for (let i = 0; i < 3; i++)
      linen(
        w,
        x,
        0.864 + i * 0.058,
        -11.277,
        0.44,
        0.055,
        0.298,
        i === 1 ? ivory : "#908b78",
      );
  }
  for (const x of [-1.77, -0.55, 1.01]) {
    b(x, 1.713, -12.411, 0.688, 0.044, 0.081, steel);
    for (let j = 0; j < 6; j++)
      b(
        x - 0.237 + 0.09 * j,
        1.289,
        -12.383,
        0.103,
        0.862,
        0.096,
        j % 2 ? "#9f8670" : "#b49e85",
      );
  }
  print(w, [318, 630, 302, 302], -0.44, 1.541, -11.179, 0.82, pi);
  for (let i = 0; i < 6; i++)
    w.paper(-1.72 + i * 0.434, 0.009, -11.879 + 0.191 * Math.sin(i), i * 1.91);
  w.label("LINEN", 2.71, 2.38, -9.875, 0.762);
  strip(w, 1.71, -11.539, "#d7dec4", 5.26);
  // A rotary phone with its handset off the cradle.
  b(2.604, 0.061, -11.769, 0.271, 0.12, 0.214, "#46372c");
  w.cylinder(2.604, 0.129, -11.769, 0.069, 0.026, ivory);
  w.cable(
    [
      [2.49, 0.079, -11.768],
      [2.318, 0.029, -11.627],
      [2.37, 0.019, -11.489],
      [2.548, 0.027, -11.442],
    ],
    0.01,
    black,
  );
  const receiver = slide(w, 2.6, 0.05, -11.402, 0.262, 0.085, 0.094, black);
  event(
    w,
    [2.6, 0.05, -11.4],
    2.34,
    "motel",
    (t) =>
      (receiver.rotation.y =
        0.26 + 0.11 * Math.sin(t * 23) * Math.max(0, 1 - t)),
  );
}
function diner(w) {
  tile(w, "#677f7e");
  const b = w.box.bind(w);
  print(w, [634, 636, 300, 290], -0.815, 1.674, -6.688, 1.074);
  w.doorway(-4.5, -5.43, "x", 1.14, "cold store", "#296350");
  w.label("COLD STORE", -4.367, 2.341, -6, 1.039, pi / 2);
  rack(w, -7.271, -6.326, 4, 0.614);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      const x = -7.251,
        z = -6.017 + j * 0.602;
      b(
        x,
        0.331 + i * 0.46,
        z,
        0.399,
        0.319,
        0.476,
        (i + j) % 3 ? ivory : oxide,
      );
      b(x + 0.204, 0.352 + i * 0.46, z, 0.018, 0.127, 0.281, steel);
    }
  b(-5.71, 1.947, -3.592, 1.754, 0.722, 0.265, w.library.materials.metal);
  for (const x of [-6.164, -5.252])
    w.cylinder(x, 1.953, -3.743, 0.303, 0.103, black).rotation.x = pi / 2;
  for (const x of [-6.164, -5.252]) {
    w.cylinder(x, 1.953, -3.806, 0.068, 0.11, steel).rotation.x = pi / 2;
    for (let j = -3; j <= 3; j++)
      b(x, 1.953 + j * 0.073, -3.855, 0.553, 0.012, 0.014, steel);
  }
  b(-5.76, 1.228, -3.491, 2.543, 0.09, 0.071, oxide);
  w.grime(-5.743, 0.75, -3.489, 1.92, 1.38, pi, "leaking006", 0.57);
  strip(w, -5.822, -5.23, "#a3d5da", 4.21);
  const ticket = slide(w, -1.727, 1.154, -2.764, 0.135, 0.007, 0.29, ivory);
  event(w, [-1.727, 1.15, -2.764], 2.37, "diner", (t) => {
    const f = T.MathUtils.smoothstep(t, 0.74, 1.29);
    ticket.position.set(
      -1.727 + 0.448 * f,
      1.154 - 1.141 * Math.pow(T.MathUtils.smoothstep(f, 0.47, 1), 2),
      -2.764 + 0.172 * f,
    );
    ticket.rotation.z = 6.28318 * f;
  });
}
function storage(w) {
  const b = w.box.bind(w);
  print(w, [946, 632, 302, 303], -1.088, 1.679, -9.864, 0.802);
  for (let j = 0; j < 7; j++) {
    const x = 4.812 + j * 0.664;
    b(x, 1.261, -9.344, 0.076, 2.52, 0.073, steel);
    b(x, 2.39, -8.303, 0.079, 0.141, 2.254, steel);
  }
  for (const [x, z, n] of [
    [5.13, -8.976, 3],
    [6.19, -7.54, 4],
    [7.21, -7.54, 2],
    [8.83, -7.54, 4],
  ])
    crates(w, x, z, n);
  strip(w, 6.839, -8.218, "#ffd490", 4.186);
  // The last lot is furnished as an occupied bedroom.
  linen(w, 8.172, 0.17, -8.971, 1.89, 0.32, 0.673, "#968568");
  linen(w, 8.782, 0.403, -8.978, 0.394, 0.16, 0.573, ivory, 0.134);
  b(8.298, 1.218, -9.343, 1.073, 0.749, 0.09, w.library.materials.wood);
  for (let j = 0; j < 5; j++)
    b(7.987 + j * 0.124, 1.24, -9.29, 0.099, 0.183, 0.009, ivory).rotation.z =
      0.17 * Math.sin(j);
  print(w, [946, 632, 302, 303], 8.517, 1.109, -9.337, 0.312);
  w.cylinder(8.52, 0.017, -8.684, 0.12, 0.034, ivory);
  for (let i = 0; i < 4; i++)
    w.paper(7.318 + 0.126 * i, 0.018 + 0.004 * i, -8.367, i * 0.19);
  const bulb = glow(w, "#ff9968", 0.018);
  w.cylinder(8.946, 0.673, -8.35, 0.112, 0.246, bulb);
  w.cylinder(8.946, 0.275, -8.35, 0.017, 0.55, steel);
  event(
    w,
    [8.946, 0.673, -8.35],
    3.672,
    "storage",
    (t) =>
      (bulb.emissiveIntensity =
        0.018 + 1.42 * T.MathUtils.smoothstep(t, 0.61, 1.93)),
  );
}
function chapel(w) {
  tile(w, "#80918c");
  const b = w.box.bind(w);
  print(w, [5, 945, 300, 302], 0, 1.807, -7.007, 1.07);
  // Corded wall lights above the narrow transept.
  for (let j = 0; j < 3; j++) {
    const z = -2.46 - j * 1.49;
    b(-7.299, 1.12, z, 0.813, 2.24, 1.367, "#656968", true);
    for (let i = 0; i < 3; i++) {
      const y = 0.438 + 0.68 * i;
      b(-6.861, y, z, 0.073, 0.615, 1.29, w.library.materials.metal);
      b(-6.812, y, z + 0.362, 0.033, 0.064, 0.348, black);
      b(-6.806, y + 0.11, z - 0.27, 0.029, 0.114, 0.256, ivory);
    }
  }
  w.wall(-4.977, -4.96, 0.954, 0.113);
  w.label("PREPARATION", -4.356, 2.38, -6.221, 1.039, pi / 2);
  strip(w, -5.812, -3.214, "#c2ddd5", 7.4);
  w.cable(
    [
      [-6.817, 1.287, -4.18],
      [-6.772, 1.307, -4.222],
      [-6.77, 1.231, -4.223],
    ],
    0.006,
    ivory,
  );
  const tab = slide(w, -6.769, 1.225, -4.211, 0.011, 0.158, 0.212, ivory);
  event(
    w,
    [-6.77, 1.22, -4.21],
    2.81,
    "chapel",
    (t) => (tab.rotation.x = 0.91 * Math.sin(t * 6.3) * Math.exp(-t * 0.92)),
  );
}
function studio(w) {
  const b = w.box.bind(w);
  print(w, [318, 946, 302, 303], -3.354, 1.633, -6.502, 1.29);
  for (const [x, z, yaw] of [
    [-0.28, -7.972, 0.28],
    [-2.716, -9.281, -0.211],
  ]) {
    b(x, 1.043, z, 1.59, 2.086, 0.211, "#322b2b").rotation.y = yaw;
    for (let i = -3; i <= 3; i++)
      w.boxes.push({
        x: x + 0.229 * i * Math.cos(yaw),
        z: z - 0.229 * i * Math.sin(yaw),
        w: 0.24,
        d: 0.237,
        minY: 0,
        maxY: 2.086,
      });
  }
  for (let i = 0; i < 18; i++)
    b(
      -7.064,
      1.392,
      -6.86 - i * 0.164,
      0.132,
      2.241,
      0.086,
      i % 2 ? steel : black,
    );
  b(-5.821, 0.451, -9.534, 2.185, 0.902, 0.646, w.library.materials.wood, true);
  for (let i = 0; i < 3; i++) {
    const x = -6.449 + i * 0.581;
    w.cylinder(x, 0.959, -9.538, 0.248, 0.082, black);
    w.cylinder(x, 1.006, -9.538, 0.212, 0.018, steel);
    for (let j = 0; j < 5; j++)
      w.cylinder(
        x + 0.124 * Math.sin(j * 1.257),
        1.019,
        -9.538 + 0.124 * Math.cos(j * 1.257),
        0.058,
        0.014,
        black,
      );
  }
  w.cable(
    [
      [-5.627, 0.919, -9.227],
      [-5.652, 0.049, -9.158],
      [-5.12, 0.023, -8.837],
      [-5.361, 0.028, -8.296],
      [-6.412, 0.019, -8.235],
      [-6.928, 0.029, -7.254],
    ],
    0.014,
    black,
  );
  for (let j = 0; j < 7; j++)
    b(
      -5.122 + j * 0.036,
      0.919,
      -9.273,
      0.027,
      0.034,
      0.073,
      j % 2 ? ivory : black,
    );
  w.label("TAPE", -5.89, 1.612, -9.889, 1.05);
  strip(w, -5.719, -8.262, "#efae75", 4.75);
  const red = glow(w, "#f24021", 0.089);
  b(-0.34, 2.276, -6.363, 0.801, 0.03, 0.026, red);
  event(
    w,
    [-0.34, 2.276, -6.363],
    4.26,
    "studio",
    (t) =>
      (red.emissiveIntensity =
        0.083 + 2.341 * T.MathUtils.smoothstep(t, 0.37, 0.56)),
  );
}
function pool(w) {
  tile(w, "#547686");
  w.doorway(4.5, -0.56, "x", 1.12, "plant return", "#3d6362");
  w.label("SERVICE", 4.368, 2.345, -1.12, 0.917, -pi / 2);
  w.box(0.27, 0.615, -2.077, 3.88, 1.23, 0.116, "#355765", true);
  for (const x of [-1.628, 0.27, 2.168])
    w.box(x, 1.869, -2.077, 0.082, 1.303, 0.122, steel, true);
  w.box(0.27, 2.316, -2.077, 3.881, 0.399, 0.118, "#355765", true);
  const b = w.box.bind(w);
  print(w, [631, 946, 301, 301], -1.081, 1.749, -6.372, 1.07);
  print(w, [947, 947, 302, 301], 7.207, 1.607, -4.53, 1.198, -pi / 2);
  // A wet return lane with a view back onto the changing benches.
  for (let j = 0; j < 5; j++) {
    const z = -2.272 - j * 1.08;
    b(
      4.776,
      0.993,
      z,
      0.501,
      1.986,
      1.061,
      j % 2 ? "#416979" : "#436377",
      true,
    );
    b(5.056, 1.079, z, 0.078, 0.113, 0.056, steel);
    for (const k of [-1, 1]) {
      for (let i = 0; i < 5; i++)
        b(5.033, 1.781 - 0.045 * i, z + 0.24 * k, 0.015, 0.018, 0.254, black);
      b(5.034, 1.553, z + 0.24 * k, 0.016, 0.072, 0.114, ivory);
    }
    b(5.031, 0.991, z, 0.017, 1.974, 0.013, black);
  }
  b(6.82, 0.337, -6.57, 0.535, 0.674, 3.132, steel, true);
  for (let j = 0; j < 21; j++)
    b(
      6.82,
      0.694,
      -5.125 - j * 0.145,
      0.532,
      0.057,
      0.123,
      w.library.materials.wood,
    );
  w.label("PLANT ACCESS", 4.365, 2.349, -8.268, 1.061, -pi / 2);
  strip(w, 5.898, -4.77, "#80c7bf", 5.27);
  const wet = w.mat("#303d3e", 0.27, 0.02);
  for (let j = 0; j < 13; j++) {
    const side = j % 2 ? 1 : -1;
    const x = 5.84 + 0.108 * side + 0.09 * Math.sin(j),
      z = -8.537 + 0.362 * j;
    const sole = w.cylinder(x, 0.004, z, 0.051, 0.004, wet);
    sole.scale.z *= 1.49;
    sole.rotation.y = 0.27 * side;
    w.cylinder(x - side * 0.031, 0.004, z - 0.127, 0.038, 0.004, wet);
  }
  const towel = linen(w, 6.738, 0.857, -6.71, 0.296, 0.272, 0.433, ivory);
  event(w, [6.738, 0.85, -6.71], 2.611, "pool", (t) => {
    const f = T.MathUtils.smoothstep(t, 0.81, 1.41);
    towel.position.set(
      6.738 - 0.563 * f,
      0.857 - 0.707 * Math.pow(T.MathUtils.smoothstep(f, 0.42, 1), 2),
      -6.71,
    );
    towel.rotation.z = f * pi;
  });
}
const decorate = {
  flat,
  market,
  wash,
  clinic,
  press,
  motel,
  diner,
  storage,
  chapel,
  studio,
  pool,
};
export function fitWing(w, id) {
  decorate[id](w);
}
