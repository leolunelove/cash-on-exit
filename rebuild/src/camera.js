import * as THREE from "three";
import { damp, clamp, angleDelta } from "./math.js";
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
    this.lean = 0;
    this.lastYaw = 0;
    this.lastPitch = 0;
    this.focus = 0;
    this.shutterYaw = this.shutterPitch = 0;
    this.vel = new THREE.Vector2();
    this.forward = new THREE.Vector3();
    this.reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
  place({ spawn, yaw = 0, pitch = 0 }) {
    this.pos.copy(spawn);
    this.yaw = this.viewYaw = yaw;
    this.pitch = this.viewPitch = pitch;
    this.vel.set(0, 0);
    this.phase = 0;
    this.lastYaw = yaw;
    this.lastPitch = pitch;
    this.shutterYaw = this.shutterPitch = 0;
    this.update(0.001, new Set(), true);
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
      run = keys.has("ShiftLeft") || keys.has("ShiftRight");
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
    const before = this.pos.clone();
    this.world.move(this.pos, this.vel.x * dt, this.vel.y * dt);
    this.speed = this.pos.distanceTo(before) / Math.max(0.001, dt);
    this.phase += this.speed * dt * 4.8;
    const intensity = this.reduced ? 0 : Math.min(1, this.speed / 1.8);
    this.lean = damp(
      this.lean,
      paused ? 0 : Number(keys.has("KeyC")) - Number(keys.has("KeyQ")),
      9,
      dt,
    );
    this.viewYaw +=
      angleDelta(this.viewYaw, this.yaw) * (1 - Math.exp(-dt * 27));
    this.viewPitch = damp(this.viewPitch, this.pitch, 23, dt);
    const turn = clamp(
      angleDelta(this.lastYaw, this.yaw) / Math.max(0.001, dt),
      -5,
      5,
    );
    this.shutterYaw =
      this.reduced || paused
        ? 0
        : clamp(angleDelta(this.lastYaw, this.yaw) * 0.32, -0.017, 0.017);
    this.shutterPitch =
      this.reduced || paused
        ? 0
        : clamp((this.pitch - this.lastPitch) * 0.32, -0.012, 0.012);
    this.lastYaw = this.yaw;
    this.lastPitch = this.pitch;
    this.focus = damp(this.focus, this.aiming ? 1 : 0, 10, dt);
    this.camera.userData.bodycamFocus = this.focus;
    this.camera.position.set(
      this.pos.x + Math.cos(this.yaw) * this.lean * 0.12,
      1.58 + Math.sin(this.phase * 2) * 0.012 * intensity,
      this.pos.z - Math.sin(this.yaw) * this.lean * 0.12,
    );
    this.camera.rotation.set(
      this.viewPitch + Math.sin(this.phase) * 0.0045 * intensity,
      this.viewYaw,
      -this.lean * 0.065 -
        turn * 0.003 * intensity +
        Math.sin(this.phase) * 0.009 * intensity,
      "YXZ",
    );
    this.camera.fov = damp(
      this.camera.fov,
      sourceFov(this.camera.aspect, run && this.speed > 2 ? 1 : 0),
      6,
      dt,
    );
    this.camera.updateProjectionMatrix();
    this.camera.getWorldDirection(this.forward);
  }
}
