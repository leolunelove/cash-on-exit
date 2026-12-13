import * as THREE from "three";
import { damp, clamp, angleDelta } from "./math.js";
import { Spring, envelope, smooth } from "./motion.js";
import { sourceFov } from "./optics.js";
export class Player {
  constructor(camera, world) {
    this.camera = camera;
    this.world = world;
    this.pos = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.viewYaw = 0;
    this.viewPitch = 0;
    this.speed = 0;
    this.phase = 0;
    this.intensity = this.lean = 0;
    this.lastYaw = 0;
    this.lastPitch = 0;
    this.attention = 0;
    this.focus = 0;
    this.shutterYaw = this.shutterPitch = 0;
    this.vel = new THREE.Vector2();
    this.forward = new THREE.Vector3();
    this.impact = new Spring(32, 18);
    this.suspension = new Spring(18, 14);
    this.bank = new Spring(14, 13);
    this.chest = this.respiration = this.exertion = 0;
    this.reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
  place({ spawn, yaw = 0, pitch = 0 }) {
    this.pos.copy(spawn);
    this.attention = 0;
    this.yaw = this.viewYaw = yaw;
    this.pitch = this.viewPitch = pitch;
    this.vel.set(0, 0);
    this.phase = 0;
    this.respiration = this.exertion = this.chest = 0;
    this.intensity =
      this.lean =
      this.focus =
      this.strafe =
      this.travel =
      this.turn =
      this.tilt =
        0;
    this.impact.reset();
    this.suspension.reset();
    this.bank.reset();
    this.lastYaw = yaw;
    this.lastPitch = pitch;
    this.shutterYaw = this.shutterPitch = 0;
    this.update(0.001, new Set(), true);
  }
  bump(amount) {
    if (!this.reduced) {
      this.exertion = Math.min(1, this.exertion + 0.17);
      this.impact.v += amount * 1.21;
      this.bank.v += amount * 0.38;
      this.suspension.v -= amount * 0.105;
    }
  }
  // At the outer edge of the use radius, take one short, collision-checked
  // step into reach. Explicit movement always wins and cancels the assist.
  approach(action, dt, people = []) {
    if (!action?.target || !dt || action.committed || action.kind === "board")
      return;
    if (this.speed > 0.28) action.manual = true;
    if (action.manual) return;
    const at =
      typeof action.target === "function" ? action.target() : action.target;
    const delta = at.clone().sub(this.pos).setY(0),
      distance = delta.length();
    const rest =
      action.kind === "door" ? 1.035 : action.kind === "case" ? 0.68 : 0.885;
    if (distance <= rest) return;
    const start = action.time,
      end = action.contact * 0.86;
    const fraction = smooth(start + dt, 0, end) - smooth(start, 0, end);
    action.stride ??= Math.min(0.62, distance - rest);
    delta.setLength(Math.min(distance - rest, action.stride * fraction));
    const to = this.pos.clone().add(delta);
    if (people.some((p) => !p.dead && p.pos.distanceTo(to) < 0.52)) return;
    this.world.move(this.pos, delta.x, delta.z);
  }
  reach(action) {
    if (!action?.target || action.kind === "wipe") return;
    // Follow the original contact, not the swinging door or rising lid.
    action.brace ??= (
      typeof action.target === "function" ? action.target() : action.target
    ).clone();
    const point = action.brace;
    const amount = envelope(
      action.time,
      0,
      action.contact * 0.98,
      action.hold,
      action.end,
    );
    const kit = action.kind === "case",
      door = action.kind === "door";
    const bend =
      amount *
      (kit
        ? 0.222
        : clamp((this.pos.y + 1.56 - point.y) * (door ? 0.68 : 0.8), 0, 1.05));
    this.camera.position.y -= bend;
    const offset = point.clone().sub(this.camera.position);
    const length = Math.hypot(offset.x, offset.z);
    const travel =
      clamp(
        length - (kit ? 0.302 : door ? 0.422 : 0.35),
        0,
        kit ? 0.415 : door ? 0.59 : 0.56,
      ) * amount;
    const steps = Math.ceil(travel / 0.055);
    for (let i = 0; i < steps; i++) {
      const dist = travel / (steps * Math.max(length, 0.001));
      const x = this.camera.position.x + offset.x * dist,
        z = this.camera.position.z + offset.z * dist;
      if (this.world.blocked(x, z, 0.14)) break;
      this.camera.position.set(x, this.camera.position.y, z);
    }
    offset.subVectors(point, this.camera.position);
    const yaw = angleDelta(this.viewYaw, Math.atan2(-offset.x, -offset.z));
    this.camera.rotation.y +=
      clamp(yaw, -1.12, 1.12) * amount * (this.reduced ? 0.26 : 0.84);
    const targetPitch =
      action.kind === "case"
        ? -0.47
        : Math.atan2(offset.y, Math.hypot(offset.x, offset.z));
    this.camera.rotation.x +=
      clamp(targetPitch - this.camera.rotation.x, -0.64, 0.27) *
      amount *
      (this.reduced ? 0.35 : 0.76);
    this.camera.rotation.z -= amount * (this.reduced ? 0 : 0.033);
    this.camera.getWorldDirection(this.forward);
  }
  look(dx, dy) {
    this.yaw -= clamp(dx, -150, 150) * 0.002;
    this.pitch = clamp(this.pitch - clamp(dy, -150, 150) * 0.002, -1.25, 1.25);
  }
  update(dt, keys, paused = false) {
    const forward = paused
        ? 0
        : Number(keys.has("KeyW")) - Number(keys.has("KeyS")),
      side = paused ? 0 : Number(keys.has("KeyD")) - Number(keys.has("KeyA")),
      run = !this.aiming && (keys.has("ShiftLeft") || keys.has("ShiftRight"));
    this.quiet = keys.has("ControlLeft") || keys.has("ControlRight");
    if (!paused) {
      this.yaw +=
        dt *
        1.65 *
        (Number(keys.has("ArrowLeft")) - Number(keys.has("ArrowRight")));
      this.pitch = clamp(
        this.pitch +
          dt *
            1.2 *
            (Number(keys.has("PageUp")) - Number(keys.has("PageDown"))),
        -1.25,
        1.25,
      );
    }
    const normal = Math.max(1, Math.hypot(forward, side)),
      pace = this.quiet ? 0.78 : run ? 3.2 : 1.8,
      dx =
        ((Math.cos(this.yaw) * side - Math.sin(this.yaw) * forward) / normal) *
        pace,
      dz =
        ((-Math.sin(this.yaw) * side - Math.cos(this.yaw) * forward) / normal) *
        pace;
    this.vel.x = damp(this.vel.x, dx, 13, dt);
    this.vel.y = damp(this.vel.y, dz, 13, dt);
    if (paused) this.vel.set(0, 0);
    const before = this.pos.clone(),
      previousSpeed = this.speed;
    this.world.move(this.pos, this.vel.x * dt, this.vel.y * dt);
    this.speed = this.pos.distanceTo(before) / Math.max(0.001, dt);
    const vx = (this.pos.x - before.x) / Math.max(0.001, dt),
      vz = (this.pos.z - before.z) / Math.max(0.001, dt);
    const lastPhase = this.phase;
    this.phase +=
      this.speed *
      dt *
      (this.quiet ? 6.15 : this.speed > 2.35 ? 4.18 : 4.55) *
      (1 + 0.023 * Math.sin(this.phase * 0.53));
    this.footfall =
      this.speed > 0.3 &&
      Math.floor((lastPhase + 1.45) / Math.PI) !==
        Math.floor((this.phase + 1.45) / Math.PI);
    this.intensity = damp(
      this.intensity,
      this.reduced
        ? 0
        : Math.min(1.55, this.speed / 1.8) * (this.quiet ? 0.62 : 1),
      14,
      dt,
    );
    const intensity = this.intensity;
    this.strafe = (vx * Math.cos(this.yaw) - vz * Math.sin(this.yaw)) / 3.2;
    this.travel = (-vx * Math.sin(this.yaw) - vz * Math.cos(this.yaw)) / 3.2;
    if (this.footfall && !this.reduced)
      this.suspension.v -= (0.17 + 0.027 * Math.sin(this.phase)) * intensity;
    if (!this.reduced && !paused)
      this.suspension.v -= 0.082 * Math.max(0, previousSpeed - this.speed);
    const effort = this.speed > 2.35 ? 1 : this.speed * 0.16;
    this.exertion = damp(
      this.exertion,
      effort,
      effort > this.exertion ? 1.1 : 0.39,
      dt,
    );
    this.respiration +=
      dt *
      (1.34 + 1.25 * this.exertion + 0.16 * Math.sin(this.respiration * 0.42));
    this.chest = this.reduced
      ? 0
      : (0.0036 + this.exertion * 0.004) *
        (Math.sin(this.respiration) - 0.17 * Math.cos(2 * this.respiration));
    const landing = this.suspension.step(dt);
    this.lean = damp(
      this.lean,
      paused ? 0 : Number(keys.has("KeyC")) - Number(keys.has("KeyQ")),
      9,
      dt,
    );
    this.viewYaw +=
      angleDelta(this.viewYaw, this.yaw) * (1 - Math.exp(-dt * 43));
    this.viewPitch = damp(this.viewPitch, this.pitch, 39, dt);
    const turn = clamp(
      angleDelta(this.lastYaw, this.yaw) / Math.max(0.001, dt),
      -5,
      5,
    );
    this.turn = turn;
    this.tilt = clamp(
      (this.pitch - this.lastPitch) / Math.max(0.001, dt),
      -4,
      4,
    );
    const impact = this.impact.step(dt);
    const bank = this.bank.step(
      dt,
      this.reduced ? 0 : -turn * 0.004 - this.strafe * 0.028,
    );
    this.shutterYaw =
      this.reduced || paused ? 0 : clamp(turn * 0.0048, -0.017, 0.017);
    this.shutterPitch =
      this.reduced || paused
        ? 0
        : clamp(this.tilt * 0.0048 + impact * 0.32, -0.012, 0.012);
    this.lastYaw = this.yaw;
    this.lastPitch = this.pitch;
    this.focus = damp(
      this.focus,
      this.aiming ? (this.marker ? 0.26 : 1) : 0,
      13,
      dt,
    );
    this.attention = damp(
      this.attention,
      this.listening && !this.reduced ? 1 : 0,
      6,
      dt,
    );
    this.camera.userData.bodycamFocus = this.focus;
    const step = Math.sin(this.phase);
    const move = intensity * (1 - this.focus * 0.66);
    const shift = this.lean * 0.12 + step * 0.016 * move;
    const x = this.pos.x + Math.cos(this.yaw) * shift,
      z = this.pos.z - Math.sin(this.yaw) * shift;
    const blocked = this.world.blocked(x, z, 0.14);
    this.camera.position.set(
      blocked ? this.pos.x : x,
      this.pos.y +
        1.58 +
        this.chest -
        Math.cos(this.phase * 2) * 0.011 * move +
        landing,
      blocked ? this.pos.z : z,
    );
    this.camera.rotation.set(
      this.viewPitch +
        Math.sin(this.phase * 2 - 0.45) * 0.0047 * move +
        impact +
        landing * 0.38 +
        this.chest * 0.39 * (1 - 0.8 * this.focus),
      this.viewYaw + step * 0.0028 * move,
      -this.lean * 0.069 + bank + step * 0.012 * move + impact * 0.35,
      "YXZ",
    );
    // Match the source buffer to the virtual lens as attention narrows.
    // This preserves detail in dialogue without increasing the pixel budget.
    this.sprintLens = damp(
      this.sprintLens ?? 0,
      run && this.speed > 2 ? 1 : 0,
      6,
      dt,
    );
    this.camera.fov = sourceFov(
      this.camera.aspect,
      this.sprintLens,
      this.attention,
    );
    this.camera.updateProjectionMatrix();
    this.camera.getWorldDirection(this.forward);
  }
}
