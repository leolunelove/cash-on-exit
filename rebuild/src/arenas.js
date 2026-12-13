import { wornFloor } from "./finishes.js";
import * as T from "three";
const pi = Math.PI;
const iron = "#373d3c";
function room(w, x, z, h) {
  w.box(
    0,
    -0.1,
    0,
    2 * x,
    0.2,
    2 * z,
    wornFloor(
      w,
      w.library.materials.damagedFloor,
      w.arenaName,
      2 * x,
      2 * z,
      0,
    ),
  );
  w.ceiling(0, 0, 2 * x, 2 * z, h + 0.05);
  for (const side of [-1, 1]) {
    w.wall(x * side, 0, 0.24, z * 2, h);
    w.wall(0, z * side, 2 * x, 0.24, h);
    w.grime(
      (x - 0.135) * side,
      1.4,
      -0.15,
      z * 1.52,
      2.82,
      (-side * pi) / 2,
      "leaking006",
      0.67,
    );
  }
}
function pipes(w, x, top, from, to) {
  for (let j = 0; j < 3; j++) {
    const h = top - j * 0.196;
    const r = j === 1 ? 0.084 : 0.062;
    w.cylinder(
      x,
      h,
      (from + to) / 2,
      r,
      to - from,
      j === 1 ? "#7b4436" : w.library.materials.metal,
    ).rotation.x = pi / 2;
    for (let z = from + 0.5; z < to; z += 1.82)
      w.cylinder(x, h, z, r + 0.021, 0.056, iron).rotation.x = pi / 2;
  }
}
function depot(w) {
  const b = w.box.bind(w);
  w.arenaName = "DISPATCH";
  room(w, 4.68, 5.06, 2.92);
  for (const [x, z, n] of [
    [-2.44, -1.71, 3],
    [0.26, 0.79, 3],
    [2.46, -2.125, 2],
  ]) {
    for (let i = 0; i < n; i++)
      w.shelf(x, z + (i - (n - 1) / 2) * 1.32, pi / 2);
    b(x, 2.27, z, 0.433, 0.28, 0.794, "#95542b");
    w.label(x < 0 ? "01" : x > 1 ? "03" : "02", x, 2.27, z + 0.406, 0.395);
  }
  for (const [x, z] of [
    [-2.89, 2.22],
    [2.942, 2.026],
    [0.068, -3.443],
  ]) {
    for (let i = -2; i <= 2; i++)
      b(
        x,
        0.103,
        z + i * 0.181,
        1.49,
        0.134,
        0.157,
        w.library.materials.timber,
      );
    for (const u of [-0.364, 0.364])
      for (let j = 0; j < (u > 0 ? 2 : 1); j++) {
        b(x + u, 0.407 + j * 0.496, z, 0.707, 0.48, 0.79, "#987350", true);
        b(x + u, 0.407 + j * 0.496, z + 0.401, 0.083, 0.481, 0.008, "#bba576");
        b(
          x + u - 0.159,
          0.432 + j * 0.496,
          z + 0.407,
          0.169,
          0.109,
          0.009,
          "#ccc5b2",
        );
      }
  }
  for (let i = 0; i < 18; i++)
    b(
      -0.155,
      0.215 + i * 0.128,
      -4.921,
      3.371,
      0.121,
      0.04,
      w.library.materials.metal,
    );
  for (const x of [-2.64, 2.64]) {
    b(x, 1.12, -4.895, 0.128, 2.24, 0.062, iron);
    for (let i = 0; i < 7; i++)
      b(
        x,
        0.18 + i * 0.284,
        -4.857,
        0.125,
        0.126,
        0.018,
        "#c69546",
      ).rotation.z = 0.35;
  }
  w.label("GOODS OUT", -0.21, 2.563, -4.899, 1.556);
  w.prop("trash", 4.07, 0, -0.049, { height: 0.739 });
  for (const x of [-2.15, 2.138])
    for (const z of [-2.926, 2.759])
      w.light(x, 2.742, z, x < 0 ? "#ffd29d" : "#cadfdd", 14, 1.413);
  w.loose = [
    ["can", 0.467, 0.065, 3.826],
    ["bottle", 3.714, 0.13, -0.64],
  ];
}
function plant(w) {
  w.arenaName = "PUMP ROOM";
  room(w, 4.68, 5.06, 2.92);
  const b = w.box.bind(w),
    m = w.library.materials;
  for (const x of [-4.39, 4.39]) pipes(w, x, 2.331, -4.83, 4.83);
  for (const [x, z] of [
    [-2.46, 2.143],
    [2.421, -2.143],
    [-2.16, -2.351],
    [2.091, 2.345],
  ]) {
    w.cylinder(x, 1.075, z, 0.796, 2.15, m.metal);
    w.boxes.push({ x, z, w: 1.52, d: 1.52, minY: 0, maxY: 2.18 });
    for (const y of [0.112, 0.82, 2.021])
      w.cylinder(x, y, z, 0.827, 0.088, y > 0.69 && y < 1 ? "#976939" : iron);
    w.cable(
      [
        [x, 2.022, z],
        [x, 2.58, z],
        [x * 1.482, 2.586, z],
        [Math.sign(x) * 4.42, 2.465, z],
      ],
      0.094,
      iron,
    );
    w.cylinder(x, 1.53, z + 0.797, 0.125, 0.067, "#b7b4a4").rotation.x = pi / 2;
    b(x, 1.532, z + 0.842, 0.012, 0.163, 0.02, iron).rotation.z =
      Math.sin(x * z) * 1.4;
    for (let j = -5; j <= 5; j++) {
      const a = j * 0.405;
      b(
        x + 0.098 * Math.sin(a),
        1.53 + 0.098 * Math.cos(a),
        z + 0.835,
        0.009,
        0.022,
        0.008,
        j > 3 ? "#9e4136" : iron,
      ).rotation.z = -a;
    }
    w.label(
      "P / 0" + Math.round(2 * x + 7),
      x,
      1.126,
      z + 0.817,
      0.32,
      0,
      "#584736",
    );
  }
  b(0, 1.126, 0, 2.36, 2.252, 0.834, m.damaged, true);
  w.grime(0.18, 1.187, 0.424, 2.126, 1.956, 0, "leaking001", 0.691);
  w.label("HIGH VOLTAGE", -0.375, 1.67, 0.442, 0.624, 0, "#c3a04f", "#211f17");
  for (let j = 0; j < 3; j++)
    b(0.39 + j * 0.256, 1.167, 0.506, 0.231, 0.794, 0.16, m.metal);
  w.label("PLANT  /  WEST", -0.124, 2.232, -4.913, 1.968, 0, "#306a69");
  for (const x of [-2.71, 2.71])
    for (const z of [-2.662, 2.615])
      w.light(x, 2.712, z, x * z < 0 ? "#b1d5ce" : "#ecad74", 13, 1.432);
  w.loose = [
    ["nut", -0.841, 0.04, 3.91],
    ["bottle", 3.832, 0.13, -0.186],
  ];
}

// Four cuts from the same weathered timber. The long edge follows
// the grain. Shared material and geometry keep the sixteen planks cheap.
function plankFaces(w) {
  const original = w.library.materials.timber;
  if (!original.map?.image) return null;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(original.map.image, 0, 0, 1024, 1024);
  for (let j = 0; j < 4; j++) {
    const start = 82 + j * 243;
    for (let i = 0; i < 2; i++) {
      const u = start + 38 + ((j * 7 + i * 29) % 31),
        v = i ? 879 : 102;
      const stain = ctx.createRadialGradient(u, v, 2, u, v, 24);
      stain.addColorStop(0, "#1c1009df");
      stain.addColorStop(0.45, "#6c3014aa");
      stain.addColorStop(1, "#3f1f0900");
      ctx.fillStyle = stain;
      ctx.fillRect(u - 25, v - 25, 50, 50);
      ctx.fillStyle = "#221c16ba";
      ctx.fillRect(u - 1, i ? v : v - 84, 2, 84);
      for (const [dx, dy, r, color] of [
        [1, 1, 7, "#120e0c"],
        [0, 0, 5, "#55534b"],
        [-2, 1, 2, "#bfb7a1"],
      ]) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(u + dx, v + dy, r, 0, pi * 2);
        ctx.fill();
      }
    }
  }
  const mat = w.own(original.clone());
  mat.map = w.own(new T.CanvasTexture(canvas));
  mat.map.colorSpace = T.SRGBColorSpace;
  mat.map.repeat.set(0.5, 0.5);
  mat.map.anisotropy = 8;
  mat.map.wrapS = mat.map.wrapT = T.RepeatWrapping;
  mat.color.set("#ad987f");
  return { mat, cuts: [] };
}
function breach(w, x, z, side, wood) {
  // A deep reveal and sections of broken masonry outside give the boards
  // a silhouette while keeping the entry lane clear of the returning player.
  const y = w.ground(x, z),
    m = w.library.materials;
  const a = side === 0 ? 0 : side === 1 ? pi : pi / 2;
  const c = Math.cos(a),
    s = Math.sin(a);
  const outward = (u, h, v, width, height, d, mat) => {
    const obj = w.box(
      x + c * u + s * v,
      y + h,
      z - s * u + c * v,
      width,
      height,
      d,
      mat,
    );
    obj.rotation.y = a;
    return obj;
  };
  const win = {
    x,
    z,
    boards: [],
    progress: 0,
    spawn: new T.Vector3(x + s * 0.839, y, z + c * 0.839),
  };
  w.windows.push(win);
  const night = w.own(
    new T.MeshStandardMaterial({
      color: "#162425",
      emissive: "#355057",
      emissiveIntensity: 0.72,
    }),
  );
  outward(0, 1.291, -0.115, 1.72, 1.797, 0.046, night);
  for (const sign of [-1, 1]) {
    outward(sign * 0.932, 1.294, 0.008, 0.201, 2.152, 0.377, m.damaged);
    outward(0, 1.28 + sign * 0.925, 0.015, 2.051, 0.204, 0.478, m.damaged);
    outward(sign * 0.763, 1.294, 0.067, 0.066, 1.789, 0.082, m.timber);
  }
  for (let j = 0; j < 5; j++) {
    const bar = outward(
      -0.599 + j * 0.276,
      1.328,
      -0.066,
      0.022,
      1.81,
      0.031,
      iron,
    );
    bar.rotateZ((j - 2) * 0.059);
  }
  for (let j = 0; j < 4; j++) {
    const board = outward(
      0,
      0.775 + j * 0.356,
      0.171 + j * 0.016,
      1.916,
      0.205,
      0.075,
      m.timber,
    );
    if (wood) {
      board.material = wood.mat;
      const cut = (j + w.windows.length) % 4;
      if (!wood.cuts[cut]) {
        const geometry = w.own(board.geometry.clone()),
          uv = geometry.attributes.uv;
        for (let i = 0; i < uv.count; i++) {
          const u = uv.getX(i),
            v = uv.getY(i);
          uv.setXY(i, (82 + 243 * cut) / 512 + v, u);
        }
        wood.cuts[cut] = geometry;
      }
      board.geometry = wood.cuts[cut];
    }
    board.rotateZ([0.119, -0.054, -0.154, 0.086][j]);
    win.boards.push(board);
  }
  const bounce = new T.PointLight("#86b3bf", 1.832, 3.6);
  bounce.position.set(x + s * 0.48, y + 1.49, z + c * 0.48);
  w.root.add(bounce);
}
function bunker(w) {
  w.arenaName = "RELAY 9";
  const b = w.box.bind(w),
    m = w.library.materials;
  room(w, 5.18, 6.13, 4.72);
  // The gallery occupies the north foundation. It has no playable space
  // underneath, so collision, pathfinding and falls share a height field.
  const rise = 2.09,
    start = 1.12,
    end = -2.94,
    edge = 3.394;
  w.terrain = (x, z) =>
    z <= end
      ? rise
      : x >= edge
        ? rise * T.MathUtils.clamp((start - z) / (start - end), 0, 1)
        : 0;
  b(0, rise / 2, -4.51, 10.19, rise, 3.14, m.damaged);
  b(-0.841, 1.064, end, 8.471, 2.128, 0.183, m.damaged, true);
  w.grime(-1.62, 1.063, -2.839, 5.772, 2.086, 0, "leaking006", 0.91);
  b(-0.829, 2.137, end, 8.428, 0.193, 0.361, m.concrete);
  for (let i = 0; i < 12; i++) {
    const step = (start - end) / 12;
    const h = ((i + 1) * rise) / 12;
    b(
      4.222,
      h / 2,
      start - step * (i + 0.5),
      1.656,
      h,
      step + 0.001,
      m.concrete,
    );
    b(4.222, h - 0.018, start - step * i, 1.647, 0.039, 0.027, iron);
  }
  // Continuous side rail blocks shortcuts across the risers. Its slender
  // visible geometry allows the camera to look across the lower hall.
  w.boxes.push({
    x: edge,
    z: (start + end) / 2,
    w: 0.115,
    d: start - end + 0.11,
    minY: 0,
    maxY: 1.04,
  });
  for (let i = 0; i <= 4; i++) {
    const h = (rise * i) / 4,
      z = start - ((start - end) * i) / 4;
    b(edge, h / 2 + 0.429, z, 0.077, h + 0.858, 0.077, iron);
  }
  b(
    edge,
    1.926,
    (start + end) / 2,
    0.077,
    0.072,
    Math.hypot(start - end, rise),
    iron,
  ).rotation.x = Math.atan2(rise, start - end);
  for (let i = 0; i < 9; i++) {
    const x = -4.88 + i * 1.012;
    b(x, 2.54, end, 0.062, 0.952, 0.06, iron);
    if (i === 3 || i === 6) b(x, 2.565, end, 0.83, 0.636, 0.18, m.damaged);
  }
  for (const y of [2.566, 2.995]) b(-0.852, y, end, 8.287, 0.06, 0.069, iron);
  // Shattered signal hall, concrete trusses and exposed rebar.
  for (const [x, z] of [
    [-2.793, -0.912],
    [1.309, -0.91],
    [1.309, 2.9],
    [-2.79, 2.9],
  ]) {
    b(x, 2.292, z, 0.542, 4.582, 0.522, m.damaged, true);
    b(x, 0.79, z, 0.56, 0.182, 0.549, "#643d30");
    b(x, 0.141, z, 0.739, 0.282, 0.739, m.concrete, true);
  }
  for (const z of [-0.909, 2.884]) {
    b(0, 4.334, z, 10.198, 0.619, 0.642, m.damaged);
    w.cable(
      [
        [-4.875, 4.194, z + 0.338],
        [-2.011, 3.747, z + 0.4],
        [-0.172, 3.234, z + 0.268],
        [2.476, 4.221, z + 0.335],
      ],
      0.028,
      "#292a29",
    );
  }
  b(-2.135, 1.268, 1.194, 3.051, 2.536, 0.399, m.damaged, true);
  w.grime(-2.193, 1.28, 1.404, 2.899, 2.512, 0, "leaking003", 0.623);
  for (let i = 0; i < 10; i++) {
    const x = -3.476 + i * 0.297,
      h = 0.13 + Math.cos(i * 2.1) * 0.115;
    b(x, 2.521 + h / 2, 1.182, 0.284, h, 0.389, m.brick).rotation.z =
      Math.sin(i) * 0.166;
    if (i % 2 === 0)
      b(x, 2.611, 1.145, 0.024, 0.549, 0.024, iron).rotation.z = 0.33 * i;
  }
  for (const [x, z] of [
    [2.907, 3.496],
    [-2.981, 4.321],
    [-0.375, -1.855],
  ]) {
    b(x, 0.418, z, 1.382, 0.836, 0.776, m.timber, true);
    for (const d of [-0.537, 0.537])
      b(x + d, 0.414, z, 0.063, 0.881, 0.814, iron);
  }
  for (let i = 0; i < 35; i++) {
    const k = i * 13.927;
    const x = -2.18 + 1.45 * Math.sin(i * 2.612),
      z = 1.612 + 0.41 * Math.cos(k);
    const stone = b(
      x,
      0.063,
      z,
      0.11 + 0.11 * Math.abs(Math.cos(k)),
      0.106,
      0.163,
      i % 4 ? m.concrete : m.brick,
    );
    stone.rotation.set(0.31 * Math.cos(i), k, 0.28 * Math.sin(i));
  }
  b(-2.31, 2.622, -4.47, 1.723, 1.06, 0.852, m.timber);
  w.boxes.push({
    x: -2.31,
    z: -4.47,
    w: 1.723,
    d: 0.852,
    minY: 0,
    maxY: 3.152,
  });
  for (let j = 0; j < 3; j++) {
    const x = -2.856 + j * 0.556;
    b(x, 3.39, -4.509, 0.525, 0.488, 0.468, m.metal);
    for (let i = 0; i < 3; i++)
      b(x - 0.147 + i * 0.145, 3.417, -4.263, 0.096, 0.06, 0.028, iron);
  }
  pipes(w, 4.92, 4.132, -5.884, 5.912);
  w.label(
    "09   /   RELAY",
    -0.101,
    1.636,
    -2.818,
    1.552,
    0,
    "#3e4541",
    "#bebfa5",
  );
  w.label("GALLERY   →", 2.652, 1.94, -2.822, 0.964, 0, "#753e28");
  const wood = plankFaces(w);
  breach(w, -4.903, -0.661, 2, wood);
  breach(w, 3.518, 5.884, 1, wood);
  breach(w, 0.09, 5.884, 1, wood);
  breach(w, 0.477, -5.871, 0, wood);
  const bulb = w.own(
    new T.MeshStandardMaterial({ emissive: "#ff6935", emissiveIntensity: 2 }),
  );
  for (const [x, y, z] of [
    [2.228, 1.8, -2.682],
    [-2.687, 2.023, 1.435],
    [-3.748, 3.597, -5.836],
  ]) {
    b(x, y, z, 0.565, 0.191, 0.144, iron);
    for (let n = -2; n <= 2; n++)
      b(x + 0.088 * n, y, z + 0.104, 0.012, 0.169, 0.013, iron);
    w.cable(
      [
        [x + 0.15, y + 0.079, z],
        [x + 0.15, y + 0.42, z],
        [x + 0.41, y + 0.55, z],
        [x + 0.48, y + 0.71, z - 0.09],
      ],
      0.014,
    );
    b(x, y, z + 0.079, 0.448, 0.083, 0.035, bulb);
    const light = new T.PointLight("#fa6727", 2.25, 3.74);
    light.position.set(x, y, z + 0.241);
    w.root.add(light);
  }
  for (const [x, z, h, color, power] of [
    [-2.781, 3.652, 3.943, "#b6cdd4", 16],
    [3.834, -0.713, 3.848, "#d8b890", 12],
    [-0.731, -4.613, 4.524, "#a8c6bd", 7],
    [0.204, 0.178, 3.635, "#b0c8cc", 9],
  ]) {
    w.light(x, h, z, color, power, 1.026);
    for (const i of [-0.448, 0.448])
      b(x + i, (h + 4.71) / 2, z, 0.018, 4.71 - h, 0.018, iron);
  }
  w.loose = [
    ["bottle", 0.66, 0.13, 4.882],
    ["can", -0.67, 0.065, 4.763],
    ["nut", 2.312, 2.13, -4.503],
  ];
  return { spawn: new T.Vector3(-0.35, 0, 4.58), yaw: -0.139, pitch: -0.049 };
}
export function arenaInterior(w, kind, index) {
  if (kind === "zombies") return bunker(w);
  (index === 0 ? depot : plant)(w);
  w.spawns = [
    [-3.829, -4.21],
    [3.75, -4.188],
    [-3.788, 3.944],
    [3.812, 4.221],
    [0.417, -4.366],
    [-0.263, 4.314],
  ].map(([x, z]) => new T.Vector3(x, 0, z));
  return { spawn: w.spawns[5].clone(), yaw: -0.192, pitch: -0.06 };
}
