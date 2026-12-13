import { Vector3 as V, Quaternion as Q } from "three";
import { angleDelta, clamp, damp } from "./math.js";
import { Spring, smooth } from "./motion.js";
import { limb, aim } from "./recovery.js";
import { rotateBoneWorld } from "./character-performance.js";

const up = new V(0, 1, 0),
  leg = ["thigh", "calf", "foot"];
const styles = [
  // stance width, timing, preferred lead, weight on front foot
  [0.146, 1, 1, 0.135],
  [0.134, 0.91, -1, 0.106],
  [0.153, 1.08, -1, 0.16],
  [0.148, 0.96, 1, 0.115],
];
export function startMotion(a) {
  const [width, timing, lead, lean] = styles[a.slot % 4];
  const feet = ["l", "r"].map((side, i) => {
    const bone = a.bones.get("foot_" + side);
    return {
      bone,
      side,
      sign: i ? -1 : 1,
      rest: bone.getWorldQuaternion(new Q()),
      height: clamp(bone.getWorldPosition(new V()).y - a.pos.y, 0.089, 0.114),
      at: new V(),
      yaw: 0,
      goal: new V(),
    };
  });
  a.motion = {
    feet,
    width,
    timing,
    lead,
    lean,
    base: a.visual.position.clone(),
    prev: a.pos.clone(),
    lastYaw: 0,
    vx: 0,
    vz: 0,
    side: 0,
    stride: 0,
    turn: 0,
    speed: 0,
    shift: 0,
    breath: 0,
    ready: 0,
    flinch: 0,
    brace: new Spring(11, 9),
    crowded: false,
    direction: lead,
    wait: 0,
    beat: 0,
    settle: new Spring(20, 13),
    shock: new Spring(14, 8),
    twist: new Spring(12, 10),
    swing: null,
    planted: false,
  };
}

// Commit to short, uneven steps. Carry momentum through changes of direction.
export function travel(a, dt, world, x, z) {
  const m = a.motion;
  const k = a.stagger ? 21 : 10 / m.timing;
  m.vx = damp(m.vx, x, k, dt);
  m.vz = damp(m.vz, z, k, dt);
  world.move(a.pos, dt * m.vx, dt * m.vz, 0.22);
}
export function giveSpace(a, dt, world, delta, distance) {
  const m = a.motion;
  m.wait -= dt;
  if (m.wait <= 0) {
    const r = Math.sin(++m.beat * 7.31 + a.id * 23.74);
    m.direction = m.beat % 2 === 0 ? 0 : r > 0 ? 1 : -1;
    m.wait =
      m.timing *
      (m.direction ? 0.43 + 0.34 * Math.abs(r) : 0.22 + 0.29 * Math.abs(r));
  }
  const across = m.direction * (0.53 + 0.22 / m.timing);
  const forward =
    clamp((distance - 4.9) * 0.66, 0, 0.84) -
    clamp((2.28 - distance) * 1.29, 0, 1.17);
  const dir = delta.clone().setY(0).normalize();
  travel(
    a,
    dt,
    world,
    dir.x * forward + dir.z * across,
    dir.z * forward - dir.x * across,
  );
}
export function startle(a, zone, force) {
  const m = a.motion;
  if (!m) return;
  const side = zone.endsWith("_l") ? 1 : zone.endsWith("_r") ? -1 : m.lead;
  m.flinch = 1;
  m.hurtSide = side;
  m.leg = zone.startsWith("leg");
  m.shock.v = clamp(m.shock.v + force * (m.leg ? 19 : 12), 0, 22);
  m.twist.v = clamp(m.twist.v + side * force * 8, -14, 14);
  m.wait = 0.28;
  m.direction = 0;
}

// Keep one boot in world space until the other accepts the weight. A turn
// in place can also trigger a step even when the root hasn't travelled.
function step(a, m, dt, right, forward, velocity, world, sound) {
  const yaw = a.root.rotation.y;
  let next,
    largest = 0.078;
  for (const f of m.feet) {
    f.goal
      .copy(a.pos)
      .addScaledVector(right, f.sign * m.width)
      .addScaledVector(forward, f.sign * m.lead * 0.067);
    f.goal.y += f.height;
    if (!m.planted) {
      f.at.copy(f.goal);
      f.yaw = yaw;
    }
    const error =
      f.goal.distanceTo(f.at) + 0.087 * Math.abs(angleDelta(f.yaw, yaw));
    if (error > largest) {
      largest = error;
      next = f;
    }
  }
  m.planted = true;
  if (!m.swing && next) {
    const f = next;
    const duration = clamp(0.315 - m.speed * 0.08, 0.163, 0.318) * m.timing;
    const to = f.goal.clone().addScaledVector(velocity, duration * 1.19);
    const other = m.feet[f.sign === 1 ? 1 : 0];
    const separation = to.clone().sub(other.at);
    const gap = separation.dot(right) * f.sign;
    if (gap < 0.114) to.addScaledVector(right, f.sign * (0.114 - gap));
    if (to.distanceTo(other.at) > 0.595)
      to.sub(other.at).setLength(0.595).add(other.at);
    if (world.blocked?.(to.x, to.z, 0.074)) to.copy(f.goal);
    m.swing = {
      foot: f,
      from: f.at.clone(),
      to,
      time: 0,
      duration,
      fromYaw: f.yaw,
      lift: clamp(0.027 + f.at.distanceTo(to) * 0.106, 0.036, 0.109),
    };
  }
  let lift = 0;
  const s = m.swing;
  if (s) {
    const p = Math.min(1, (s.time += dt) / s.duration);
    const f = s.foot,
      t = smooth(p, 0, 1);
    lift = Math.sin(p * Math.PI);
    f.at.lerpVectors(s.from, s.to, t);
    f.at.y += lift * s.lift;
    f.yaw = s.fromYaw + t * angleDelta(s.fromYaw, yaw);
    if (p === 1) {
      m.swing = null;
      m.settle.v -= 0.39 + 0.39 * m.speed;
      sound.boot?.(f.at, a.slot, f.sign, m.speed);
    }
  }
  m.shift = damp(
    m.shift,
    s ? -s.foot.sign * lift : 0.22 * Math.sin(a.phase * 1.17 + a.id),
    13,
    dt,
  );
  return lift;
}

export function poseBot(a, dt, world, sound, distance, heading, visible) {
  const m = a.motion;
  const yaw = a.root.rotation.y;
  const right = new V(Math.cos(yaw), 0, -Math.sin(yaw)),
    forward = new V(Math.sin(yaw), 0, Math.cos(yaw));
  const velocity = a.pos.clone().sub(m.prev).setY(0);
  if (velocity.lengthSq() > 0.25) {
    m.planted = false;
    m.swing = null;
    velocity.set(0, 0, 0);
  }
  velocity.divideScalar(Math.max(dt, 0.001)).clampLength(0, 2.3);
  m.prev.copy(a.pos);
  if (!m.planted) m.lastYaw = yaw;
  m.turn = damp(
    m.turn,
    clamp(angleDelta(m.lastYaw, yaw) / Math.max(dt, 0.001), -4, 4),
    13,
    dt,
  );
  m.lastYaw = yaw;
  m.speed = damp(m.speed, velocity.length(), 15, dt);
  m.side = damp(m.side, velocity.dot(right), 9, dt);
  m.stride = damp(m.stride, velocity.dot(forward), 8, dt);
  m.ready = damp(m.ready, visible && distance < 8.4 ? 1 : 0, 6, dt);
  // One reflex on a sudden close encounter. Hysteresis keeps a person
  // holding their ground from twitching at the edge of the distance band.
  if (visible && distance < 1.68 && !m.crowded) {
    m.crowded = true;
    m.brace.v = 8 / m.timing;
    a.closedAt = a.phase;
  }
  if (distance > 2.46) m.crowded = false;
  const brace = m.brace.step(dt);
  m.flinch = damp(m.flinch, 0, 5, dt);
  m.breath = Math.sin(
    a.phase * (2.51 / m.timing) + 0.26 * Math.sin(a.phase * 1.5) + a.slot,
  );
  const shock = m.shock.step(dt),
    twist = m.twist.step(dt);
  const lift = step(a, m, dt, right, forward, velocity, world, sound);
  const dip = m.settle.step(dt);
  const guard = 0.02 + 0.028 * m.ready + clamp(2.1 - distance, 0, 1) * 0.037;
  a.visual.position.copy(m.base);
  a.visual.position.x += m.shift * 0.022;
  a.visual.position.y +=
    dip + 0.011 * lift - guard - 0.015 * m.speed - 0.083 * Math.max(shock, 0);
  const lead = clamp(angleDelta(yaw, heading), -0.6, 0.6);
  rotateBoneWorld(
    a.bones.get("spine_01"),
    right,
    m.lean * (0.43 + 0.61 * m.ready) +
      0.057 * m.stride +
      0.144 * shock -
      0.34 * brace +
      0.012 * m.breath,
  );
  rotateBoneWorld(
    a.bones.get("spine_02"),
    forward,
    -0.085 * m.side - 0.042 * m.shift + 0.14 * twist,
  );
  rotateBoneWorld(
    a.bones.get("spine_03"),
    up,
    0.37 * lead - 0.096 * m.side + 0.052 * m.lead + 0.075 * twist,
  );
  rotateBoneWorld(
    a.neck,
    right,
    -0.092 * m.ready + 0.19 * m.flinch + 0.22 * brace,
  );
  for (const f of m.feet) {
    const shoulder = a.bones.get("clavicle_" + f.side);
    rotateBoneWorld(
      shoulder,
      forward,
      f.sign *
        (0.013 * m.breath +
          0.042 * m.ready +
          (m.hurtSide === f.sign ? 0.13 * m.flinch : 0)),
    );
    // Release the affected knee briefly so the existing impact can buckle it.
    const weight = m.leg && m.hurtSide === f.sign ? 1 - 0.77 * m.flinch : 1;
    limb(
      a,
      f.side,
      leg,
      f.at,
      forward.clone().addScaledVector(right, f.sign * 0.18),
      weight,
    );
    const pitch =
      m.swing?.foot === f ? lift * clamp(m.stride * 0.21, -0.18, 0.25) : 0;
    const q = new Q()
      .setFromAxisAngle(up, f.yaw + f.sign * 0.07)
      .multiply(f.rest);
    q.premultiply(new Q().setFromAxisAngle(right, pitch));
    f.bone.quaternion.slerp(
      q.premultiply(f.bone.parent.getWorldQuaternion(new Q()).invert()),
      weight,
    );
  }
}

// Guide each palm by the knuckles instead of inheriting the wrist twist
// from the walking clip. The two hands have different resting curls.
export function glove(a, side, goal) {
  const elbow = new V(side === "l" ? 0.54 : -0.54, -0.71, 0.12).applyQuaternion(
    a.root.quaternion,
  );
  limb(a, side, ["upperarm", "lowerarm", "hand"], goal, elbow, 1);
  const wrist = a.bones.get("hand_" + side),
    p = wrist.getWorldPosition(new V());
  const knuckle = a.bones.get("middle_1_" + side);
  const dir = (
    side === "l" ? new V(0.29, 0.37, -0.78) : new V(-0.29, 0.75, -0.47)
  )
    .applyQuaternion(a.gear.quaternion)
    .applyQuaternion(a.root.quaternion);
  aim(wrist, knuckle.getWorldPosition(new V()).sub(p), dir, 1);

  const detail = 1 - smooth(a.playerDistanceSq, 16, 30);
  if (detail === 0) return;
  for (const finger of ["index", "middle", "ring", "pinky"]) {
    const root = a.bones.get(finger + "_1_" + side);
    const mid = a.bones.get(finger + "_2_" + side);
    const tip = a.bones.get(finger + "_3_" + side);
    const curl = (
      side === "l" ? new V(-0.84, 0.44, 0.25) : new V(0.82, 0.12, 0.55)
    ).applyQuaternion(a.root.quaternion);
    const flex = detail * (1 - 0.17 * a.motion.flinch);
    aim(
      root,
      mid.getWorldPosition(new V()).sub(root.getWorldPosition(new V())),
      curl,
      flex,
    );
    aim(
      mid,
      tip.getWorldPosition(new V()).sub(mid.getWorldPosition(new V())),
      new V(0, side === "l" ? 0.78 : -0.27, -0.42).applyQuaternion(
        a.root.quaternion,
      ),
      flex * 0.83,
    );
  }
}
