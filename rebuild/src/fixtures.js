import * as T from "three";

// Old coast prints in Wick House. Each panel is a different crop of one harbour.
export function coastPrint(w, x, index) {
  const sheet = document.createElement("canvas");
  sheet.width = 192;
  sheet.height = 256;
  const c = sheet.getContext("2d");
  c.fillStyle = ["#beac8b", "#bb9280", "#a4b1a7"][index];
  c.fillRect(0, 0, 192, 256);
  c.fillStyle = "#f4e9c4";
  c.beginPath();
  c.arc(159 - index * 54, 76 + index * 14, 26, 0, 7);
  c.fill();
  for (let j = 0; j < 192; j++) {
    const u = j + 192 * index;
    const line =
      142 +
      17 * Math.sin(0.021 * u) +
      11 * Math.sin(0.067 * u) +
      6 * Math.sin(0.31 * u);
    c.fillStyle = "#67685d";
    c.fillRect(j, line, 1, 185 - line);
    c.fillStyle = "#455357";
    c.fillRect(j, 180, 1, 76);
    c.fillStyle = "#a7a496";
    c.fillRect(j, 191 + 28 * Math.cos(u * 13.52), 1, 2);
  }
  for (let j = 0; j < 11; j++) {
    const px = j * 22 - 12,
      py = 164 + Math.sin(j * 6.94 + index) * 13;
    c.fillStyle = j % 3 ? "#403d35" : "#82735d";
    c.fillRect(px, py, 21, 187 - py);
    c.beginPath();
    c.moveTo(px - 2, py);
    c.lineTo(px + 10, py - 12);
    c.lineTo(px + 23, py);
    c.fill();
    c.fillStyle = "#e7d29d";
    c.fillRect(px + 6, py + 5, 4, 6);
  }
  for (let i = 0; i < 1550; i++) {
    c.fillStyle = i % 3 ? "#ffeabb20" : "#110b0138";
    c.fillRect((i * 47) % 193, (i * 89) % 257, i % 13, 1);
  }
  const tex = w.own(new T.CanvasTexture(sheet));
  tex.colorSpace = T.SRGBColorSpace;
  const print = new T.Mesh(
    w.own(new T.PlaneGeometry(0.292, 0.39)),
    w.own(new T.MeshStandardMaterial({ map: tex, roughness: 0.38 })),
  );
  print.position.set(x, 1.57, -0.19);
  print.rotation.y = Math.PI;
  w.root.add(print);
}

export function sittingRoom(w) {
  const clock = { value: 0 };
  const screen = w.own(
    new T.MeshStandardMaterial({
      color: "#1a2121",
      roughness: 0.22,
      metalness: 0.25,
    }),
  );
  screen.onBeforeCompile = (s) => {
    s.uniforms.scan = clock;
    s.vertexShader =
      "varying vec2 panel;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n panel=uv;",
      );
    s.fragmentShader =
      "varying vec2 panel;uniform float scan;\n" +
      s.fragmentShader.replace(
        "#include <emissivemap_fragment>",
        `
      vec2 p=floor(panel*192.);
      vec3 n=fract(vec3(p.xyx+floor(scan*18.))*.1031);
      n+=dot(n,n.yzx+33.33);
      float snow=fract((n.x+n.y)*n.z);
      float line=smoothstep(.86,1.,sin(panel.y*18.-scan*3.));
      totalEmissiveRadiance+=vec3(.029,.049,.058)*(.36+snow*(.95+.74*line));
    `,
      );
  };
  const tv = w.box(-2.34, 1.22, -4.49, 1.42, 0.8, 0.038, screen);
  tv.castShadow = false;
  const flicker = new T.PointLight("#afdaeb", 1.01, 2.83);
  flicker.position.set(-2.36, 1.19, -4.308);
  w.root.add(flicker);
  w.machine = {
    origin: new T.Vector3(-2.32, 2.61, -3.88),
    update: (time, load, reduced) => {
      clock.value = reduced ? 0 : time;
      flicker.intensity =
        0.94 +
        (reduced
          ? 0
          : 0.04 * Math.sin(13 * time) + 0.065 * Math.cos(4.6 * time));
    },
  };
  const glaze = w.mat("#d4c9b0", 0.31);
  for (const [x, y, z] of [
    [2.49, 0.786, -2.04],
    [3.246, 1.035, -4.115],
    [3.29, 1.06, -4.13],
  ]) {
    w.cylinder(x, y, z, 0.119, 0.018, glaze);
    w.cylinder(x, y + 0.009, z, 0.09, 0.003, "#b78c58");
    for (let j = 1; j < 7; j++)
      w.cylinder(
        x + 0.064 * Math.cos(j * 5),
        y + 0.014,
        z + 0.059 * Math.sin(j * 3),
        j * 0.004,
        0.011,
        j % 3 ? "#925630" : "#877c48",
      );
  }
  w.box(2.36, 0.803, -1.84, 0.018, 0.011, 0.18, "#979a95").rotation.y = 0.51;
  w.cylinder(1.92, 0.922, -2.08, 0.032, 0.005, "#3a261c");
  w.cable(
    [
      [1.891, 0.902, -2.08],
      [1.836, 0.893, -2.08],
      [1.841, 0.842, -2.08],
      [1.889, 0.831, -2.08],
    ],
    0.007,
    "#a69b86",
  );
}

// The rail stays rigid. Displace progressively less fabric toward the top seam.
export function wardDivider(w, z) {
  const g = w.own(new T.PlaneGeometry(1.276, 1.98, 72, 12));
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      hang = 0.5 - p.getY(i) / 1.98;
    const fold = Math.sin(41 * x + 0.31 * Math.sin(9 * x) + hang * 0.66);
    p.setZ(
      i,
      fold * (0.042 + 0.027 * hang) + 0.029 * Math.cos(9 * x + hang * 4),
    );
    p.setY(i, p.getY(i) + 0.022 * hang * fold);
  }
  g.computeVertexNormals();
  const fabric = w.own(
    new T.MeshStandardMaterial({
      color: "#92afa8",
      side: T.DoubleSide,
      roughness: 0.98,
      normalMap: w.library.materials.plaster.normalMap,
      normalScale: new T.Vector2(0.16, 0.16),
    }),
  );
  const curtain = new T.Mesh(g, fabric);
  curtain.position.set(3.726, 1.398, z);
  curtain.castShadow = curtain.receiveShadow = true;
  w.root.add(curtain);
  for (let j = 0; j < 9; j++)
    w.box(3.133 + j * 0.149, 2.435, z, 0.013, 0.116, 0.015, "#a6b3ac");
  if (z > -7) {
    const origin = new T.Vector3(3.32, 1.31, -7.02);
    w.machine = {
      origin,
      update: (t, power, reduced, age) => {
        const wave = reduced
          ? 0
          : 0.037 *
            Math.exp(-1.42 * Math.max(0, age - 2.83)) *
            Math.sin(6 * Math.max(0, age - 2.83));
        curtain.rotation.x = wave;
        curtain.position.z = z - 0.99 * Math.sin(wave);
      },
    };
  }
}

export function feeder(w) {
  const tray = w.box(1.046, 1.004, -1.849, 0.485, 0.027, 0.301, "#5b625e");
  const sheet = w.paper(1.051, 1.024, -1.928, 0.065);
  sheet.userData.moving = true;
  let travel = 0;
  const status = w.own(
    new T.MeshStandardMaterial({ color: "#4a381b", emissive: "#f69638" }),
  );
  w.box(1.04, 0.87, -1.936, 0.062, 0.031, 0.018, status);
  w.machine = {
    origin: tray.position.clone(),
    update: (time, power, reduced, age) => {
      if (age < 4)
        travel = Math.max(travel, T.MathUtils.smoothstep(age, 2.24, 3.16));
      const feed = travel;
      sheet.position.z = -1.928 + 0.094 * feed;
      sheet.position.y =
        1.024 +
        (reduced ? 0 : Math.sin(57 * time) * 0.003 * Math.sin(feed * Math.PI));
      status.emissiveIntensity = age < 3.21 ? 1.72 : 0.03;
    },
  };
}
