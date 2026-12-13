import * as T from "three";

const ink = "#222b2a",
  aluminium = "#888c86",
  bone = "#c0bda7",
  yellow = "#b88737",
  iron = "#404744";
const streets = {
  flat: {
    park: -0.42,
    person: "worker",
    x: 1.61,
    z: 1.47,
    sky: "#373841",
    moon: "#afc4e0",
    angle: -5,
    intensity: 0.82,
    mist: 0.037,
    width: 3.36,
    height: 9,
    wall: "brick",
    door: "#5d3730",
    build: wick,
  },
  market: {
    park: -0.92,
    person: "contact",
    x: 1.96,
    z: 1.98,
    sky: "#344349",
    moon: "#b4d5cd",
    angle: 7,
    intensity: 0.85,
    mist: 0.048,
    width: 5.5,
    height: 2.06,
    wall: "damaged",
    door: "#30453c",
    build: northway,
  },
  wash: {
    park: 1.08,
    person: "resident",
    x: -1.67,
    z: 2.27,
    sky: "#3a5262",
    moon: "#adc9dd",
    angle: -8,
    intensity: 1.16,
    mist: 0.055,
    width: 4.37,
    height: 4.9,
    wall: "brick",
    door: "#235458",
    build: rinse,
  },
  clinic: {
    park: 0.59,
    person: "female",
    x: -1.84,
    z: 1.81,
    sky: "#394458",
    moon: "#bccdd7",
    angle: 3,
    intensity: 1.18,
    mist: 0.034,
    width: 5.1,
    height: 2.86,
    wall: "concrete",
    door: "#407076",
    build: anne,
  },
  press: {
    park: -1.29,
    person: "contact",
    x: 1.82,
    z: 1.64,
    sky: "#4f4943",
    moon: "#cec6b2",
    angle: -10,
    intensity: 0.97,
    mist: 0.043,
    width: 4.88,
    height: 6.6,
    wall: "metal",
    door: "#743b30",
    build: rowe,
  },
};

function luminous(w, color, power) {
  return w.own(
    new T.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: power,
      roughness: 0.37,
    }),
  );
}
// Hand-painted shop fascia. The surrounding extrusion, end caps and rain
// streaks are separate so raking light still catches the lip.
function sign(w, text, x, y, z, width, height, bg, fg, font, lit = 0) {
  w.box(x, y, z - 0.067, width + 0.054, height + 0.055, 0.128, ink);
  const m = w.label(text, x, y, z, width, 0, bg, fg);
  m.scale.y = (height * 3) / width;
  const tex = m.material.map,
    ctx = tex.image.getContext("2d");
  ctx.globalAlpha = 1;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 768, 256);
  ctx.fillStyle = fg;
  ctx.font = font;
  ctx.globalAlpha = 0.94;
  ctx.fillText(text, 384, 138, 705);
  for (let j = 0; j < 70; j++) {
    ctx.globalAlpha = 0.022 + 0.009 * (j % 6);
    ctx.fillStyle = j % 2 ? "#ffebd7" : "#11150e";
    ctx.fillRect((j * 191) % 768, 0, 1 + (j % 7), 24 + ((j * 131) % 232));
  }
  if (lit) {
    m.material.emissiveMap = tex;
    m.material.emissive.set(0xffffff);
    m.material.emissiveIntensity = lit;
  }
}
function pane(w, x, y, width, height, finish, z = 0.23) {
  w.box(x, y, z - 0.052, width + 0.078, height + 0.08, 0.11, ink);
  w.box(x, y, z + 0.01, width, height, 0.03, finish);
  for (const side of [-1, 1])
    w.box(
      x,
      y + side * height * 0.5,
      z + 0.055,
      width + 0.1,
      0.046,
      side < 0 ? 0.186 : 0.07,
      iron,
    );
  w.box(x, y + height * 0.25, z + 0.045, width, 0.032, 0.04, ink);
}
function lamp(w, x, y, z, color, strength, size, toX, toZ) {
  const light = (w.streetLamp = w.light(x, y, z, color, strength, size));
  light.target.position.set(toX, 0.86, toZ);
  light.angle = 0.98;
}
function stripes(w, x, z, length, count, color) {
  for (let j = 0; j < count; j++)
    w.box(x, 0.003, z + j * 0.31, length, 0.004, 0.057, color).rotation.y =
      -0.37;
}
function pipe(w, x, top, z = 0.28) {
  w.cylinder(x, top / 2, z, 0.05, top, iron);
  for (let y = 0.33; y < top; y += 1.51)
    w.cylinder(x, y, z, 0.067, 0.067, aluminium);
}

// The street, trim and night lighting are authored per address.
const nightStreets = {
  motel: [
    -0.73,
    "female",
    1.79,
    1.78,
    "#403b4d",
    "#b5bfe3",
    4.26,
    6.34,
    "damaged",
    "#753331",
    "SUNDOWN  •  MOTEL",
    "#ff7849",
  ],
  diner: [
    0.83,
    "resident",
    -1.92,
    1.72,
    "#3c5254",
    "#b8dbd5",
    4.58,
    2.84,
    "brick",
    "#396458",
    "BLUEBIRD    /    24 HR",
    "#89efe1",
  ],
  storage: [
    -1.04,
    "resident",
    1.85,
    2.1,
    "#353a43",
    "#d2dae9",
    3.84,
    5.12,
    "metal",
    "#934423",
    "KEEL   SELF STORAGE",
    "#ffb552",
  ],
  chapel: [
    0.32,
    "contact",
    -1.73,
    1.69,
    "#393646",
    "#b6bad2",
    4.04,
    7.1,
    "brick",
    "#38282a",
    "LOWE  &  SONS",
    "#efcc96",
  ],
  studio: [
    -1.18,
    "female",
    1.62,
    1.93,
    "#363349",
    "#baaeda",
    3.68,
    5.6,
    "brick",
    "#612b32",
    "ROOM TONE     /     B",
    "#e77867",
  ],
  pool: [
    1.22,
    "contact",
    -1.71,
    2.03,
    "#35485b",
    "#a5d3ea",
    5.29,
    4.62,
    "worn",
    "#315469",
    "MARSH    •    BATHS",
    "#a1deee",
  ],
};
for (const [
  id,
  [park, person, x, z, sky, moon, width, height, wall, door, title, color],
] of Object.entries(nightStreets)) {
  streets[id] = {
    park,
    person,
    x,
    z,
    sky,
    moon,
    width,
    height,
    wall,
    door,
    angle: park * 7,
    intensity: 0.98,
    mist: 0.052,
    build(w, m) {
      const box = w.box.bind(w);
      const lit = luminous(w, color, 1.62);
      const hotel = id === "motel",
        old = id === "chapel";
      box(0, 3.16, 0.027, 8.95, 0.22, 0.42, iron);
      if (height > 3.4)
        box(0, (height + 3.18) / 2, -0.01, 8.95, height - 3.18, 0.29, m[wall]);
      if (hotel) {
        box(0, 3.18, 0.79, 8.92, 0.15, 1.65, m.concrete);
        for (const x of [-3.76, -1.29, 1.29, 3.76]) {
          box(x, 4.34, 0.19, 1.02, 2.26, 0.08, door);
          pane(w, x, 4.64, 0.66, 0.56, x === -1.29 ? lit : ink, 0.264);
          box(x, 1.58, 1.47, 0.102, 3.13, 0.102, iron, true);
        }
        for (let i = 0; i < 48; i++)
          box(-4.15 + i * 0.176, 3.75, 1.49, 0.025, 1.02, 0.025, iron);
        box(0, 4.28, 1.49, 8.39, 0.06, 0.071, iron);
        sign(
          w,
          "NO VACANCY",
          -2.46,
          1.63,
          0.364,
          1.61,
          0.33,
          "#25191c",
          color,
          "bold 96px monospace",
          2.1,
        );
      } else if (id === "storage") {
        for (const x of [-2.56, 2.56]) {
          box(x, 1.34, 0.2, 3.09, 2.6, 0.08, door);
          for (let i = 0; i < 26; i++)
            box(x, 0.095 + i * 0.099, 0.258, 3.08, 0.016, 0.038, iron);
          stripes(w, x, 0.64, 2.02, 4, yellow);
        }
      } else if (old) {
        for (const x of [-3.57, -1.36, 1.36, 3.57]) {
          box(x, 1.61, 0.35, 0.34, 3.2, 0.35, m.concrete, true);
          for (const y of [0.14, 2.93])
            box(x, y, 0.35, 0.52, 0.27, 0.52, m.concrete);
        }
        for (const x of [-2.48, 2.48]) pane(w, x, 1.72, 0.69, 1.81, ink);
        pane(w, 0, 4.99, 1.24, 2.1, luminous(w, "#cf9052", 0.32));
      } else if (id === "studio") {
        for (const x of [-2.84, -1.51, 1.51, 2.84]) {
          pane(w, x, 4.39, 1.02, 1.36, x === 1.51 ? lit : ink);
          pipe(w, x + 0.54, 5.49);
        }
        for (let i = 0; i < 6; i++)
          w.label(
            "LIVE   /   FRI",
            -2.46 + (i % 3) * 0.44,
            1.16 + Math.floor(i / 3) * 0.57,
            0.207,
            0.402,
            0,
            i % 2 ? "#6a4039" : bone,
            ink,
          ).scale.y = 4;
      } else {
        for (const x of [-2.56, 2.56]) {
          pane(
            w,
            x,
            1.53,
            3.27,
            1.68,
            luminous(w, id === "pool" ? "#35535a" : "#685338", 0.32),
          );
          for (let i = -6; i <= 6; i++)
            box(x + i * 0.244, 1.52, 0.285, 0.022, 1.7, 0.02, iron);
          if (id === "pool")
            for (let j = 0; j < 5; j++)
              box(x, 0.88 + j * 0.275, 0.291, 3.26, 0.019, 0.03, iron);
          else
            for (let j = 0; j < 7; j++)
              box(x, 0.093 + j * 0.083, 0.186, 3.65, 0.017, 0.041, aluminium);
        }
        box(0, 2.94, 0.838, 8.96, 0.112, 1.58, door);
        box(0, 2.88, 1.62, 8.96, 0.048, 0.048, lit);
      }
      sign(
        w,
        title,
        0,
        2.71,
        0.379,
        old || hotel ? 2.32 : 3.32,
        0.402,
        "#202322",
        color,
        old ? "bold 113px Georgia" : "bold 98px monospace",
        0.86,
      );
      lamp(
        w,
        park * 0.76,
        2.513,
        0.706,
        old ? "#ffdca2" : hotel ? "#ffab78" : color,
        11,
        0.85,
        x * 0.54,
        1.55,
      );
      pipe(w, -Math.min(4.09, width - 0.31), 3.18);
      if (!hotel)
        w.prop("trash", Math.min(width - 0.45, 3.83), 0, 0.69, {
          height: 0.77,
        });
    },
  };
}
export function approach(w, id) {
  const s = streets[id],
    m = w.library.materials;
  const leaf = w.doorway(-0.56, 0, "z", 1.12, "entry", s.door).leaf;
  // Hardware travels with the leaf, including on a partial opening.
  const panel = (x, y, wid, h, c, z = 0.062) =>
    w.box(x, y, z, wid, h, 0.023, c, false, leaf);
  const port = (r, z, c) => {
    w.cylinder(0.542, 1.527, z, r, 0.029, c, leaf).rotation.x = Math.PI / 2;
  };
  if (id === "diner") {
    port(0.227, 0.064, aluminium);
    port(0.196, 0.082, ink);
    port(0.162, 0.099, "#485957");
    panel(0.564, 0.236, 1.053, 0.39, aluminium);
  } else if (id === "chapel" || id === "motel") {
    const wood = id === "chapel";
    for (const x of [0.316, 0.785]) {
      panel(x, 1.11, 0.436, 1.968, wood ? "#625041" : "#9c4b3e");
      for (const y of [0.593, 1.588])
        panel(x, y, 0.356, 0.875, wood ? "#372b22" : "#652f2a", 0.083);
    }
    if (!wood) port(0.033, 0.114, yellow);
  } else if (id === "storage" || id === "pool") {
    panel(0.56, 0.447, 0.82, 0.592, ink);
    for (let j = 0; j < 8; j++)
      panel(0.56, 0.212 + 0.067 * j, 0.79, 0.05, aluminium, 0.082);
    panel(0.56, 1.46, 1.08, 0.117, id === "storage" ? yellow : bone);
  } else if (id === "studio" || id === "market" || id === "wash") {
    const soft = id === "studio";
    panel(
      0.486,
      1.562,
      soft ? 0.52 : 0.236,
      0.781,
      soft ? "#42222b" : aluminium,
    );
    panel(0.486, 1.562, soft ? 0.442 : 0.166, 0.695, ink, 0.083);
    if (id === "wash")
      for (let j = 0; j < 5; j++)
        panel(0.56, 0.14 + j * 0.082, 1.04, 0.048, iron);
    else panel(0.56, 0.238, 1.047, 0.364, soft ? ink : aluminium);
  } else {
    w.box(0.56, 0.196, 0.057, 0.98, 0.255, 0.015, iron, false, leaf);
    if (id === "flat") {
      w.box(0.56, 0.86, 0.068, 0.32, 0.09, 0.023, ink, false, leaf);
      w.box(0.56, 0.88, 0.084, 0.29, 0.041, 0.009, aluminium, false, leaf);
    } else {
      w.box(0.39, 1.69, 0.065, 0.356, 0.611, 0.036, aluminium, false, leaf);
      w.box(
        0.39,
        1.69,
        0.087,
        0.31,
        0.566,
        0.016,
        id === "clinic" ? "#808f8e" : "#17201e",
        false,
        leaf,
      );
      if (id === "press")
        for (let i = 0; i < 5; i++)
          w.box(
            0.39,
            1.46 + i * 0.11,
            0.104,
            0.324,
            0.014,
            0.019,
            iron,
            false,
            leaf,
          );
    }
  }
  w.floor(0, 4.7, 11, 9.4, "damagedFloor");
  const back = id === "clinic" || id === "market" ? 2.3 : s.height;
  // The van noses into a covered lane under the building. The side
  // returns keep pedestrians out of the vehicle-only part of the lane.
  for (const side of [-1, 1]) {
    const edge = s.park + side * 1.31;
    const end = side * s.width;
    w.box(
      (edge + end) / 2,
      back / 2,
      9.4,
      Math.abs(end - edge),
      back,
      0.2,
      m[s.wall],
      true,
    );
    w.box(edge, 1.3, 11.6, 0.09, 2.6, 4.6, m.concrete, true);
  }
  if (back > 2.6)
    w.box(
      s.park,
      (back + 2.6) / 2,
      9.4,
      2.62,
      back - 2.6,
      0.2,
      m[s.wall],
      true,
    );
  w.box(s.park, 2.6, 11.6, 2.7, 0.13, 4.6, m.concrete);
  w.box(s.park, -0.063, 11.6, 2.7, 0.12, 4.6, m.concrete);
  w.box(s.park, 1.28, 13.9, 2.7, 2.6, 0.19, ink, true);
  for (const side of [-1, 1]) {
    // The enclosing walls meet the outside of the existing playable rooms.
    w.box(
      side * s.width,
      s.height / 2,
      4.67,
      0.23,
      s.height,
      9.45,
      m[s.wall],
      true,
    );
    w.box(side * s.width, s.height, 4.67, 0.34, 0.12, 9.46, m.concrete);
    w.box(side * 5, 2, -0.04, 1.02, 4, 0.32, m[s.wall], true);
    w.box(
      side * 2.56,
      1.58,
      0.134,
      3.89,
      3.16,
      0.047,
      id === "flat" || id === "market"
        ? m.brick
        : id === "press"
          ? m.damaged
          : m.concrete,
    );
    w.grime(side * 2.2, 1.58, 0.162, 3.08, 3.15, 0, "leaking006", 0.46);
    w.grime(
      side * (s.width - 0.118),
      1.04,
      4.35,
      5,
      2,
      (-side * Math.PI) / 2,
      "leaking003",
      0.55,
    );
    if (s.height < 3) {
      for (let j = 0; j < 4; j++) {
        const h = 4 + ((j * 7 + (side + 1) * 2) % 5);
        w.box(side * (s.width + 3.4), h / 2, 1 + j * 3, 3, h, 2.94, m.brick);
        w.box(
          side * (s.width + 3.4),
          h + 0.45,
          1 + j * 3,
          1,
          0.91,
          1.34,
          m.metal,
        );
      }
    }
  }
  // Close the reverse view with a service gate or neighbouring premises.
  const gateX = s.park > 0 ? -2.97 : 2.4;
  if (id === "flat" || id === "wash") {
    for (const x of [-2.13, 0.15, 2.44])
      for (const y of [1.91, 4.96, 7.84])
        if (y < s.height + 0.25 && (y > 3 || Math.abs(x - s.park) > 2.1))
          w.window(x, y, 9.26, 1.44, 1.45, Math.PI, false);
    w.cable(
      [
        [-s.width, 4.23, 8.42],
        [0.31, 3.64, 7.64],
        [s.width, 4.13, 8],
      ],
      0.026,
    );
  } else {
    for (let j = 0; j < 21; j++)
      w.box(
        gateX - 1.5 + j * 0.15,
        1.15,
        9.226,
        0.134,
        2.29,
        0.076,
        j % 2 ? iron : "#494e47",
      );
    for (const y of [0.21, 1.95])
      w.box(gateX, y, 9.142, 3.23, 0.109, 0.088, ink);
    w.label(
      id === "clinic"
        ? "KEEP CLEAR"
        : id === "press"
          ? "NO PARKING"
          : "DELIVERIES",
      gateX,
      1.48,
      9.126,
      1.11,
      Math.PI,
      bone,
      ink,
    );
    if (id === "press")
      for (let j = 0; j < 5; j++)
        w.window(-3.6 + 1.8 * j, 4.53, 9.24, 1.56, 1.36, Math.PI, false);
  }
  s.build(w, m);
  return s;
}

function wick(w, m) {
  // A narrow light well looking up through access galleries.
  w.box(0, 6.16, 0.025, 8, 6.1, 0.24, m.brick);
  const glow = luminous(w, "#eaa762", 0.62);
  for (let floor = 0; floor < 3; floor++) {
    const y = 3 * floor;
    for (const side of [-1, 1]) {
      const x = side * 2.12;
      pane(
        w,
        x,
        y + 1.66,
        1.44,
        1.46,
        floor === 1 && side < 0 ? glow : "#222a2e",
      );
      w.box(x, y + 1.66, 0.295, 0.046, 1.45, 0.049, iron);
      for (let i = 0; i < 8; i++)
        w.box(x, y + 1.05 + i * 0.176, 0.311, 1.44, 0.043, 0.038, iron);
      for (const z of [3.31, 6.97])
        w.window(
          side * 3.235,
          y + 1.67,
          z,
          1.44,
          1.38,
          (-side * Math.PI) / 2,
          false,
        );
    }
    if (floor === 0) continue;
    w.box(0.03, y + 1.27, 0.16, 1.05, 2.56, 0.11, iron);
    w.box(0, y, 0.72, 6.6, 0.21, 1.56, m.damaged);
    for (let j = 0; j < 37; j++)
      w.box(-3.15 + 0.175 * j, y + 0.57, 1.42, 0.025, 1, 0.026, ink);
    w.box(0, y + 1.08, 1.42, 6.54, 0.056, 0.061, iron);
  }
  for (const x of [-2.99, 2.98]) pipe(w, x, 8.9);
  w.cable(
    [
      [-3.1, 4.11, 3.19],
      [-0.1, 3.48, 3.57],
      [3.29, 3.79, 4],
    ],
    0.015,
  );
  lamp(w, -0.45, 2.83, 0.98, "#ffb365", 16, 0.49, 0.14, 1.65);
  w.label(
    "WICK HOUSE\n17 – 32",
    -0.98,
    1.69,
    0.171,
    0.65,
    0,
    "#312821",
    "#ddc397",
  );
  for (let j = 0; j < 9; j++) {
    const x = 1.006 + (j % 3) * 0.248,
      y = 1.08 + Math.floor(j / 3) * 0.22;
    w.box(x, y, 0.232, 0.239, 0.21, 0.145, m.metal);
    w.box(x, y + 0.06, 0.312, 0.16, 0.018, 0.021, ink);
    w.box(
      x - 0.046,
      y - 0.023,
      0.309,
      0.086,
      0.033,
      0.01,
      j === 4 ? yellow : bone,
    );
  }
  w.box(-2.21, 0.495, 0.752, 1.13, 0.99, 0.78, "#324438", true);
  w.box(-2.21, 1.02, 0.76, 1.23, 0.086, 0.86, ink);
  w.prop("trash", -1.49, 0, 1.06, { height: 0.62, rotation: 1.23 });
  w.prop("trash", -2.14, 0, 1.48, { height: 0.48, rotation: 2.74 });
}
function northway(w, m) {
  // Loading entrance under a flat canopy, shutter half down over the shop.
  w.box(0, 3.61, 0, 11, 1.12, 0.35, m.brick);
  w.box(0, 3.17, 1.26, 10.8, 0.19, 2.75, m.metal);
  w.box(0, 3.31, 2.6, 10.8, 0.4, 0.14, "#224530");
  w.box(0, 3.12, 2.669, 10.8, 0.042, 0.031, yellow);
  sign(
    w,
    "NORTHWAY   MARKET",
    -0.65,
    2.79,
    0.452,
    5.5,
    0.52,
    "#163527",
    "#eee4ad",
    "italic 900 126px sans-serif",
    0.51,
  );
  for (const side of [-1, 1]) {
    for (let j = 0; j < 3; j++) {
      const x = side * (1.317 + j * 1.21);
      pane(w, x, 1.42, 1.15, 2, "#1c2827");
      w.box(x, 0.92, 0.283, 1.18, 0.15, 0.038, "#385541");
      w.box(x, 1.02, 0.283, 1.18, 0.03, 0.038, yellow);
    }
    const x = side * 3.83;
    w.box(x, 1.57, 2.46, 0.17, 3.14, 0.17, iron, true);
    w.box(x, 0.36, 2.46, 0.314, 0.72, 0.314, m.damaged);
    for (let i = 0; i < (side < 0 ? 9 : 22); i++)
      w.box(
        side * 2.51,
        2.44 - i * 0.078,
        0.333,
        3.67,
        0.074,
        0.055,
        i % 5 ? "#444e48" : "#49534d",
      );
    w.box(side * 3.27, 0.006, 5.36, 0.068, 0.008, 5.45, "#95835d");
  }
  sign(
    w,
    "24 h",
    -1.42,
    1.34,
    0.412,
    1,
    0.56,
    "#8c3926",
    "#ece0b5",
    "bold 167px sans-serif",
    0.23,
  );
  w.label(
    "CUSTOMER NOTICE\nSTORE CLOSED",
    -0.939,
    1.562,
    0.414,
    0.42,
    0,
    "#cdc4a3",
    "#321b18",
  ).rotation.z = -0.063;
  lamp(w, 1.06, 2.985, 2.15, "#cbffd9", 14, 1.7, 1.12, 0.63);
  w.box(-1.81, 2.97, 2.15, 1.61, 0.062, 0.189, iron);
  // Two nested wire trolleys with separate castors and a dropped rear gate.
  for (let i = 0; i < 2; i++) {
    const x = -2.24 + i * 0.04,
      z = 1.27 + i * 0.4;
    w.box(x, 0.17, z, 0.57, 0.052, 0.81, iron, true);
    for (const s of [-1, 1]) {
      for (const t of [-1, 1])
        w.cylinder(
          x + s * 0.226,
          0.08,
          z + t * 0.33,
          0.079,
          0.041,
          ink,
        ).rotation.z = Math.PI / 2;
      for (let k = 0; k < 10; k++)
        w.box(
          x + s * 0.27,
          0.69,
          z - 0.36 + 0.083 * k,
          0.012,
          0.44,
          0.015,
          aluminium,
        );
      for (let k = 0; k < 5; k++)
        w.box(
          x + s * 0.27,
          0.478 + k * 0.104,
          z,
          0.019,
          0.015,
          0.78,
          aluminium,
        );
      w.box(
        x + s * 0.27,
        0.57,
        z + 0.399,
        0.029,
        0.91,
        0.028,
        iron,
      ).rotation.x = 0.133;
    }
    for (let j = 0; j < 8; j++)
      w.box(
        x - 0.248 + j * 0.07,
        0.68,
        z + 0.369,
        0.015,
        0.42,
        0.014,
        aluminium,
      );
    w.box(x, 1.024, z + 0.46, 0.554, 0.04, 0.04, "#843c2e");
    w.box(x, 0.469, z, 0.542, 0.032, 0.76, iron);
  }
  w.prop("trash", 3.33, 0, 0.91, { height: 0.6, rotation: 1.8 });
}
// Rain stays in the street between the canopy and the van. Each streak
// resets below the kerb. All drops use one draw, with no dynamic buffers.
function drizzle(w) {
  const coords = [];
  for (let i = 0; i < 690; i++) {
    const x = 4 * Math.sin(7.9 * i),
      y = (i * 0.593) % 1,
      z = 1.15 + 4.31 * ((0.31831 * i) % 1);
    coords.push(x, y, z, x, y, z);
  }
  const g = w.own(new T.BufferGeometry());
  g.setAttribute("position", new T.Float32BufferAttribute(coords, 3));
  const mat = w.own(
    new T.ShaderMaterial({
      uniforms: { time: { value: 0 }, density: { value: 1 } },
      transparent: true,
      depthWrite: false,
      vertexShader: `
   uniform float time,density;
   varying float alpha;
   void main(){
     float fall=fract(position.y-time*(1.45+.22*position.z));
     float tip=mod(float(gl_VertexID),2.);
     vec3 p=vec3(position.x+.39*fall-.009*tip,fall*5.+.095*tip,position.z);
     alpha=density*(.041+.087*(1.-tip))*smoothstep(.0,.13,fall);
     gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
   }`,
      fragmentShader: `varying float alpha;
   void main(){gl_FragColor=vec4(.41,.53,.62,alpha);}`,
    }),
  );
  const rain = (w.rain = new T.LineSegments(g, mat));
  rain.frustumCulled = false;
  w.root.add(rain);
}
function rinse(w, m) {
  drizzle(w);
  // A tiled shop under a flat, with dark drums behind the front glazing.
  const cyan = "#427f82",
    rim = w.mat("#abb0ae", 0.31, 0.54);
  w.box(0, 4.66, 0, 9, 3.1, 0.29, m.brick);
  for (const x of [-2.55, -0.35, 1.85]) pane(w, x, 4.62, 1.32, 1.61, "#333943");
  for (const x of [-3.95, 3.95]) pipe(w, x, 5.98);
  w.box(0, 2.86, 0.527, 8.47, 0.57, 0.794, cyan);
  sign(
    w,
    "R I N S E",
    -0.8,
    2.862,
    0.994,
    3.57,
    0.488,
    "#234e52",
    "#d0f3ee",
    "italic bold 196px serif",
    1.28,
  );
  sign(
    w,
    "LAUNDERETTE",
    2.32,
    2.858,
    0.994,
    2.28,
    0.492,
    "#234e52",
    "#b8dace",
    "bold 108px sans-serif",
    0.46,
  );
  for (const side of [-1, 1]) {
    for (let j = 0; j < 3; j++) {
      const x = side * (1.29 + j * 1.05);
      pane(w, x, 1.4, 1, 2.01, "#172225");
      w.box(x, 0.81, 0.286, 0.89, 0.96, 0.056, "#8e9490");
      w.box(x, 1.19, 0.325, 0.84, 0.124, 0.029, iron);
      w.box(x + 0.22, 1.2, 0.345, 0.14, 0.043, 0.014, "#7b9073");
      for (const [z, r, c] of [
        [0.33, 0.31, rim],
        [0.367, 0.262, ink],
        [0.395, 0.23, "#343f42"],
      ]) {
        w.cylinder(x, 0.756, z, r, 0.042, c).rotation.x = Math.PI / 2;
      }
      w.box(x, 1.45, 0.32, 1.024, 0.097, 0.023, cyan);
    }
    for (let i = 0; i < 18; i++)
      for (let j = 0; j < 2; j++)
        w.box(
          side * (0.723 + i * 0.19),
          0.08 + 0.168 * j,
          0.31,
          0.183,
          0.162,
          0.36,
          (j + i) % 4 ? cyan : "#649594",
        );
    w.box(side * 2.34, 0.055, 1.09, 3.34, 0.11, 1.26, m.concrete, false);
    w.box(side * 2.34, 0.074, 1.69, 3.35, 0.157, 0.142, m.damaged);
  }
  lamp(w, -0.76, 2.537, 0.72, "#a0e8ff", 10, 1.63, 0.5, 1.42);
  w.label(
    "LAST WASH\n21.30",
    1.35,
    1.73,
    0.321,
    0.537,
    0,
    bone,
    ink,
  ).rotation.z = 0.045;
  w.cable(
    [
      [-4.32, 4.4, 3.32],
      [-0.33, 3.75, 3.24],
      [4.31, 4.22, 3.17],
    ],
    0.017,
  );
  w.prop("trash", 3.66, 0.11, 0.95, { height: 0.57, rotation: 2.53 });
}
function anne(w, m) {
  const red = luminous(w, "#de321f", 0.74),
    blue = "#324f5c";
  w.box(0, 5.13, 0, 10, 4.04, 0.268, m.concrete);
  for (let j = 0; j < 8; j++)
    pane(w, -4.15 + 1.18 * j, 5.08, 1.09, 1.8, j === 2 ? "#7d7970" : "#2c3739");
  w.box(0, 3.39, 2.09, 9.82, 0.297, 4.3, m.concrete);
  w.box(0, 3.36, 4.21, 9.8, 0.498, 0.185, blue);
  for (const side of [-1, 1]) {
    for (const z of [1.04, 3.8]) {
      const x = side * (z > 2 ? 2.7 : 4.2);
      w.box(x, 1.64, z, 0.354, 3.28, 0.367, m.concrete, true);
      for (const y of [0.6, 0.77]) w.box(x, y, z, 0.37, 0.113, 0.378, blue);
    }
    for (let j = 0; j < 3; j++) {
      const x = side * (1.261 + 1.07 * j);
      pane(w, x, 1.51, 1.01, 1.75, "#4b5b61");
      for (let i = 0; i < 9; i++)
        w.box(
          x - 0.452 + 0.114 * i,
          1.512,
          0.27,
          0.083,
          1.74,
          0.018,
          "#647071",
        );
      w.box(x, 1.22, 0.293, 1.048, 0.235, 0.045, blue);
    }
    for (const z of [1.65, 2.71, 3.77]) {
      w.cylinder(side * 2.7, 0.443, z, 0.039, 0.882, aluminium);
    }
    w.box(side * 2.7, 0.894, 2.71, 0.071, 0.069, 2.19, aluminium);
    w.box(side * 2.7, 0.484, 2.71, 0.045, 0.048, 2.16, iron, true);
    stripes(w, side * 1.997, 2.56, 0.76, 9, "#a69765");
  }
  lamp(w, 0.48, 3.168, 2.61, "#d1eafd", 19, 1.34, 0.22, 0.55);
  w.box(-2.095, 3.155, 2.61, 1.41, 0.046, 0.182, iron);
  sign(
    w,
    "ST ANNE   /   URGENT CARE",
    0.55,
    2.806,
    0.376,
    4.43,
    0.526,
    blue,
    "#f2f4e6",
    "bold 102px sans-serif",
    0.51,
  );
  w.box(-2.05, 2.804, 0.348, 0.729, 0.73, 0.141, "#c8c8bb");
  for (const [a, b] of [
    [0.57, 0.19],
    [0.19, 0.57],
  ])
    w.box(-2.05, 2.804, 0.432, a, b, 0.052, red);
  w.label(
    "AMBULANCE\nACCESS",
    -1.311,
    1.49,
    0.348,
    0.649,
    0,
    "#812820",
    "#efe6df",
  );
  // Short, empty waiting bench.
  for (const x of [-2.212, -1.051])
    w.box(x, 0.226, 0.76, 0.077, 0.46, 0.483, iron);
  for (let j = 0; j < 4; j++)
    w.box(-1.63, 0.47, 0.555 + 0.132 * j, 1.56, 0.045, 0.114, aluminium, true);
  for (let j = 0; j < 3; j++)
    w.box(-1.63, 0.576 + 0.142 * j, 0.53, 1.56, 0.121, 0.034, iron);
}
function rowe(w, m) {
  // Corrugated press shed with a separate personnel door and insulated main.
  w.box(0, 4.735, 0, 9.75, 3.16, 0.289, m.metal);
  for (let j = 0; j < 56; j++)
    w.box(-4.79 + j * 0.173, 4.69, 0.185, 0.053, 3.144, 0.095, iron);
  for (const x of [-4.25, -0.746, 0.744, 4.25])
    w.box(x, 2.84, 0.26, 0.179, 5.69, 0.254, "#50433a");
  w.box(-2.524, 1.61, 0.256, 3.276, 3.21, 0.163, ink);
  for (let i = 0; i < 26; i++)
    w.box(
      -2.527,
      0.095 + i * 0.12,
      0.346,
      3.25,
      0.116,
      0.094,
      i % 4 ? "#495052" : "#424749",
    );
  w.box(-2.531, 3.278, 0.31, 3.62, 0.38, 0.442, iron);
  w.box(-2.53, 0.079, 0.386, 3.35, 0.158, 0.129, ink);
  sign(
    w,
    "ROWE   PRINT",
    2.499,
    2.52,
    0.379,
    3.21,
    0.8,
    "#ad9d81",
    "#3e241f",
    "900 143px serif",
    0.13,
  );
  w.label("GOODS IN", -1.62, 1.322, 0.404, 1.25, 0, "#643327", bone);
  stripes(w, -2.391, 0.76, 2.39, 7, "#9d7943");
  for (const x of [-3.93, -1.09]) {
    w.box(x, 0.531, 1.05, 0.14, 1.062, 0.14, yellow, true);
    for (const y of [0.45, 0.76]) w.box(x, y, 1.05, 0.152, 0.135, 0.151, ink);
  }
  for (const z of [2.76, 3.31]) {
    w.box(0, 3.662, z, 9.69, 0.206, 0.16, "#483426");
    w.cylinder(0, 3.998, z, 0.2, 9.6, m.metal).rotation.z = Math.PI / 2;
    for (let j = 0; j < 6; j++)
      w.cylinder(-4.05 + j * 1.6, 3.998, z, 0.222, 0.066, iron).rotation.z =
        Math.PI / 2;
  }
  w.cable(
    [
      [-4.76, 3.61, 3],
      [-1.73, 2.94, 3.03],
      [4.78, 3.56, 3.06],
    ],
    0.03,
  );
  w.box(0.013, 2.98, 0.61, 1.94, 0.096, 1.26, m.metal);
  lamp(w, 0.32, 2.856, 1.04, "#ffa35d", 13, 0.44, 0.32, 1.62);
  for (let n = 0; n < 4; n++) {
    const y = 0.045 + 0.175 * n;
    for (let j = 0; j < 3; j++)
      w.box(3.014 + 0.398 * j, y, 1.2, 0.115, 0.114, 1.04, m.timber, true);
    for (let j = 0; j < 6; j++)
      w.box(3.41, y + 0.074, 0.755 + j * 0.176, 1.18, 0.043, 0.148, m.timber);
  }
  pipe(w, 1.17, 5.07);
  w.prop("trash", 3.95, 0, 2.08, { height: 0.57, rotation: 2.35 });
}
