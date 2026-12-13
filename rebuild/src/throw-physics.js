import * as THREE from "three";
export const THROWABLES = {
  bottle: {
    name: "Glass bottle",
    radius: 0.07,
    mass: 0.32,
    bounce: 0.18,
    breakSpeed: 2.5,
    noise: "glass",
  },
  can: {
    name: "Empty tin",
    radius: 0.065,
    mass: 0.08,
    bounce: 0.43,
    breakSpeed: Infinity,
    noise: "clatter",
  },
  nut: {
    name: "Steel fitting",
    radius: 0.043,
    mass: 0.22,
    bounce: 0.3,
    breakSpeed: Infinity,
    noise: "metal",
  },
};
const vec = (p) => new THREE.Vector3(p.x, p.y, p.z);
function slab(from, to, min, max) {
  let enter = 0,
    exit = 1,
    normal = new THREE.Vector3();
  for (const axis of ["x", "y", "z"]) {
    const d = to[axis] - from[axis];
    if (Math.abs(d) < 1e-9) {
      if (from[axis] < min[axis] || from[axis] > max[axis]) return null;
      continue;
    }
    let a = (min[axis] - from[axis]) / d,
      b = (max[axis] - from[axis]) / d;
    const sign = d > 0 ? -1 : 1;
    if (a > b) [a, b] = [b, a];
    if (a >= enter) {
      enter = a;
      normal.set(0, 0, 0);
      normal[axis] = sign;
    }
    exit = Math.min(exit, b);
    if (enter > exit) return null;
  }
  return enter >= 0 && enter <= 1 && normal.lengthSq() > 0
    ? { time: enter, normal }
    : null;
}
export function sweepObject(world, from, to, radius) {
  let best = null;
  const take = (hit, material) => {
    if (hit && (!best || hit.time < best.time)) best = { ...hit, material };
  };
  const ground = (world.ground?.(to.x, to.z) ?? 0) + radius;
  const previousGround = (world.ground?.(from.x, from.z) ?? 0) + radius;
  if (to.y < ground && from.y >= previousGround)
    take(
      {
        time:
          (from.y - previousGround) / (from.y - previousGround + ground - to.y),
        normal: new THREE.Vector3(0, 1, 0),
      },
      world.floorSound ?? "concrete",
    );
  const roof = world.terrain ? 4.64 : world.mode === "arena" ? 2.85 : 2.65;
  if (
    (world.mode !== "site" || to.z < 0) &&
    to.y > roof - radius &&
    from.y <= roof - radius
  )
    take(
      {
        time: (roof - radius - from.y) / (to.y - from.y),
        normal: new THREE.Vector3(0, -1, 0),
      },
      "concrete",
    );
  // Reject distant geometry before allocating contact vectors for short casts.
  const x0 = Math.min(from.x, to.x) - radius,
    x1 = Math.max(from.x, to.x) + radius;
  const z0 = Math.min(from.z, to.z) - radius,
    z1 = Math.max(from.z, to.z) + radius;
  for (const b of world.boxes) {
    if (
      b.x + b.w / 2 < x0 ||
      b.x - b.w / 2 > x1 ||
      b.z + b.d / 2 < z0 ||
      b.z - b.d / 2 > z1
    )
      continue;
    take(
      slab(
        from,
        to,
        {
          x: b.x - b.w / 2 - radius,
          y: b.minY - radius,
          z: b.z - b.d / 2 - radius,
        },
        {
          x: b.x + b.w / 2 + radius,
          y: b.maxY + radius,
          z: b.z + b.d / 2 + radius,
        },
      ),
      b.maxY < 1.7 ? "wood" : "concrete",
    );
  }
  for (const door of world.doors) {
    const c = Math.cos(door.angle),
      s = Math.sin(door.angle);
    const local = (p) => ({
      x: (p.x - door.x) * c - (p.z - door.z) * s,
      y: p.y,
      z: (p.x - door.x) * s + (p.z - door.z) * c,
    });
    const hit = slab(
      local(from),
      local(to),
      { x: -radius, y: -radius, z: -0.055 - radius },
      { x: door.width + radius, y: 2.44 + radius, z: 0.055 + radius },
    );
    if (hit) {
      const x = hit.normal.x,
        z = hit.normal.z;
      hit.normal.set(x * c + z * s, hit.normal.y, -x * s + z * c);
      hit.parent = door.pivot;
      take(hit, "metal");
    }
  }
  return best;
}
export function launchBody(kind, position, velocity) {
  return {
    kind,
    position: vec(position),
    velocity: vec(velocity),
    spin: new THREE.Vector3(5, 2, 8),
    carry: 0,
    landed: false,
    age: 0,
    contacts: 0,
    cooldown: 0,
    sleeping: false,
    broken: false,
  };
}
export function stepBody(body, dt, sweep) {
  const events = [];
  if (body.sleeping || body.broken || dt <= 0) return events;
  const spec = THROWABLES[body.kind],
    h = 1 / 120;
  body.carry += Math.min(dt, 0.2);
  while (body.carry + 1e-9 >= h && !body.broken && !body.sleeping) {
    body.carry -= h;
    body.age += h;
    body.cooldown = Math.max(0, body.cooldown - h);
    body.velocity.y -= 9.81 * h;
    body.velocity.multiplyScalar(Math.exp(-h * 0.13));
    const next = body.position.clone().addScaledVector(body.velocity, h);
    const hit = sweep(body.position, next, spec.radius);
    if (!hit) {
      body.position.copy(next);
      continue;
    }
    body.position
      .lerp(next, Math.max(0, hit.time - 0.002))
      .addScaledVector(hit.normal, 0.002);
    const speed = Math.max(0, -body.velocity.dot(hit.normal));
    const energy = speed * speed * spec.mass * 0.5;
    body.contacts++;
    if (speed >= spec.breakSpeed || (speed > 0.65 && body.cooldown === 0)) {
      events.push({
        position: body.position
          .clone()
          .addScaledVector(hit.normal, -spec.radius - 0.002),
        normal: hit.normal.clone(),
        speed,
        energy,
        material: hit.material,
        broken: speed >= spec.breakSpeed,
      });
      body.cooldown = 0.19;
    }
    if (speed >= spec.breakSpeed) {
      body.broken = true;
      break;
    }
    body.velocity.addScaledVector(hit.normal, speed * (1 + spec.bounce));
    if (hit.normal.y > 0.5) {
      body.landed = true;
      const tangential = Math.hypot(body.velocity.x, body.velocity.z);
      const loss =
        body.kind === "can" ? 0.205 : body.kind === "bottle" ? 0.32 : 0.51;
      const retain = Math.max(
        0,
        1 - (loss * (speed + 0.095)) / Math.max(0.001, tangential),
      );
      body.velocity.x *= retain;
      body.velocity.z *= retain;
      if (speed < 0.43) body.velocity.y = 0;
    }
    body.spin.multiplyScalar(0.65);
    if (hit.normal.y > 0.5 && body.velocity.length() < 0.26) {
      body.sleeping = true;
      body.velocity.set(0, 0, 0);
      body.spin.set(0, 0, 0);
    }
  }
  if (body.age > 12) {
    body.sleeping = true;
    body.velocity.set(0, 0, 0);
  }
  return events;
}
