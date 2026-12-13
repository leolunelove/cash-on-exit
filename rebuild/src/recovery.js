import { Vector3 as V, Quaternion as Q } from "three";
import { clamp } from "./math.js";
import { smooth, envelope } from "./motion.js";
import { sweepObject } from "./throw-physics.js";

const up = new V(0, 1, 0),
  sides = ["l", "r"];
const pos = (a, name) => a.bones.get(name).getWorldPosition(new V());
const sign = (s) => (s === "l" ? 1 : -1);

// Keep the joint lengths from the animated rig. The pole selects the bend
// plane, so a pinned wrist can stay still while the shoulder drops.
export function aim(bone, from, to, weight) {
  const q = bone
    .getWorldQuaternion(new Q())
    .premultiply(new Q().setFromUnitVectors(from.normalize(), to.normalize()));
  bone.quaternion.slerp(
    q.premultiply(bone.parent.getWorldQuaternion(new Q()).invert()),
    weight,
  );
}
export function limb(a, side, names, target, pole, weight) {
  const [upper, lower, end] = names.map((n) => a.bones.get(n + "_" + side));
  const start = upper.getWorldPosition(new V()),
    mid = lower.getWorldPosition(new V()),
    tip = end.getWorldPosition(new V());
  const u = start.distanceTo(mid),
    v = mid.distanceTo(tip),
    axis = target.clone().sub(start);
  const d = clamp(axis.length(), Math.abs(u - v) + 0.004, u + v - 0.002);
  axis.normalize();
  const h = (u * u - v * v + d * d) / (2 * d);
  const bend = pole.addScaledVector(axis, -axis.dot(pole)).normalize();
  const elbow = axis
    .multiplyScalar(h)
    .addScaledVector(bend, Math.sqrt(Math.max(0, u * u - h * h)));
  aim(upper, mid.sub(start), elbow, weight);
  lower.getWorldPosition(mid);
  aim(
    lower,
    end.getWorldPosition(tip).sub(mid),
    target.clone().sub(mid),
    weight,
  );
}

export function loseBalance(a, zone, force) {
  if (!a.bones.has("pelvis")) return;
  const old = a.recovery,
    yaw = a.root.rotation.y,
    right = new V(Math.cos(yaw), 0, -Math.sin(yaw)),
    forward = new V(-right.z, 0, right.x);
  const leg = zone.startsWith("leg"),
    side = zone.split("_")[1];
  const strain = Math.min(1.45, force + (old?.strain ?? 0) * 0.52);
  const dir = a.balance.velocity.clone().normalize();
  const first = side ?? (dir.dot(right) > 0 ? "l" : "r");
  const fatal = a.hp <= 0;
  // Snapshot the displayed pose when another impact interrupts a step.
  const previous =
    old || fatal
      ? [...a.bones]
          .filter(([k]) => !k.startsWith("face_"))
          .map(([, b]) => [b, b.quaternion.clone()])
      : null;
  const grip = old?.grip;
  const duration = fatal
    ? grip?.locked
      ? 0.31
      : zone === "head"
        ? 0.145
        : 0.23
    : 0.52 + 0.32 * strain + (leg ? 0.32 : 0);
  a.recovery = {
    time: 0,
    zone,
    leg,
    side,
    dir,
    first,
    right,
    forward,
    previous,
    strain,
    duration,
    fatal,
    baseY: old?.baseY ?? a.visual.position.y,
    startY: a.visual.position.y,
    feet: sides.map((s) => pos(a, "foot_" + s)),
    grip:
      grip?.locked && (leg || side !== grip.side) ? { ...grip, at: 0 } : null,
  };
  a.stagger = duration;
}

function support(a, r, world) {
  let best = null,
    cost = Infinity;
  for (const side of sides) {
    if (!r.leg && side === r.side) continue;
    const start = pos(a, "upperarm_" + side);
    const reach =
      start.distanceTo(pos(a, "lowerarm_" + side)) +
      pos(a, "lowerarm_" + side).distanceTo(pos(a, "hand_" + side));
    const probe = start
      .clone()
      .addScaledVector(r.forward, 0.13)
      .addScaledVector(r.dir, 0.07);
    for (const b of world.boxes ?? []) {
      if (b.minY > start.y || b.maxY < a.pos.y + 0.58) continue;
      const x = clamp(probe.x, b.x - b.w / 2, b.x + b.w / 2),
        z = clamp(probe.z, b.z - b.d / 2, b.z + b.d / 2);
      const normal = new V(probe.x - x, 0, probe.z - z);
      if (normal.lengthSq() > 0.32 || normal.lengthSq() < 0.00001) continue;
      normal.normalize();
      const edge = b.maxY <= a.pos.y + 1.16;
      const target = new V(
        x,
        edge
          ? b.maxY + 0.048
          : clamp(start.y - 0.16, b.minY + 0.08, b.maxY - 0.12),
        z,
      ).addScaledVector(normal, edge ? 0.012 : 0.054);
      const delta = target.clone().sub(start);
      if (
        delta.dot(r.right) * sign(side) < -0.07 ||
        delta.length() > reach - 0.014
      )
        continue;
      const score = delta.length() + 0.12 * normal.dot(r.dir);
      if (score >= cost || sweepObject(world, start, target, 0.015)) continue;
      best = {
        side,
        target,
        normal,
        edge,
        box: b,
        reach,
        locked: false,
        at: r.time,
      };
      cost = score;
    }
  }
  return best;
}

function brace(a, r, world, sound) {
  const g = r.grip;
  if (!g) return;
  const { side, target, normal, edge } = g;
  const start = pos(a, "upperarm_" + side);
  const since = r.time - g.at;
  const t = r.time / r.duration;
  if (
    !world.boxes.includes(g.box) ||
    start.distanceTo(target) > g.reach + 0.048 ||
    sweepObject(world, start, target, 0.012)
  ) {
    r.grip = null;
    return;
  }
  const w =
    (g.locked ? 1 : smooth(since, 0, r.fatal ? 0.095 : 0.145)) *
    (1 - smooth(t, r.fatal ? 0.78 : 0.63, 1));
  const goal = target.clone();
  if (r.fatal)
    goal.addScaledVector(
      edge ? normal : up,
      (edge ? 0.09 : -0.18) * smooth(t, 0.47, 1),
    );
  limb(
    a,
    side,
    ["upperarm", "lowerarm", "hand"],
    goal,
    r.right
      .clone()
      .multiplyScalar(sign(side) * 0.62)
      .addScaledVector(up, -1)
      .addScaledVector(r.forward, -0.44),
    w,
  );
  const wrist = a.bones.get("hand_" + side),
    at = pos(a, "hand_" + side);
  const tangent = edge
    ? normal.clone().negate()
    : up.clone().addScaledVector(r.forward, 0.18);
  aim(wrist, pos(a, "middle_1_" + side).sub(at), tangent, w);
  // Align the palm plane with the contact, then curl the fingers over the lip.
  const palm = edge ? up.clone() : normal.clone();
  const length = pos(a, "middle_1_" + side)
    .sub(at)
    .normalize();
  const cross = pos(a, "index_1_" + side)
    .sub(pos(a, "pinky_1_" + side))
    .normalize();
  const facing = length
    .clone()
    .cross(cross)
    .multiplyScalar(-sign(side))
    .normalize();
  const turn = Math.atan2(
    length.dot(facing.clone().cross(palm)),
    facing.dot(palm),
  );
  wrist.quaternion.premultiply(wrist.parent.getWorldQuaternion(new Q()));
  wrist.quaternion.premultiply(new Q().setFromAxisAngle(length, turn * w));
  wrist.quaternion.premultiply(
    wrist.parent.getWorldQuaternion(new Q()).invert(),
  );
  for (const finger of ["index", "middle", "ring", "pinky"]) {
    const knuckle = a.bones.get(finger + "_1_" + side);
    const tip = pos(a, finger + "_3_" + side);
    aim(
      knuckle,
      tip.sub(pos(a, finger + "_1_" + side)),
      tangent.clone().addScaledVector(palm, edge ? -0.38 : -0.16),
      w,
    );
  }
  if (!g.locked && w > 0.98 && at.distanceTo(target) < 0.035) {
    g.locked = true;
    a.balance.velocity.multiplyScalar(0.26);
    sound?.surface?.(edge ? "wood" : "plaster", target);
  }
}

export function recover(a, dt, world, rotate, sound) {
  const r = a.recovery;
  if (!r) return;
  r.time = Math.min(r.duration, r.time + dt);
  const t = r.time / r.duration,
    { forward, right, leg, zone, first, dir, strain, fatal } = r;
  const push = smooth(t, 0, 0.24),
    weight = fatal ? smooth(t, 0, 1) : envelope(t, 0, 0.34, 0.43, 1);
  const catching = r.grip?.locked;
  const dip = (leg ? 0.3 : zone === "abdomen" ? 0.21 : 0.135) * strain;
  const sink = fatal
    ? (0.13 + dip * 0.55) * weight
    : dip * weight + (catching ? 0 : 0.038) * envelope(t, 0.51, 0.7, 0.71, 1);
  const blend = r.previous ? smooth(r.time, 0, 0.095) : 1;
  a.visual.position.y = r.startY * (1 - blend) + r.baseY * blend - sink;
  if (!fatal) {
    const step =
      smooth(t, 0.1, 0.46) -
      smooth(Math.max(0, t - dt / r.duration), 0.1, 0.46);
    const travel = step * strain * (catching ? 0.035 : 0.17);
    world.move(a.pos, dir.x * travel, dir.z * travel, 0.22);
  }
  const lean = weight * strain;
  const fold = zone === "abdomen" ? 0.55 : leg ? 0.32 : 0.18;
  const toward = r.grip
    ? sign(r.grip.side) * smooth(r.time - r.grip.at, 0, 0.23)
    : 0;
  const roll =
    dir.dot(right) * 0.26 +
    sign(first) * (leg ? 0.24 : 0.09) +
    toward * (r.grip?.edge ? 0.32 : 0.21);
  rotate(a.bones.get("spine_01"), forward, -lean * roll);
  rotate(
    a.bones.get("spine_02"),
    right,
    lean * (fold + dir.dot(forward) * 0.09),
  );
  rotate(
    a.bones.get("neck_01"),
    right,
    lean * (zone === "head" ? -0.29 : 0.14),
  );
  if (!r.grip && t < 0.37 && r.time > 0.032) r.grip = support(a, r, world);
  for (const [i, side] of sides.entries()) {
    const lead = first === side;
    const f = smooth(t, lead ? 0.025 : 0.29, lead ? 0.38 : 0.69);
    const foot = r.feet[i].clone();
    const landing = a.pos
      .clone()
      .addScaledVector(right, sign(side) * (lead ? 0.18 : 0.135))
      .addScaledVector(dir, lead ? 0.085 : -0.056);
    landing.y = (world.ground?.(landing.x, landing.z) ?? 0) + 0.092;
    if (world.blocked(landing.x, landing.z, 0.06))
      landing.lerp(a.pos, 0.63).setY(a.pos.y + 0.092);
    foot.lerp(landing, f);
    foot.y += Math.sin(Math.PI * f) * (lead && leg ? 0.176 : 0.093);
    limb(
      a,
      side,
      ["thigh", "calf", "foot"],
      foot,
      forward.clone().addScaledVector(right, sign(side) * 0.25),
      fatal ? push : envelope(t, 0, 0.1, 0.69, 1),
    );
    const flail =
      (lead && !leg ? 0.36 : 1) * strain * envelope(t, 0.035, 0.3, 0.46, 1);
    rotate(a.bones.get("upperarm_" + side), forward, sign(side) * 0.78 * flail);
    rotate(
      a.bones.get("upperarm_" + side),
      right,
      -flail * (0.62 + dir.dot(forward) * 0.29),
    );
    rotate(a.bones.get("lowerarm_" + side), right, -flail * 0.37);
    if (!fatal && f === 1 && !r["step" + side]) {
      r["step" + side] = true;
      sound?.creature?.("step", a, false);
    }
  }
  if (blend < 1)
    for (const [b, q] of r.previous) b.quaternion.slerp(q, 1 - blend);
  brace(a, r, world, sound);
  if (t === 1 && !fatal) {
    a.visual.position.y = r.baseY;
    a.recovery = null;
  }
}
