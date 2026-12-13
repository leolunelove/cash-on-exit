import { Matrix4, Vector3 as V, Vector4 } from "three";
import { clamp } from "./math.js";

// Shared mesh bindings. Positions are in metres in the vest / belt frame.
// 0..2 front bags, 3..4 hip bags, 5..10 belt tails, 11..12 shoulder straps.
export const tailLength = 0.057;
export function gearState() {
  const nodes = [];
  function node(frame, x, y, z, radius, travel, parent = -1) {
    nodes.push({
      frame,
      local: new V(x, y, z),
      radius,
      travel,
      parent,
      at: new V(),
      rest: new V(),
      v: new V(),
      previous: new V(),
      offset: new Vector4(),
    });
  }
  for (let i = -1; i <= 1; i++) node(1, 0.096 * i, -0.147, 0.236, 0.036, 0.044);
  for (const side of [-1, 1])
    node(2, side * 0.186, -0.008, 0.006, 0.038, 0.033);
  for (const side of [-1, 1]) {
    for (let row = 1; row <= 3; row++)
      node(
        2,
        side * 0.181,
        0.042 - row * tailLength,
        0.092,
        0.015,
        row * 0.034,
        row === 1 ? -1 : nodes.length - 1,
      );
  }
  for (const side of [-1, 1]) node(1, side * 0.133, 0.129, 0.044, 0.035, 0.026);
  return {
    nodes,
    offsets: nodes.map((n) => n.offset),
    near: [],
    points: Array.from({ length: 10 }, () => new V()),
    elapsed: 0,
    valid: false,
    contacts: 0,
    lean: new V(),
    pressure: new Vector4(),
  };
}

// All scratch storage is local to the synchronous solve, never per vertex.
const delta = new V(),
  link = new V(),
  normal = new V(),
  anchor = new V(),
  origin = new V(),
  start = new V();
const recoil = new V(),
  surface = new V();
const inverse = [null, new Matrix4(), new Matrix4()];
const negativeX = [0, 2, 4, 6, 8],
  positiveX = [1, 3, 5, 7, 9];
const joints = [
  "upperarm_r",
  "upperarm_l",
  "lowerarm_r",
  "lowerarm_l",
  "hand_r",
  "hand_l",
  "thigh_r",
  "thigh_l",
  "calf_r",
  "calf_l",
];

function capsule(n, p, q, radius) {
  link.subVectors(q, p);
  delta.subVectors(n.at, p);
  const u = clamp(delta.dot(link) / Math.max(1e-8, link.lengthSq()), 0, 1);
  delta.addScaledVector(link, -u);
  const d2 = delta.lengthSq(),
    r = n.radius + radius;
  if (d2 >= r * r || d2 < 1e-12) return 0;
  const d = Math.sqrt(d2);
  n.at.addScaledVector(delta, (r - d) / d);
  return r - d;
}

// Sphere against a box in its own frame. If the centre is inside the
// box, choose the nearest face rather than normalising a zero vector.
function box(n, x, y, z, hx, hy, hz, cos = 1, sin = 0) {
  const r = n.radius;
  const dx = n.at.x - x,
    dz = n.at.z - z;
  const u = cos * dx - sin * dz,
    v = n.at.y - y,
    w = sin * dx + cos * dz;
  const a = hx + r - Math.abs(u),
    b = hy + r - Math.abs(v),
    c = hz + r - Math.abs(w);
  if (a <= 0 || b <= 0 || c <= 0) return 0;
  normal.set(
    u - clamp(u, -hx, hx),
    v - clamp(v, -hy, hy),
    w - clamp(w, -hz, hz),
  );
  const d = normal.length();
  if (d >= r) return 0;
  let push = r - d;
  if (d > 1e-7) normal.multiplyScalar(1 / d);
  else {
    push = Math.min(a, b, c);
    if (push === a) normal.set(Math.sign(u) || 1, 0, 0);
    else if (push === c) normal.set(0, 0, Math.sign(w) || 1);
    else normal.set(0, Math.sign(v) || 1, 0);
  }
  n.at.x += push * (cos * normal.x + sin * normal.z);
  n.at.y += push * normal.y;
  n.at.z += push * (cos * normal.z - sin * normal.x);
  return push;
}

function environment(n, k, world) {
  let depth = 0;
  for (const b of k.near)
    depth += box(
      n,
      b.x,
      (b.maxY + b.minY) * 0.5,
      b.z,
      b.w * 0.5,
      (b.maxY - b.minY) * 0.5,
      b.d * 0.5,
    );
  for (const d of world.doors ?? []) {
    const c = Math.cos(d.angle),
      s = Math.sin(d.angle),
      half = d.width * 0.5;
    depth += box(
      n,
      d.x + half * c,
      1.1,
      d.z - half * s,
      half,
      1.1,
      0.045,
      c,
      s,
    );
  }
  const y = (world.ground?.(n.at.x, n.at.z) ?? 0) + n.radius;
  if (n.at.y < y) {
    depth += y - n.at.y;
    n.at.y = y;
  }
  return depth;
}

function body(n, k, i) {
  const p = k.points;
  if (i < 3) {
    return capsule(n, p[2], p[4], 0.048) + capsule(n, p[3], p[5], 0.048);
  }
  const [arm, elbow, , hip, knee] = n.local.x < 0 ? negativeX : positiveX;
  if (i >= 11) return capsule(n, p[arm], p[elbow], 0.055);
  return (
    capsule(n, p[hip], p[knee], 0.078) + capsule(n, p[arm], p[elbow], 0.07)
  );
}

export function simulateGear(a, dt, world) {
  const k = a.clothing.physics;
  if (!world || dt <= 0) return;
  k.elapsed += dt;
  // Drop to 30 Hz across the room. Keep the same stiffness and damping at
  // different frame rates by substepping only the light constraints.
  if (k.valid && !a.dead && a.playerDistanceSq > 25 && k.elapsed < 1 / 30)
    return;
  const elapsed = Math.min(k.elapsed, 4 / 60);
  k.elapsed = 0;
  const steps = Math.min(4, Math.max(1, Math.ceil(elapsed * 60 - 1e-6))),
    h = elapsed / steps;
  const [, vest, belt] = a.uniform;
  belt.updateWorldMatrix(true, false);
  inverse[1].copy(vest.matrixWorld).invert();
  inverse[2].copy(belt.matrixWorld).invert();
  const nearby = k.near;
  nearby.length = 0;
  origin.setFromMatrixPosition(vest.matrixWorld);
  for (const b of world.boxes ?? []) {
    if (
      Math.abs(b.x - origin.x) < 0.71 + b.w * 0.5 &&
      Math.abs(b.z - origin.z) < 0.71 + b.d * 0.5 &&
      b.maxY > origin.y - 0.79 &&
      b.minY < origin.y + 0.38
    )
      nearby.push(b);
  }
  for (let i = 0; i < joints.length; i++) {
    a.bones.get(joints[i]).getWorldPosition(k.points[i]);
  }
  const scale = belt.matrixWorld.elements;
  const length = tailLength * Math.hypot(scale[4], scale[5], scale[6]);
  const damping = Math.exp(-h * 12),
    resistance = Math.exp(-h * 20);
  k.contacts = 0;
  recoil.set(0, 0, 0);
  for (let i = 0; i < k.nodes.length; i++) {
    const n = k.nodes[i],
      frame = a.uniform[n.frame].matrixWorld;
    const tail = i >= 5 && i < 11;
    n.rest.copy(n.local).applyMatrix4(frame);
    if (i < 3) {
      // Match the expansion of the fabric under the front bags.
      n.rest.addScaledVector(
        delta.setFromMatrixColumn(frame, 2),
        a.dead ? 0 : 0.005 * a.motion.breath,
      );
    }
    if (!k.valid || n.at.distanceToSquared(n.rest) > 0.36) {
      n.at.copy(n.rest);
      n.v.set(0, 0, 0);
    }

    if (tail) {
      if (n.parent < 0) {
        const bag = k.nodes[i === 5 ? 3 : 4];
        anchor.set(n.local.x, 0.042, n.local.z).applyMatrix4(frame);
        anchor.addScaledVector(delta.subVectors(bag.at, bag.rest), 0.63);
      } else anchor.copy(k.nodes[n.parent].at);
    }
    let pressure = 0;
    for (let sub = 0; sub < steps; sub++) {
      n.previous.copy(n.at);
      n.v.multiplyScalar(tail ? damping : resistance);
      n.v.addScaledVector(
        delta.subVectors(n.rest, n.at),
        h * (tail ? 104 : 447),
      );
      if (tail) n.v.y -= 9.81 * h;
      n.at.addScaledVector(n.v, h);
      if (tail) {
        link.subVectors(n.at, anchor);
        if (link.lengthSq() < 1e-8) link.set(0, -1, 0);
        n.at.copy(anchor).add(link.setLength(length));
      }
      const squeeze = body(n, k, i);
      surface.copy(n.at);
      const collision = environment(n, k, world);
      if (collision > 0 && (i < 3 || i >= 11)) {
        surface.subVectors(n.at, surface).setY(0);
        if (surface.lengthSq() > recoil.lengthSq()) recoil.copy(surface);
      }
      const push = squeeze + collision;
      pressure = Math.max(pressure, push);
      // A trapped pouch can compress against the vest but cannot leave its seam.
      delta.subVectors(n.at, n.rest).clampLength(0, n.travel);
      n.at.copy(n.rest).add(delta);
      if (tail) {
        link.subVectors(n.at, anchor).clampLength(0, length * 1.035);
        n.at.copy(anchor).add(link);
      }
      n.v
        .subVectors(n.at, n.previous)
        .multiplyScalar((push ? 0.32 : 1) / h)
        .clampLength(0, 1.7);
    }
    if (pressure > 0.0001) k.contacts++;
    start.copy(n.at).applyMatrix4(inverse[n.frame]).sub(n.local);
    n.offset.set(start.x, start.y, start.z, Math.min(1, pressure * 31));
  }
  // Feed the largest contact into the next torso pose. A soft limit
  // prevents a squeeze between two shelves from launching the actor.
  k.lean.lerp(recoil.clampLength(0, 0.068), 1 - Math.exp(-elapsed * 16));
  k.valid = true;
  k.pressure.set(
    k.offsets[12].w,
    k.offsets[11].w,
    k.offsets[4].w,
    k.offsets[3].w,
  );
}
