import { Vector3 as V, Quaternion, Ray, Sphere, Matrix4 } from "three";
import { clamp } from "./math.js";
import { Spring } from "./motion.js";

// Each proxy follows two joints on the current animation, including during a stagger.
const zones = [
  ["pelvis", "spine_02", 0.168, "abdomen", 1],
  ["spine_02", "neck_01", 0.156, "chest", 1],
  ...["l", "r"].flatMap((s) => [
    ["clavicle_" + s, "upperarm_" + s, 0.115, "shoulder_" + s, 1],
    ["upperarm_" + s, "lowerarm_" + s, 0.083, "arm_" + s, 0.82],
    ["lowerarm_" + s, "hand_" + s, 0.069, "arm_" + s, 0.82],
    ["thigh_" + s, "calf_" + s, 0.104, "leg_" + s, 0.83],
    ["calf_" + s, "foot_" + s, 0.078, "leg_" + s, 0.83],
  ]),
];
const ab = new V(),
  oc = new V(),
  tmp = new V(),
  ball = new Sphere(),
  line = new Ray();
function capsule(o, d, a, b, r) {
  ab.subVectors(b, a);
  oc.subVectors(o, a);
  const h = ab.lengthSq(),
    k = d.dot(ab),
    m = oc.dot(ab),
    x = h - k * k,
    y = h * oc.dot(d) - m * k,
    z = h * (oc.lengthSq() - r * r) - m * m,
    disc = y * y - x * z;
  if (x > 1e-8 && disc >= 0) {
    const t = (-y - Math.sqrt(disc)) / x;
    if (t >= 0 && m + t * k >= 0 && m + t * k <= h) return t;
  }
  line.set(o, d);
  ball.radius = r;
  const end = (p) => {
    ball.center.copy(p);
    return line.intersectSphere(ball, tmp) ? tmp.distanceTo(o) : Infinity;
  };
  return Math.min(end(a), end(b));
}
export function traceActor(a, o, d, limit = 40) {
  if (a.dead || !a.bones?.has("pelvis")) return null;
  const to = tmp.subVectors(a.pos, o);
  to.y += 0.95;
  if (to.dot(d) < -1.4 || to.cross(d).lengthSq() > 2.25) return null;
  a.root.updateMatrixWorld(true);
  const at = (n) => new V().setFromMatrixPosition(a.bones.get(n).matrixWorld);
  let hit = null;
  function check(t, zone, multiplier) {
    if (t < limit) {
      limit = t;
      hit = {
        actor: a,
        point: o.clone().addScaledVector(d, t),
        zone,
        multiplier,
        distance: t,
      };
    }
  }
  const head = at("head"),
    eye = at("face_LEye").lerp(at("face_REye"), 0.5);
  head.lerp(eye, 0.55);
  check(capsule(o, d, head, head, 0.144), "head", 1.65);
  for (const [start, end, r, zone, mul] of zones)
    check(capsule(o, d, at(start), at(end), r), zone, mul);
  return hit;
}
const up = new V(0, 1, 0);
export function impulseActor(a, point, direction, zone, force, world) {
  const yaw = a.root.rotation.y,
    across = new V(Math.cos(yaw), 0, -Math.sin(yaw)),
    along = new V(Math.sin(yaw), 0, Math.cos(yaw));
  const off = point.clone().sub(a.pos);
  off.y -= 1.03;
  const torque = new V().crossVectors(off, direction);
  const limb = zone.split("_")[1],
    leg = zone.startsWith("leg");
  const motion = (a.balance ??= { velocity: new V(), joints: new Map() });
  motion.velocity
    .addScaledVector(direction, force * (leg ? 1 : 1.72))
    .setY(0)
    .clampLength(0, 3.5);
  world.move(
    a.pos,
    direction.x * 0.024 * force,
    direction.z * 0.024 * force,
    0.22,
  );
  const drive = (name, axis, amount, rate = 15, decay = 9) => {
    if (!a.bones?.has(name)) return;
    const key = name + ":" + axis;
    let j = motion.joints.get(key);
    if (!j) {
      j = { name, axis, spring: new Spring(rate, decay) };
      motion.joints.set(key, j);
    }
    j.spring.v = clamp(j.spring.v + amount * force, -21, 21);
  };
  const longitudinal = direction.dot(along),
    lateral = direction.dot(across);
  drive("spine_01", "x", longitudinal * 3, 10, 7);
  drive("spine_02", "x", torque.dot(across) * 10);
  drive("spine_02", "z", -lateral * 6);
  drive("spine_03", "y", torque.y * 38, 13, 8);
  drive("head", "x", longitudinal * (zone === "head" ? 13 : -3), 18, 9);
  drive("neck_01", "y", -torque.y * 17);
  if (limb) {
    const sign = limb === "l" ? 1 : -1;
    if (leg) {
      drive("thigh_" + limb, "x", -longitudinal * 9);
      drive("calf_" + limb, "x", 11);
      drive("spine_01", "z", -sign * 6, 10, 7);
    } else {
      drive("clavicle_" + limb, "y", -sign * longitudinal * 14);
      drive("upperarm_" + limb, "x", -longitudinal * 13);
      drive("upperarm_" + limb, "z", sign * 5);
      drive("lowerarm_" + limb, "x", -8, 19, 10);
    }
  }
}
export function resetPose(a) {
  // Mixers skip constant tracks. Remove the previous procedural layer first.
  if (a.poseBase) for (const [bone, q] of a.poseBase) bone.quaternion.copy(q);
}
export function capturePose(a) {
  if (!a.bones) return;
  a.poseBase ??= [...a.bones]
    .filter(([n]) => !n.startsWith("face_") || /^face_[LR]Eye$/.test(n))
    .map(([, b]) => [b, new Quaternion()]);
  for (const [b, q] of a.poseBase) q.copy(b.quaternion);
}
export function updateBalance(a, dt, world, rotate) {
  const m = a.balance;
  if (!m) return;
  const yaw = a.root.rotation.y,
    axes = {
      x: new V(Math.cos(yaw), 0, -Math.sin(yaw)),
      y: up,
      z: new V(Math.sin(yaw), 0, Math.cos(yaw)),
    };
  const drag = Math.exp(-6.9 * dt),
    dist = (1 - drag) / 6.9;
  if (!a.dead)
    world.move(a.pos, m.velocity.x * dist, m.velocity.z * dist, 0.22);
  if (!a.dead) m.velocity.multiplyScalar(drag);
  let awake = m.velocity.lengthSq() > 0.0001;
  for (const { name, axis, spring } of m.joints.values()) {
    const angle = spring.step(dt);
    rotate(a.bones.get(name), axes[axis], clamp(angle, -0.78, 0.78));
    if (Math.abs(angle) + Math.abs(spring.v) > 0.001) awake = true;
  }
  if (!awake && !a.recovery) a.balance = null;
}

// A small position-based body. Rigid cross braces keep the shoulders and hips
// together. Softer diagonal links limit folding at the elbows and knees.
const links = [
  ["pelvis", "spine_03"],
  ["spine_03", "neck_01"],
  ["neck_01", "head"],
  ...["l", "r"].flatMap((s) => [
    ["neck_01", "upperarm_" + s],
    ["upperarm_" + s, "lowerarm_" + s],
    ["lowerarm_" + s, "hand_" + s],
    ["pelvis", "thigh_" + s],
    ["thigh_" + s, "calf_" + s],
    ["calf_" + s, "foot_" + s],
  ]),
];
const braces = [
  ["upperarm_l", "upperarm_r"],
  ["thigh_l", "thigh_r"],
  ["pelvis", "neck_01"],
  ["spine_03", "head", 0.48],
  ...["l", "r"].flatMap((s) => [
    ["upperarm_" + s, "pelvis"],
    ["thigh_" + s, "spine_03"],
    ["thigh_" + s, "upperarm_" + s, 0.44],
    ["upperarm_" + s, "hand_" + s, 0.034],
    ["thigh_" + s, "foot_" + s, 0.055],
  ]),
];
function frame(x, y) {
  const z = new V().crossVectors(x, y).normalize();
  return new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(x.normalize(), new V().crossVectors(z, x), z),
  );
}
function axes(p) {
  return frame(
    p.thigh_l.pos.clone().sub(p.thigh_r.pos),
    p.neck_01.pos.clone().sub(p.pelvis.pos),
  );
}
export function createBody(a, world, point, direction, force) {
  a.root.updateMatrixWorld(true);
  const nodes = {};
  for (const name of new Set(links.flat())) {
    const bone = a.bones.get(name),
      pos = bone.getWorldPosition(new V());
    const v = a.balance.velocity
      .clone()
      .multiplyScalar(0.64)
      .addScaledVector(
        direction,
        force * (0.33 + 1.95 * Math.exp(-pos.distanceToSquared(point) * 8)),
      );
    if (/foot|calf/.test(name)) v.multiplyScalar(0.12);
    const radius =
      name === "head"
        ? 0.15
        : /pelvis|spine|neck/.test(name)
          ? 0.14
          : /hand|foot/.test(name)
            ? 0.07
            : 0.09;
    nodes[name] = {
      name,
      bone,
      pos,
      prev: pos.clone(),
      v,
      radius,
      // An arm dragging on a sill should yield before it lifts the torso.
      invMass: /pelvis|spine/.test(name)
        ? 0.38
        : /head|thigh|neck/.test(name)
          ? 0.65
          : /hand|foot/.test(name)
            ? 1.45
            : 1,
      rest: bone.quaternion.clone(),
    };
  }
  const constraints = [...links, ...braces].map(([l, r, k = 1]) => [
    nodes[l],
    nodes[r],
    nodes[l].pos.distanceTo(nodes[r].pos),
    k,
  ]);
  // Keep knees, hands and elbows from folding through the torso or each
  // other. Only non-neighbour pairs need a minimum separation.
  const limits = [];
  for (const side of ["l", "r"]) {
    for (const [name, other, r] of [
      ["hand_" + side, "spine_03", 0.22],
      ["hand_" + side, "head", 0.196],
      ["hand_" + side, "pelvis", 0.215],
      ["lowerarm_" + side, "spine_03", 0.184],
      ["calf_" + side, "pelvis", 0.234],
      ["foot_" + side, "pelvis", 0.26],
      ["foot_" + side, "thigh_" + side, 0.224],
    ])
      limits.push([nodes[name], nodes[other], r, 0.63]);
  }
  for (const name of ["calf", "foot", "lowerarm", "hand"])
    limits.push([
      nodes[name + "_l"],
      nodes[name + "_r"],
      name === "calf" ? 0.18 : 0.137,
      0.71,
    ]);
  const q = axes(nodes)
    .invert()
    .multiply(nodes.pelvis.bone.getWorldQuaternion(new Quaternion()));
  return {
    nodes,
    points: Object.values(nodes),
    constraints,
    limits,
    still: 0,
    q,
    world,
    carry: 0,
  };
}
const delta = new V();
function constrain(list, minimumOnly = false) {
  for (const [a, c, length, k] of list) {
    delta.subVectors(a.pos, c.pos);
    const r = delta.length();
    if (r < 0.00001 || (minimumOnly && r >= length)) continue;
    delta.multiplyScalar((k * (1 - length / r)) / (a.invMass + c.invMass));
    a.pos.addScaledVector(delta, -a.invMass);
    c.pos.addScaledVector(delta, c.invMass);
  }
}
function contact(n, world) {
  const p = n.pos,
    r = n.radius;
  const ground = (world.ground?.(p.x, p.z) ?? 0) + r;
  n.grounded = p.y <= ground + 0.001;
  if (n.grounded) p.y = ground;
  for (const box of world.boxes ?? []) {
    if (p.y > box.maxY + r || p.y < box.minY - r) continue;
    const x = p.x - box.x,
      z = p.z - box.z,
      w = box.w * 0.5 + r,
      d = box.d * 0.5 + r;
    if (Math.abs(x) >= w || Math.abs(z) >= d) continue;
    const down = p.y - box.minY + r,
      up = box.maxY + r - p.y;
    const edge = Math.min(w - Math.abs(x), d - Math.abs(z));
    if (down < Math.min(edge, up)) {
      p.y = box.minY - r;
    } else if (up < edge) {
      p.y = box.maxY + r;
      n.grounded = true;
    } else if (w - Math.abs(x) < d - Math.abs(z))
      p.x = box.x + (x < 0 ? -w : w);
    else p.z = box.z + (z < 0 ? -d : d);
  }
  for (const door of world.doors ?? []) {
    const c = Math.cos(door.angle),
      s = Math.sin(door.angle);
    const x = (p.x - door.x) * c - (p.z - door.z) * s,
      z = (p.x - door.x) * s + (p.z - door.z) * c;
    if (x < 0 || x > door.width || Math.abs(z) >= r + 0.04) continue;
    const push = (z < 0 ? -1 : 1) * (r + 0.04) - z;
    p.x += push * s;
    p.z += push * c;
  }
}
function simulate(b, h) {
  for (const n of b.points) {
    n.prev.copy(n.pos);
    n.v.y -= 9.81 * h;
    n.pos.addScaledVector(n.v, h);
  }
  for (let i = 0; i < 6; i++) {
    if (i % 2 === 0) constrain(b.limits, true);
    constrain(b.constraints);
    if (i % 2) for (const n of b.points) contact(n, b.world);
  }
  let energy = 0,
    support = 0;
  for (const n of b.points) {
    const vy = n.v.y;
    n.v
      .subVectors(n.pos, n.prev)
      .multiplyScalar(0.991 / h)
      .clampLength(0, 7);
    if (n.grounded) {
      support++;
      // Sliding loses a bounded amount of speed per second. Static friction
      // arrests small corrections from the constraints at rest.
      const drag =
        1 -
        Math.min(
          1,
          (0.1 + 0.27 * Math.abs(vy)) /
            Math.max(0.001, Math.hypot(n.v.x, n.v.z)),
        );
      n.v.x *= drag;
      n.v.z *= drag;
      n.v.y = vy < -0.95 ? -vy * 0.14 : 0;
      if (vy < -2.4 && !b.thud) b.thud = n.pos.clone();
    }
    energy += n.v.lengthSq();
  }
  // Once the torso is supported, the fabric and soft tissue dissipate
  // motion through the whole chain, including limbs above the floor.
  if (support >= 5 && (b.nodes.pelvis.grounded || b.nodes.spine_03.grounded)) {
    const retention = Math.exp(-h * 1.72);
    for (const n of b.points) if (!n.grounded) n.v.multiplyScalar(retention);
  }
  b.still = support >= 2 && energy / b.points.length < 0.043 ? b.still + h : 0;
}
export function settleBody(a, dt) {
  const b = a.collapse.body,
    p = b.nodes;
  b.carry += Math.min(0.18, dt);
  while (b.carry >= 1 / 90) {
    simulate(b, 1 / 90);
    b.carry -= 1 / 90;
  }
  for (const n of b.points) n.bone.quaternion.copy(n.rest);
  const pelvis = p.pelvis.bone;
  pelvis.position.copy(pelvis.parent.worldToLocal(p.pelvis.pos.clone()));
  pelvis.quaternion.copy(
    pelvis.parent
      .getWorldQuaternion(new Quaternion())
      .invert()
      .multiply(axes(p))
      .multiply(b.q),
  );
  a.root.updateMatrixWorld(true);
  for (const [from, to] of links) {
    if (from === "pelvis" || from === "neck_01") continue;
    const bone = p[from].bone;
    const origin = bone.getWorldPosition(new V());
    const current = p[to].bone
      .getWorldPosition(new V())
      .sub(origin)
      .normalize();
    const goal = p[to].pos.clone().sub(origin).normalize();
    const rotation = new Quaternion()
      .setFromUnitVectors(current, goal)
      .multiply(bone.getWorldQuaternion(new Quaternion()));
    bone.quaternion.copy(
      bone.parent
        .getWorldQuaternion(new Quaternion())
        .invert()
        .multiply(rotation),
    );
    bone.updateMatrixWorld(true);
  }
  // Match the last few centimetres of the skinned surface to the floor at rest.
  if (
    !b.asleep &&
    ((a.collapse.time > 0.54 && b.still > 0.205) || a.collapse.time >= 3.8)
  ) {
    b.asleep = true;
    let floor = Infinity;
    a.visual.traverse((n) => {
      if (n.isSkinnedMesh) {
        n.computeBoundingBox();
        floor = Math.min(
          floor,
          n.boundingBox.clone().applyMatrix4(n.matrixWorld).min.y,
        );
      }
    });
    // Correct only slight skin penetration. Leave somebody supported by
    // furniture where the constraints put them.
    if (!b.world.terrain && Number.isFinite(floor) && floor < 0.03)
      a.visual.position.y += 0.012 - floor;
  }
}
