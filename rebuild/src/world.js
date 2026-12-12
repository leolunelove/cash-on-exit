import { market } from "./market.js";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { architecturalBox } from "./surfaces.js";
import { circleBox, circleDoor, damp } from "./math.js";
import { crossesBox, crossesDoor } from "./awareness.js";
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
    this.windows = [];
    this.items = [];
    this.lights = [];
    this.materials = new Map();
    this.resources = new Set();
    this.geometry = new Map();
    this.daylights = [];
    this.mode = "safehouse";
  }
  own(resource) {
    this.resources.add(resource);
    return resource;
  }
  clear() {
    // Only release per-room objects. Cloned props share the library's geometry and materials.
    for (const resource of this.resources) resource.dispose();
    this.resources.clear();
    for (const light of [...this.lights, ...this.daylights]) light.dispose();
    this.lightOrigin = null;
    this.root.clear();
    this.boxes = [];
    this.doors = [];
    this.windows = [];
    this.items = [];
    this.lights = [];
    this.daylights = [];
  }
  mat(color, roughness = 0.8, metalness = 0) {
    const key = color + roughness + metalness;
    if (!this.materials.has(key))
      this.materials.set(
        key,
        new THREE.MeshStandardMaterial({
          color,
          roughness,
          metalness,
          normalMap: this.library.materials?.metal?.normalMap ?? null,
          normalScale: new THREE.Vector2(0.12, 0.12),
          roughnessMap: this.library.materials?.metal?.roughnessMap ?? null,
        }),
      );
    return this.materials.get(key);
  }
  box(x, y, z, w, h, d, material, solid = false, parent = this.root) {
    const key = `${w}/${h}/${d}`;
    if (!this.geometry.has(key))
      this.geometry.set(key, architecturalBox(w, h, d));
    const mesh = new THREE.Mesh(
      this.geometry.get(key),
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
    this.own(t);
    const m = new THREE.Mesh(
      this.own(new THREE.PlaneGeometry(width, width / 3)),
      this.own(new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 })),
    );
    m.position.set(x, y, z);
    m.rotation.y = rotation;
    this.root.add(m);
    return m;
  }
  light(x, y, z, color = "#f2d8ad", intensity = 20, size = 0.65) {
    this.box(x, y + 0.015, z, size, 0.045, 0.16, this.mat("#ded7ba", 0.5));
    const bulb = this.own(
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 2,
      }),
    );
    const tube = this.box(x, y - 0.015, z, size * 0.85, 0.015, 0.13, bulb);
    const p = new THREE.SpotLight(
      color,
      intensity * 1.4,
      8,
      Math.PI / 2.55,
      0.65,
      2,
    );
    p.position.set(x, y - 0.1, z);
    p.target.position.set(x, 0, z);
    p.castShadow = this.lights.length < 2;
    p.tube = tube;
    p.powerLevel = p.intensity;
    this.lights.push(p);
    p.shadow.mapSize.set(1024, 1024);
    p.shadow.bias = -0.001;
    p.shadow.normalBias = 0.012;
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
      this.library.materials[this.mode === "arena" ? "damaged" : "plaster"],
      true,
    );
    this.box(x, 0.08, z, w + 0.025, 0.16, d + 0.025, this.mat("#716c60", 0.72));
    this.box(x, height - 0.045, z, w + 0.03, 0.09, d + 0.03, "#a59e8e");
  }
  ceiling(x, z, w, d, height = 2.72) {
    this.box(x, height, z, w, 0.1, d, this.library.materials.plaster);
  }
  windowWall(x, start, end, openings, width = 1.65, y = 1.65, height = 1.2) {
    let cursor = start;
    const material = this.library.materials.plaster;
    for (const z of openings) {
      const left = z - width / 2,
        right = z + width / 2;
      if (left > cursor) this.wall(x, (cursor + left) / 2, 0.18, left - cursor);
      const bottom = y - height / 2,
        top = y + height / 2;
      this.box(x, bottom / 2, z, 0.18, bottom, width, material, true);
      this.box(x, (top + 2.7) / 2, z, 0.18, 2.7 - top, width, material, true);
      cursor = right;
    }
    if (cursor < end) this.wall(x, (cursor + end) / 2, 0.18, end - cursor);
  }
  windowLight(x, y, z, targetX, targetZ, intensity = 22) {
    const light = new THREE.SpotLight("#cedeee", intensity, 10, 0.63, 0.72, 2);
    light.position.set(x, y, z);
    light.target.position.set(targetX, 0.4, targetZ);
    light.castShadow = true;
    this.daylights.push(light);
    light.shadow.mapSize.set(1024, 1024);
    light.shadow.normalBias = 0.012;
    light.shadow.bias = -0.0002;
    this.root.add(light, light.target);
    // Low reflected bounce at the sill; the room's unlit recesses remain dark.
    const bounce = new THREE.PointLight("#a7bed2", 1.1, 3.5, 2);
    bounce.position.set(x + Math.sign(targetX - x) * 0.9, 1.3, z);
    this.root.add(bounce);
    return light;
  }
  doorway(x, z, axis = "z", width = 1.12, id = "door", paint = "#515c53") {
    if (id === "van" && width > 2) {
      const left = this.doorway(x, z, axis, width / 2, id, "#b9bbb5");
      const right = this.doorway(x + width, z, axis, width / 2, id, "#b9bbb5");
      right.angle = right.base = right.target = Math.PI;
      right.pivot.rotation.y = right.frame.rotation.y = Math.PI;
      left.frame.children[1].visible = right.frame.children[1].visible = false;
      left.pair = right;
      right.pair = left;
      return left;
    }
    const pivot = new THREE.Group();
    pivot.position.set(x, 0, z);
    pivot.rotation.y = axis === "z" ? 0 : Math.PI / 2;
    this.root.add(pivot);
    const angle = pivot.rotation.y,
      leaf = new THREE.Group();
    pivot.add(leaf);
    this.box(
      width / 2,
      1.22,
      0,
      width,
      2.44,
      0.075,
      this.mat(paint, 0.64, 0.12),
      false,
      leaf,
    );
    this.box(
      width / 2,
      1.2,
      0.044,
      width - 0.13,
      2.1,
      0.018,
      this.mat(paint, 0.7, 0.05),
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
    for (const y of [0.28, 1.2, 2.16]) {
      this.cylinder(
        0.018,
        y,
        0.055,
        0.015,
        0.1,
        this.mat("#8b887c", 0.35, 0.8),
        leaf,
      );
    }
    for (const face of [-1, 1]) {
      this.box(
        width - 0.23,
        1.07,
        face * 0.055,
        0.04,
        0.18,
        0.015,
        this.mat("#a5a39b", 0.27, 0.85),
        false,
        leaf,
      );
      this.box(
        width - 0.15,
        1.09,
        face * 0.085,
        0.17,
        0.026,
        0.04,
        this.mat("#bdb8ab", 0.24, 0.85),
        false,
        leaf,
      );
    }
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
    door.velocity = 0;
    door.free = false;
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
  navigationBlocked(x, z, r = 0.23) {
    // Closed doors are routes that can be forced, never permission to cross walls.
    return (
      this.boxes.some(
        (b) => b.minY < 1.7 && b.maxY > 0.2 && circleBox(x, z, r, b),
      ) ||
      this.doors.some(
        (d) =>
          d.open &&
          circleDoor(x, z, r, d, d.blocked ? d.angle : (d.target ?? d.angle)),
      )
    );
  }
  soundTransmission(from, to) {
    const walls = this.boxes.filter(
      (b) =>
        b.minY < 1.35 &&
        b.maxY > 1.35 &&
        b.maxY - b.minY > 1.5 &&
        crossesBox(from, to, b),
    ).length;
    const doors = this.doors.filter((d) => crossesDoor(from, to, d)).length;
    return Math.max(0.08, 0.56 ** walls * 0.65 ** doors);
  }
  sightClear(from, to) {
    return (
      !this.boxes.some(
        (b) => b.minY < 1.35 && b.maxY > 1.35 && crossesBox(from, to, b),
      ) && !this.doors.some((d) => crossesDoor(from, to, d))
    );
  }
  move(pos, dx, dz, r = 0.25) {
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.09));
    for (let i = 0; i < steps; i++) {
      if (!this.blocked(pos.x + dx / steps, pos.z, r)) pos.x += dx / steps;
      if (!this.blocked(pos.x, pos.z + dz / steps, r)) pos.z += dz / steps;
    }
  }
  toggle(door, player, paired = false) {
    if (door.pair && !paired) this.toggle(door.pair, player, true);
    door.free = false;
    door.velocity = 0;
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
  // Project the impulse onto the direction of travel at the contact point.
  strikeDoor(door, point, direction, strength = 1) {
    const c = Math.cos(door.angle),
      s = Math.sin(door.angle);
    const lever = THREE.MathUtils.clamp(
      ((point.x - door.x) * c - (point.z - door.z) * s) / door.width,
      0,
      1,
    );
    const impulse =
      -(direction.x * s + direction.z * c) * lever * strength * 4.1;
    if (Math.abs(impulse) < 0.015) return;
    door.free = true;
    door.velocity = THREE.MathUtils.clamp(door.velocity + impulse, -8, 8);
  }
  update(dt, player, people = []) {
    if (this.lightOrigin && this.lightOrigin.distanceToSquared(player) < 0.04) {
      this.updateDoors(dt, player, people);
      return;
    }
    this.lightOrigin = player.clone();
    const lit = [...this.lights]
      .sort(
        (a, b) =>
          a.position.distanceToSquared(player) -
          b.position.distanceToSquared(player),
      )
      .slice(0, 2);
    for (const light of this.lights) light.castShadow = lit.includes(light);
    const daylight = [...this.daylights].sort(
      (a, b) =>
        a.position.distanceToSquared(player) -
        b.position.distanceToSquared(player),
    )[0];
    for (const light of this.daylights) light.castShadow = light === daylight;
    this.updateDoors(dt, player, people);
  }
  updateDoors(dt, player, people = []) {
    for (const item of this.items)
      if (item.lid)
        item.lid.rotation.x = damp(
          item.lid.rotation.x,
          item.lidTarget ?? 0,
          6,
          dt,
        );
    for (const d of this.doors) {
      const drag = Math.exp(-3.55 * dt);
      const next = d.free
        ? d.angle + (d.velocity * (1 - drag)) / 3.55
        : damp(d.angle, d.target, 5, dt);
      d.velocity *= drag;
      const steps = Math.max(1, Math.ceil(Math.abs(next - d.angle) / 0.06));
      const increment = (next - d.angle) / steps;
      d.blocked = false;
      for (let step = 0; step < steps; step++) {
        const angle = d.angle + increment;
        if (
          Math.abs(increment) > 0.00001 &&
          (circleDoor(player.x, player.z, 0.275, d, angle) ||
            people.some(
              (a) => !a.dead && circleDoor(a.pos.x, a.pos.z, 0.22, d, angle),
            ))
        ) {
          d.blocked = true;
          if (d.free) d.velocity *= -0.24;
          break;
        }
        if (d.free && Math.abs(angle - d.base) > 1.51) {
          d.angle = d.base + Math.sign(angle - d.base) * 1.51;
          d.velocity *= -0.27;
          break;
        }
        d.angle = angle;
      }
      if (d.free) {
        if (Math.abs(d.velocity) < 0.035) {
          d.velocity = 0;
          d.free = false;
          d.target = Math.abs(d.angle - d.base) < 0.14 ? d.base : d.angle;
        } else d.target = d.angle;
        d.open = Math.abs(d.target - d.base) > 0.18;
      }
      d.pivot.rotation.y = d.angle;
    }
  }
  handlePoint(d, player) {
    const c = Math.cos(d.angle),
      s = Math.sin(d.angle);
    const face =
      ((player.x - d.x) * s + (player.z - d.z) * c >= 0 ? 1 : -1) * 0.092;
    return new THREE.Vector3(
      d.x + c * (d.width - 0.14) + s * face,
      1.09,
      d.z - s * (d.width - 0.14) + c * face,
    );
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
  prop(
    name,
    x,
    y,
    z,
    { width, height, depth, rotation = 0, parent = this.root } = {},
  ) {
    const object = this.library.props[name].clone(true);
    const bounds = new THREE.Box3().setFromObject(object);
    const size = bounds.getSize(new THREE.Vector3());
    const uniform = width ? width / size.x : height ? height / size.y : 1;
    const scale = new THREE.Vector3(
      width ? width / size.x : uniform,
      height ? height / size.y : uniform,
      depth ? depth / size.z : uniform,
    );
    const center = bounds.getCenter(new THREE.Vector3());
    object.position.set(
      -center.x * scale.x,
      -bounds.min.y * scale.y,
      -center.z * scale.z,
    );
    object.scale.copy(scale);
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = rotation;
    group.add(object);
    parent.add(group);
    return group;
  }
  paper(x, y, z, rotation = 0, parent = this.root) {
    if (!this.paperMaterial) {
      const c = document.createElement("canvas");
      c.width = 512;
      c.height = 768;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#c8c1ab";
      ctx.fillRect(0, 0, 512, 768);
      ctx.fillStyle = "#5b5b53";
      ctx.font = "bold 25px monospace";
      ctx.fillText("PRIVATE CONTRACT SERVICES", 36, 65);
      ctx.font = "18px monospace";
      ctx.fillText("FIELD REPORT / COPY", 36, 107);
      for (let i = 0; i < 24; i++) {
        ctx.fillStyle = i % 5 === 0 ? "#626258" : "#8a8677";
        ctx.fillRect(36, 160 + i * 21, 140 + ((i * 97) % 300), 3);
      }
      const texture = new THREE.CanvasTexture(c);
      texture.colorSpace = THREE.SRGBColorSpace;
      this.paperMaterial = new THREE.MeshStandardMaterial({
        map: texture,
        roughness: 0.95,
        side: THREE.DoubleSide,
      });
    }
    const sheet = new THREE.Mesh(
      this.own(new THREE.PlaneGeometry(0.21, 0.297)),
      this.paperMaterial,
    );
    sheet.rotation.set(-Math.PI / 2, 0, rotation);
    sheet.position.set(x, y, z);
    sheet.receiveShadow = true;
    parent.add(sheet);
    return sheet;
  }
  cable(points, radius = 0.006, color = "#2d2b28") {
    const curve = new THREE.CatmullRomCurve3(
      points.map((p) => new THREE.Vector3(...p)),
    );
    const mesh = new THREE.Mesh(
      this.own(new THREE.TubeGeometry(curve, 24, radius, 6, false)),
      this.mat(color, 0.82),
    );
    this.root.add(mesh);
    return mesh;
  }
  grime(
    x,
    y,
    z,
    width,
    height,
    rotation = 0,
    type = "leaking003",
    opacity = 0.38,
  ) {
    const material = this.own(
      new THREE.MeshStandardMaterial({
        map: this.library.decals[type],
        transparent: true,
        opacity,
        depthWrite: false,
        roughness: 1,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    );
    const mesh = new THREE.Mesh(
      this.own(new THREE.PlaneGeometry(width, height)),
      material,
    );
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotation;
    this.root.add(mesh);
    return mesh;
  }
  radiator(x, z, rotation = 0) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotation;
    this.root.add(g);
    for (let i = 0; i < 13; i++)
      this.box(
        -0.48 + i * 0.08,
        0.56,
        0,
        0.052,
        0.65,
        0.12,
        this.mat("#c9c4b7", 0.72),
        false,
        g,
      );
    for (const y of [0.25, 0.86]) {
      const p = this.cylinder(
        0,
        y,
        0,
        0.025,
        1.05,
        this.mat("#a8a496", 0.75),
        g,
      );
      p.rotation.z = Math.PI / 2;
    }
    this.cylinder(0.58, 0.4, 0, 0.016, 0.8, this.mat("#938375", 0.4, 0.55), g);
    this.cylinder(0.58, 0.8, 0, 0.04, 0.05, "#bbb5a7", g);
  }
  window(
    x,
    y,
    z,
    width = 1.65,
    height = 1.2,
    rotation = 0,
    blinds = true,
    opening = false,
  ) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotation;
    this.root.add(g);
    // A recessed opening with thin glass, rather than a painted rectangle.
    const glass = this.box(
      0,
      0,
      0.04,
      width,
      height,
      0.016,
      this.own(
        new THREE.MeshStandardMaterial({
          color: "#6c7c87",
          emissive: "#8fa4b0",
          emissiveIntensity: 0.08,
          metalness: 0.05,
          roughness: 0.12,
          transparent: opening,
          opacity: opening ? 0.16 : 1,
          depthWrite: !opening,
        }),
      ),
      false,
      g,
    );
    glass.castShadow = !opening;
    // An exterior wall beyond the opening gives depth and parallax through it.
    if (opening)
      this.box(
        0,
        0.15,
        -2.4,
        width + 1.4,
        height + 1.6,
        0.16,
        this.library.materials.brick,
        false,
        g,
      );
    for (const side of [-1, 1])
      this.box(
        side * (width / 2 + 0.04),
        0,
        -0.05,
        0.08,
        height + 0.16,
        0.3,
        this.library.materials.plaster,
        false,
        g,
      );
    for (const a of [-1, 1]) {
      this.box(
        a * (width / 2 + 0.025),
        0,
        0.075,
        0.055,
        height + 0.12,
        0.065,
        "#b6b2a7",
        false,
        g,
      );
      this.box(
        0,
        a * (height / 2 + 0.025),
        0.075,
        width + 0.1,
        0.06,
        0.065,
        "#b6b2a7",
        false,
        g,
      );
    }
    this.box(0, 0, 0.08, 0.042, height, 0.05, "#a39d91", false, g);
    this.box(
      0,
      -height / 2 - 0.08,
      0.13,
      width + 0.22,
      0.07,
      0.28,
      this.library.materials.timber,
      false,
      g,
    );
    if (blinds) {
      for (let i = 0; i < 19; i++) {
        const l = this.box(
          0,
          height / 2 - 0.045 - (i * height) / 19,
          0.13,
          width,
          0.018,
          0.065,
          "#9f9b90",
          false,
          g,
        );
        l.rotation.x = 0.93;
      }
      for (const a of [-0.38, 0.38])
        this.box(width * a, 0, 0.16, 0.007, height, 0.006, "#d1cbbb", false, g);
    }
    return g;
  }
  desk(x, z, rotation = 0, kind = "office") {
    const group = this.prop("desk", x, 0, z, {
      width: 1.6,
      height: 0.8,
      depth: 0.76,
      rotation,
    });
    for (let i = 0; i < 4; i++)
      this.paper(
        -0.12 + i * 0.04,
        0.805 + i * 0.002,
        -0.02 + i * 0.04,
        0.1 + i * 0.19,
        group,
      );
    this.prop("laptop", 0.33, 0.8, 0.14, {
      width: 0.34,
      rotation: Math.PI,
      parent: group,
    });
    this.prop("lamp", -0.57, 0.8, 0.12, {
      height: 0.38,
      rotation: -0.5,
      parent: group,
    });
    const cup = this.cylinder(
      -0.4,
      0.858,
      -0.2,
      0.035,
      0.11,
      this.mat("#b5b1a4", 0.45),
      group,
    );
    this.cylinder(
      -0.4,
      0.915,
      -0.2,
      0.029,
      0.003,
      this.mat("#31271d", 0.25),
      group,
    );
    const lampLight = new THREE.PointLight("#ffcb8f", 0.65, 2.6, 2);
    lampLight.position.set(-0.57, 1.09, 0.1);
    group.add(lampLight);
    this.boxes.push({
      x,
      z,
      w: rotation ? 0.76 : 1.6,
      d: rotation ? 1.6 : 0.76,
      minY: 0,
      maxY: 0.81,
    });
    return group;
  }
  chair(x, z, rotation = 0) {
    const g = this.prop("chair", x, 0, z, {
      width: 0.5,
      height: 0.92,
      depth: 0.51,
      rotation,
    });
    this.boxes.push({ x, z, w: 0.46, d: 0.46, minY: 0, maxY: 0.6 });
    return g;
  }
  shelf(x, z, rotation = 0) {
    const g = this.prop("rack", x, 0, z, {
      width: 1.35,
      height: 2.1,
      depth: 0.45,
      rotation,
    });
    for (let h = 0; h < 4; h++)
      for (let i = 0; i < 3; i++) {
        const m = this.library.materials.timber;
        this.box(
          -0.42 + i * 0.43,
          0.26 + h * 0.49,
          0,
          0.32,
          0.24,
          0.32,
          m,
          false,
          g,
        );
        this.box(
          -0.42 + i * 0.43,
          0.27 + h * 0.49,
          -0.165,
          0.17,
          0.065,
          0.002,
          "#c2b7a0",
          false,
          g,
        );
        this.box(
          -0.42 + i * 0.43,
          0.384 + h * 0.49,
          0,
          0.042,
          0.004,
          0.33,
          "#a58c60",
          false,
          g,
        );
      }
    this.boxes.push({
      x,
      z,
      w: rotation ? 0.45 : 1.35,
      d: rotation ? 1.35 : 0.45,
      minY: 0,
      maxY: 2.1,
    });
    return g;
  }
  sofa(x, z, rotation = 0) {
    const g = this.prop("sofa", x, 0, z, { width: 1.9, rotation });
    this.boxes.push({
      x,
      z,
      w: rotation ? 0.86 : 1.9,
      d: rotation ? 1.9 : 0.86,
      minY: 0,
      maxY: 1,
    });
    return g;
  }
  clutter(x, z) {
    for (let i = 0; i < 6; i++) {
      const angle = i * 2.39,
        rad = 0.2 + (i % 3) * 0.22;
      this.paper(
        x + Math.cos(angle) * rad,
        0.005 + i * 0.0002,
        z + Math.sin(angle) * rad,
        angle,
      );
    }
    this.cylinder(
      x + 0.3,
      0.07,
      z - 0.1,
      0.033,
      0.13,
      this.mat("#777870", 0.4, 0.7),
    );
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
      this.mat("#282a27", 0.7, 0.03),
      false,
      g,
    );
    for (const x of [-0.23, 0.23])
      this.box(
        x,
        0,
        0,
        0.015,
        0.18,
        0.33,
        this.mat("#62645d", 0.42, 0.7),
        false,
        g,
      );
    this.box(
      0,
      0.085,
      0,
      0.46,
      0.014,
      0.27,
      this.mat("#161816", 0.99),
      false,
      g,
    );
    const lid = new THREE.Group();
    lid.position.set(0, 0.08, 0.16);
    g.add(lid);
    this.box(
      0,
      0.02,
      -0.16,
      0.54,
      0.04,
      0.35,
      this.mat("#31342d", 0.72),
      false,
      lid,
    );
    for (const x of [-0.18, -0.06, 0.06, 0.18])
      this.box(
        x,
        0.046,
        -0.16,
        0.016,
        0.015,
        0.29,
        this.mat("#35382f", 0.78),
        false,
        lid,
      );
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
    this.floorSound = "concrete";
    this.mode = "safehouse";
    this.floor(0, 0, 7, 9, "concrete");
    this.ceiling(0, 0, 7, 9);
    for (const z of [-2.4, 1.8]) {
      this.box(0, 2.56, z, 7, 0.24, 0.28, this.library.materials.plaster);
    }
    this.box(2.6, 1.35, -4.32, 1.3, 2.7, 0.04, this.library.materials.brick);
    this.wall(0, -4.5, 7, 0.18);
    this.windowWall(-3.5, -4.5, 4.5, [-2.3], 2.1, 1.74, 1.25);
    this.wall(3.5, 0, 0.18, 9);
    this.wall(-1.9, 4.5, 3.2, 0.18);
    this.wall(2, 4.5, 3, 0.18);
    this.doorway(-0.5, 4.5, "z", 1, "safe-exit");
    this.desk(0, -3.8);
    this.window(-3.39, 1.74, -2.3, 2.1, 1.25, Math.PI / 2, true, true);
    this.radiator(-3.24, -2.3, Math.PI / 2);
    this.chair(0.38, -2.65, -0.16);
    this.box(0, 1.9, -4.38, 1.3, 0.78, 0.03, this.library.materials.timber);
    this.label("CASH ON EXIT\nPRIVATE CONTRACTS", 0, 2.02, -4.35, 1.18);
    for (const [x, y] of [
      [-0.4, 1.75],
      [-0.03, 1.7],
      [0.35, 1.73],
    ]) {
      const note = this.box(x, y, -4.345, 0.23, 0.29, 0.003, "#bfb7a1");
      note.rotation.z = x * 0.2;
      this.cylinder(x, y + 0.1, -4.335, 0.008, 0.005, "#80634d").rotation.x =
        Math.PI / 2;
    }
    this.desk(-2.9, -0.4, Math.PI / 2, "work");
    this.label("EQUIPMENT / ISSUE", -3.38, 1.7, -0.5, 1.3, Math.PI / 2);
    this.shelf(2.9, -2.8, -Math.PI / 2);
    this.sofa(2.85, 1, -Math.PI / 2);
    this.prop("pendant", 2.7, 2.12, 1, { height: 0.52 });
    const loungeLamp = new THREE.PointLight("#e7c49a", 2.1, 3.2, 2);
    loungeLamp.position.set(2.7, 2.27, 1);
    this.root.add(loungeLamp);
    this.shelf(-3.0, 2.6, Math.PI / 2);
    this.prop("trash", -2.75, 0, 3.95, { height: 0.52, rotation: 0.7 });
    this.prop("table", 2.75, 0, 2.7, {
      width: 0.65,
      height: 0.48,
      depth: 0.5,
      rotation: 0.12,
    });
    this.paper(2.7, 0.485, 2.7, 0.4);
    this.grime(-1.8, 1.15, -4.395, 1.3, 2.1, 0, "leaking006", 0.3);
    this.grime(3.395, 1.1, 2.9, 1.7, 2.1, -Math.PI / 2, "leaking003", 0.35);
    for (const x of [-2.2, 2.1]) {
      this.box(x, 0.4, -4.385, 0.085, 0.11, 0.025, "#b6b1a5");
      this.box(x, 0.4, -4.365, 0.04, 0.052, 0.01, "#5b5750");
    }
    this.cable([
      [-2.2, 0.4, -4.35],
      [-2.1, 0.05, -4.1],
      [-0.7, 0.02, -4.1],
      [-0.55, 0.8, -3.8],
    ]);
    this.cable([
      [2.1, 0.4, -4.35],
      [2.05, 0.035, -4.1],
      [2.7, 0.025, -2.9],
    ]);
    // A short run of exposed conduit, brackets and an old distribution board.
    this.cable(
      [
        [-3.34, 2.38, 4.1],
        [-3.34, 2.38, 0],
        [-3.34, 2.38, -4.25],
      ],
      0.018,
      "#8b897e",
    );
    this.box(-3.32, 1.65, 3.7, 0.15, 0.65, 0.44, this.library.materials.metal);
    this.label(
      "DANGER / 240V",
      -3.22,
      1.65,
      3.7,
      0.32,
      Math.PI / 2,
      "#b4a56d",
      "#302c25",
    );
    this.label("EXIT / VAN", 0, 2.3, 4.38, 0.8, Math.PI);
    this.light(0.3, 2.58, -1.5, "#eadfca", 14, 1.4);
    this.windowLight(-4.0, 2.55, -2.3, 0.8, 0.1, 38);
    this.light(0, 2.58, 3, "#e8d8bc", 7);

    this.clutter(-2, -3.5);
    return { spawn: new THREE.Vector3(0, 0, 2.5), yaw: 0, pitch: 0 };
  }
  site(job) {
    this.clear();
    this.mode = "site";
    const industrial = job.id === "clear",
      shop = job.location === "market";
    this.floorSound = industrial ? "concrete" : "wood";
    this.floor(0, -5, 9, 10, industrial ? "concrete" : "wood");
    this.ceiling(0, -5, 9, 10);
    this.floor(0, 4.7, 11, 9.4, "damagedFloor");
    this.grime(-2.5, 1.55, 0.121, 3.5, 3, 0, "leaking006", 0.36);
    this.grime(2.7, 1.55, 0.121, 3.6, 3, 0, "leaking001", 0.3);
    this.prop("trash", -4.8, 0, 1.1, { height: 0.6, rotation: 0.9 });
    this.prop("trash", -4.95, 0, 1.65, { height: 0.46, rotation: 2 });
    this.window(-2.65, 2.0, 0.125, 1.65, 1.15, 0);
    this.window(2.65, 2.0, 0.125, 1.65, 1.15, 0);
    for (const side of [-1, 1])
      this.cable(
        [
          [side * 4.3, 0.1, 0.2],
          [side * 4.3, 3.6, 0.2],
          [side * 4.3, 6.7, 0.2],
        ],
        0.055,
        "#575c57",
      );
    if (shop) {
      for (const x of [-4.5, 4.5]) this.wall(x, -5, 0.18, 10);
    } else {
      this.windowWall(-4.5, -10, 0, [-7.8, -3.4]);
      this.windowWall(4.5, -10, 0, [-7.8, -3.4]);
    }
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
    // The courtyard belongs to a building, with upper storeys and rainwater services.
    this.box(0, 4.96, 0, 9, 3.48, 0.22, this.library.materials.plaster);
    this.box(0, 3.28, 0.06, 9.2, 0.16, 0.36, "#969487");
    this.box(0, 6.72, 0, 9.25, 0.18, 0.45, this.library.materials.concrete);
    for (const x of [-2.7, 0, 2.7])
      this.window(x, 4.9, 0.125, 1.55, 1.5, 0, false);
    for (const side of [-1, 1]) {
      this.box(side * 5.5, 5.4, 4.5, 0.2, 2.8, 9, this.library.materials.brick);
      this.box(
        side * 5.5,
        6.85,
        4.5,
        0.36,
        0.18,
        9.2,
        this.library.materials.concrete,
      );
      for (const z of [2.8, 6.8])
        this.window(
          side * 5.35,
          5.2,
          z,
          1.45,
          1.45,
          side < 0 ? Math.PI / 2 : -Math.PI / 2,
          false,
        );
    }
    if (!shop)
      for (const side of [-1, 1]) {
        const x = side * 0.85;
        for (const [a, b] of [
          [-10, -8.2],
          [-7, -3],
          [-1.8, 0],
        ])
          this.wall(x, (a + b) / 2, 0.15, b - a);
        this.doorway(
          x,
          -1.8,
          "x",
          1.2,
          side < 0 ? "front-left" : "front-right",
        );
        this.doorway(x, -7, "x", 1.2, side < 0 ? "rear-left" : "rear-right");
        this.wall(side * 2.68, -5.1, 3.65, 0.14);
      }
    this.wall(-5.5, 4.5, 0.2, 9, 4);
    this.wall(5.5, 4.5, 0.2, 9, 4);
    this.wall(0, 9.4, 11, 0.2, 4);
    for (const side of [-1, 1]) {
      this.box(
        side * 5.38,
        1.7,
        4.5,
        0.03,
        3.4,
        9,
        this.library.materials.brick,
      );
      for (const z of [2.8, 7])
        this.window(
          side * 5.35,
          2,
          z,
          1.4,
          1.25,
          side < 0 ? Math.PI / 2 : -Math.PI / 2,
          false,
        );
    }
    for (const x of [-2.8, 2.8])
      this.grime(x, 1.25, -9.89, 2.6, 2.4, 0, "leaking006", 0.22);
    if (!shop)
      for (const x of [-0.72, 0.72]) {
        this.box(x, 1.2, -4.6, 0.03, 0.11, 0.085, "#c3bdb0");
        this.box(x, 0.35, -6, 0.03, 0.1, 0.12, "#b5b1a4");
      }
    this.label(
      shop ? "NORTHWAY   /   OPEN 24H" : "AUTHORIZED ACCESS ONLY",
      -2.6,
      1.9,
      0.15,
      1.6,
    );
    this.box(-3.8, 0.5, 2, 1.1, 1, 0.7, "#48574f", true);
    this.box(
      3.9,
      0.6,
      1.3,
      0.9,
      1.2,
      0.6,
      this.mat("#73786f", 0.75, 0.3),
      true,
    );
    this.box(
      3.9,
      0.62,
      0.99,
      0.78,
      1.05,
      0.03,
      this.mat("#6a7068", 0.72, 0.25),
    );
    for (let i = 0; i < 8; i++)
      this.box(3.9, 0.33 + i * 0.07, 0.965, 0.62, 0.025, 0.025, "#434942");
    if (shop) market(this);
    else {
      for (const x of [-4.39, 4.39])
        for (const z of [-3.4, -7.8]) {
          const rotation = x < 0 ? Math.PI / 2 : -Math.PI / 2;
          this.window(x, 1.65, z, 1.65, 1.2, rotation, true, true);
          this.radiator(x + (x < 0 ? 0.16 : -0.16), z, rotation);
          this.grime(
            x + (x < 0 ? 0.01 : -0.01),
            0.75,
            z,
            2,
            1.45,
            rotation,
            "leaking003",
            0.28,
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
        this.prop("table", -2.4, 0, -3.3, {
          width: 0.8,
          height: 0.62,
          depth: 0.5,
        });
        this.boxes.push({
          x: -2.4,
          z: -3.3,
          w: 0.8,
          d: 0.5,
          minY: 0,
          maxY: 0.62,
        });
        this.chair(-2, -1, 1);
        this.box(3.8, 0.5, -2.7, 0.9, 1, 3.6, "#a4a796", true);
        this.box(3.8, 1.06, -2.7, 1, 0.06, 3.7, "#414c45");
        this.label("04 / VOSS", -1.5, 1.7, -0.11, 0.8, Math.PI);
        this.shelf(-3.65, -7.9, Math.PI / 2);
        this.box(3.1, 0.3, -8.1, 1.8, 0.6, 2.3, "#626d66", true);
        this.box(3.1, 0.65, -8, 1.75, 0.16, 2.1, "#8c8c78");
        this.box(3.1, 0.8, -8.75, 0.9, 0.18, 0.5, "#b8b39c");
        this.clutter(-2.6, -4.5);
        this.prop("trash", -3.85, 0, -9.15, { height: 0.53, rotation: 0.4 });
        this.paper(3.8, 1.1, -1.8, 0.3);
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
      for (const side of [-1, 1])
        for (const z of [-3.4, -7.8])
          this.windowLight(
            side * 5.0,
            2.3,
            z,
            side * 1.3,
            z + 1.1,
            industrial ? 13 : 24,
          );
      for (const z of [-1.1, -5.2, -9])
        this.light(0, 2.57, z, industrial ? "#c8d8d2" : "#e7d6b4", 9, 0.7);
      this.light(-2.7, 2.57, -3.2, "#e4d0ad", 13);
      this.light(2.8, 2.57, -2.5, "#d4ded2", 12);
      this.light(-2.6, 2.57, -7.8, "#d1dccc", 10);
      this.light(2.8, 2.57, -7.8, "#c4d2ca", 11);
    }
    this.light(0, 3, 0.22, "#c6d1c7", 7);
    this.box(0, 3.12, 0.19, 0.9, 0.08, 0.45, "#72766f");
    // A full-size, openable service van; equipment and player start inside.
    this.floor(0, 7.6, 2.25, 3.55, "wood");
    for (const side of [-1, 1])
      for (let z = 6.15; z < 9.2; z += 0.55)
        this.box(
          side * 1.09,
          1.25,
          z,
          0.045,
          1.9,
          0.045,
          this.mat("#858a82", 0.55, 0.35),
        );
    for (const side of [-1, 1])
      this.box(
        side * 0.94,
        0.35,
        7.7,
        0.3,
        0.6,
        0.85,
        this.library.materials.metal,
        true,
      );
    this.box(0, 0.08, 5.78, 2.3, 0.12, 0.22, this.library.materials.metal);
    this.box(-1.17, 1.15, 7.6, 0.12, 2.3, 3.6, "#b9b9ae", true);
    this.box(1.17, 1.15, 7.6, 0.12, 2.3, 3.6, "#b9b9ae", true);
    this.box(0, 1.1, 9.35, 2.4, 2.2, 0.12, "#8a8d85", true);
    this.box(0, 2.3, 7.6, 2.4, 0.1, 3.6, "#b9bbb1");
    this.box(0.82, 0.5, 6.6, 0.5, 0.9, 0.9, "#3b4b3f", true);
    const kit = this.case(0.7, 6.6, "kit");
    kit.group.position.y = 0.99;
    kit.group.rotation.y = Math.PI / 2;
    kit.pos.y = 1.08;
    this.doorway(-1.12, 5.85, "z", 2.24, "van", "#52635b");
    this.label("CASH ON EXIT\nPRIVATE HIRE", 0, 1.7, 9.24, 1.6, Math.PI);
    this.light(0, 2.18, 8, "#e0e2d9", 12);
    this.contactAt = new THREE.Vector3(2, 0, 1.8);
    if (!shop) this.case(-2.65, -7.7, "payment");
    this.case(2.9, -8.9, "file");
    return { spawn: new THREE.Vector3(0, 0, 7), yaw: -1.05, pitch: -0.28 };
  }
  arena(kind) {
    this.clear();
    this.floorSound = "concrete";
    this.mode = "arena";
    this.floor(0, 0, 12, 14, "damagedFloor");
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
      this.box(x, 1.0, z, w, 2, d, this.library.materials.damaged, true);
      this.box(x, 2.05, z, w + 0.1, 0.1, d + 0.1, "#3c4840");
    }
    for (const x of [-4, 0, 4])
      for (const z of [-4, 3])
        this.light(
          x,
          3.15,
          z,
          kind === "zombies" ? (x === 4 ? "#ed965e" : "#aecac7") : "#d1dcd5",
          kind === "zombies" ? (x === 0 ? 6 : 17) : 25,
          1,
        );
    if (kind === "bots") {
      this.wall(-0.474, -1.4, 0.59, 0.17, 2.55);
      this.wall(0.474, 1.42, 0.59, 0.17, 2.55);
      this.doorway(-1.85, -1.4, "z", 1.08, "west");
      this.doorway(0.77, 1.42, "z", 1.08, "east");
    }
    if (kind === "zombies") {
      // Low emergency fixtures break up the identical bays at the ends of the hall.
      for (const side of [-1, 1]) {
        const x = side * 4;
        this.box(x, 2.58, -6.8, 1.78, 0.11, 0.24, "#363633");
        this.box(
          x,
          2.46,
          -6.74,
          0.58,
          0.055,
          0.08,
          this.own(
            new THREE.MeshStandardMaterial({
              emissive: "#e46c32",
              emissiveIntensity: 1.1,
            }),
          ),
        );
        const bulb = new THREE.PointLight("#f55e28", 1.7, 3.7, 1.8);
        bulb.position.set(x, 2.43, -6.51);
        this.root.add(bulb);
        for (const edge of [-0.84, 0.84])
          this.box(
            x + edge,
            1.58,
            -6.82,
            0.11,
            1.96,
            0.16,
            this.library.materials.timber,
          );
        this.cable(
          [
            [x, 2.56, -6.7],
            [x - 0.54, 2.9, -6.7],
            [x + side * 0.8, 3.34, -6.7],
          ],
          0.021,
          "#2e302d",
        );
      }
      for (const x of [-1.92, 1.92]) {
        const z = x < 0 ? 2 : -0.2;
        this.box(x, 1.52, z, 0.07, 0.41, 0.36, "#424443");
        this.cable(
          [
            [x, 1.65, z],
            [x, 1.88, z],
            [x, 2.05, z + 0.24],
            [x, 2.05, z + 1],
          ],
          0.025,
          "#35342d",
        );
      }
    }
    this.label(
      kind === "zombies"
        ? "CONTAINMENT / BLACK SITE"
        : "FREE FOR ALL / LIVE FEED",
      0,
      2.5,
      -6.88,
      3.5,
    );
    this.shelf(-5.5, 0, Math.PI / 2);
    this.prop("trash", 5.15, 0, 5.5, { height: 0.58 });
    for (const side of [-1, 1]) {
      this.grime(
        side * 5.89,
        1.2,
        -1.4,
        5,
        2.4,
        side < 0 ? Math.PI / 2 : -Math.PI / 2,
        "leaking006",
        0.35,
      );
      this.cable(
        [
          [side * 5.8, 0.2, 6],
          [side * 5.8, 2.8, 6],
          [side * 5.8, 2.8, -6],
        ],
        0.035,
        "#777568",
      );
    }
    this.windows = [];
    if (kind === "zombies")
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
            this.library.materials.timber,
          );
          board.rotation.z = (i % 2 ? 1 : -1) * 0.12;
          window.boards.push(board);
        }
        this.windows.push(window);
      }
    this.spawns = [
      new THREE.Vector3(-4.4, 0, -5.3),
      new THREE.Vector3(4.4, 0, -5.3),
      new THREE.Vector3(-4.85, 0, 2.3),
      new THREE.Vector3(4.8, 0, 4.3),
      new THREE.Vector3(0, 0, -5.9),
      new THREE.Vector3(0, 0, 5.5),
    ];
    return { spawn: new THREE.Vector3(0, 0, 5.5), yaw: 0, pitch: 0 };
  }
}
