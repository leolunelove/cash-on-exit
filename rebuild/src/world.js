import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { circleBox, circleDoor, damp } from "./math.js";
const boxGeometry = new THREE.BoxGeometry(1, 1, 1),
  cylinderGeometry = new THREE.CylinderGeometry(1, 1, 1, 12),
  softBox = new RoundedBoxGeometry(1, 1, 1, 2, 0.035);
export class World {
  constructor(scene, library) {
    this.scene = scene;
    this.library = library;
    this.root = new THREE.Group();
    scene.add(this.root);
    this.boxes = [];
    this.doors = [];
    this.items = [];
    this.lights = [];
    this.materials = new Map();
    this.textures = [];
    this.mode = "safehouse";
  }
  clear() {
    this.root.clear();
    this.boxes = [];
    this.doors = [];
    this.items = [];
    this.lights = [];
    this.textures.forEach((t) => t.dispose());
    this.textures = [];
  }
  mat(color, roughness = 0.8, metalness = 0) {
    const key = color + roughness + metalness;
    if (!this.materials.has(key))
      this.materials.set(
        key,
        new THREE.MeshStandardMaterial({ color, roughness, metalness }),
      );
    return this.materials.get(key);
  }
  box(x, y, z, w, h, d, material, solid = false, parent = this.root) {
    const mesh = new THREE.Mesh(
      parent !== this.root && h > 0.06 && w > 0.08 && d > 0.08
        ? softBox
        : boxGeometry,
      typeof material === "string" ? this.mat(material) : material,
    );
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    if (solid)
      this.boxes.push({ x, z, w, d, minY: y - h / 2, maxY: y + h / 2 });
    return mesh;
  }
  cylinder(x, y, z, r, h, material, parent = this.root) {
    const m = new THREE.Mesh(
      cylinderGeometry,
      typeof material === "string" ? this.mat(material) : material,
    );
    m.position.set(x, y, z);
    m.scale.set(r, h, r);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  label(
    text,
    x,
    y,
    z,
    width = 1.2,
    rotation = 0,
    bg = "#232a28",
    color = "#d7d9c9",
  ) {
    const c = document.createElement("canvas");
    c.width = 768;
    c.height = 256;
    const ctx = c.getContext("2d");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 768, 256);
    ctx.fillStyle = color;
    ctx.font = "600 58px monospace";
    ctx.textBaseline = "middle";
    text
      .split("\n")
      .forEach((s, i, a) =>
        ctx.fillText(s, 38, 128 + (i - (a.length - 1) / 2) * 76, 690),
      );
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(t);
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(width, width / 3),
      new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }),
    );
    m.position.set(x, y, z);
    m.rotation.y = rotation;
    this.root.add(m);
    return m;
  }
  light(x, y, z, color = "#f2d8ad", intensity = 20, size = 0.65) {
    this.box(x, y + 0.015, z, size, 0.045, 0.16, this.mat("#ded7ba", 0.5));
    const bulb = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 2,
    });
    this.box(x, y - 0.015, z, size * 0.85, 0.015, 0.13, bulb);
    const p = new THREE.SpotLight(
      color,
      intensity * 1.7,
      8,
      Math.PI / 2.8,
      0.65,
      2,
    );
    p.position.set(x, y - 0.1, z);
    p.target.position.set(x, 0, z);
    p.castShadow = this.lights.length < 2;
    this.lights.push(p);
    p.shadow.mapSize.set(256, 256);
    p.shadow.bias = -0.001;
    p.shadow.normalBias = 0.035;
    this.root.add(p, p.target);
    return p;
  }
  floor(x, z, w, d, material = "concrete") {
    this.box(x, -0.1, z, w, 0.2, d, this.library.materials[material]);
  }
  wall(x, z, w, d, height = 2.7) {
    this.box(
      x,
      height / 2,
      z,
      w,
      height,
      d,
      this.library.materials.plaster,
      true,
    );
    this.box(x, 0.08, z, w + 0.025, 0.16, d + 0.025, "#636d65");
  }
  ceiling(x, z, w, d, height = 2.72) {
    this.box(x, height, z, w, 0.1, d, this.mat("#727b73"));
  }
  doorway(x, z, axis = "z", width = 1.12, id = "door", paint = "#515c53") {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0, z);
    pivot.rotation.y = axis === "z" ? 0 : Math.PI / 2;
    this.root.add(pivot);
    const angle = pivot.rotation.y,
      leaf = new THREE.Group();
    pivot.add(leaf);
    this.box(width / 2, 1.22, 0, width, 2.44, 0.075, paint, false, leaf);
    this.box(
      width / 2,
      1.2,
      0.044,
      width - 0.13,
      2.1,
      0.018,
      this.mat("#596358"),
      false,
      leaf,
    );
    this.box(
      width - 0.14,
      1.07,
      0.085,
      0.18,
      0.035,
      0.06,
      this.mat("#b1b6ab", 0.32, 0.8),
      false,
      leaf,
    );
    this.box(
      width - 0.23,
      1.07,
      0.09,
      0.035,
      0.15,
      0.018,
      this.mat("#a4a99e", 0.4, 0.7),
      false,
      leaf,
    );
    const frame = new THREE.Group();
    frame.position.set(x, 0, z);
    frame.rotation.y = angle;
    this.root.add(frame);
    this.box(0, 1.25, 0, 0.08, 2.5, 0.15, "#303d35", false, frame);
    this.box(width, 1.25, 0, 0.08, 2.5, 0.15, "#303d35", false, frame);
    this.box(
      width / 2,
      2.49,
      0,
      width + 0.08,
      0.08,
      0.15,
      "#303d35",
      false,
      frame,
    );
    const door = {
      id,
      x,
      z,
      width,
      angle,
      base: angle,
      target: angle,
      pivot,
      leaf,
      frame,
      open: false,
      blocked: false,
    };
    this.doors.push(door);
    return door;
  }
  blocked(x, z, r = 0.25, ignoreDoor = null) {
    if (
      this.boxes.some(
        (b) => b.minY < 1.7 && b.maxY > 0.2 && circleBox(x, z, r, b),
      )
    )
      return true;
    return this.doors.some((d) => d !== ignoreDoor && circleDoor(x, z, r, d));
  }
  move(pos, dx, dz, r = 0.25) {
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.09));
    for (let i = 0; i < steps; i++) {
      if (!this.blocked(pos.x + dx / steps, pos.z, r)) pos.x += dx / steps;
      if (!this.blocked(pos.x, pos.z + dz / steps, r)) pos.z += dz / steps;
    }
  }
  toggle(door, player) {
    if (door.open) {
      door.target = door.base;
      door.open = false;
      return;
    }
    const dx = player.x - door.x,
      dz = player.z - door.z,
      c = Math.cos(door.base),
      s = Math.sin(door.base),
      side = dx * s + dz * c;
    door.target = door.base + (side >= 0 ? 1 : -1) * 1.47;
    door.open = true;
  }
  update(dt, player) {
    const lit = [...this.lights]
      .sort(
        (a, b) =>
          a.position.distanceToSquared(player) -
          b.position.distanceToSquared(player),
      )
      .slice(0, 2);
    for (const light of this.lights) light.castShadow = lit.includes(light);
    for (const item of this.items)
      if (item.lid)
        item.lid.rotation.x = damp(
          item.lid.rotation.x,
          item.lidTarget ?? 0,
          6,
          dt,
        );
    for (const d of this.doors) {
      const next = damp(d.angle, d.target, 5, dt);
      const steps = Math.max(1, Math.ceil(Math.abs(next - d.angle) / 0.06));
      const increment = (next - d.angle) / steps;
      d.blocked = false;
      for (let step = 0; step < steps; step++) {
        const angle = d.angle + increment;
        if (
          Math.abs(increment) > 0.00001 &&
          circleDoor(player.x, player.z, 0.3, d, angle)
        ) {
          d.blocked = true;
          break;
        }
        d.angle = angle;
      }
      d.pivot.rotation.y = d.angle;
    }
  }
  nearestDoor(pos, forward, max = 1.7) {
    let best = null;
    for (const d of this.doors) {
      const hx = d.x + Math.cos(d.angle) * d.width * 0.85,
        hz = d.z - Math.sin(d.angle) * d.width * 0.85,
        dx = hx - pos.x,
        dz = hz - pos.z,
        dist = Math.hypot(dx, dz);
      if (
        dist < max &&
        (dx * forward.x + dz * forward.z) / Math.max(0.01, dist) > 0.35 &&
        (!best || dist < best.distance)
      )
        best = { door: d, distance: dist, at: new THREE.Vector3(hx, 1.08, hz) };
    }
    return best;
  }
  desk(x, z, rotation = 0, kind = "office") {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = rotation;
    this.root.add(group);
    this.box(
      0,
      0.77,
      0,
      1.5,
      0.08,
      0.7,
      kind === "work" ? "#68756d" : "#665c46",
      false,
      group,
    );
    for (const a of [-0.64, 0.64])
      for (const b of [-0.25, 0.25])
        this.box(a, 0.38, b, 0.045, 0.75, 0.045, "#292f2b", false, group);
    this.box(0.46, 0.44, 0, 0.42, 0.57, 0.57, "#4d564c", false, group);
    for (let i = 0; i < 3; i++) {
      this.box(
        0.46,
        0.3 + i * 0.17,
        -0.3,
        0.37,
        0.13,
        0.025,
        "#66705f",
        false,
        group,
      );
      this.box(
        0.46,
        0.3 + i * 0.17,
        -0.324,
        0.12,
        0.015,
        0.018,
        "#a0a58c",
        false,
        group,
      );
    }
    for (let i = 0; i < 4; i++) {
      const paper = this.box(
        -0.2 + i * 0.1,
        0.819 + i * 0.001,
        -0.1 + i * 0.05,
        0.26,
        0.004,
        0.36,
        "#bdb9a1",
        false,
        group,
      );
      paper.rotation.y = 0.3 + i * 0.22;
    }
    this.cylinder(-0.52, 0.88, 0.13, 0.07, 0.15, "#bbb9a1", group);
    this.boxes.push({ x, z, w: 1.5, d: 0.7, minY: 0, maxY: 0.81 });
    return group;
  }
  chair(x, z, rotation = 0) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotation;
    this.root.add(g);
    this.box(0, 0.47, 0, 0.48, 0.09, 0.46, "#343e37", false, g);
    this.box(0, 0.79, 0.19, 0.49, 0.58, 0.07, "#38453a", false, g);
    for (const a of [-0.18, 0.18])
      for (const b of [-0.16, 0.16])
        this.box(a, 0.23, b, 0.025, 0.45, 0.025, "#30352f", false, g);
    this.boxes.push({ x, z, w: 0.46, d: 0.46, minY: 0, maxY: 0.6 });
  }
  shelf(x, z, rotation = 0) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotation;
    this.root.add(g);
    for (let h = 0; h < 5; h++) {
      this.box(0, 0.12 + h * 0.43, 0, 1.35, 0.035, 0.42, "#697069", false, g);
      for (let i = 0; i < 3; i++) {
        const colour = ["#77735e", "#545c50", "#94896c"][i];
        this.box(
          -0.45 + i * 0.44,
          0.29 + h * 0.43,
          0,
          0.34,
          0.27,
          0.32,
          colour,
          false,
          g,
        );
        this.box(
          -0.45 + i * 0.44,
          0.29 + h * 0.43,
          -0.165,
          0.2,
          0.08,
          0.004,
          "#b9b59d",
          false,
          g,
        );
      }
    }
    for (const a of [-0.65, 0.65])
      this.box(a, 1, 0, 0.035, 2.1, 0.4, "#303c34", false, g);
    this.boxes.push({ x, z, w: 1.35, d: 0.45, minY: 0, maxY: 2.1 });
  }
  sofa(x, z, rotation = 0) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotation;
    this.root.add(g);
    this.box(0, 0.32, 0, 1.9, 0.5, 0.8, "#4a5146", false, g);
    this.box(0, 0.72, 0.32, 1.9, 0.55, 0.18, "#505747", false, g);
    for (const a of [-0.86, 0.86])
      this.box(a, 0.55, 0, 0.16, 0.48, 0.8, "#535949", false, g);
    for (const a of [-0.42, 0.42])
      this.box(a, 0.62, -0.03, 0.75, 0.12, 0.58, "#62654f", false, g);
    this.boxes.push({
      x,
      z,
      w: rotation ? 0.8 : 1.9,
      d: rotation ? 1.9 : 0.8,
      minY: 0,
      maxY: 1,
    });
  }
  clutter(x, z) {
    for (let i = 0; i < 7; i++) {
      const a = i * 2.39,
        rad = 0.2 + (i % 3) * 0.22;
      const b = this.box(
        x + Math.cos(a) * rad,
        0.05,
        z + Math.sin(a) * rad,
        0.15,
        0.05,
        0.24,
        ["#847860", "#b4b19a", "#545e50"][i % 3],
      );
      b.rotation.y = a;
    }
  }
  case(x, z, id = "case") {
    const g = new THREE.Group();
    g.position.set(x, 0.28, z);
    this.root.add(g);
    this.box(
      0,
      0,
      0,
      0.52,
      0.18,
      0.33,
      this.mat("#26362e", 0.65, 0.25),
      false,
      g,
    );
    const lid = new THREE.Group();
    lid.position.set(0, 0.08, 0.16);
    g.add(lid);
    this.box(0, 0.02, -0.16, 0.54, 0.04, 0.35, "#3b4b3e", false, lid);
    for (const a of [-0.19, 0.19])
      this.box(
        a,
        0.02,
        -0.18,
        0.06,
        0.075,
        0.025,
        this.mat("#9c9b82", 0.35, 0.65),
        false,
        g,
      );
    this.box(0, 0.025, -0.21, 0.2, 0.04, 0.03, "#1c2420", false, g);
    const item = {
      id,
      group: g,
      lid,
      lidTarget: 0,
      pos: new THREE.Vector3(x, 0.35, z),
      active: true,
    };
    this.items.push(item);
    return item;
  }
  safehouse() {
    this.clear();
    this.mode = "safehouse";
    this.floor(0, 0, 7, 9, "concrete");
    this.ceiling(0, 0, 7, 9);
    this.wall(0, -4.5, 7, 0.18);
    this.wall(-3.5, 0, 0.18, 9);
    this.wall(3.5, 0, 0.18, 9);
    this.wall(-1.9, 4.5, 3.2, 0.18);
    this.wall(2, 4.5, 3, 0.18);
    this.doorway(-0.5, 4.5, "z", 1, "safe-exit");
    this.desk(0, -3.8);
    this.chair(0.3, -2.8, Math.PI);
    this.label("CASH ON EXIT\nPRIVATE CONTRACTS", 0, 1.94, -4.39, 2.2);
    this.desk(-2.9, -0.4, Math.PI / 2, "work");
    this.label("EQUIPMENT / ISSUE", -3.38, 1.7, -0.5, 1.3, Math.PI / 2);
    this.shelf(2.9, -2.8, -Math.PI / 2);
    this.sofa(2.85, 1, Math.PI / 2);
    this.box(-2.9, 0.55, 2.8, 0.8, 1.1, 0.7, "#4a584e", true);
    this.label("EXIT / VAN", 0, 2.3, 4.38, 0.8, Math.PI);
    this.light(0, 2.58, -1, "#d6e4d4", 36, 1.4);
    this.light(0, 2.58, 3, "#e8cfab", 22);
    this.box(-0.45, 1.45, -3.97, 0.035, 0.4, 0.035, "#262f28");
    this.box(-0.45, 1.67, -3.97, 0.4, 0.055, 0.2, "#5c6859");
    this.clutter(-2, -3.5);
    return { spawn: new THREE.Vector3(0, 0, 2.5), yaw: 0, pitch: 0 };
  }
  site(job) {
    this.clear();
    this.mode = "site";
    const industrial = job.id === "clear";
    this.floor(0, -5, 9, 10, industrial ? "concrete" : "wood");
    this.ceiling(0, -5, 9, 10);
    this.floor(0, 4.7, 11, 9.4, "concrete");
    this.wall(-4.5, -5, 0.18, 10);
    this.wall(4.5, -5, 0.18, 10);
    this.wall(0, -10, 9, 0.18);
    this.wall(-2.55, 0, 3.9, 0.22, 3.2);
    this.wall(2.55, 0, 3.9, 0.22, 3.2);
    this.doorway(
      -0.56,
      0,
      "z",
      1.12,
      "entry",
      industrial ? "#445d5b" : "#5f6656",
    );
    this.label(job.site, 0, 2.8, 0.14, 2.4);
    for (const side of [-1, 1]) {
      const x = side * 0.85;
      for (const [a, b] of [
        [-10, -8.2],
        [-7, -3],
        [-1.8, 0],
      ])
        this.wall(x, (a + b) / 2, 0.15, b - a);
      this.doorway(x, -1.8, "x", 1.2, side < 0 ? "front-left" : "front-right");
      this.doorway(x, -7, "x", 1.2, side < 0 ? "rear-left" : "rear-right");
      this.wall(side * 2.68, -5.1, 3.65, 0.14);
    }
    this.wall(-5.5, 4.5, 0.2, 9, 4);
    this.wall(5.5, 4.5, 0.2, 9, 4);
    this.wall(0, 9.4, 11, 0.2, 4);
    this.label("AUTHORIZED ACCESS ONLY", -2.6, 1.9, 0.15, 1.6);
    this.box(-3.8, 0.5, 2, 1.1, 1, 0.7, "#48574f", true);
    this.box(3.9, 0.6, 1.3, 0.9, 1.2, 0.6, "#374841", true);
    for (const x of [-4.45, 4.45])
      for (const z of [-3.4, -7.8]) {
        const rot = x < 0 ? Math.PI / 2 : -Math.PI / 2;
        const w = this.box(
          x,
          1.65,
          z,
          0.025,
          1.2,
          1.7,
          this.mat("#263b3d", 0.2, 0.4),
        );
        this.label(
          "||||||||||||||||",
          x + (x < 0 ? 0.03 : -0.03),
          1.65,
          z,
          1.65,
          rot,
          "#293634",
          "#6b7d70",
        );
      }
    if (industrial) {
      this.shelf(-3.65, -3, Math.PI / 2);
      this.desk(2.8, -3.9);
      this.shelf(3.6, -7.6, -Math.PI / 2);
      this.desk(-3, -8.8);
      this.clutter(-2.7, -6.6);
      this.box(-3.7, 0.45, -8.9, 1.05, 0.9, 0.7, "#6c7564", true);
      this.label("NIGHT SHIFT\nINCIDENT LOG", -2.9, 1.9, -9.88, 1.3);
    } else {
      this.sofa(-3.8, -3.1, Math.PI / 2);
      this.box(-2.4, 0.32, -3.3, 0.8, 0.6, 0.5, "#5d5445", true);
      this.chair(-2, -1, 1);
      this.box(3.8, 0.5, -2.7, 0.9, 1, 3.6, "#a4a796", true);
      this.box(3.8, 1.06, -2.7, 1, 0.06, 3.7, "#414c45");
      this.label("04 / VOSS", -1.5, 1.7, -0.11, 0.8, Math.PI);
      this.shelf(-3.65, -7.9, Math.PI / 2);
      this.box(3.1, 0.3, -8.1, 1.8, 0.6, 2.3, "#626d66", true);
      this.box(3.1, 0.65, -8, 1.75, 0.16, 2.1, "#8c8c78");
      this.box(3.1, 0.8, -8.75, 0.9, 0.18, 0.5, "#b8b39c");
      this.clutter(-2.6, -4.5);
      for (const z of [-1.4, -2.4, -3.4]) {
        this.box(3.32, 0.54, z, 0.035, 0.78, 0.86, "#8c9586");
        this.box(3.28, 0.82, z, 0.035, 0.025, 0.24, "#b4b7a5");
      }
      this.box(
        3.27,
        0.54,
        -2.4,
        0.03,
        0.48,
        0.63,
        this.mat("#172221", 0.22, 0.5),
      );
      for (const z of [-2.6, -2.2])
        this.cylinder(3.76, 1.105, z, 0.11, 0.015, "#202820");
      this.box(
        3.8,
        1.1,
        -3.4,
        0.48,
        0.02,
        0.51,
        this.mat("#4d5c58", 0.3, 0.65),
      );
      this.box(3.8, 1.115, -3.4, 0.38, 0.01, 0.41, "#182421");
      this.cylinder(
        3.92,
        1.22,
        -3.4,
        0.014,
        0.25,
        this.mat("#9ca9a2", 0.18, 0.9),
      );
      for (const [x, z] of [
        [3.6, -1.3],
        [3.9, -1.5],
      ]) {
        this.cylinder(x, 1.2, z, 0.045, 0.21, this.mat("#3e5947", 0.25, 0.2));
        this.cylinder(x, 1.32, z, 0.023, 0.035, "#777c68");
      }
      this.box(
        -4.36,
        1.6,
        -3.2,
        0.035,
        0.65,
        1.05,
        this.mat("#131d1e", 0.2, 0.4),
      );
      this.box(-4.32, 1.6, -3.2, 0.02, 0.56, 0.94, this.mat("#2d3a37", 0.23));
      for (let i = 0; i < 3; i++) {
        const book = this.box(
          -2.3 + i * 0.06,
          0.66 + i * 0.04,
          -3.3,
          0.25,
          0.035,
          0.35,
          ["#7d5c48", "#627566", "#b6ac83"][i],
        );
        book.rotation.y = 0.15 * i;
      }
      this.cylinder(-2.1, 0.75, -3.1, 0.045, 0.13, "#b5b39b");
      this.box(-4.36, 0.4, -1, 0.035, 0.13, 0.09, "#b5b9a7");
    }
    for (const z of [-1.1, -5.2, -9])
      this.light(0, 2.57, z, industrial ? "#c8d8d2" : "#e7d6b4", 14, 0.7);
    this.light(-2.7, 2.57, -3.2, "#e4d0ad", 27);
    this.light(2.8, 2.57, -2.5, "#d4ded2", 24);
    this.light(-2.6, 2.57, -7.8, "#d1dccc", 22);
    this.light(2.8, 2.57, -7.8, "#c4d2ca", 23);
    this.light(0, 3, 1.2, "#c6d1c7", 28);
    // A full-size, openable service van; equipment and player start inside.
    this.floor(0, 7.6, 2.25, 3.55, "concrete");
    this.box(-1.17, 1.15, 7.6, 0.12, 2.3, 3.6, "#586963", true);
    this.box(1.17, 1.15, 7.6, 0.12, 2.3, 3.6, "#586963", true);
    this.box(0, 1.1, 9.35, 2.4, 2.2, 0.12, "#3c4b45", true);
    this.box(0, 2.3, 7.6, 2.4, 0.1, 3.6, "#56665f");
    this.box(0.82, 0.5, 6.6, 0.5, 0.9, 0.9, "#3b4b3f", true);
    const kit = this.case(0.7, 6.6, "kit");
    kit.group.position.y = 0.99;
    kit.pos.y = 1.08;
    this.doorway(-1.12, 5.85, "z", 2.24, "van", "#52635b");
    this.label("CASH ON EXIT\nPRIVATE HIRE", 0, 1.7, 9.24, 1.6, Math.PI);
    this.light(0, 2.18, 8, "#d5dfd2", 17);
    this.contactAt = new THREE.Vector3(2, 0, 1.8);
    this.case(-2.65, -7.7, "payment");
    this.case(2.9, -8.9, "file");
    return { spawn: new THREE.Vector3(0, 0, 7), yaw: -1.05, pitch: -0.28 };
  }
  arena(kind) {
    this.clear();
    this.mode = "arena";
    this.floor(0, 0, 12, 14, "concrete");
    this.ceiling(0, 0, 12, 14, 3.45);
    this.wall(-6, 0, 0.2, 14, 3.4);
    this.wall(6, 0, 0.2, 14, 3.4);
    this.wall(0, -7, 12, 0.2, 3.4);
    this.wall(0, 7, 12, 0.2, 3.4);
    for (const [x, z, w, d] of [
      [-2, 1, 0.22, 5],
      [2, -1, 0.22, 5],
      [0, -4, 3, 0.2],
      [-3, -3, 2, 0.2],
      [3, 3, 2, 0.2],
      [-4, 4, 1, 1],
      [4, -4, 1, 1],
    ]) {
      this.box(x, 1.0, z, w, 2, d, "#68716a", true);
      this.box(x, 2.05, z, w + 0.1, 0.1, d + 0.1, "#3c4840");
    }
    for (const x of [-4, 0, 4])
      for (const z of [-4, 3]) this.light(x, 3.15, z, "#d2dbce", 28, 1);
    this.label(
      kind === "zombies"
        ? "CONTAINMENT / BLACK SITE"
        : "FIELD EXERCISES / LIVE FEED",
      0,
      2.5,
      -6.88,
      3.5,
    );
    this.windows = [];
    for (const x of [-4, 4]) {
      this.box(x, 1.45, -6.86, 1.4, 1.7, 0.06, "#101e1d");
      const window = { x, z: -6.7, boards: [], progress: 0, last: 0 };
      for (let i = 0; i < 4; i++) {
        const board = this.box(
          x,
          1.05 + i * 0.3,
          -6.76,
          1.55,
          0.17,
          0.08,
          "#6b5f47",
        );
        board.rotation.z = (i % 2 ? 1 : -1) * 0.12;
        window.boards.push(board);
      }
      this.windows.push(window);
    }
    this.spawns = [
      new THREE.Vector3(-4.4, 0, -5.3),
      new THREE.Vector3(4.4, 0, -5.3),
      new THREE.Vector3(0, 0, -5.9),
    ];
    return { spawn: new THREE.Vector3(0, 0, 5.5), yaw: 0, pitch: 0 };
  }
}
