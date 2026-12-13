import { Color } from "three";
import { angleDelta } from "./math.js";
import { smooth } from "./motion.js";
const red = new Color("#fd552c");
// Derive the return route from the current doorway and the actual parked van.
// Walking back out, taking another route or reopening a door is reversible.
export function returnRoute(world, pos, people) {
  const { park } = world.street,
    doors = world.cargo;
  const x = Math.abs(pos.x - park),
    aboard = x < 1.08 && pos.z >= 6.32 && pos.z < 9.31;
  const sealed = doors.every(
    (d) => !d.open && !d.blocked && Math.abs(d.angle - d.base) < 0.035,
  );
  const jammed = doors.some((d) => d.blocked);
  const intruder =
    aboard &&
    people.some(
      (a) =>
        a.kind === "infected" &&
        !a.dead &&
        a.pos.z > 5.72 &&
        Math.abs(a.pos.x - park) < 1.14,
    );
  const entry = pos.z < -0.27;
  const closed = !doors.some((d) => d.open);
  const stage = entry
    ? "exit"
    : aboard
      ? intruder
        ? "occupied"
        : jammed
          ? "blocked"
          : "aboard"
      : closed
        ? "open"
        : "board";
  const destination = entry
    ? { x: 0, z: 0 }
    : aboard
      ? null
      : { x: park, z: closed ? 5.85 : 6.82 };
  return { stage, destination, sealed };
}

export function returnObjective({ stage }, s) {
  if (stage === "exit")
    return s.job?.item ? "Take the case outside" : "Get back to the van";
  if (stage === "open") return "Open the van’s rear doors";
  if (stage === "board") return "Get inside the van";
  if (stage === "blocked") return "Rear doors obstructed · clear the opening";
  if (stage === "occupied") return "Infected in the van";
  if (s.extraction >= 1.14) return "Doors locked";
  if (s.extraction >= 0.3) return "Securing rear doors";
  return "Signal the driver";
}

export function updateReturn(s, world, held, dt, player, sound, weapon) {
  const route = s.route,
    canLeave = route.stage === "aboard" && player.speed < 0.35;
  const before = s.extraction;
  const finished = s.extract(dt, held, canLeave, route.sealed);
  const t = s.extraction;
  const at = (time) => before < time && t >= time;
  if (!t && before) {
    if (before >= 0.28 && s.reopen) world.toggle(world.cargo[0], player.pos);
    s.reopen = false;
    if (s.wasDrawn && !weapon.reach) weapon.drawn = true;
    sound.gear("release");
  }
  if (t && !before) {
    // A glance over the shoulder for players who boarded facing the bulkhead.
    // Let manual look input take over immediately without snapping back.
    s.turnBack =
      !player.reduced && Number.isFinite(player.yaw)
        ? {
            yaw: player.yaw,
            pitch: player.pitch,
            offset: angleDelta(
              player.yaw,
              Math.atan2(player.pos.x - world.street.park, player.pos.z - 5.85),
            ),
          }
        : null;
    s.reopen = world.cargo.some((d) => d.open);
    s.wasDrawn = weapon.drawn;
    weapon.holster();
    sound.tone(505, 0.074, 0.043, "triangle", 481);
  }
  if (t > 0 && s.turnBack) {
    const turn = s.turnBack,
      progress = smooth(t, 0.085, 1.32);
    const previous = smooth(before, 0.085, 1.32);
    if (
      Math.abs(angleDelta(turn.yaw + turn.offset * previous, player.yaw)) >
        0.005 ||
      Math.abs(turn.pitch * (1 - previous) - player.pitch) > 0.005
    )
      s.turnBack = null;
    else {
      player.yaw = turn.yaw + turn.offset * progress;
      player.pitch = turn.pitch * (1 - progress);
    }
  }
  if (world.parcel) {
    const parcel = world.parcel.group;
    if (t > 0) {
      // Lower the case onto the nearside wheel housing, clear of the aisle.
      const p = Math.min(1, t / 0.42);
      parcel.visible = true;
      parcel.position.set(
        world.street.park - 0.926,
        0.69 + 0.24 * (1 - p * p),
        7.71,
      );
      parcel.rotation.set(0, Math.PI / 2, 0.09 * (1 - p));
    } else if (before) parcel.visible = false;
    if (at(0.42)) {
      sound.gear("catch");
      sound.tone(132, 0.12, 0.084, "triangle", 54);
    }
  }
  if (at(0.28)) {
    sound.gear("catch");
    // The driver closes both leaves on the same collision system as entry.
    // Even if one has drifted, both must reach the frame before departure.
    for (const d of world.cargo) {
      d.open = false;
      d.target = d.base;
      d.free = false;
      d.drive = d.velocity = 0;
    }
    if (!route.sealed) sound.door();
  }
  if (at(1.14)) {
    sound.latch();
    sound.tone(108, 0.31, 0.16, "triangle", 39);
    player.bump(0.27);
  }
  if (at(1.38)) {
    sound.noise(0.51, 0.11, 370);
    sound.tone(44, 0.92, 0.12, "triangle", 98);
    sound.tone(74, 0.81, 0.047, "sine", 183);
    player.bump(-0.18);
  }
  world.tailLights.emissiveIntensity = t > 0 ? 2.5 : 1.4;
  const dim = player.reduced ? 0 : Math.min(1, Math.max(0, (t - 1.14) / 0.34));
  world.cabin.intensity = world.cabin.powerLevel * (1 - 0.73 * dim);
  world.cabin.color.set("#ffe6bc").lerp(red, dim * 0.82);
  world.cabin.tube.material.emissiveIntensity = 2 - 1.83 * dim;
  return finished;
}

// After both leaves latch and the continuous hold succeeds, simulation is
// over. Translate the cabin, its fixtures, the parcel and the camera together.
// The street remains where it was and recedes through the rear glass.
export function rollOut(s, world, camera, dt, reduced) {
  const age = s.departure ?? 0;
  s.departure = Math.min(1.18, age + dt);
  const seconds = s.departure;
  const travel = reduced ? 0 : 2.24 * (seconds * seconds - age * age);
  for (const object of world.vehicle) {
    object.position.z += travel;
    if (!object.matrixAutoUpdate) object.updateMatrix();
  }
  if (world.parcel) world.parcel.group.position.z += travel;
  camera.position.z += travel;
  if (!reduced) {
    const suspension = (t) => Math.sin(t * 13) * Math.exp(-t * 3.4);
    const delta = suspension(seconds) - suspension(age);
    camera.position.y += 0.047 * delta;
    camera.rotation.x -= 0.036 * delta;
    camera.rotation.z += 0.018 * delta;
  }
  return seconds >= 1.18 || reduced;
}
