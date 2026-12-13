import { Vector3, Quaternion, MathUtils } from "three";

const axis = new Vector3(1, 0, 0),
  step = 1 / 120;
export const detached = (board) => !!board.userData.plank;

export function loosen(w, board) {
  if (detached(board)) return;
  const order = w.boards.indexOf(board),
    side = order % 2 ? 1 : -1;
  const inward = w.spawn
    .clone()
    .sub(new Vector3(w.x, w.spawn.y, w.z))
    .normalize();
  const along = axis.clone().applyQuaternion(board.quaternion);
  const length = board.scale.x;
  // The two end masses share a rigid span. One nail briefly takes the load.
  const ends = [-1, 1].map((sign) => {
    const p = board.position
      .clone()
      .addScaledVector(along, sign * length * 0.5);
    const v = inward
      .clone()
      .multiplyScalar(sign === side ? 0 : 1.97 + 0.14 * order);
    v.y = sign === side ? 0 : -0.8;
    return { p, v, prev: p.clone(), nail: sign === side };
  });
  board.userData.plank = {
    ends,
    origin: board.position.clone(),
    rotation: board.quaternion.clone(),
    along,
    inward,
    length,
    side,
    age: 0,
    carry: 0,
    roll: 0,
    rate: side * (3.6 + order * 0.47),
    turn: new Quaternion(),
    delta: new Vector3(),
    resting: false,
    hit: false,
    repair: null,
  };
}

function advance(b, board, w, land) {
  b.age += step;
  const [left, right] = b.ends;
  const pinned = b.age < 0.145;
  const floor = w.spawn.y;
  const thickness =
    0.5 *
    (Math.abs(Math.cos(b.roll)) * board.scale.y +
      Math.abs(Math.sin(b.roll)) * board.scale.z);
  for (const e of b.ends) {
    e.prev.copy(e.p);
    if (pinned && e.nail) continue;
    if (e.nail) {
      e.nail = false;
      e.v.copy(b.inward).multiplyScalar(1.5);
      e.v.y = -0.41;
    }
    e.v.y -= 9.81 * step;
    e.p.addScaledVector(e.v, step);
  }
  for (let i = 0; i < 3; i++) {
    const d = b.delta.subVectors(right.p, left.p);
    d.multiplyScalar(
      (1 - b.length / Math.max(0.01, d.length())) * (pinned ? 1 : 0.5),
    );
    if (!left.nail) left.p.add(d);
    if (!right.nail) right.p.sub(d);
    for (const e of b.ends) e.p.y = Math.max(e.p.y, floor + thickness);
  }
  let grounded = 0;
  for (const e of b.ends) {
    const vy = e.v.y;
    e.v.subVectors(e.p, e.prev).multiplyScalar(0.998 / step);
    if (e.p.y <= floor + thickness + 0.0001) {
      grounded++;
      if (!b.hit && vy < -1.5) {
        land?.(e.p.clone());
        b.hit = true;
      }
      e.v.x *= 0.76;
      e.v.z *= 0.76;
      e.v.y = vy < -1 ? -vy * 0.17 : 0;
    }
  }
  if (grounded) {
    const flat = Math.PI * (Math.round(b.roll / Math.PI - 0.5) + 0.5);
    b.rate += (flat - b.roll) * 150 * step;
    b.rate *= Math.exp(-17 * step);
    if (
      grounded === 2 &&
      Math.abs(flat - b.roll) < 0.009 &&
      b.ends.every((e) => e.v.lengthSq() < 0.003)
    ) {
      b.resting = true;
      b.roll = flat;
      b.rate = 0;
      left.p.y = right.p.y = floor + 0.5 * board.scale.z + 0.002;
    }
  }
  b.roll += b.rate * step;
  board.position.lerpVectors(left.p, right.p, 0.5);
  b.delta.subVectors(right.p, left.p).normalize();
  b.turn.setFromUnitVectors(b.along, b.delta);
  board.quaternion.copy(b.turn).multiply(b.rotationAtDrop ?? b.rotation);
  board.rotateX(b.roll);
}

// Refit the same piece of wood. If the player leaves mid-lift, let it
// drop from its actual pose, with no repair points and no duplicate boards.
export function animateBoards(w, dt, land) {
  const patch = w.progress > 0 ? w.boards.find(detached) : null;
  for (const board of w.boards) {
    const b = board.userData.plank;
    if (!b) continue;
    if (board === patch) {
      b.repair ??= { pos: board.position.clone(), q: board.quaternion.clone() };
      const t = MathUtils.smoothstep(w.progress, 0.04, 0.44);
      board.position.lerpVectors(b.repair.pos, b.origin, t);
      board.position.y += 0.15 * Math.sin(t * Math.PI);
      board.quaternion.slerpQuaternions(b.repair.q, b.rotation, t);
      continue;
    }
    if (b.repair) {
      b.repair = null;
      b.resting = false;
      b.hit = false;
      b.age = 0.2;
      b.carry = 0;
      b.roll = 0;
      b.rate = b.side * 3;
      b.along.copy(axis).applyQuaternion(board.quaternion);
      b.ends.forEach((e, i) => {
        e.p.copy(board.position).addScaledVector(b.along, (i - 0.5) * b.length);
        e.v.copy(b.inward).multiplyScalar(0.5);
        e.nail = false;
      });
      // Separate the current twist from the long axis so interrupted lifts
      // still land on a broad face, even very early in the animation.
      const up = new Vector3(0, 1, 0).applyQuaternion(board.quaternion);
      const across = new Vector3(0, 0, 1).applyQuaternion(board.quaternion);
      b.roll = Math.atan2(-across.y, up.y);
      b.rotationAtDrop = board.quaternion
        .clone()
        .multiply(new Quaternion().setFromAxisAngle(axis, -b.roll));
    }
    if (b.resting) continue;
    b.carry += Math.min(dt, 0.2);
    while (!b.resting && b.carry >= step) {
      advance(b, board, w, land);
      b.carry -= step;
    }
  }
}
export function refit(board) {
  const b = board.userData.plank;
  if (!b) return false;
  board.position.copy(b.origin);
  board.quaternion.copy(b.rotation);
  delete board.userData.plank;
  return true;
}
