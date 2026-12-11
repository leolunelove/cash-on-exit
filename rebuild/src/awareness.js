// Hearing is gameplay state, independent of the audio output and mute switch.
export const NOISES = Object.freeze({
  quiet: { radius: 1.7, weight: 0.35 },
  walk: { radius: 5, weight: 0.65 },
  sprint: { radius: 10, weight: 1 },
  door: { radius: 9, weight: 1.15 },
  repair: { radius: 11, weight: 1.2 },
  pistol: { radius: 25, weight: 2.3 },
  carbine: { radius: 27, weight: 2.5 },
  shotgun: { radius: 30, weight: 2.8 },
  release: { radius: 28, weight: 1.8 },
  glass: { radius: 14, weight: 1.9 },
  clatter: { radius: 10, weight: 1.45 },
  metal: { radius: 7, weight: 1.15 },
});
const point = (p) => ({ x: p.x, z: p.z });
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class NoiseField {
  constructor() {
    this.events = [];
    this.time = 0;
    this.nextId = 1;
  }
  emit(kind, origin, owner = null) {
    const settings = NOISES[kind];
    if (!settings || !origin) return;
    const event = {
      ...settings,
      kind,
      origin: point(origin),
      owner,
      at: this.time,
      id: this.nextId++,
    };
    this.events.push(event);
    if (this.events.length > 40) this.events.shift();
    return event;
  }
  update(dt) {
    this.time += dt;
    this.events = this.events.filter((e) => this.time - e.at < 1.5);
  }
  clear() {
    this.events = [];
  }
}
// Segment/slab intersection, including rotated door leaves. Height is handled by World.
export function crossesBox(a, b, box) {
  let near = 0.002,
    far = 0.998;
  for (const axis of ["x", "z"]) {
    const half = (axis === "x" ? box.w : box.d) / 2;
    const delta = b[axis] - a[axis];
    const low = box[axis] - half,
      high = box[axis] + half;
    if (Math.abs(delta) < 1e-8) {
      if (a[axis] < low || a[axis] > high) return false;
    } else {
      let enter = (low - a[axis]) / delta,
        exit = (high - a[axis]) / delta;
      if (enter > exit) [enter, exit] = [exit, enter];
      near = Math.max(near, enter);
      far = Math.min(far, exit);
      if (near > far) return false;
    }
  }
  return far > near;
}
export function crossesDoor(a, b, door) {
  const c = Math.cos(door.angle),
    s = Math.sin(door.angle);
  const local = (p) => ({
    x: (p.x - door.x) * c - (p.z - door.z) * s,
    z: (p.x - door.x) * s + (p.z - door.z) * c,
  });
  return crossesBox(local(a), local(b), {
    x: door.width / 2,
    z: 0,
    w: door.width,
    d: 0.09,
  });
}
export function audibleScore(event, listener, transmission = 1) {
  const range = event.radius * transmission;
  return (
    Math.max(0, 1 - distance(event.origin, listener) / Math.max(0.1, range)) *
    event.weight
  );
}
export function newAwareness(home, heading = 0) {
  return {
    state: "idle",
    home: point(home),
    target: null,
    heading,
    visible: false,
    exposure: 0,
    memory: 0,
    remaining: 0,
    reaction: 0,
    lastNoise: 0,
    stimulus: 0,
    searchTime: 0,
  };
}
export function seesPlayer(position, heading, player, clear, alerted = false) {
  const d = distance(position, player);
  if (!clear || d > (alerted ? 9 : 7)) return false;
  if (d < 1.35) return true;
  const dot =
    (Math.sin(heading) * (player.x - position.x) +
      Math.cos(heading) * (player.z - position.z)) /
    d;
  return dot > (alerted ? -0.18 : 0.44);
}
export function updateAwareness(
  brain,
  dt,
  {
    position,
    heading,
    player,
    visible,
    events = [],
    transmission = () => 1,
    owner = null,
  },
) {
  brain.visible = visible;
  brain.reaction = Math.max(0, brain.reaction - dt);
  brain.stimulus *= Math.exp(-dt * 0.8);
  brain.exposure = Math.max(
    0,
    Math.min(0.24, brain.exposure + (visible ? dt : -dt * 2)),
  );
  if (
    visible &&
    (brain.exposure >= 0.22 || distance(position, player) < 1.35)
  ) {
    brain.state = "chase";
    brain.target = point(player);
    brain.memory = 2.5;
    brain.remaining = 12;
    brain.reaction = 0;
    brain.heading = heading;
  } else if (brain.state === "chase") {
    brain.memory -= dt;
    if (brain.memory <= 0) {
      brain.state = "investigate";
      brain.remaining = 8;
    }
  }
  let best = null,
    score = 0;
  for (const e of events) {
    if (e.id <= brain.lastNoise) continue;
    brain.lastNoise = e.id;
    if (e.owner === owner && owner !== null) continue;
    const heard = audibleScore(e, position, transmission(e.origin, position));
    if (heard > Math.max(0.12, score)) {
      best = e;
      score = heard;
    }
  }
  // A visible person wins over distractions. Once concealed, a new noise can mislead a search.
  if (
    best &&
    !(brain.state === "chase" && (visible || brain.memory > 1.4)) &&
    score > brain.stimulus * 0.75
  ) {
    const idle = brain.state === "idle";
    brain.state = "investigate";
    brain.target = point(best.origin);
    // Allow time to reach a distant noise through the corridor, including a door delay.
    brain.remaining = Math.min(
      34,
      Math.max(9, distance(position, best.origin) / 0.45 + 5),
    );
    brain.stimulus = score;
    brain.reaction = idle ? 0.32 : 0.12;
    brain.searchTime = 0;
  }
  if (brain.state === "investigate") {
    brain.remaining -= dt;
    if (
      (brain.target && distance(position, brain.target) < 0.65) ||
      brain.remaining <= 0
    ) {
      brain.state = "search";
      brain.remaining = 6.5;
      brain.searchTime = 0;
      brain.heading = heading;
    }
  } else if (brain.state === "search") {
    brain.remaining -= dt;
    brain.searchTime += dt;
    if (brain.remaining <= 0) {
      brain.state = "idle";
      brain.target = null;
      brain.stimulus = 0;
    }
  }
  return brain;
}
