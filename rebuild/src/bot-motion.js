import { Vector3 as V, Quaternion as Q } from "three";
import { angleDelta, clamp, damp } from "./math.js";
import { Spring, smooth } from "./motion.js";
import { limb, aim } from "./recovery.js";
// Rotate in parent space so each change only updates its ancestor path.
// The renderer resolves the whole skeleton once the pose is complete.
const parentFrame = new Q(),
  localAxis = new V();
function turnJoint(bone, axis, angle) {
  if (Math.abs(angle) < 0.0001) return;
  bone.parent.getWorldQuaternion(parentFrame).invert();
  bone.rotateOnWorldAxis(
    localAxis.copy(axis).applyQuaternion(parentFrame),
    angle,
  );
}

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
    const thigh = a.bones.get("thigh_" + side),
      hip = thigh.getWorldPosition(new V());
    const knee = a.bones.get("calf_" + side).getWorldPosition(new V());
    return {
      thigh,
      hip,
      reach:
        hip.distanceTo(knee) +
        knee.distanceTo(bone.getWorldPosition(new V())) -
        0.009,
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
    drop: 0,
  };
}

// Commit to short, uneven steps. Carry momentum through changes of direction.
export function travel(a, dt, world, x, z) {
  const m = a.motion;
  const k = a.stagger ? 21 : 10 / m.timing;
  const pivot = 1 - 0.6 * smooth(Math.abs(m.turn), 1.4, 3.8);
  m.vx = damp(m.vx, x * pivot, k, dt);
  m.vz = damp(m.vz, z * pivot, k, dt);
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

// Turn into the free step, keeping the planted boot in world space.
// Limit the twist the hips can ask of a loaded knee until the next transfer.
export function turnBot(a, heading, dt) {
  const m = a.motion,
    yaw = a.root.rotation.y,
    error = angleDelta(yaw, heading);
  let delta = clamp(error * 6.25, -4.15, 4.15) * dt * (1 - 0.68 * m.flinch);
  if (m.planted) {
    for (const f of m.feet) {
      if (f === m.swing?.foot) continue;
      const twist = angleDelta(f.yaw, yaw);
      if (delta * twist > 0)
        delta =
          Math.sign(delta) *
          Math.min(Math.abs(delta), Math.max(0, 1.05 - Math.abs(twist)));
    }
  }
  a.root.rotation.y += delta;
}

// Probe sole and toe only when planning a step. Pull a blocked target
// inward along the approach rather than planting through the obstacle.
function landing(f, to, a, yaw, world) {
  const x = to.x,
    z = to.z,
    ox = 0.102 * Math.sin(yaw),
    oz = 0.102 * Math.cos(yaw);
  for (let i = 0; i <= 4; i++) {
    if (
      !world.blocked?.(to.x, to.z, 0.06) &&
      !world.blocked?.(to.x + ox, to.z + oz, 0.055)
    )
      break;
    to.x = x + (a.pos.x - x) * (i + 1) * 0.2;
    to.z = z + (a.pos.z - z) * (i + 1) * 0.2;
  }
  to.y = (world.ground?.(to.x, to.z) ?? a.pos.y) + f.height;
}

function step(a, m, dt, right, forward, velocity, world, sound) {
  const yaw = a.root.rotation.y;
  const turn = clamp(angleDelta(yaw, m.facing), -1, 1);
  const hurry = Math.min(1, Math.abs(turn) + 0.14 * Math.abs(m.turn));
  const duration =
    clamp(0.29 - 0.088 * m.speed - 0.131 * hurry, 0.136, 0.29) * m.timing;
  const heading = yaw + turn * 0.49;
  const cos = Math.cos(heading),
    sin = Math.sin(heading);
  let next,
    largest = 0.071;
  for (const f of m.feet) {
    const x = f.sign * m.width,
      z = f.sign * m.lead * 0.054;
    if (!m.planted) {
      f.at.copy(a.pos).addScaledVector(right, x).addScaledVector(forward, z);
      landing(f, f.at, a, yaw, world);
      f.yaw = yaw;
    }
    f.goal.set(
      a.pos.x + x * cos + z * sin,
      f.at.y,
      a.pos.z - x * sin + z * cos,
    );
    const error =
      f.goal.distanceTo(f.at) + 0.114 * Math.abs(angleDelta(f.yaw, heading));
    if (error > largest) {
      next = f;
      largest = error;
    }
  }
  m.planted = true;
  if (!m.swing && next) {
    const f = next,
      other = m.feet[f.sign === 1 ? 1 : 0];
    const to = f.goal
      .clone()
      .addScaledVector(velocity, duration * (1.25 - 0.64 * hurry));
    const gap =
      ((to.x - other.at.x) * cos - (to.z - other.at.z) * sin) * f.sign;
    if (gap < 0.14) {
      to.x += cos * f.sign * (0.14 - gap);
      to.z -= sin * f.sign * (0.14 - gap);
    }
    if (to.distanceTo(other.at) > 0.55)
      to.sub(other.at).setLength(0.55).add(other.at);
    landing(f, to, a, heading, world);
    const distance = f.at.distanceTo(to);
    if (distance > 0.026 || Math.abs(angleDelta(f.yaw, heading)) > 0.26)
      m.swing = {
        foot: f,
        from: f.at.clone(),
        to,
        time: 0,
        duration,
        fromYaw: f.yaw,
        toYaw: heading,
        lift: clamp(0.028 + 0.099 * distance, 0.033, 0.09),
      };
  }
  let lift = 0;
  const s = m.swing;
  if (s) {
    const f = s.foot,
      support = m.feet[f.sign === 1 ? 1 : 0];
    const stretched = support.at.distanceTo(support.goal);
    s.time += dt * (1 + smooth(stretched, 0.14, 0.32) + 0.42 * hurry);
    const p = Math.min(1, s.time / s.duration),
      t = smooth(p, 0, 1);
    lift = Math.sin(Math.PI * p);
    f.at.lerpVectors(s.from, s.to, t);
    f.at.y += lift * s.lift;
    f.yaw = s.fromYaw + t * angleDelta(s.fromYaw, s.toYaw);
    if (p === 1) {
      m.swing = null;
      m.settle.v -= 0.27 + 0.34 * m.speed;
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

// Intersect each leg's reach sphere with the vertical line through its
// hip. Yield at the pelvis before IK straightens the loaded knee. Keep
// the recovery damped but never smooth past the hard reach limit.
function fitHips(a, m, dt) {
  let drop = 0;
  for (const f of m.feet) {
    const hip = f.thigh.getWorldPosition(f.hip);
    const x = hip.x - f.at.x,
      z = hip.z - f.at.z;
    const rise = Math.sqrt(Math.max(0, f.reach * f.reach - x * x - z * z));
    drop = Math.max(drop, hip.y - f.at.y - rise);
  }
  m.drop = Math.min(0.18, Math.max(drop, damp(m.drop, 0, 13, dt)));
  a.visual.position.y -= m.drop;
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
  fitHips(a, m, dt);
  const lead = clamp(angleDelta(yaw, heading), -0.6, 0.6);
  const contact = a.clothing.physics.lean;
  turnJoint(
    a.bones.get("spine_01"),
    right,
    contact.dot(forward) * 2.4 +
      m.lean * (0.43 + 0.61 * m.ready) +
      0.057 * m.stride +
      0.144 * shock -
      0.34 * brace +
      0.012 * m.breath,
  );
  turnJoint(
    a.bones.get("spine_02"),
    forward,
    -contact.dot(right) * 2.4 - 0.085 * m.side - 0.042 * m.shift + 0.14 * twist,
  );
  turnJoint(
    a.bones.get("spine_03"),
    up,
    0.37 * lead - 0.096 * m.side + 0.052 * m.lead + 0.075 * twist,
  );
  turnJoint(a.neck, right, -0.092 * m.ready + 0.19 * m.flinch + 0.22 * brace);
  for (const f of m.feet) {
    const shoulder = a.bones.get("clavicle_" + f.side);
    turnJoint(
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
