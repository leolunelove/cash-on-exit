export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const angleDelta = (a, b) =>
  Math.atan2(Math.sin(b - a), Math.cos(b - a));
export function circleBox(x, z, r, b) {
  const dx = x - clamp(x, b.x - b.w / 2, b.x + b.w / 2),
    dz = z - clamp(z, b.z - b.d / 2, b.z + b.d / 2);
  return dx * dx + dz * dz < r * r;
}
export function circleDoor(x, z, r, door, angle = door.angle) {
  const dx = x - door.x,
    dz = z - door.z,
    c = Math.cos(angle),
    s = Math.sin(angle);
  return circleBox(dx * c - dz * s, dx * s + dz * c, r, {
    x: door.width / 2,
    z: 0,
    w: door.width,
    d: 0.09,
  });
}
export function reloadPlan(weapon, ammo, reserve) {
  const count = Math.min(weapon.capacity - ammo, reserve);
  return count <= 0
    ? null
    : {
        shell: weapon.shell,
        count,
        inserted: 0,
        elapsed: 0,
        next: weapon.shell ? 0.7 : weapon.reload,
        duration: weapon.shell
          ? 0.7 + (count - 1) * 0.48 + 0.42
          : weapon.reload,
      };
}
export function advanceReload(plan, dt) {
  if (!plan) return 0;
  plan.elapsed += dt;
  let added = 0;
  if (plan.shell) {
    while (plan.inserted < plan.count && plan.elapsed >= plan.next) {
      plan.inserted++;
      added++;
      plan.next += 0.48;
    }
  } else if (plan.elapsed >= plan.duration && plan.inserted === 0) {
    added = plan.count;
    plan.inserted = plan.count;
  }
  return added;
}
export function route(grid, start, goal, tolerance = 1) {
  const key = (x, z) => `${x},${z}`,
    open = [{ x: start.x, z: start.z, g: 0 }],
    seen = new Map([[key(start.x, start.z), null]]),
    cost = new Map([[key(start.x, start.z), 0]]);
  let end = null;
  for (let i = 0; open.length && i < 2200; i++) {
    open.sort(
      (a, b) =>
        a.g +
        Math.abs(a.x - goal.x) +
        Math.abs(a.z - goal.z) -
        (b.g + Math.abs(b.x - goal.x) + Math.abs(b.z - goal.z)),
    );
    const p = open.shift();
    if (Math.abs(p.x - goal.x) + Math.abs(p.z - goal.z) <= tolerance) {
      end = p;
      break;
    }
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const x = p.x + dx,
        z = p.z + dz,
        k = key(x, z),
        g = p.g + 1;
      if (!grid(x, z) || g >= (cost.get(k) ?? Infinity)) continue;
      cost.set(k, g);
      seen.set(k, p);
      open.push({ x, z, g });
    }
  }
  const result = [];
  while (end) {
    result.unshift(end);
    end = seen.get(key(end.x, end.z));
  }
  return result;
}
