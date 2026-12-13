import { coastPrint, sittingRoom, wardDivider, feeder } from "./fixtures.js";
import { linen, washerGlass } from "./finishes.js";
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { market } from "./market.js";
import { arenaInterior } from "./arenas.js";
export { arenaInterior };
const pi = Math.PI;
const chalk = "#c8c7ba",
  iron = "#414645",
  ebony = "#192020",
  mint = "#557873";

// Assemble opaque static architecture once. Keep groups local so the
// camera and each light can cull the opposite side of the building.
// Dynamic parts, including breakable light tubes, keep their own meshes.
function batch(w, root = w.root) {
  const individual = new Set([
    ...w.windows.flatMap((win) => win.boards),
    ...w.lights.map((l) => l.tube),
  ]);
  const finishes = new Set(w.materials.values());
  const groups = new Map();
  const paints = new Map();
  const pieces = [];
  for (const obj of root.children) {
    if (obj.userData.furnishing) {
      obj.updateMatrix();
      pieces.push(...obj.children);
    } else pieces.push(obj);
  }
  for (const o of pieces) {
    if (
      !o.isMesh ||
      o.isInstancedMesh ||
      o.children.length ||
      !o.visible ||
      !o.castShadow ||
      individual.has(o) ||
      o.material.transparent ||
      !["BoxGeometry", "CylinderGeometry"].includes(o.geometry.type)
    )
      continue;
    const m = o.material,
      paint = finishes.has(m);
    const materialKey = paint
      ? "paint:" + m.roughness + ":" + m.metalness
      : m.uuid;
    const z = o.parent === root ? o.position.z : o.parent.position.z;
    const zone =
      w.mode === "site"
        ? z > 0
          ? "street"
          : z < -6
            ? "back"
            : "front"
        : Math.sign(z);
    const key =
      (o.userData.vehicle ? "van" : o.userData.inside3B ? "3B" : zone) +
      ":" +
      materialKey;
    if (!groups.has(key)) groups.set(key, { list: [], materialKey, paint });
    groups.get(key).list.push(o);
  }
  for (const { list, paint, materialKey } of groups.values()) {
    if (list.length < 2) continue;
    let material = list[0].material;
    if (paint) {
      if (!paints.has(materialKey)) {
        const base = w.own(material.clone());
        const wear = w.library.materials.worn.map;
        if (wear) {
          base.map = wear;
          base.customProgramCacheKey = () => "pigment";
          base.onBeforeCompile = (shader) => {
            shader.fragmentShader = shader.fragmentShader.replace(
              "#include <map_fragment>",
              `
              vec3 stains=texture2D(map,vMapUv).rgb;
              diffuseColor.rgb*=mix(vec3(.76),vec3(1.17),stains);
            `,
            );
          };
        }
        base.vertexColors = true;
        base.color.set(0xffffff);
        paints.set(materialKey, base);
      }
      material = paints.get(materialKey);
    }
    const parts = list.map((o) => {
      o.updateMatrix();
      const g = o.geometry.clone().applyMatrix4(o.matrix);
      if (o.parent !== root) g.applyMatrix4(o.parent.matrix);
      if (paint) {
        const color = o.material.color,
          p = g.attributes.position;
        const tint = new Float32Array(p.count * 3);
        for (let i = 0; i < p.count; i++) {
          // Subtle accumulated dirt on skirting and lower cabinet panels.
          const light =
            0.78 + 0.22 * T.MathUtils.smoothstep(p.getY(i), 0.025, 0.45);
          tint[i * 3] = color.r * light;
          tint[i * 3 + 1] = color.g * light;
          tint[i * 3 + 2] = color.b * light;
        }
        g.setAttribute("color", new T.BufferAttribute(tint, 3));
      }
      return g;
    });
    const mesh = new T.Mesh(w.own(mergeGeometries(parts)), material);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.vehicle = !!list[0].userData.vehicle;
    mesh.userData.inside3B = !!list[0].userData.inside3B;
    mesh.matrixAutoUpdate = false;
    mesh.geometry.computeBoundingSphere();
    for (const o of list) o.removeFromParent();
    root.add(mesh);
  }
}

// Contact darkening follows the solid footprints.
export function finishRoom(w) {
  // Each leaf remains a separate collision and hit target. Collapse
  // its fixed hardware into local batches so it follows the hinge.
  for (const door of w.doors) batch(w, door.leaf);
  batch(w);
  // Stationery is non-interactive, with one per-site print run.
  const sheets = w.root.children.filter(
    (n) => n.isMesh && !n.userData.moving && n.material === w.paperMaterial,
  );
  if (sheets.length > 1) {
    const pages = w.own(
      new T.InstancedMesh(sheets[0].geometry, w.paperMaterial, sheets.length),
    );
    sheets.forEach((s, i) => {
      s.updateMatrix();
      pages.setMatrixAt(i, s.matrix);
      s.removeFromParent();
    });
    pages.receiveShadow = true;
    w.root.add(pages);
  }

  const shapes = w.boxes.filter(
    (b) => b.maxY > 0.19 && b.minY < 0.55 && b.z < (w.mode === "site" ? 0 : 10),
  );
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 96;
  const c = canvas.getContext("2d");
  c.shadowColor = "black";
  c.shadowBlur = 9;
  c.fillStyle = "black";
  c.fillRect(10, 10, 76, 76);
  const mat = w.own(
    new T.MeshBasicMaterial({
      map: w.own(new T.CanvasTexture(canvas)),
      opacity: 0.64,
      transparent: true,
      depthWrite: false,
    }),
  );
  const mesh = w.own(
    new T.InstancedMesh(w.own(new T.PlaneGeometry()), mat, shapes.length),
  );
  const t = new T.Object3D();
  t.rotation.x = -pi / 2;
  shapes.forEach((b, i) => {
    t.position.set(b.x, w.ground(b.x, b.z) + 0.004, b.z);
    t.scale.set(b.w + 0.37, b.d + 0.37, 1);
    t.updateMatrix();
    mesh.setMatrixAt(i, t.matrix);
  });
  mesh.raycast = () => {};
  w.root.add(mesh);
}
function across(w, z, from, to, center, name, paint, width = 1.17) {
  const a = center - width / 2,
    b = center + width / 2;
  w.wall((a + from) / 2, z, a - from, 0.145);
  w.wall((to + b) / 2, z, to - b, 0.145);
  w.doorway(a, z, "z", width, name, paint);
}
function coffeeTable(w, x, z, width, depth) {
  w.prop("table", x, 0, z, { width, height: 0.48, depth });
  w.boxes.push({ x, z, w: width, d: depth, minY: 0, maxY: 0.48 });
  w.paper(x - 0.12, 0.487, z, 0.23);
  w.cylinder(x + 0.23, 0.557, z + 0.1, 0.04, 0.154, "#784834");
  w.cylinder(x + 0.23, 0.637, z + 0.1, 0.036, 0.009, iron);
}
function cabinet(w, x, z, width, height, depth, color, drawers = 3) {
  w.box(x, height * 0.5, z, width, height, depth, color, true);
  const h = (height - 0.094) / drawers;
  for (let i = 0; i < drawers; i++) {
    w.box(
      x,
      0.079 + h * (i + 0.5),
      z + depth / 2,
      width - 0.03,
      h - 0.016,
      0.035,
      color,
    );
    w.box(
      x,
      0.079 + h * (i + 0.7),
      z + depth / 2 + 0.031,
      0.19,
      0.021,
      0.029,
      w.mat("#aba899", 0.24, 0.61),
    );
  }
  w.box(x, height + 0.014, z, width + 0.042, 0.03, depth + 0.042, iron);
}
function fixture(w, x, z, height = 2.54) {
  const b = w.box.bind(w);
  b(x, height + 0.056, z, 1.45, 0.073, 0.32, "#7c807d");
  for (const end of [-0.64, 0.64])
    b(x + end, height + 0.12, z, 0.018, 0.23, 0.018, iron);
}
function stripe(w, z, x, width, tint) {
  w.box(x, 0.535, z, width, 1.065, 0.025, tint);
  w.box(x, 1.074, z, width, 0.052, 0.047, iron);
}
function flat(w) {
  const b = w.box.bind(w);
  // Open galley and lounge, dogleg hallway between a work nook and bedroom.
  across(w, -4.75, -4.5, 4.5, 0.41, "hall", "#856b50");
  w.wall(-0.74, -6.42, 0.14, 0.89);
  w.wall(-0.74, -8.99, 0.14, 2.02);
  w.doorway(-0.74, -6.86, "x", 1.12, "study", "#655342");
  w.wall(1.47, -5.37, 0.146, 1.24);
  w.wall(1.47, -8.6, 0.146, 2.8);
  w.doorway(1.47, -5.99, "x", 1.21, "bedroom", "#775e46");
  w.wall(-2.81, -5.99, 3.36, 0.14);
  w.desk(-2.78, -9.36);
  w.chair(-2.95, -8.38, -0.54);
  w.shelf(-3.84, -6.72, pi / 2);
  w.prop("trash", -1.39, 0, -9.18, { height: 0.52 });
  w.sofa(-3.77, -2.82, pi / 2);
  b(-2.45, 0.008, -2.75, 2.59, 0.016, 2.26, "#725143");
  for (const d of [-1, 1])
    b(-2.45, 0.018, -2.75 + d * 1.013, 2.39, 0.004, 0.025, "#b39970");
  coffeeTable(w, -2.49, -2.16, 1.05, 0.58);
  for (let j = 0; j < 3; j++) {
    const frameX = -3.79 + j * 0.465;
    b(frameX, 1.568, -0.146, 0.388, 0.52, 0.065, w.library.materials.timber);
    b(frameX, 1.568, -0.182, 0.33, 0.462, 0.011, chalk);
    coastPrint(w, frameX, j);
  }
  w.cable(
    [
      [-2.826, 0.89, -4.497],
      [-2.814, 0.579, -4.42],
      [-2.947, 0.36, -4.326],
      [-3.197, 0.036, -4.21],
    ],
    0.011,
    iron,
  );
  w.prop("laptop", -2.644, 0.493, -2.145, { width: 0.334, rotation: 0.306 });
  w.radiator(-4.02, -1.04, pi / 2);
  cabinet(w, -2.32, -4.34, 1.58, 0.52, 0.55, w.library.materials.timber, 2);
  b(-2.34, 1.22, -4.55, 1.49, 0.86, 0.087, ebony);
  sittingRoom(w);
  const warm = w.own(
    new T.MeshStandardMaterial({
      color: "#dbad69",
      emissive: "#ffad58",
      emissiveIntensity: 0.91,
    }),
  );
  w.cylinder(-3.79, 0.84, -4.01, 0.017, 1.67, iron);
  w.cylinder(-3.79, 1.63, -4.01, 0.225, 0.4, warm);
  const lamp = new T.PointLight("#ffaf63", 3.2, 3.2);
  lamp.position.set(-3.72, 1.56, -3.95);
  w.root.add(lamp);
  // Galley with hob, splashback and overhead cupboards.
  b(3.05, 1.382, -4.652, 2.71, 0.86, 0.024, "#707966");
  for (let i = 0; i < 4; i++) {
    const x = 2.044 + i * 0.657;
    cabinet(w, x, -4.247, 0.644, 0.905, 0.734, "#aaa291", i === 0 ? 4 : 1);
    b(x, 2.093, -4.447, 0.639, 0.62, 0.405, "#808573");
    b(x - 0.247, 1.93, -4.23, 0.017, 0.159, 0.023, iron);
  }
  b(3.02, 0.957, -4.2, 2.68, 0.056, 0.786, w.library.materials.timber);
  b(2.1, 1, -4.16, 0.637, 0.022, 0.5, ebony);
  for (const x of [1.966, 2.218])
    for (const z of [-4.27, -4.048]) w.cylinder(x, 1.016, z, 0.09, 0.015, iron);
  b(3.495, 1, -4.19, 0.625, 0.028, 0.419, w.mat("#a4a59d", 0.22, 0.67));
  b(3.495, 1.015, -4.19, 0.51, 0.012, 0.322, ebony);
  w.cable(
    [
      [3.49, 1, -4.38],
      [3.49, 1.31, -4.38],
      [3.49, 1.305, -4.22],
      [3.49, 1.2, -4.22],
    ],
    0.016,
    "#bfbcae",
  );
  cabinet(w, 3.93, -1.01, 0.831, 1.95, 0.78, "#ccc9be", 2);
  w.prop("table", 2.22, 0, -1.99, { width: 1.23, depth: 0.81, height: 0.775 });
  w.boxes.push({ x: 2.22, z: -1.99, w: 1.23, d: 0.81, minY: 0, maxY: 0.775 });
  w.chair(2.1, -1.16, -0.33);
  w.paper(2.26, 0.78, -1.96, -0.36);
  w.cylinder(1.92, 0.85, -2.08, 0.038, 0.142, "#a69b86");
  // Mattress, folded duvet, pillows, slatted timber headboard.
  b(3.45, 0.228, -7.42, 1.74, 0.455, 1.41, w.library.materials.timber, true);
  linen(w, 3.45, 0.502, -7.42, 1.78, 0.158, 1.44, chalk);
  linen(w, 3.17, 0.622, -7.42, 1.244, 0.142, 1.455, "#49575b");
  for (const z of [-7.74, -7.1])
    linen(w, 4.06, 0.638, z, 0.406, 0.146, 0.526, "#ccc8b6").rotation.y = 0.12;
  for (let i = 0; i < 10; i++)
    b(
      4.354,
      0.62,
      -8.06 + i * 0.144,
      0.064,
      1.13,
      0.117,
      w.library.materials.timber,
    );
  // Bedside light and a tangle of personal effects.
  cabinet(w, 3.75, -8.548, 0.59, 0.474, 0.545, w.library.materials.timber, 2);
  w.paper(3.611, 0.507, -8.493, -0.21);
  w.cylinder(3.842, 0.53, -8.55, 0.114, 0.035, iron);
  w.cylinder(3.842, 0.709, -8.55, 0.018, 0.342, iron);
  w.cylinder(3.842, 0.91, -8.55, 0.151, 0.216, warm);
  // A coiled bedside lead and an abandoned phone on the nightstand.
  b(3.619, 0.516, -8.429, 0.083, 0.016, 0.149, "#171e1f").rotation.y = -0.19;
  b(3.619, 0.526, -8.429, 0.073, 0.006, 0.124, "#3c4a4e").rotation.y = -0.19;
  w.cable(
    [
      [3.599, 0.522, -8.346],
      [3.533, 0.504, -8.286],
      [3.449, 0.344, -8.372],
      [3.509, 0.064, -8.654],
      [3.8, 0.04, -8.718],
    ],
    0.005,
    ebony,
  );
  // Bedside lamp frame interrupts the glowing fabric at the rim.
  for (const h of [0.806, 1.015])
    w.cylinder(3.842, h, -8.55, 0.154, 0.009, "#7e654b");
  const glow = new T.PointLight("#ffb269", 1.02, 2.6);
  glow.position.set(3.66, 0.887, -8.43);
  w.root.add(glow);
  w.grime(3.282, 1.565, -9.89, 2.07, 2.19, 0, "leaking003", 0.5);
  w.radiator(4.14, -8.98, -pi / 2);
  w.clutter(0.11, -9.35);
  w.light(0.45, 2.56, -1.54, "#f4dcb0", 3).angle = 0.86;
  w.light(2.53, 2.488, -3.22, "#ffe9c6", 7);
  w.light(-2.55, 2.53, -7.97, "#e9d2a9", 8);
  w.light(0.49, 2.54, -6.39, "#ebb573", 4);
}
const lensRim = new T.TorusGeometry(0.297, 0.021, 6, 40);
function machine(w, x, z, sign, index, centers) {
  const b = w.box.bind(w),
    steel = w.mat("#b6bbb1", 0.26, 0.57);
  b(x, 0.99, z, 0.906, 1.978, 0.931, "#aeb3ad", true);
  for (let i = 0; i < 2; i++) {
    const y = 0.451 + i * 0.967;
    b(x + sign * 0.465, y + 0.042, z, 0.039, 0.934, 0.89, "#d1d3c5");
    b(x + sign * 0.494, y + 0.399, z, 0.044, 0.146, 0.871, i ? mint : iron);
    for (const [off, r, h, material] of [
      [0.499, 0.333, 0.05, iron],
      [0.53, 0.312, 0.07, steel],
      [0.564, 0.26, 0.035, w.mat("#142122", 0.147, 0.45)],
      [0.583, 0.211, 0.007, "#172324"],
    ]) {
      const ring = w.cylinder(x + sign * off, y - 0.016, z, r, h, material);
      ring.rotation.z = pi / 2;
    }
    centers.push([x + sign * 0.586, y - 0.016, z, sign]);
    for (let key = 0; key < 4; key++) {
      b(
        x + sign * 0.524,
        y + 0.391,
        z + sign * (0.02 + key * 0.039),
        0.023,
        0.026,
        0.029,
        key === index % 4 ? "#d4ae60" : "#bcb9a2",
      );
      b(
        x + sign * 0.524,
        y + 0.427,
        z + sign * (0.02 + key * 0.039),
        0.003,
        0.004,
        0.026,
        "#eae7db",
      );
    }
    for (let vent = 0; vent < 5; vent++)
      b(
        x + sign * 0.489,
        y - 0.39 + vent * 0.012,
        z - 0.247,
        0.012,
        0.005,
        0.238,
        iron,
      );
    b(x + sign * 0.587, y, z + 0.282, 0.058, 0.18, 0.045, ebony);
    const rim = lensRim;
    const mesh = new T.Mesh(rim, w.mat("#b9bdb5", 0.23, 0.43));
    mesh.position.set(x + sign * 0.578, y - 0.016, z);
    mesh.rotation.y = pi / 2;
    w.root.add(mesh);
    const u = x + sign * 0.531;
    w.label(
      String(1 + index + 6 * i).padStart(2, "0"),
      u,
      y + 0.391,
      z + sign * 0.363,
      0.149,
      (sign * pi) / 2,
      iron,
    );
    b(x + sign * 0.502, y + 0.016, z - 0.341, 0.11, 0.146, 0.034, iron);
    b(x + sign * 0.522, y + 0.401, z - 0.174, 0.021, 0.087, 0.186, ebony);
    b(
      x + sign * 0.535,
      y + 0.404,
      z - 0.173,
      0.009,
      0.026,
      0.098,
      index % 3 ? "#90b9a4" : "#de7658",
    );
    w.cylinder(
      x + sign * 0.524,
      y + 0.392,
      z + 0.223,
      0.048,
      0.042,
      steel,
    ).rotation.z = pi / 2;
  }
}
function wash(w) {
  const b = w.box.bind(w);
  const centers = [];
  for (let i = 0; i < 6; i++) {
    machine(w, -3.941, -0.753 - i * 1.012, 1, i, centers);
    if (i < 4) machine(w, 3.926, -2.887 - i * 1.012, -1, i + 1, centers);
  }
  washerGlass(w, centers);
  across(w, -7.44, -4.5, 4.5, -2.24, "boiler", "#b78d36");
  const boiler = w.doors.at(-1);
  boiler.open = true;
  boiler.angle = boiler.target = 1.49;
  boiler.pivot.rotation.y = boiler.angle;
  stripe(w, -7.344, 0.995, 6.645, mint);
  w.label("STAFF   /   BOILER", -2.26, 2.356, -7.35, 1.28, 0, "#4e4633");
  for (let j = 0; j < 3; j++) {
    const x = 2.113 + j * 0.688;
    b(x, 0.778, -7.151, 0.647, 1.514, 0.327, "#686d68");
    b(x, 1.193, -6.972, 0.514, 0.259, 0.034, iron);
    b(x, 0.791, -6.966, 0.179, 0.335, 0.036, "#b5b5a8");
    b(x, 0.899, -6.938, 0.1, 0.014, 0.024, ebony);
    b(x, 0.342, -6.976, 0.466, 0.206, 0.047, ebony);
    w.boxes.push({ x, z: -7.143, w: 0.652, d: 0.381, minY: 0, maxY: 1.532 });
  }
  w.label("WASH  2.50     DRY  1.00", 1.27, 1.843, -7.34, 2.12, 0, mint);
  for (const [x, z] of [
    [-1.156, -2.48],
    [0.736, -5.07],
  ]) {
    b(x, 0.459, z, 0.82, 0.92, 2.69, mint, true);
    b(x, 0.932, z, 0.944, 0.067, 2.762, chalk);
    for (const end of [-1, 1])
      b(x, 0.81, z + end * 1.33, 0.933, 0.052, 0.07, iron);
    for (let j = 0; j < (x > 0 ? 1 : 3); j++)
      linen(
        w,
        x,
        0.988 + j * 0.051,
        z + 0.68,
        0.527,
        0.053,
        0.442,
        j % 2 ? chalk : "#75898c",
      ).rotation.y = x > 0 ? -0.4 : 0.096 * j;
    for (let j = 0; j < 3; j++) {
      if (x > 0 && j === 1) continue;
      const u = x + 0.126 * j;
      w.cylinder(
        u,
        1.073,
        z - 0.6,
        0.058,
        0.233,
        ["#315b77", "#d37b41", "#bda568"][j],
      );
      w.cylinder(u, 1.205, z - 0.6, 0.03, 0.044, iron);
      w.cylinder(u, 1.074, z - 0.6, 0.0585, 0.116, chalk);
      w.cylinder(
        u,
        1.085,
        z - 0.6,
        0.059,
        0.03,
        ["#355a78", "#a13d1a", "#576249"][j],
      );
    }
  }
  // Perforated plastic basket left on the folding counter.
  b(-1.15, 0.985, -2.534, 0.409, 0.025, 0.553, "#797665");
  for (const side of [-1, 1]) {
    for (let i = -4; i <= 4; i++)
      b(
        -1.15 + 0.205 * side,
        1.116,
        -2.534 + i * 0.062,
        0.017,
        0.274,
        0.026,
        "#89998e",
      );
    for (let i = -3; i <= 3; i++)
      b(
        -1.15 + i * 0.062,
        1.116,
        -2.534 + 0.27 * side,
        0.026,
        0.274,
        0.015,
        "#809186",
      );
    for (const y of [1, 1.086, 1.23]) {
      b(-1.15 + 0.206 * side, y, -2.534, 0.031, 0.023, 0.58, "#94a99d");
      b(-1.15, y, -2.534 + 0.27 * side, 0.414, 0.023, 0.03, "#92a69c");
    }
  }
  linen(w, -1.157, 1.161, -2.531, 0.387, 0.174, 0.466, "#666267");
  linen(w, -1.17, 1.253, -2.56, 0.37, 0.083, 0.38, "#c0b6a3").rotation.y = 0.19;
  w.prop("trash", -3.29, 0, -6.057, { height: 0.5 });
  for (let n = 0; n < 3; n++)
    w.paper(-2.802 + 0.213 * n, 0.012 + n * 0.001, -3.15 + 0.117 * n, n * 1.81);
  w.grime(0.52, 1.386, -7.31, 2.1, 2.26, 0, "leaking006", 0.33);
  w.chair(3.116, -0.855, 0.1);
  w.chair(2.48, -0.83, -0.04);
  for (const x of [1.32, 2.43, 3.54]) {
    w.cylinder(x, 0.998, -9.276, 0.45, 1.998, w.library.materials.metal);
    w.boxes.push({ x, z: -9.276, w: 0.9, d: 0.9, minY: 0, maxY: 2 });
    w.cable(
      [
        [x, 1.9, -9.28],
        [x, 2.38, -9.28],
        [x, 2.48, -9.76],
      ],
      0.053,
      iron,
    );
  }
  w.shelf(-1.55, -9.555);
  for (const x of [-2.2, 2.2])
    for (const z of [-1.5, -4.58, -6.57]) fixture(w, x, z);
  for (const [x, z] of [
    [-2.2, -1.5],
    [2.2, -4.58],
    [-2.2, -6.57],
  ])
    w.light(x, 2.54, z, "#c2e3de", z < -6 ? 2.2 : z < -3 ? 5 : 12, 1.32).angle =
      0.89;
  w.light(-2.2, 2.54, -8.55, "#ffae61", 6);
  w.prop("trash", 3.92, 0, -1.622, { height: 0.64 });
  w.grime(0.25, 1.54, -7.314, 2.2, 2, 0, "leaking003", 0.53);
}

function bed(w, x, z, side) {
  const b = w.box.bind(w);
  b(x, 0.45, z, 1.94, 0.205, 0.795, iron, true);
  linen(w, x, 0.635, z, 1.94, 0.171, 0.852, "#c7c6b9");
  linen(w, x - side * 0.209, 0.727, z, 1.42, 0.098, 0.874, "#79969d");
  linen(w, x + side * 0.712, 0.77, z, 0.411, 0.153, 0.621, "#ebe4cf");
  for (const end of [-1, 1]) {
    for (const back of [-1, 1]) {
      const u = x + 0.932 * end,
        v = z + back * 0.369;
      w.cylinder(u, 0.573, v, 0.021, 0.911, iron);
      w.cylinder(u, 0.114, v, 0.097, 0.06, ebony).rotation.x = pi / 2;
    }
    b(x + 0.932 * end, 0.902, z, 0.058, 0.281, 0.771, "#abb7b6");
  }
  const u = x - 0.802 * side;
  w.cylinder(u, 1.24, z - 0.359, 0.013, 1.68, "#bdbbb5");
  b(u, 2.04, z - 0.359, 0.345, 0.017, 0.02, chalk);
  b(u - 0.1, 1.91, z - 0.359, 0.101, 0.229, 0.061, "#c5b491");
  w.cable(
    [
      [u - 0.1, 1.8, z - 0.359],
      [u - 0.192, 1.31, z - 0.35],
      [u, 1.02, z - 0.33],
      [x, 0.812, z],
    ],
    0.006,
    "#cccbb8",
  );
}
function clinic(w) {
  const b = w.box.bind(w);
  across(w, -3.716, -4.5, 4.5, 2.19, "ward", mint, 1.35);
  w.wall(0.41, -5.74, 0.146, 4.074);
  across(w, -6.62, -4.5, 0.41, -1.56, "triage", "#45605b");
  stripe(w, -3.621, -1.49, 5.98, "#527577");
  w.label("02   /   WARD", 2.19, 2.36, -3.616, 1.27, 0, "#235157");
  w.label("URGENT CARE", -1.534, 1.896, -3.61, 1.877, 0, "#235157");
  // Protective rail, call-point housings and the duplex outlets that
  // feed the bed monitors. Keep the central ward passage clear.
  b(0.505, 1.042, -5.776, 0.048, 0.183, 3.857, "#5b8380");
  b(0.532, 1.124, -5.776, 0.022, 0.025, 3.882, "#c5c5b6");
  for (const z of [-4.38, -6.15, -7.17]) {
    b(0.52, 1.438, z, 0.064, 0.182, 0.125, chalk);
    b(0.558, 1.45, z, 0.023, 0.062, 0.065, "#9f5041");
    b(0.52, 2.035, z, 0.02, 1.013, 0.032, iron);
  }
  b(2.581, 1.093, -9.872, 3.412, 0.162, 0.055, mint);
  w.label("OBSERVATION", 1.586, 1.94, -9.863, 1.121, 0, "#285355");
  b(-1.45, 1.149, -1.874, 2.2, 0.105, 0.69, chalk);
  b(-1.45, 0.562, -1.874, 2.109, 1.109, 0.649, mint, true);
  w.paper(-1.131, 1.212, -1.826, 0.073);
  for (let i = 0; i < 11; i++)
    b(-2.388 + i * 0.184, 0.559, -1.54, 0.007, 1.084, 0.013, "#426063");
  b(-1.45, 0.112, -1.53, 2.116, 0.163, 0.039, iron);
  w.label("RECEPTION", -1.333, 0.874, -1.524, 0.836, 0, "#204547");
  const glass = w.own(
    new T.MeshStandardMaterial({
      color: "#94b4ac",
      transparent: true,
      opacity: 0.178,
      roughness: 0.17,
      metalness: 0.17,
      depthWrite: false,
    }),
  );
  for (const x of [-2.38, -1.32, -0.51])
    b(x, 1.929, -1.65, 0.038, 1.449, 0.036, "#9fa4a1");
  b(-1.438, 2.596, -1.65, 1.91, 0.046, 0.046, iron);
  b(-1.438, 1.968, -1.65, 1.862, 1.214, 0.013, glass).raycast = () => {};
  w.label("CHECK IN HERE", -1.847, 1.775, -1.63, 0.447, 0, "#bcb89e", iron);
  for (let i = 0; i < 5; i++)
    w.paper(-0.743, 1.213 + i * 0.004, -1.991, 0.15 * i);
  for (const x of [-0.68, -0.787]) {
    w.cylinder(x, 1.282, -1.714, 0.041, 0.152, "#bfbbb1");
    w.cylinder(x, 1.372, -1.714, 0.025, 0.04, "#456b80");
  }
  w.prop("laptop", -2.11, 1.208, -1.85, { width: 0.381, rotation: 0.25 });
  for (let i = 0; i < 4; i++) w.chair(3.958, -0.682 - i * 0.72, -pi / 2);
  for (const x of [-3.771, -3.139]) {
    b(x, 1.517, -3.598, 0.508, 0.733, 0.026, "#cccac0");
    for (let i = 0; i < 7; i++)
      b(
        x - 0.006,
        1.309 + i * 0.04,
        -3.581,
        0.312 + 0.073 * Math.cos(i),
        0.013,
        0.007,
        "#777e75",
      );
    w.label(
      x < -3.5 ? "WASH HANDS" : "NO VISITORS",
      x,
      1.752,
      -3.58,
      0.444,
      0,
      mint,
    );
  }
  for (const z of [-4.94, -7.17, -9.09]) {
    b(4.387, 1.401, z, 0.064, 0.221, 1.479, chalk);
    for (let n = 0; n < 4; n++)
      b(
        4.344,
        1.398,
        z - 0.55 + n * 0.212,
        0.041,
        0.102,
        0.111,
        n < 2 ? iron : "#ad5842",
      );
  }
  w.radiator(-4.17, -2.74, pi / 2);
  w.label("TRIAGE", -1.56, 2.379, -6.533, 1.159, 0, mint);
  for (const z of [-5.13, -7.21, -9.184]) bed(w, 3.389, z, 1);
  bed(w, -3.305, -5.181, -1);
  bed(w, -1.448, -9.274, 1);
  // Pleated dividers leave the inner passage clear.
  for (const z of [-6.17, -8.191]) {
    b(3.281, 2.488, z, 2.202, 0.038, 0.042, iron);
    wardDivider(w, z);
    w.boxes.push({ x: 3.732, z, w: 1.245, d: 0.114, minY: 0.388, maxY: 2.41 });
  }
  cabinet(w, -3.948, -9.602, 0.753, 1.941, 0.466, "#a3afa8", 5);
  w.prop("trash", -0.005, 0, -4.21, { height: 0.435 });
  for (let i = 0; i < 10; i++)
    w.paper(
      1.09 + Math.sin(i) * 0.6,
      0.011 + i * 0.0008,
      -4.523 - i * 0.28,
      i * 1.493,
    );
  for (const [x, z] of [
    [0.81, -1.773],
    [2.01, -4.86],
    [2.04, -7.947],
    [-1.747, -5.51],
    [-2.109, -8.321],
  ]) {
    fixture(w, x, z);
    w.light(
      x,
      2.54,
      z,
      z < -7 && x > 0 ? "#ff7348" : x < 0 ? "#c2dbbd" : "#c0e0e9",
      z < -7 ? 3 : 9,
      1.39,
    ).angle = 0.86;
  }
  w.grime(-4.38, 1.18, -5.218, 2, 2.18, pi / 2, "leaking001", 0.58);
}
function press(w) {
  const b = w.box.bind(w);
  w.wall(-1.424, -1.848, 0.15, 3.704);
  across(w, -6.55, -4.5, 0.282, -2.73, "archive", "#356452");
  w.wall(0.279, -8.27, 0.155, 3.46);
  w.shelf(-3.89, -1.294, pi / 2);
  w.shelf(-3.89, -3.763, pi / 2);
  w.shelf(-1.034, -9.424);
  w.shelf(-2.55, -9.424);
  w.desk(2.408, -9.329);
  w.chair(2.39, -8.64, 2.794);
  w.label("ARCHIVE", -2.73, 2.356, -6.465, 1.016, 0, "#295244");
  for (const x of [1.575, 3.419]) {
    const left = x - 0.685;
    b(left, 1.362, -2.734, 0.06, 0.419, 1.241, iron);
    for (let j = 0; j < 9; j++)
      b(left - 0.04, 1.438, -3.214 + j * 0.067, 0.023, 0.144, 0.021, ebony);
    b(left - 0.043, 1.39, -2.298, 0.034, 0.284, 0.32, "#b5afa2");
    w.label("RC  /  4500", left - 0.066, 1.429, -2.299, 0.277, -pi / 2, iron);
    w.label("CAUTION", x, 0.785, -1.935, 0.373, 0, "#deab46", ebony);
    for (let i = 0; i < 3; i++)
      w.cylinder(
        x - 0.468 + i * 0.105,
        0.779,
        -1.928,
        0.033,
        0.039,
        ["#812f22", "#b99848", "#295d3d"][i],
      ).rotation.x = pi / 2;
    w.cable(
      [
        [left + 0.01, 0.368, -2.128],
        [left - 0.21, 0.31, -2.55],
        [left - 0.301, 0.102, -2.963],
        [left - 0.302, 0.039, -3.69],
      ],
      0.015,
      ebony,
    );
  }
  feeder(w);
  w.label("ROWE   /   OFFSET", 2.174, 1.777, -9.88, 2.261, 0, iron);
  // Sheet feeder, ink housings, cylinders and output tray.
  for (const x of [1.575, 3.419]) {
    b(x, 0.533, -2.749, 1.32, 1.066, 1.437, w.library.materials.metal, true);
    b(x, 1.11, -2.749, 1.45, 0.116, 1.55, "#686357");
    for (const [j, col] of [
      "#337697",
      "#924662",
      "#c9aa48",
      "#1d2627",
    ].entries()) {
      const u = x - 0.483 + j * 0.327;
      b(u, 1.447, -2.75, 0.299, 0.589, 1.41, "#435051");
      b(u, 1.544, -2.034, 0.283, 0.059, 0.02, col);
      w.cylinder(u, 1.744, -2.736, 0.125, 1.33, iron).rotation.x = pi / 2;
    }
    w.boxes.push({ x, z: -2.74, w: 1.408, d: 1.49, minY: 1, maxY: 1.84 });
    b(x, 0.773, -1.995, 1.151, 0.418, 0.096, "#303b38");
    for (let j = 0; j < 5; j++)
      b(x + 0.332, 0.799 + 0.045 * j, -1.937, 0.294, 0.016, 0.014, ebony);
  }
  b(0.118, 0.46, -5.356, 2.781, 0.915, 0.783, "#67665e", true);
  b(0.118, 0.95, -5.356, 2.906, 0.085, 0.831, w.library.materials.timber);
  for (let i = 0; i < 14; i++) {
    const x = -1.056 + (i % 5) * 0.449;
    b(
      x,
      1.031 + Math.floor(i / 5) * 0.082,
      -5.305,
      0.374,
      0.08,
      0.496,
      i % 2 ? "#c0b799" : "#d0cab3",
    ).rotation.y = 0.04 * i;
    w.paper(
      0.055 + Math.sin(i * 2.75) * 0.837,
      0.009 + i * 0.0005,
      -1.34 - i * 0.197,
      i * 0.778,
    );
  }
  for (let i = 0; i < 5; i++) {
    const z = -5.505 - i * 0.59;
    w.cylinder(4.093, 0.529, z, 0.253, 1.058, "#a6a08a");
    w.cylinder(4.093, 1.062, z, 0.052, 0.008, "#483425");
    b(
      3.833,
      0.61,
      z,
      0.007,
      0.218,
      0.149,
      i === 2 ? "#be9c54" : chalk,
    ).rotation.x = 0.083 * i;
    for (let j = 0; j < 6; j++)
      b(
        3.828,
        0.572 + j * 0.016,
        z,
        0.004,
        0.008,
        0.087 + 0.018 * Math.sin(j),
        iron,
      ).rotation.x = 0.083 * i;
    for (const y of [0.18, 0.84])
      w.cylinder(4.093, y, z, 0.254, 0.034, "#786a50");
    w.boxes.push({ x: 4.093, z, w: 0.5, d: 0.505, minY: 0, maxY: 1.058 });
  }
  // Print registration samples with a strip of ink drawdowns pinned
  // behind the cutter, beside the archive door.
  for (let j = 0; j < 3; j++) {
    const x = -1.607 + 0.43 * j;
    b(x, 1.75, -6.45, 0.393, 0.546, 0.013, j === 1 ? "#c4b8a2" : "#dfdac3");
    b(x, 1.979, -6.438, 0.235, 0.034, 0.012, ebony);
    for (const [k, col] of [
      "#167587",
      "#a4486b",
      "#bcc15a",
      "#292a24",
    ].entries())
      b(x - 0.137 + k * 0.09, 1.826, -6.438, 0.084, 0.142, 0.008, col);
    for (let k = 0; k < 6; k++)
      b(
        x - 0.021,
        1.718 - k * 0.031,
        -6.438,
        0.241 - k * 0.015,
        0.009,
        0.007,
        iron,
      );
  }
  for (const x of [-0.988, 1.36, 3.78])
    w.cable(
      [
        [x, 2.556, -0.25],
        [x, 2.542, -5],
        [x, 2.548, -9.852],
      ],
      0.039,
      iron,
    );
  for (const [x, z] of [
    [-0.41, -2.377],
    [2.845, -5.346],
    [-2.731, -5.278],
    [-2.099, -8.421],
    [1.561, -8.641],
  ]) {
    fixture(w, x, z);
    w.light(
      x,
      2.54,
      z,
      x > 0 ? "#ffcc88" : "#d9e4db",
      z < -4 ? 4.5 : 11,
      1.349,
    ).angle = 0.84;
  }
}
// Tile joins and panel seams share the measured UVs on the worn PBR surface.
export function buildingSurface(w, material, step, colour, roughness) {
  const m = w.own(material.clone());
  m.color.set(colour);
  m.roughness = roughness;
  m.customProgramCacheKey = () => "field-tiles" + step;
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      `
 #include <map_fragment>
 #ifdef USE_MAP
 vec2 cell=vMapUv*(2.0/${step.toFixed(2)});
 vec2 tileEdge=abs(fract(cell)-.5);
 float seam=max(tileEdge.x,tileEdge.y);
 float alias=max(fwidth(seam),.001);
 float hue=fract(sin(dot(floor(cell),vec2(15.142,47.23)))*1124.37);
 diffuseColor.rgb*=vec3(.89+hue*.15,.93+hue*.12,.95+hue*.09);
 diffuseColor.rgb*=1.-.58*smoothstep(.491-alias*.42,.494+alias*.42,seam)*(1.-smoothstep(.02,.18,alias));
 #endif
 `,
    );
  };
  return m;
}
import { nightRooms } from "./night-rooms.js";
export function contractInterior(w, job) {
  const { location: id } = job;
  ({ flat, market, clinic, wash, press, ...nightRooms })[id](w, {
    across,
    cabinet,
  });
}
