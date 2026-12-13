import * as T from "three";
import { linen } from "./finishes.js";
const iron = "#474c49",
  dark = "#1c2020",
  cream = "#c4bba1",
  red = "#722f2d",
  brass = "#a88b56";
const pi = Math.PI;
function lit(w, color, gain = 1) {
  return w.own(
    new T.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: gain,
    }),
  );
}
function tag(w, text, x, y, z, width, rotation = 0, color = dark) {
  const label = w.label(text, x, y, z, width, rotation, color, cream);
  label.material.emissiveMap = label.material.map;
  label.material.emissive.set(0xffffff);
  label.material.emissiveIntensity = 0.21;
}
function bags(w, x, z, n, lift = 0) {
  for (let i = 0; i < n; i++) {
    const y = lift + 0.17 + i * 0.34;
    w.box(x, y, z, 0.64, 0.335, 0.51, i % 2 ? "#826847" : "#9a855f", true);
    w.box(x, y, z, 0.073, 0.34, 0.515, "#b19870");
    w.box(x - 0.169, y + 0.021, z + 0.258, 0.172, 0.076, 0.005, cream);
    for (let j = 0; j < 8; j++)
      w.box(
        x - 0.211 + 0.01 * j,
        y + 0.023,
        z + 0.263,
        0.003 + (j % 2) * 0.003,
        0.051,
        0.004,
        dark,
      );
  }
}
function motel(w, { cabinet }) {
  const m = w.library.materials,
    b = w.box.bind(w);
  const glow = lit(w, "#ffbe76", 1.26);
  for (const s of [-1, 1]) {
    const x = s * 1.026;
    w.wall(2.729 * s, -4.86, 3.31, 0.143);
    for (const [j, z] of [-2.35, -7.22].entries()) {
      const n = 101 + j * 2 + (s === 1 ? 1 : 0);
      const lo = j ? -9.96 : -4.86,
        hi = j ? -4.86 : -0.095;
      for (const [start, end] of [
        [lo, z - 0.571],
        [z + 0.571, hi],
      ]) {
        const c = (start + end) / 2;
        w.wall(x, c, 0.139, end - start);
        for (const [y, h, depth, col] of [
          [0.47, 0.94, 0.016, "#513934"],
          [0.953, 0.063, 0.05, brass],
          [0.083, 0.145, 0.042, dark],
        ])
          b(x - s * 0.078, y, c, depth, h, end - start, col);
      }
      const d = w.doorway(x, z + 0.571, "x", 1.142, "room " + n, "#643c31");
      if (n === 101 || n === 103 || n === 104) {
        d.angle = d.target = d.base - s * 1.44;
        d.pivot.rotation.y = d.angle;
        d.open = true;
      }
      tag(w, String(n), x - s * 0.084, 1.54, z + 0.866, 0.46, (-s * pi) / 2);
      for (let i = 0; i < 2; i++)
        b(
          x - s * 0.101,
          1.2 + i * 0.081,
          z + 0.85,
          0.012,
          0.049,
          0.42,
          "#b59b4d",
        ).rotation.x = 0.14;
      // Cut quarantine strips remain attached to the jambs.
      for (const k of [-1, 1]) {
        const a = s * k * 0.28;
        b(
          x - s * 0.086,
          1.203 + a * 0.16,
          z + k * 0.594,
          0.034,
          0.068,
          0.273,
          "#c0a451",
        ).rotation.x = a;
        for (let q = -1; q < 2; q++)
          b(
            x - s * 0.11,
            1.203 + a * 0.16 - a * q * 0.079,
            z + k * 0.594 + q * 0.079,
            0.006,
            0.066,
            0.033,
            dark,
          ).rotation.x = a + 0.44;
      }
      const bx = s * 3.42,
        bz = z + 1.24;
      b(bx, 0.179, bz, 1.75, 0.358, 1.29, m.wood, true);
      b(4.335 * s, 0.723, bz, 0.078, 0.835, 1.49, "#53352a");
      linen(w, bx, 0.451, bz, 1.77, 0.222, 1.31, "#aa9e85");
      linen(
        w,
        bx + 0.52 * s,
        0.637,
        bz,
        0.48,
        0.151,
        0.89,
        "#d2c6ac",
        0.13 * s,
      );
      linen(
        w,
        bx - 0.22 * s,
        0.601,
        bz + 0.057,
        1.04,
        0.105,
        1.312,
        n === 104 ? "#674640" : "#726752",
        0.04 * s,
      );
      cabinet(w, 3.94 * s, z + 0.12, 0.61, 0.596, 0.652, "#4f3929", 2);
      w.cylinder(3.94 * s, 0.798, z + 0.12, 0.022, 0.41, brass);
      w.cylinder(
        3.94 * s,
        1.016,
        z + 0.12,
        0.162,
        0.228,
        n === 104 || n === 101 ? glow : cream,
      );
      if (n !== 104) {
        cabinet(w, s * 2.94, z - 1.917, 1.367, 0.706, 0.65, "#504434", 3);
        b(s * 2.94, 1.06, z - 1.9, 0.83, 0.62, 0.421, dark);
        b(
          s * 2.88,
          1.065,
          z - 1.681,
          0.635,
          0.47,
          0.031,
          n === 103 ? lit(w, "#798e93", 0.66) : "#272f2e",
        );
        for (let i = 0; i < 6; i++)
          b(
            s * 2.88,
            1.202 - i * 0.064,
            z - 1.661,
            0.623,
            0.007,
            0.01,
            "#353c39",
          );
      }
      if (n === 103) {
        const scan = b(
          s * 2.88,
          1.08,
          z - 1.655,
          0.61,
          0.014,
          0.007,
          lit(w, "#bad4cc", 0.46),
        );
        scan.castShadow = false;
        w.machine = {
          origin: scan.position.clone(),
          update(t, load, reduced) {
            scan.position.y = reduced ? 1.03 : 0.846 + 0.426 * ((t * 0.37) % 1);
            scan.material.emissiveIntensity = 0.62 * load;
          },
        };
      }
      // Grille beneath a discoloured wall unit, abandoned towels and luggage.
      b(s * 4.301, 2.1, z - 0.71, 0.19, 0.391, 1.16, "#a9a187");
      for (let j = 0; j < 5; j++)
        b(s * 4.198, 1.976 + j * 0.029, z - 0.71, 0.023, 0.014, 1.081, iron);
      if (n === 104 || n === 102) {
        linen(w, s * 2.97, 0.035, z - 0.57, 0.61, 0.055, 0.424, cream, 0.461);
        linen(
          w,
          s * 2.811,
          0.049,
          z - 0.517,
          0.42,
          0.057,
          0.28,
          "#af9e83",
          0.23,
        );
        w.paper(s * 2.84, 0.013, z - 0.96, 0.541);
      }
      if (n === 101 || n === 104) {
        linen(w, s * 2.274, 0.298, z + 1.499, 0.348, 0.59, 0.658, "#312725");
        for (const k of [-1, 1])
          b(
            s * 2.274,
            0.302,
            z + 1.499 + k * 0.195,
            0.354,
            0.592,
            0.039,
            "#775d3d",
          );
        b(s * 2.274, 0.619, z + 1.499, 0.056, 0.046, 0.188, dark);
      }
      w.paper(s * 2.26, 0.012, z - 0.48, 0.714 * s);
      w.grime(4.38 * s, 1.35, z, 2.05, 2.51, (-s * pi) / 2, "leaking003", 0.54);
    }
  }
  b(0, 0.007, -4.93, 1.55, 0.012, 9.79, "#41282a");
  for (const s of [-1, 1])
    b(s * 0.692, 0.015, -4.93, 0.028, 0.005, 9.75, "#86644a");
  for (let i = 0; i < 42; i++)
    b(0, 0.016, -0.242 - i * 0.228, 0.112, 0.003, 0.112, "#684741").rotation.y =
      pi / 4;
  tag(w, "NO EXIT", 0, 1.56, -9.89, 0.84, 0, red);
  w.prop("trash", 0.65, 0, -9.51, { height: 0.57 });
  w.light(0, 2.519, -2.23, "#ffce87", 8, 0.78);
  w.light(0, 2.52, -8.08, "#8dc3bd", 5.6, 1.1);
  w.light(3.31, 2.54, -6.65, "#ffbc74", 6, 0.48);
  w.light(-3.2, 2.46, -2.56, "#94bdb2", 5, 0.62);
}
function diner(w, { across, cabinet }) {
  const b = w.box.bind(w),
    m = w.library.materials;
  across(w, -6.84, -4.44, 4.44, -2.59, "cold store", "#296350");
  b(-2.025, 0.527, -3.2, 0.784, 1.054, 4.66, "#30605b", true);
  b(-2.025, 1.096, -3.2, 0.963, 0.09, 4.79, cream);
  for (const h of [0.12, 0.78, 0.86, 1.04])
    b(-1.62, h, -3.2, 0.051, 0.039, 4.68, m.metal);
  for (let i = 0; i < 5; i++) {
    const z = -1.22 - i * 0.827;
    w.cylinder(-1.076, 0.398, z, 0.05, 0.78, m.metal);
    w.cylinder(-1.076, 0.041, z, 0.21, 0.083, iron);
    w.cylinder(-1.076, 0.823, z, 0.219, 0.128, red);
    w.boxes.push({ x: -1.076, z, w: 0.41, d: 0.41, minY: 0, maxY: 0.88 });
    w.cylinder(-1.91, 1.148, z, 0.131, 0.012, "#bfbca9");
    w.cylinder(-1.87, 1.213, z + 0.221, 0.038, 0.134, i % 2 ? red : brass);
  }
  for (let i = 0; i < 3; i++) {
    const z = -1.32 - 1.95 * i;
    for (const s of [-1, 1]) {
      b(2.92, 0.201, z + 0.651 * s, 2.25, 0.402, 0.518, dark, true);
      linen(w, 2.92, 0.45, z + 0.651 * s, 2.25, 0.145, 0.51, red);
      linen(w, 2.92, 0.783, z + 0.859 * s, 2.25, 0.756, 0.116, red);
    }
    b(2.92, 0.389, z, 0.423, 0.778, 0.42, iron, true);
    b(2.92, 0.794, z, 1.79, 0.062, 0.686, cream, true);
    w.paper(2.511, 0.831, z, 0.103);
    for (let j = 0; j < 3; j++)
      w.cylinder(
        3.51 - j * 0.128,
        0.914,
        z,
        0.042,
        0.18,
        [red, cream, brass][j],
      );
    w.prop("pendant", 2.92, 1.791, z, { height: 0.881 });
  }
  for (let i = 0; i < 3; i++)
    cabinet(w, -3.92, -1.46 - i * 1.81, 0.804, 0.88, 1.73, m.metal, 2);
  b(1.217, 1.329, -6.731, 2.62, 1.43, 0.064, dark);
  for (const [i, t] of [
    "BLUEBIRD",
    "BREAKFAST    4.95",
    "COFFEE    1.20",
  ].entries())
    tag(w, t, 1.22, 1.774 - i * 0.43, -6.683, 1.41);
  // The clock from Kit’s story has a sticking second hand.
  const cx = 3.4,
    cy = 1.87;
  for (const [z, r, col] of [
    [-6.722, 0.301, red],
    [-6.693, 0.271, cream],
  ])
    w.cylinder(cx, cy, z, r, 0.053, col).rotation.x = pi / 2;
  for (let i = 0; i < 12; i++) {
    const a = (i * pi) / 6;
    b(
      cx + 0.221 * Math.sin(a),
      cy + 0.221 * Math.cos(a),
      -6.659,
      0.014,
      0.047,
      0.014,
      dark,
    ).rotation.z = -a;
  }
  b(cx - 0.084, cy + 0.028, -6.646, 0.177, 0.024, 0.013, dark).rotation.z =
    -0.32;
  b(cx + 0.031, cy + 0.088, -6.645, 0.018, 0.195, 0.014, dark).rotation.z =
    -0.36;
  const second = b(cx, cy, -6.629, 0.009, 0.407, 0.009, red);
  second.castShadow = false;
  w.machine = {
    origin: second.position.clone(),
    update(t, load, reduced) {
      second.rotation.z = reduced
        ? 0.43
        : (-pi / 30) * ((Math.floor(t) % 11) + 0.13 * Math.sin(24 * t));
    },
  };
  b(-3.874, 2.12, -3.28, 1.01, 0.442, 2.15, m.metal);
  b(-3.92, 2.496, -3.28, 0.539, 0.42, 0.86, iron);
  for (let i = 0; i < 7; i++)
    w.cylinder(-2.021, 1.158 + 0.023 * i, -5.099, 0.157, 0.021, cream);
  for (let i = 0; i < 3; i++)
    w.paper(-0.247 + 0.22 * i, 0.011, -4.699 + 0.43 * i, i * 1.42);
  tag(w, "COLD STORE", -2.59, 2.55, -6.733, 0.81);
  w.shelf(0.43, -9.51);
  w.shelf(2, -9.51);
  bags(w, -4, -7.82, 2);
  w.light(0.25, 2.54, -1.77, "#cee9d8", 10, 1.45);
  w.light(2.91, 1.79, -3.27, "#ffb475", 6, 0.38);
  w.light(-2, 2.48, -5.39, "#ffca85", 7, 0.66);
  w.light(-1.34, 2.45, -8.86, "#aeddd9", 7, 1.19);
}
function storage(w) {
  const b = w.box.bind(w),
    m = w.library.materials;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const z = -1.34 - 2.32 * i,
        x = s * 3.36;
      if (!(s === 1 && i === 3)) {
        b(x + s * 0.371, 1.254, z, 0.767, 2.508, 2.258, m.metal, true);
        b(x, 1.087, z, 0.091, 2.17, 2.143, "#8c4626");
        for (let j = 0; j < 22; j++)
          b(x - s * 0.051, 0.1 + j * 0.094, z, 0.027, 0.019, 2.154, "#63321f");
        b(x - s * 0.075, 0.776, z, 0.051, 0.169, 0.36, iron);
        w.cylinder(x - s * 0.108, 0.687, z, 0.049, 0.12, brass);
      }
      b(x, 1.24, z + 1.126, 0.22, 2.48, 0.14, iron, true);
      tag(
        w,
        String(32 + i * 2 + (s === 1 ? 1 : 0)),
        x - s * 0.129,
        2.28,
        z,
        0.681,
        (-s * pi) / 2,
      );
    }
  }
  for (const [j, z] of [-3.21, -6.38].entries()) {
    const x = j ? -0.5 : 0.52;
    b(x, 0.083, z, 1.73, 0.165, 2.18, "#694e34", true);
    for (let i = 0; i < 3; i++)
      for (const k of [-1, 1])
        bags(w, x + 0.341 * k, z + 0.65 * (i - 1), 2 + ((i + j) % 4), 0.2);
    for (let i = 0; i < 4; i++)
      b(x, 0.179, z - 0.81 + 0.42 * i, 1.602, 0.045, 0.16, "#75583a");
  }
  for (const x of [-1.32, 1.32]) b(x, 0.004, -5, 0.043, 0.008, 9.88, "#a9782e");
  for (const z of [-2, -5.4, -8.45]) {
    b(0, 2.49, z, 8.88, 0.16, 0.149, m.metal);
    w.light(
      z === -2 ? -1.49 : 1.6,
      2.38,
      z,
      "#ffd49c",
      z === -5.4 ? 3 : 10,
      1.41,
    );
  }
  for (const s of [-1, 1]) {
    const x = s * 2.841;
    for (const y of [2.26, 2.35]) b(x, y, -5, 0.046, 0.052, 9.82, m.metal);
    for (let k = 0; k < 6; k++)
      b(x, 2.386, -0.811 - k * 1.57, 0.082, 0.364, 0.049, iron);
  }
  for (let i = 0; i < 5; i++)
    w.paper(
      1.38 + i * 0.179,
      0.009,
      -7.461 + 0.401 * Math.sin(i * 2.31),
      i * 0.748,
    );
  w.shelf(-2.39, -9.54);
  bags(w, -0.49, -9.52, 3);
  tag(w, "39", 3.68, 1.77, -9.87, 0.923, 0, "#853b23");
}
function chapel(w, { across }) {
  const b = w.box.bind(w),
    wood = "#463026",
    m = w.library.materials;
  across(w, -7.14, -4.44, 4.44, -3.166, "preparation", "#46302c");
  const prep = w.doors.at(-1);
  prep.angle = prep.target = 1.47;
  prep.pivot.rotation.y = prep.angle;
  prep.open = true;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const z = -2.236 - i * 1.055,
        x = 1.873 * s;
      b(x, 0.464, z, 2.084, 0.109, 0.5, wood, true);
      b(x, 0.712, z + 0.225, 2.08, 0.545, 0.087, m.wood).rotation.x = 0.12;
      for (const dx of [-0.948, 0.948])
        b(x + dx, 0.27, z, 0.097, 0.54, 0.45, wood, true);
      b(x, 0.994, z + 0.251, 2.137, 0.044, 0.108, wood);
      if (i % 2) w.paper(x + 0.224, 0.525, z, 0.13);
    }
    for (let i = 0; i < 22; i++)
      b(
        s * 4.32,
        1.282,
        -0.36 - i * 0.303,
        0.194,
        2.56,
        0.19,
        i % 2 ? "#43282d" : "#342023",
      );
    const x = 1.717 * s;
    w.cylinder(x, 0.342, -6.477, 0.14, 0.685, brass);
    for (let i = 0; i < 21; i++) {
      const dx = Math.cos(i * 2.4) * 0.209,
        dz = Math.sin(i * 2.4) * 0.195;
      const h = 1.09 + 0.154 * Math.cos(i);
      b(
        x + dx / 2,
        0.824,
        -6.477 + dz / 2,
        0.018,
        0.479,
        0.018,
        "#3d533a",
      ).rotation.z = -dx * 2;
      w.cylinder(
        x + dx,
        h,
        -6.477 + dz,
        0.077,
        0.112,
        i % 4 ? cream : "#864946",
      ).rotation.x = i * 0.64;
    }
  }
  b(0, 0.018, -3.51, 1.52, 0.021, 6.88, "#591d25");
  b(0, 0.369, -6.464, 1.56, 0.738, 0.526, dark, true);
  for (const [i, width] of [2.06, 1.96, 2.1, 1.98].entries())
    b(0, 0.79 + 0.098 * i, -6.464, width, 0.103, 0.629, i === 2 ? brass : wood);
  for (let i = -1; i <= 1; i++)
    b(i * 0.671, 0.874, -6.132, 0.248, 0.054, 0.05, brass);
  const flame = lit(w, "#ffbc63", 2.81);
  for (const s of [-1, 1]) {
    for (const [i, h] of [0.73, 0.57, 0.814].entries()) {
      const x = s * (2.15 + i * 0.142),
        z = -6.532 + 0.087 * Math.sin(1.71 * i);
      w.cylinder(x, h * 0.5, z, 0.026, h, brass);
      w.cylinder(x, 0.026, z, 0.083, 0.052, brass);
      w.cylinder(x, h + 0.104, z, 0.055, 0.212, cream);
      w.cylinder(x, h + 0.236, z, 0.012, 0.05, flame);
    }
    for (let i = 0; i < 3; i++)
      w.paper(
        s * (0.483 + 0.127 * i),
        0.034,
        -4.29 + s * 0.622 + 0.331 * i,
        i * 1.54,
      );
  }
  w.machine = {
    origin: new T.Vector3(2.15, 0.91, -6.532),
    update(t, load, reduced) {
      flame.emissiveIntensity = reduced
        ? 2.79
        : 2.91 + 0.35 * Math.sin(t * 5) + 0.21 * Math.cos(t * 17);
    },
  };
  w.desk(1.25, -9.31);
  w.shelf(-0.44, -9.46);
  for (const z of [-1.94, -4.96])
    w.prop("pendant", 0, 1.966, z, { height: 0.71 });
  w.light(0, 1.964, -1.94, "#ffd397", 5, 0.31);
  w.light(0, 1.964, -4.96, "#ffa767", 6, 0.31);
  w.light(-2.12, 2.45, -8.26, "#bcd9dc", 8, 1.3);
}
function studio(w, { across }) {
  const b = w.box.bind(w),
    m = w.library.materials,
    led = lit(w, "#f34627", 1.9);
  across(w, -6.64, -4.44, 4.44, 2.56, "vocal booth", red);
  w.sofa(-3.73, -2.62, pi / 2);
  w.shelf(-1.98, -0.51);
  for (const s of [-1, 1])
    for (let i = 0; i < 32; i++)
      b(
        s * 4.29,
        1.63,
        -0.61 - i * 0.178,
        0.184,
        1.885,
        0.108,
        i % 4 ? dark : "#5d4a37",
      );
  b(-0.35, 1.65, -6.526, 4.16, 1.28, 0.148, "#373536");
  b(-0.35, 1.65, -6.422, 3.95, 1.104, 0.07, "#182428");
  for (let i = 0; i < 7; i++)
    b(-0.35, 2.038 - i * 0.12, -6.38, 3.95, 0.018, 0.013, "#313537");
  tag(w, "ON AIR", -0.351, 2.438, -6.361, 0.832, 0, red);
  b(-0.44, 0.4, -4.52, 3.474, 0.802, 1.17, m.wood, true);
  b(-0.44, 0.865, -4.52, 3.49, 0.138, 1.21, iron);
  for (let i = 0; i < 26; i++) {
    const x = -1.67 + 0.098 * i;
    b(x, 0.942, -4.32, 0.024, 0.016, 0.437, dark);
    b(
      x,
      0.962,
      -4.32 + 0.152 * Math.sin(i * 8.1),
      0.071,
      0.039,
      0.049,
      i % 6 === 0 ? red : cream,
    );
    for (let j = 0; j < 4; j++)
      w.cylinder(
        x,
        0.964,
        -4.64 - 0.098 * j,
        0.024,
        0.054,
        j === 0 && i % 3 ? led : dark,
      );
  }
  for (const x of [-1.906, 1.01]) {
    b(x, 1.244, -4.849, 0.413, 0.62, 0.432, dark);
    for (const h of [1.137, 1.406])
      w.cylinder(
        x,
        h,
        -4.619,
        h > 1.2 ? 0.052 : 0.133,
        0.052,
        iron,
      ).rotation.x = pi / 2;
  }
  w.chair(-0.834, -3.416, 0.49);
  const meter = lit(w, "#91cead", 0.73);
  b(-0.271, 1.168, -5.035, 0.084, 0.464, 0.088, iron);
  b(-0.271, 1.404, -4.995, 1.336, 0.553, 0.104, dark);
  b(-0.271, 1.404, -4.937, 1.258, 0.479, 0.019, "#172624");
  for (let i = 0; i < 39; i++)
    b(
      -0.854 + i * 0.03,
      1.411,
      -4.922,
      0.018,
      0.049 + 0.286 * Math.pow(Math.sin(57.1 * i) * Math.cos(0.223 * i), 2),
      0.008,
      meter,
    );
  const cursor = b(-0.815, 1.413, -4.916, 0.009, 0.404, 0.009, led);
  cursor.castShadow = false;
  w.machine = {
    origin: cursor.position.clone(),
    update(t, load, reduced) {
      cursor.position.x = reduced ? -0.286 : -0.862 + 1.184 * ((t * 0.219) % 1);
      meter.emissiveIntensity = 0.73 * load;
    },
  };
  for (let i = 0; i < 2; i++) {
    const x = -1.939 + 0.551 * i;
    w.cylinder(x, 0.047, -6.033, 0.24, 0.055, iron);
    w.cylinder(x, 0.081, -6.033, 0.081, 0.057, dark);
  }
  w.paper(-1.653, 0.011, -5.708, 0.46);
  w.cylinder(1.09, 0.79, -8.625, 0.022, 1.58, iron);
  w.cylinder(1.09, 0.045, -8.625, 0.27, 0.057, dark);
  w.cylinder(1.09, 1.62, -8.625, 0.073, 0.274, m.metal);
  w.light(0.33, 2.48, -3.583, "#c1ddf5", 7, 0.56);
  w.light(2.55, 2.48, -5.405, "#ff7049", 5, 0.61);
  w.light(0.97, 2.49, -8.31, "#ffcc89", 6, 0.65);
}
function pool(w, { across }) {
  const b = w.box.bind(w),
    m = w.library.materials,
    blue = "#315d70";
  across(w, -6.52, -4.44, 4.44, -2.46, "showers", "#c1c9bc");
  for (const x of [-0.74, 1.31]) {
    b(x, 1, -3.62, 0.56, 2, 3.24, m.metal, true);
    for (const s of [-1, 1])
      for (let i = 0; i < 8; i++) {
        const z = -2.203 - i * 0.404;
        const dx = x + 0.293 * s;
        b(dx, 1.046, z, 0.043, 1.866, 0.389, i % 5 ? blue : "#617779");
        for (let j = 0; j < 5; j++)
          b(dx + s * 0.027, 1.822 - j * 0.045, z, 0.018, 0.016, 0.249, dark);
        b(dx + s * 0.045, 1.118, z + 0.126, 0.068, 0.139, 0.05, iron);
        b(dx + s * 0.029, 1.467, z, 0.02, 0.081, 0.184, cream);
      }
  }
  for (const s of [-1, 1]) {
    b(3.838 * s, 0.46, -3.41, 0.64, 0.078, 4.73, "#907453", true);
    for (let k = 0; k < 3; k++)
      b(3.838 * s, 0.223, -1.28 - k * 2.15, 0.53, 0.446, 0.062, iron, true);
    for (let i = 0; i < 2; i++)
      linen(
        w,
        3.844 * s,
        0.57,
        -2.76 - i * 0.18,
        0.46,
        0.129,
        0.631,
        i ? cream : blue,
        0.18 * i,
      );
  }
  for (let i = -3; i <= 3; i++) {
    const x = i * 1.216;
    b(x, 1.12, -9.801, 0.052, 2.24, 0.052, m.metal);
    w.cylinder(x, 2.08, -9.636, 0.089, 0.296, iron).rotation.x = pi / 2;
    w.cylinder(x, 1.11, -9.731, 0.085, 0.112, "#677675").rotation.x = pi / 2;
    for (let j = 0; j < 5; j++)
      b(x + 0.011, 0.012, -9.322 + j * 0.042, 0.186, 0.016, 0.013, dark);
  }
  for (const s of [-1, 1]) {
    b(s * 4.208, 2.334, -4.962, 0.082, 0.093, 9.63, m.metal);
    for (let i = 0; i < 6; i++)
      b(s * 4.298, 2.334, -1.236 - i * 1.62, 0.217, 0.151, 0.046, iron);
    b(s * 3.71, 1.81, -6.393, 0.832, 0.036, 0.033, m.metal);
    w.grime(
      4.393 * s,
      1.24,
      -4.998,
      2.06,
      2.46,
      (-s * pi) / 2,
      "leaking003",
      0.63,
    );
  }
  linen(w, 3.04, 0.032, -4.84, 0.57, 0.049, 0.336, "#ada68d", 0.261);
  linen(w, 3.134, 0.042, -4.72, 0.394, 0.055, 0.47, blue, 0.783);
  const drip = w.cylinder(
    -1.216,
    2,
    -9.495,
    0.008,
    0.061,
    lit(w, "#98bcc2", 0.3),
  );
  drip.castShadow = false;
  w.machine = {
    origin: drip.position.clone(),
    update(t, load, reduced) {
      const age = t % 1.831;
      drip.visible = !reduced && age < 0.633;
      drip.position.y = 2.01 - 4.9 * age * age;
    },
  };
  tag(w, "SHOWERS", -2.46, 2.503, -6.381, 1.11, 0, blue);
  w.light(-2.38, 2.47, -2.72, "#c3f3ff", 9, 1.4);
  w.light(2.6, 2.47, -4.97, "#7cc6d4", 6, 1.33);
  w.light(0.75, 2.47, -8.35, "#bfe3bf", 9, 1.13);
}
export const nightRooms = { motel, diner, storage, chapel, studio, pool };
