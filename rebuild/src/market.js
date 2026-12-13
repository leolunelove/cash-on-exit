import * as T from "three";

// A single print sheet shared by the chiller and dry goods. Products repeat
// in runs with missing facings and differences in depth, rotation and height.
function packaging(w) {
  const sheet = document.createElement("canvas");
  sheet.width = 1024;
  sheet.height = 1024;
  const c = sheet.getContext("2d");
  const names = [
    "Dale",
    "Low Farm",
    "Dale",
    "Clove",
    "PRESS",
    "Orchard",
    "Lune",
    "Valley",
    "CRISP",
    "Hearth",
    "MILL",
    "Flint",
    "TABLE",
    "VITA",
    "NO. 8",
    "TOMATO",
  ];
  const colors = [
    "#2364ad",
    "#358951",
    "#b52828",
    "#33808c",
    "#b94e15",
    "#9d253a",
    "#4a5973",
    "#88a249",
    "#af1f10",
    "#d4a045",
    "#365d73",
    "#4c342a",
    "#1c5733",
    "#ccb850",
    "#221f23",
    "#a02413",
  ];
  names.forEach((name, i) => {
    c.save();
    c.translate((i % 4) * 256, Math.floor(i / 4) * 256);
    const ink = colors[i],
      cream = "#f5f1da";
    c.fillStyle = i < 4 ? cream : ink;
    c.fillRect(0, 0, 256, 256);
    if (i < 4) {
      c.fillStyle = ink;
      c.fillRect(0, 47, 256, 138);
      c.fillRect(0, 193, 256, 5);
    }
    c.fillStyle = i < 4 ? "#a4b166" : cream;
    c.beginPath();
    c.moveTo(0, 165);
    c.bezierCurveTo(78, 100, 158, 221, 256, 137);
    c.lineTo(256, 180);
    c.lineTo(0, 180);
    c.fill();
    c.fillStyle = cream;
    c.font = [
      "italic bold 54px Georgia",
      "bold 51px Arial",
      "bold 67px Georgia",
      "bold 48px monospace",
    ][i % 4];
    c.textAlign = "center";
    c.fillText(name, 128, 106, 219);
    c.font = "bold 12px sans-serif";
    c.fillText(i < 4 ? "F R E S H   M I L K" : "S I N C E    1 9 5 8", 128, 67);
    c.fillStyle = i < 4 ? ink : cream;
    c.font = "bold 20px sans-serif";
    c.fillText(
      i < 4
        ? ["WHOLE", "SEMI", "LIGHT", "PURE"][i] + "   1 L"
        : "NET WT   400 g",
      110,
      225,
    );
    for (let n = 0; n < 18; n++)
      c.fillRect(206 + n * 2, 206, 1 + (n % 3 === 0), 24);
    // Pantry stock uses several label layouts on one texture sheet.
    if (i >= 4) {
      const swatch = ["#e6952e", "#f2e3a8", "#c42f15", "#7a973c"][i % 4];
      c.fillStyle = i % 2 ? "#f3e5b4" : swatch;
      c.fillRect(0, 9, 256, 5);
      c.fillRect(0, 246, 256, 6);
      c.save();
      c.translate(112, 153);
      c.rotate(-0.22);
      for (let j = 0; j < 5; j++) {
        c.fillStyle = j % 2 === 0 ? swatch : cream;
        c.beginPath();
        c.ellipse(
          j * 22 - 36,
          5 * Math.cos(i + j),
          17,
          j % 2 ? 22 : 28,
          0.21 * j,
          0,
          Math.PI * 2,
        );
        c.fill();
      }
      c.restore();
      c.fillStyle = "#faf2d8";
      c.fillRect(182, 123, 62, 61);
      c.fillStyle = "#362d1d";
      for (let j = 0; j < 6; j++)
        c.fillRect(187, 129 + j * 9, 44 + ((i * j) % 11), j === 0 ? 5 : 2);
      c.font = "bold 14px sans-serif";
      c.fillStyle = cream;
      c.fillText(
        ["SEA SALT", "GOLD ROAST", "ORIGINAL", "NATURAL"][i % 4],
        112,
        40,
      );
    } else {
      c.fillStyle = ink;
      c.fillRect(0, 8, 256, 17);
      c.fillRect(0, 34, 256, 3);
      c.fillStyle = cream;
      c.fillRect(14, 119, 103, 45);
      c.fillStyle = ink;
      for (let j = 0; j < 5; j++)
        c.fillRect(20, 123 + j * 8, 73 + ((j * 11) % 22), 3);
      c.beginPath();
      c.arc(198, 142, 28, 0, Math.PI * 2);
      c.fillStyle = cream;
      c.fill();
      c.font = "bold 20px sans-serif";
      c.fillStyle = ink;
      c.fillText("1L", 198, 149);
    }
    c.restore();
  });
  const map = w.own(new T.CanvasTexture(sheet));
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const flat = w.own(new T.MeshStandardMaterial({ map, roughness: 0.48 }));
  const cold = w.own(
    new T.MeshStandardMaterial({
      map,
      emissiveMap: map,
      emissive: 0xfff9db,
      emissiveIntensity: 0.72,
      roughness: 0.45,
    }),
  );
  // Emitted strip light is weaker in recessed and unpowered facings.
  cold.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      "#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor.rgb;",
    );
  };
  const batches = new Map();
  function stock(type, print, x, y, z, ry, scale, lit = false, fallen = false) {
    // The rear row is only visible through gaps between facings.
    // Preserve its cap, shoulder and footprint, omit the mould seams.
    const recessed = type === "milk" && x < -3.395;
    const key = type + print + lit + recessed;
    if (!batches.has(key)) {
      let geometry;
      if (type === "milk") {
        const profile = [
          [0, 0],
          [0, 0.036],
          [0.008, 0.044],
          [0.044, 0.044],
          [0.056, 0.043],
          [0.162, 0.043],
          [0.172, 0.044],
          [0.191, 0.04],
          [0.216, 0.019],
          [0.23, 0.019],
          [0.231, 0.021],
          [0.245, 0.021],
          [0.245, 0],
        ];
        geometry = new T.LatheGeometry(
          profile
            .filter((_, i) => !recessed || [0, 2, 6, 8, 9, 11, 12].includes(i))
            .map(([y, r]) => new T.Vector2(r, y)),
          recessed ? 8 : 12,
        );
        const pos = geometry.attributes.position;
        for (let k = 0; k < pos.count; k++) {
          const a = pos.getX(k),
            b = pos.getZ(k),
            h = pos.getY(k);
          if (h > 0.19) continue;
          const ratio =
            Math.hypot(a, b) / Math.max(1e-6, (a ** 4 + b ** 4) ** 0.25);
          pos.setX(k, a * ratio);
          pos.setZ(k, b * ratio * 0.94);
        }
        geometry.computeVertexNormals();
      } else if (type === "tin")
        geometry = new T.CylinderGeometry(0.046, 0.046, 0.143, 12).translate(
          0,
          0.0715,
          0,
        );
      else
        geometry = new T.BoxGeometry(0.133, 0.224, 0.068).translate(
          0,
          0.112,
          0,
        );
      const { uv, position } = geometry.attributes;
      for (let j = 0; j < uv.count; j++) {
        let u = uv.getX(j),
          v = uv.getY(j);
        if (type === "milk") {
          const h = position.getY(j);
          // Keep the brand centred on the broad faces and let the
          // side panels fold away from camera on both sides.
          u = Math.min(1, Math.max(0, 0.5 + position.getX(j) * 9.7));
          v = h > 0.23 ? 0.935 : Math.min(0.85, h / 0.204);
          if (h > 0.19 && h <= 0.23) v = 0.876;
        } else if (
          type === "carton" &&
          Math.abs(geometry.attributes.normal.getZ(j)) < 0.5
        ) {
          // Narrow panels carry a nutrition block, never a stretched front.
          u = 0.71 + u * 0.25;
          v = 0.08 + v * 0.49;
        }
        uv.setXY(
          j,
          ((print % 4) + 0.015 + 0.97 * u) / 4,
          (3 - Math.floor(print / 4) + 0.015 + 0.97 * v) / 4,
        );
      }
      batches.set(key, {
        geometry: w.own(geometry),
        material: lit ? cold : flat,
        instances: [],
      });
    }
    const transform = new T.Object3D();
    transform.position.set(x, y, z);
    transform.rotation.set(fallen ? Math.PI / 2 : 0, ry, 0, "YXZ");
    transform.scale.setScalar(scale);
    if (fallen) transform.scale.set(1.41, 1.29, 1.24);
    transform.updateMatrix();
    batches.get(key).instances.push(transform.matrix);
  }
  function finish() {
    for (const { geometry, material, instances } of batches.values()) {
      const group = w.own(
        new T.InstancedMesh(geometry, material, instances.length),
      );
      const tint = new T.Color();
      instances.forEach((m, i) => {
        group.setMatrixAt(i, m);
        const [x, y, z] = m.elements.slice(12, 15);
        const value = 0.73 + 0.22 * Math.sin(231 * z + 57 * x + 22 * y);
        const recess =
          material === cold
            ? (x < -3.395 ? 0.31 : 1) *
              (1 - 0.84 * T.MathUtils.smoothstep(-z, 3.69, 5.19))
            : 1;
        group.setColorAt(i, tint.setScalar(value * recess));
      });
      group.receiveShadow = true;
      // Use the solid backing for sight and impact queries.
      group.raycast = () => {};
      w.root.add(group);
    }
  }
  return { stock, finish, cold };
}

export function market(w) {
  const { stock, finish, cold } = packaging(w);
  let seed = 217;
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const shade = document.createElement("canvas");
  shade.width = shade.height = 64;
  const brush = shade.getContext("2d"),
    falloff = brush.createRadialGradient(32, 32, 4, 32, 32, 32);
  falloff.addColorStop(0, "rgba(0,0,0,.78)");
  falloff.addColorStop(1, "rgba(0,0,0,0)");
  brush.fillStyle = falloff;
  brush.fillRect(0, 0, 64, 64);
  const shadow = w.own(
    new T.MeshBasicMaterial({
      map: w.own(new T.CanvasTexture(shade)),
      transparent: true,
      depthWrite: false,
    }),
  );
  const patch = w.own(new T.PlaneGeometry(1, 1));
  function ground(x, z, angle, width, depth, y = 0.002) {
    const mark = new T.Mesh(patch, shadow);
    mark.scale.set(width, depth, 1);
    mark.rotation.set(-Math.PI / 2, angle, 0, "YXZ");
    mark.position.set(x, y, z);
    mark.raycast = () => {};
    w.root.add(mark);
  }
  const steel = w.mat("#8b8f84", 0.39, 0.52),
    trim = w.mat("#3a403c", 0.51, 0.35),
    cream = w.mat("#c1bea9", 0.54, 0.2);
  const tube = w.own(
    new T.MeshStandardMaterial({
      color: 0xfbfff1,
      emissive: 0xfffbdc,
      emissiveIntensity: 2.25,
    }),
  );
  const box = w.box.bind(w);
  w.wall(-1.16, -7.82, 6.68, 0.14);
  w.wall(3.95, -7.82, 1.1, 0.14);
  box(-1.19, 1.293, -7.734, 6.62, 2.49, 0.024, w.mat("#3d4844"));
  box(-1.19, 1.811, -7.707, 6.62, 0.089, 0.031, "#6c4037");
  w.grime(-2.58, 1.28, -7.681, 3.1, 2.42, 0, "leaking006", 0.61);
  w.prop("trash", -3.53, 0, -7.47, { height: 0.58 });
  w.label("04   /   CHILLED", -2.49, 1.82, -7.678, 1, 0, "#263a34", "#abaf99");
  for (const x of [-2.32, 0, 2.52]) ground(x, -7.65, 0, 3.4, 0.95);
  w.doorway(2.18, -7.82, "z", 1.22, "stockroom", "#41554f");
  w.label("STAFF ONLY", 2.79, 2.35, -7.734, 1.03);
  w.label("NORTHWAY   /   RECEIVING", -0.5, 1.76, -9.88, 2.1);
  w.shelf(-3.86, -8.84, Math.PI / 2);
  w.prop("trash", -2.5, 0, -9.35, { height: 0.61 });
  w.box(-1.78, 0.42, -9.35, 0.98, 0.84, 0.81, "#806747", true);
  w.desk(0.18, -9.32);
  w.light(1.62, 2.51, -9.21, "#e1a368", 1.4, 0.83).angle = 0.68;
  const loosePanel = box(-1.155, 2.498, -4.47, 1.164, 0.038, 1.165, "#837d6c");
  loosePanel.rotation.x = 0.25;
  box(-1.155, 2.643, -4.47, 1.18, 0.016, 1.168, "#191c1b");
  w.cable(
    [
      [-1.03, 2.637, -4.87],
      [-1.36, 2.24, -4.95],
      [-1.13, 2.112, -5.117],
      [-0.81, 2.635, -5.25],
    ],
    0.012,
  );
  // Worn ceiling grid, disconnected luminaires and floor seams.
  for (let z = -0.2; z > -7.82; z -= 1.22)
    box(0, 2.656, z, 8.8, 0.023, 0.026, steel);
  for (let x = -4.2; x < 4.45; x += 1.22)
    box(x, 2.656, -3.92, 0.03, 0.023, 7.65, steel);
  for (const x of [-2.54, 0, 2.55])
    for (const z of [-2.01, -4.33, -6.64]) {
      box(x, 2.6, z, 0.34, 0.079, 1.27, trim);
      box(x, 2.554, z, 0.298, 0.018, 1.19, "#807f70");
      for (const s of [-1, 1])
        box(x + s * 0.078, 2.535, z, 0.04, 0.03, 1.11, "#989787");
    }
  w.cable(
    [
      [1.19, 2.62, -5.83],
      [1.4, 2, -5.94],
      [1.39, 1.8, -5.84],
      [1.33, 1.61, -5.81],
    ],
    0.009,
  );
  // Open-front dairy run.
  box(-4.04, 1.05, -4.19, 0.72, 2.1, 6.14, trim, true);
  box(-3.66, 1.13, -4.19, 0.045, 1.8, 6.04, cream);
  box(-3.44, 0.16, -4.19, 0.52, 0.32, 6.14, trim);
  w.boxes.push({ x: -3.44, z: -4.19, w: 0.54, d: 6.14, minY: 0, maxY: 2.1 });
  box(-3.44, 2.021, -4.19, 0.62, 0.22, 6.14, cream);
  box(-3.115, 2.052, -4.19, 0.025, 0.108, 6.14, "#225749");
  for (const z of [-1.105, -7.275])
    box(-3.45, 1.106, z, 0.58, 2.025, 0.072, cream, true);
  for (let r = 0; r < 5; r++) {
    const y = 0.337 + r * 0.32;
    box(-3.419, y, -4.19, 0.49, 0.031, 6.09, cream);
    box(-3.165, y, -4.19, 0.031, 0.055, 6.09, steel);
    box(-3.237, y + 0.28, -3.13, 0.038, 0.024, 3.84, tube);
    for (let j = 0; j < 55; j++) {
      const z = -1.23 - j * 0.108;
      if (
        (r === 3 && j >= 10 && j <= 15) ||
        (r === 0 && j >= 6 && j < 11) ||
        random() < (j < 30 ? 0.085 : 0.49)
      )
        continue;
      const print = (Math.floor(j / (r % 2 === 0 ? 5 : 9)) + r) % 4;
      const type = r === 2 || (r === 4 && j > 13) ? "tin" : "milk";
      for (let depth = 0; depth < 2; depth++) {
        if (!depth && random() < 0.12) continue;
        stock(
          type,
          type === "milk" ? print : 4 + print,
          -3.268 - depth * 0.148 - random() * 0.038,
          y + 0.016,
          z,
          Math.PI / 2 + (random() - 0.5) * (j % 7 === 0 ? 2.6 : 0.53),
          (r === 1 ? 0.88 : 1) + random() * 0.08,
          j < 36,
        );
      }
    }
    for (let j = 0; j < 10; j++)
      box(
        -3.144,
        y,
        -1.45 - j * 0.594,
        0.015,
        0.037,
        0.127,
        j % 3 ? "#d9d6c3" : "#e3a742",
      );
  }
  for (const z of [-1.17, -3.18, -5.19, -7.23])
    box(-3.61, 1.14, z, 0.09, 1.61, 0.04, steel);
  w.label("01    DAIRY", -3.088, 2.022, -2.13, 0.75, Math.PI / 2, "#184031");
  box(-2.687, 0.006, -3.34, 0.872, 0.012, 3.97, "#262b28");
  for (const [x, z, rotation] of [
    [-2.34, -1.65, 1.4],
    [-2.62, -2.43, 1.19],
    [-2.19, -2.01, 0.17],
    [-1.94, -2.23, -0.8],
    [-1.8, -1.59, -1.7],
    [-2.82, -3.09, 1.28],
    [-1.93, -3.48, 2.7],
  ]) {
    stock(
      "milk",
      Math.floor(random() * 3),
      x,
      x < -2.251 ? 0.066 : 0.054,
      z,
      rotation,
      1,
      false,
      true,
    );
    ground(
      x + Math.sin(rotation) * 0.122,
      z + Math.cos(rotation) * 0.122,
      rotation,
      0.22,
      0.49,
      0.013,
    );
  }
  // Price strips with missing tickets break up the long runs of metal.
  const ticket = w.mat("#d4d0b0", 0.79);
  for (let row = 0; row < 5; row++) {
    const y = 0.336 + row * 0.32;
    for (let j = 0; j < 10; j++) {
      const z = -1.45 - j * 0.594;
      box(-3.134, y, z, 0.003, 0.029, 0.116, ticket);
      box(-3.131, y + 0.004, z - 0.02, 0.002, 0.008, 0.061, "#29282a");
      box(-3.131, y, z + 0.035, 0.002, 0.018, 0.02, "#a6331d");
    }
  }
  // Narrow paired aisles with a cross passage at each end.
  for (const [i, x] of [-1.06, 1.14].entries()) {
    box(x, 0.826, -4.49, 0.165, 1.652, 4.15, trim);
    box(x, 0.113, -4.49, 0.88, 0.225, 4.22, trim);
    w.boxes.push({ x, z: -4.377, w: 0.89, d: 4.43, minY: 0, maxY: 1.67 });
    for (let j = 0; j < 4; j++) ground(x, -2.74 - j * 1.06, 0, 1.72, 2.36);
    for (const z of [-2.412, -4.49, -6.569])
      box(x, 0.91, z, 0.155, 1.71, 0.068, steel);
    for (let r = 0; r < 5; r++) {
      const y = 0.219 + r * 0.303;
      box(x, y, -4.49, 0.88, 0.033, 4.24, cream);
      for (const s of [-1, 1]) {
        box(
          x + s * 0.448,
          y,
          -4.49,
          0.019,
          0.052,
          4.24,
          r % 2 ? "#5d211c" : trim,
        );
        for (let j = 0; j < 8; j++)
          box(x + s * 0.461, y, -2.6 - j * 0.52, 0.01, 0.029, 0.105, "#e1daab");
        const can = (r + i) % 3 === 1,
          step = can ? 0.109 : 0.15;
        for (let j = 0; j < Math.floor(4.19 / step); j++) {
          if (
            random() < 0.15 + (r === 4 ? 0.34 : 0) ||
            (j > 6 && j < 11 && r === i + 2)
          )
            continue;
          const print = (can ? 12 : 8) + ((Math.floor(j / 6) + r + i) % 4);
          stock(
            can ? "tin" : "carton",
            print,
            x + s * (0.371 - random() * 0.1),
            y + 0.017,
            -2.473 - j * step,
            s * 1.57 + (random() - 0.5) * (j % 5 === 0 ? 0.98 : 0.28),
            0.88 + random() * 0.17,
          );
        }
      }
      box(x, y, -2.29, 0.87, 0.035, 0.225, cream);
      box(x, y, -2.17, 0.87, 0.054, 0.014, "#7b2318");
      for (let j = 0; j < 3; j++) {
        box(
          x - 0.33 + j * 0.282,
          y,
          -2.161,
          0.139,
          0.041,
          0.006,
          j === 1 ? "#dfac42" : ticket,
        );
        box(
          x - 0.36 + j * 0.282,
          y + 0.005,
          -2.157,
          0.053,
          0.012,
          0.003,
          "#3a3329",
        );
      }
      for (let j = 0; j < 6; j++)
        if (random() > 0.23 && !(i === 0 && r === 3 && j > 1))
          stock(
            "carton",
            8 + ((r + (j > 3 ? 1 : 0) + i * 2) % 4),
            x - 0.352 + j * 0.14,
            y + 0.018,
            -2.28 + random() * 0.075,
            random() * 0.31 - 0.13,
            0.95 + random() * 0.11,
          );
    }

    box(x, 1.697, -4.49, 0.895, 0.045, 4.24, cream);
    box(x, 1.697, -2.287, 0.894, 0.045, 0.235, cream);
    w.label(
      i ? "03   GROCERY" : "02   PANTRY",
      x,
      1.956,
      -2.397,
      0.85,
      0,
      "#234339",
    );
    for (const s of [-1, 1])
      box(x + s * 0.33, 2.276, -2.412, 0.012, 0.672, 0.012, steel);
  }
  // Stock sheets and a torn shipping box abandoned at the aisle mouth.
  for (const [x, z] of [
    [-0.846, -1.88],
    [3.04, -5.69],
  ]) {
    box(x, 0.072, z, 0.43, 0.142, 0.29, "#856344");
    box(x, 0.088, z + 0.148, 0.072, 0.111, 0.005, "#d2c7aa");
    box(x, 0.151, z, 0.394, 0.011, 0.274, "#423627");
    box(x - 0.22, 0.209, z, 0.012, 0.163, 0.29, "#ac845e").rotation.z = 0.42;
    box(x + 0.227, 0.2, z, 0.012, 0.147, 0.29, "#997148").rotation.z = -0.58;
    for (const dx of [-0.13, 0, 0.13])
      stock("tin", 15, x + dx, 0.153, z, 0.2, 0.91);
  }
  // Checkout belt, register and partly open cash drawer.
  box(1.91, 0.443, -1, 0.83, 0.886, 1.51, "#40665a", true);
  box(1.91, 0.88, -1, 0.912, 0.065, 1.56, steel);
  box(1.91, 0.918, -0.824, 0.77, 0.022, 1.09, "#232521");
  box(1.96, 1.005, -1.47, 0.55, 0.165, 0.468, cream);
  box(2.09, 1.006, -1.255, 0.47, 0.076, 0.29, trim);
  box(1.96, 1.205, -1.48, 0.33, 0.244, 0.188, trim);
  box(1.96, 1.214, -1.379, 0.286, 0.18, 0.022, "#151916");
  // A receipt is caught between the rollers. The tail bends over the till.
  for (let i = 0; i < 13; i++) {
    const angle = Math.min(1.53, i * 0.24);
    const z = -1.201 + 0.085 * Math.sin(angle);
    box(
      1.948,
      1.091 - 0.086 * (1 - Math.cos(angle)) - 0.022 * Math.max(0, i - 6),
      z,
      0.079,
      0.003,
      0.027,
      "#ddd8bd",
    ).rotation.x = angle;
  }
  for (let j = 0; j < 5; j++)
    box(1.957 + j * 0.073, 1.049, -1.212, 0.011, 0.029, 0.168, "#222821");
  for (const x of [1.493, 2.327])
    box(x, 0.226, -0.976, 0.024, 0.11, 1.428, trim);
  w.paper(1.77, 0.94, -0.717, 0.29);
  for (const z of [-3.42, -5.89]) {
    box(3.775, 0.468, z, 1.166, 0.936, 2.4, cream, true);
    box(3.76, 0.943, z, 1.065, 0.038, 2.266, w.mat("#293635", 0.15, 0.46));
    box(3.761, 0.967, z, 1.12, 0.044, 0.064, steel);
    box(3.178, 0.72, z, 0.044, 0.112, 2.4, "#205446");
  }
  for (let i = 0; i < 12; i++)
    w.paper(random() * 4 - 2, 0.013, -1.13 - random() * 0.91, random() * 6);
  w.prop("trash", 4.02, 0, -1.55, { height: 0.429 });
  w.grime(4.388, 1.4, -4.7, 4, 2.44, -Math.PI / 2, "leaking003", 0.61);
  w.label("FROZEN", 4.376, 1.78, -4.63, 1.28, -Math.PI / 2, "#314b4c");
  finish();
  const strip = w.light(-2.88, 2.39, -3.33, "#fff4d9", 10, 0.45);
  strip.target.position.set(-3.01, 0.44, -3.16);
  strip.angle = 0.83;
  const near = w.light(-2.62, 2.44, -1.73, "#f7ffe7", 6, 0.37);
  near.angle = 0.75;
  const bounce = new T.PointLight("#fff3c9", 1.16, 3.25, 1.2);
  bounce.position.set(-2.843, 0.916, -2.946);
  w.root.add(bounce);
  w.machine = {
    origin: bounce.position.clone(),
    update: (t, load) => {
      bounce.intensity = 1.16 * load;
      tube.emissiveIntensity = 2.25 * load;
      cold.emissiveIntensity = 0.72 * load;
    },
  };
  // A discarded slotted hand basket and a half full trolley in the frozen aisle.
  function basket(x, y, z, width, length, height, cart) {
    const rim = cart ? steel : "#813b2a";
    box(x, y, z, width, 0.018, length, rim);
    for (const s of [-1, 1]) {
      for (const level of [0.2, 0.65, 1]) {
        box(
          x + s * width * 0.5,
          y + height * level,
          z,
          0.018,
          0.019,
          length,
          rim,
        );
        box(
          x,
          y + height * level,
          z + s * length * 0.5,
          width,
          0.019,
          0.018,
          rim,
        );
      }
      for (let i = 0; i <= 12; i++)
        box(
          x + s * width * 0.5,
          y + 0.5 * height,
          z + length * (i / 12 - 0.5),
          0.012,
          height,
          cart ? 0.011 : 0.023,
          rim,
        );
      for (let i = 0; i <= 8; i++)
        box(
          x + width * (i / 8 - 0.5),
          y + 0.5 * height,
          z + s * length * 0.5,
          cart ? 0.011 : 0.025,
          height,
          0.012,
          rim,
        );
    }
  }
  basket(-1.31, 0.016, -1.76, 0.391, 0.515, 0.243, false);
  for (const s of [-1, 1])
    box(-1.31 + s * 0.194, 0.236, -1.76, 0.022, 0.027, 0.379, trim);
  ground(-1.31, -1.76, 0, 0.8, 0.9);
  basket(2.83, 0.46, -3.036, 0.51, 0.854, 0.415, true);
  w.boxes.push({ x: 2.83, z: -3.036, w: 0.53, d: 0.92, minY: 0, maxY: 0.94 });
  for (const s of [-1, 1]) {
    const x = 2.83 + s * 0.24;
    box(x, 0.174, -3.035, 0.035, 0.032, 0.894, steel);
    box(x, 0.539, -2.593, 0.038, 0.842, 0.036, steel).rotation.x = 0.069;
    box(x, 0.318, -3.29, 0.035, 0.344, 0.038, steel).rotation.x = 0.62;
    for (const z of [-3.389, -2.65]) {
      w.cylinder(x, 0.069, z, 0.067, 0.041, trim).rotation.z = Math.PI / 2;
      box(x, 0.13, z, 0.037, 0.081, 0.048, steel);
    }
  }
  box(2.83, 0.95, -2.568, 0.546, 0.043, 0.044, "#924136");
  box(2.82, 0.593, -2.98, 0.276, 0.247, 0.347, "#827050").rotation.y = 0.23;
  w.label(
    "2 FOR 1",
    -1.114,
    1.232,
    -2.116,
    0.369,
    0,
    "#aa3924",
    "#f4d675",
  ).rotation.z = -0.142;
}
