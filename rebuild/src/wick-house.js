import * as T from "three";
import { wornFloor } from "./finishes.js";
import { buildingSurface } from "./locations.js";

const brass = "#ab8d5a",
  iron = "#303639",
  paint = "#495653",
  cream = "#b8b49d";
const point = (x, y, z) => new T.Vector3(x, y, z);

// Assemble 3B first in its authored space. Move its complete footprint
// before batching so the entrance, hall and flat share one collision world.
export function wickHouse(w, job) {
  const length = job.block;
  for (const node of w.root.children) {
    node.position.z -= length;
    // Never cull the front wall of the flat or any lights (shader counts).
    if (!node.isLight && node.position.z < -length - 0.21) {
      node.userData.inside3B = true;
      if (node.userData.furnishing)
        for (const child of node.children) child.userData.inside3B = true;
    }
  }
  for (const box of w.boxes) box.z -= length;
  for (const d of w.doors) d.z -= length;
  w.incident.origin.z -= length;
  const [l, b, r, f] = w.plan.wing;
  w.plan = {
    ...w.plan,
    depth: length + 10,
    wing: [l, b - length, r, f - length],
  };
  const m = w.library.materials,
    box = w.box.bind(w);
  const common = buildingSurface(w, m.concrete, 0.29, "#8e8a7a", 0.72);
  box(
    0,
    -0.1,
    -length / 2,
    9,
    0.2,
    length,
    wornFloor(w, common, "wick", 9, length, -length / 2, job),
  );
  w.ceiling(0, -length / 2, 9, length);
  for (const side of [-1, 1]) {
    w.wall(side * 2.55, 0, 3.9, 0.22, 3.2);
    w.wall(side * 4.5, -length / 2, 0.18, length);
  }
  // Painted dado follows the jog in the communal hall. Its glass fire
  // doors have unit numbers on the frame, clear of the moving leaf.
  function partition(x, start, end, side) {
    const z = (start + end) / 2,
      d = end - start;
    w.wall(x, z, 0.14, d);
    box(x + 0.076 * side, 0.533, z, 0.014, 1.05, d, paint);
    box(x + 0.085 * side, 1.073, z, 0.025, 0.04, d, "#756444");
    box(x + 0.084 * side, 0.092, z, 0.028, 0.14, d, iron);
  }
  function room(side, start, end, doorZ, id, sign) {
    const x = 1.29 * side;
    partition(x, start, doorZ - 0.6, -side);
    partition(x, doorZ + 0.6, end, -side);
    const d = w.doorway(
      x,
      doorZ + 0.6,
      "x",
      1.2,
      id,
      side < 0 ? "#604638" : "#485953",
    );
    w.label(
      sign,
      x - 0.099 * side,
      1.57,
      doorZ + 1.02,
      0.58,
      (-side * Math.PI) / 2,
      iron,
      cream,
    );
    return d;
  }
  room(1, -6.8, 0, -3.2, "office", "PORTER");
  const service = room(-1, -6.8, 0, -4.96, "service", "LIFT  2");
  service.locked = true;
  for (const side of [-1, 1]) w.wall(2.89 * side, -6.8, 3.18, 0.15);
  room(-1, -length, -6.8, -9.16, "3A", "3A");
  room(1, -length, -6.8, -11.3, "laundry", "LAUNDRY");
  const entry = w.doorway(0.56, -length, "z", 1.12, "3B", "#513f31");
  entry.angle =
    entry.base =
    entry.target =
    entry.frame.rotation.y =
    entry.pivot.rotation.y =
      Math.PI;
  entry.locked = true;
  w.label("3B", 0.93, 1.67, -length + 0.123, 0.44, 0, iron, cream);
  box(0, 0.011, -length + 0.56, 1.21, 0.019, 0.72, "#3b3026");
  // Cast letterboxes with taped-over names, a bowed door and uncollected post.
  for (let i = 0; i < 12; i++) {
    const z = -0.6 - 0.51 * (i % 4),
      y = 0.85 + 0.292 * Math.floor(i / 4);
    box(-1.12, y, z, 0.135, 0.281, 0.502, iron);
    box(
      -1.045,
      y,
      z,
      0.024,
      0.257,
      0.477,
      i % 3 ? paint : "#756a53",
    ).rotation.y = i === 6 ? 0.18 : 0;
    box(-1.027, y + 0.078, z, 0.018, 0.026, 0.369, "#131511");
    box(
      -1.024,
      y - 0.04,
      z,
      0.018,
      0.054,
      0.153,
      i % 5 ? "#aea990" : "#735949",
    );
    if (i === 8 || i === 2)
      box(-0.975, y + 0.088, z, 0.134, 0.01, 0.214, cream).rotation.z = -0.31;
  }
  w.label("WICK HOUSE   /   C", -1.17, 1.932, -1.39, 1.55, Math.PI / 2);
  w.clutter(-0.76, -1.81);
  w.grime(-1.18, 1.29, -3.14, 1.81, 2.29, Math.PI / 2, "leaking003", 0.62);
  w.grime(1.18, 1.31, -8.41, 2.46, 2.51, -Math.PI / 2, "leaking006", 0.62);
  w.grime(-1.18, 1.28, -12.54, 3.08, 2.45, Math.PI / 2, "leaking006", 0.52);
  w.radiator(1.12, -8.64, -Math.PI / 2);
  for (let j = 0; j < 3; j++)
    box(-0.89 + j * 0.127, 2.54, -7.2, 0.068, 0.069, 14.3, m.metal);
  for (let j = 0; j < 6; j++)
    box(-0.76, 2.499, -1.4 - j * 2.33, 0.45, 0.04, 0.054, iron);
  // Porter station. A red pencil lies across the sign-out book.
  w.desk(2.92, -6.23);
  w.chair(3.97, -5.16, 0.88);
  w.shelf(3.92, -1.29, -Math.PI / 2);
  w.label("NIGHT REGISTER", 2.9, 1.55, -6.695, 1.19);
  w.label(
    "NO VISITORS AFTER 22.00",
    2.91,
    1.952,
    -6.697,
    1.12,
    0,
    "#6c3229",
    cream,
  );
  box(2.731, 0.831, -5.986, 0.357, 0.04, 0.248, "#70291c");
  box(2.731, 0.855, -5.986, 0.341, 0.01, 0.232, cream);
  for (let i = 0; i < 8; i++)
    box(2.73, 0.861, -6.065 + i * 0.021, 0.303, 0.002, 0.004, "#666a60");
  box(2.77, 0.87, -6.018, 0.013, 0.011, 0.165, "#ae391d").rotation.y = 0.68;
  w.clutter(1.9, -5.73);
  w.prop("trash", 3.99, 0, -3.86, { height: 0.65 });
  // An out-of-service lift with a single narrow mirror and handrail.
  w.wall(-2.94, -3.56, 3.1, 0.13);
  w.wall(-2.94, -6.26, 3.1, 0.13);
  box(-4.376, 1.51, -4.94, 0.045, 1.69, 2.12, m.metal);
  box(-4.264, 0.98, -4.94, 0.07, 0.062, 2.39, brass);
  w.label(
    "OUT OF ORDER",
    -1.173,
    1.39,
    -5.978,
    0.614,
    Math.PI / 2,
    "#642e22",
    cream,
  );
  // Abandoned 3A. Someone put a chair against the door.
  w.sofa(-3.83, -8.56, Math.PI / 2);
  w.chair(-2.07, -7.46, -0.93);
  w.clutter(-2.93, -10.21);
  w.desk(-2.91, -13.76);
  w.grime(-2.8, 1.44, -14.274, 2.71, 2.46, 0, "leaking003", 0.76);
  for (let j = 0; j < 6; j++)
    w.paper(-3.77 + 0.09 * j, 0.011 + j * 0.002, -12.62 + 0.11 * j, j * 0.41);
  // Communal laundry, two old front-loaders, stained sinks and a folding bench.
  for (let i = 0; i < 2; i++) {
    const x = 2.11 + i * 0.91;
    box(x, 0.53, -7.42, 0.868, 1.052, 0.827, "#85877b", true);
    for (const [rad, c, z] of [
      [0.326, iron, -7.85],
      [0.268, "#757972", -7.872],
      [0.229, "#151c1f", -7.887],
    ])
      w.cylinder(x, 0.48, z, rad, 0.032, c).rotation.x = Math.PI / 2;
    box(x, 0.916, -7.849, 0.76, 0.139, 0.039, cream);
    box(x - 0.188, 0.915, -7.877, 0.226, 0.061, 0.02, iron);
    w.cylinder(x + 0.24, 0.909, -7.891, 0.061, 0.04, iron).rotation.x =
      Math.PI / 2;
  }
  box(2.87, 0.45, -13.83, 2.31, 0.9, 0.76, paint, true);
  box(2.87, 0.936, -13.82, 2.35, 0.074, 0.79, m.timber);
  for (let j = 0; j < 6; j++)
    box(
      3.53,
      0.99 + j * 0.064,
      -13.82,
      0.49,
      0.069,
      0.335,
      j % 3 ? cream : "#68655d",
    ).rotation.y = 0.05 * j;
  w.shelf(4.04, -9.81, -Math.PI / 2);
  w.cable(
    [
      [2.06, 1.07, -7.42],
      [2.18, 1.47, -6.94],
      [3.32, 1.4, -6.94],
      [3.61, 0.122, -6.95],
    ],
    0.022,
    iron,
  );
  const sign = w.own(
    new T.MeshStandardMaterial({
      color: "#52231a",
      emissive: "#ef4518",
      emissiveIntensity: 1.7,
    }),
  );
  box(0.872, 1.28, -14.221, 0.168, 0.244, 0.071, iron);
  box(0.872, 1.334, -14.18, 0.094, 0.042, 0.016, sign);
  w.cylinder(0.872, 1.247, -14.176, 0.041, 0.026, brass).rotation.x =
    Math.PI / 2;
  const keyPos =
    job.keyRoom === "3A" ? point(-3.16, 0.84, -13.53) : point(2.45, 1, -13.61);
  const keys = new T.Group();
  keys.position.copy(keyPos);
  w.root.add(keys);
  box(0, 0, 0, 0.094, 0.026, 0.162, "#c8471c", false, keys);
  box(0, 0.015, 0, 0.063, 0.005, 0.087, cream, false, keys);
  for (const i of [-1, 1])
    box(
      0.08 * i,
      -0.004,
      -0.026,
      0.119,
      0.013,
      0.034,
      brass,
      false,
      keys,
    ).rotation.y = i * 0.48;
  const lights = [
    w.light(0, 2.49, -1.9, "#e6c588", 7, 1.25),
    w.light(2.86, 2.49, -4.87, "#ccdbcb", 6),
    w.light(-0.07, 2.49, -6.78, "#d0ddd2", 4.2),
    w.light(-2.95, 2.51, -12.18, "#e4af69", 4),
    w.light(2.81, 2.51, -12.23, "#b5d5d8", 5),
    w.light(0.01, 2.5, -12.7, "#fcd193", 5.7),
  ];
  w.block = {
    entry,
    service,
    sign,
    keys,
    lights,
    book: point(2.73, 0.87, -5.98),
    release: point(0.87, 1.28, -14.16),
  };
}
