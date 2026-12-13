import { wrapGlove, seatOffset } from "./contact.js";
import * as THREE from "three";
import { circleDoor } from "./math.js";
import { envelope } from "./motion.js";
import { OperatorRig } from "./operator-rig.js";
import { DistractionArt } from "./distraction-art.js";
import {
  THROWABLES,
  launchBody,
  stepBody,
  sweepObject,
} from "./throw-physics.js";
const smooth = (x) => THREE.MathUtils.smoothstep(x, 0, 1);
export class Distractions {
  constructor(world, camera, library, weapon, sound, emit) {
    Object.assign(this, { world, camera, weapon, sound, emit });
    this.art = new DistractionArt(library);
    this.items = [];
    this.shards = [];
    this.lastFeet = null;
    this.held = null;
    this.action = null;
    this.time = 0;
    this.handRoot = new THREE.Group();
    camera.add(this.handRoot);
    this.rig = new OperatorRig(this.handRoot, library.operator, true);
    this.targets = [new THREE.Object3D(), new THREE.Object3D()];
    this.targets.forEach((n) => this.handRoot.add(n));
    this.handRoot.visible = false;
  }
  get busy() {
    return !!this.action;
  }
  get occupied() {
    return !!this.held || !!this.action;
  }
  get bending() {
    return this.action && ["pickup", "place"].includes(this.action.kind);
  }
  clearHeld() {
    const item = this.held ?? this.action?.item;
    if (item?.state === "picking") item.state = "loose";
    if (item?.state === "held") {
      item.mesh.removeFromParent();
      this.items = this.items.filter((i) => i !== item);
    }
    this.action = this.held = null;
    this.handRoot.visible = false;
  }
  clear() {
    this.items.forEach((i) => i.mesh.removeFromParent());
    this.shards.forEach((s) => {
      s.mesh.geometry.dispose();
      s.mesh.removeFromParent();
    });
    this.items = [];
    this.shards = [];
    this.lastFeet = null;
    this.held = null;
    this.action = null;
    this.handRoot.visible = false;
  }
  add(kind, x, y, z) {
    const mesh = this.art.make(kind);
    mesh.position.set(x, y, z);
    mesh.rotation.y = (x * 7 + z * 3) % 6.28;
    this.world.root.add(mesh);
    const item = { kind, mesh, state: "loose", body: null };
    this.items.push(item);
    return item;
  }
  stock(mode) {
    if (mode === "safehouse") {
      this.add("bottle", 0.65, 0.13, 1.7);
      this.add("can", 2.75, 0.55, 2.7);
    } else if (this.world.loose) {
      for (const item of this.world.loose) this.add(...item);
    }
  }
  candidate(player) {
    if (this.occupied) return null;
    let best = null,
      score = Infinity;
    const forward = this.camera
      .getWorldDirection(new THREE.Vector3())
      .setY(0)
      .normalize();
    for (const i of this.items) {
      if (i.state !== "loose") continue;
      const delta = i.mesh.position.clone().sub(player),
        d = Math.hypot(delta.x, delta.z);
      if (
        d > 1.08 ||
        d < 0.1 ||
        (delta.x * forward.x + delta.z * forward.z) / d < 0.12
      )
        continue;
      if (sweepObject(this.world, this.camera.position, i.mesh.position, 0.005))
        continue;
      if (d < score) {
        best = i;
        score = d;
      }
    }
    return best;
  }
  pick(item, player) {
    if (this.occupied || item.state !== "loose") return false;
    this.restoreDrawn = this.weapon.drawn;
    this.weapon.drawn = false;
    this.weapon.mag.plan = null;
    this.action = {
      kind: "pickup",
      time: 0,
      item,
      point: item.mesh.position.clone(),
      player: player.clone(),
      committed: false,
    };
    item.state = "picking";
    this.sound.noise(0.07, 0.025, 600);
    return true;
  }
  throw() {
    if (!this.held || this.action) return false;
    this.action = { kind: "throw", time: 0, item: this.held, committed: false };
    return true;
  }
  place(player) {
    if (!this.held || this.action) return false;
    const front = this.camera
      .getWorldDirection(new THREE.Vector3())
      .setY(0)
      .normalize();
    const target = player.clone().addScaledVector(front, 0.48);
    if (this.world.blocked(target.x, target.z, 0.1)) target.copy(player);
    target.y =
      (this.world.ground?.(target.x, target.z) ?? 0) +
      (this.held.kind === "bottle"
        ? 0.13
        : this.held.kind === "can"
          ? 0.065
          : 0.04);
    this.action = {
      kind: "place",
      time: 0,
      item: this.held,
      point: target,
      player: player.clone(),
      committed: false,
    };
    return true;
  }
  release(item) {
    const from = this.camera.position.clone(),
      proposed = item.mesh.position.clone();
    const obstruction = sweepObject(
      this.world,
      from,
      proposed,
      THROWABLES[item.kind].radius,
    );
    const origin = obstruction
      ? from.lerp(proposed, Math.max(0, obstruction.time - 0.02))
      : proposed;
    const direction = this.camera.getWorldDirection(new THREE.Vector3());
    direction.y += 0.16;
    direction.normalize();
    item.body = launchBody(
      item.kind,
      origin,
      direction.multiplyScalar(item.kind === "nut" ? 10 : 8.8),
    );
    item.state = "flying";
    item.mesh.position.copy(origin);
    this.held = null;
    this.sound.noise(0.11, 0.045, 1200);
  }
  strike(object, point, direction) {
    const item = this.items.find(
      (i) => i.mesh === object && ["loose", "flying"].includes(i.state),
    );
    if (!item) return false;
    this.sound.distraction?.(item.kind, 8, point);
    if (item.kind === "bottle") {
      this.break(item, { position: point });
      this.emit("glass", point);
    } else {
      const velocity = direction
        .clone()
        .multiplyScalar(item.kind === "can" ? 6.8 : 4.2);
      velocity.y = Math.max(1.6, velocity.y + 2.2);
      item.body = launchBody(item.kind, item.mesh.position, velocity);
      item.body.spin.multiplyScalar(2);
      item.state = "flying";
      this.emit(THROWABLES[item.kind].noise, point);
    }
    return true;
  }
  break(item, hit) {
    item.state = "broken";
    item.mesh.visible = false;
    for (let i = 0; i < 13; i++) {
      const mesh = new THREE.Mesh(
        new THREE.TetrahedronGeometry(0.009 + (i % 4) * 0.004),
        this.art.materials.glass,
      );
      mesh.raycast = () => {};
      mesh.scale.set(1, 0.2, 1.6);
      mesh.position.copy(hit.position);
      const angle = i * 2.399;
      const velocity = new THREE.Vector3(
        Math.cos(angle) * (1 + (i % 3)),
        0.7 + (i % 4) * 0.3,
        Math.sin(angle) * (1 + (i % 3)),
      );
      if (hit.normal) {
        mesh.position.addScaledVector(hit.normal, 0.012);
        if (velocity.dot(hit.normal) < 0) velocity.reflect(hit.normal);
      }
      this.world.root.add(mesh);
      this.shards.push({ mesh, velocity, time: 0 });
    }
    while (this.shards.length > 80) {
      const s = this.shards.shift();
      s.mesh.geometry.dispose();
      s.mesh.removeFromParent();
    }
  }
  // A running step can dislodge floor clutter. Ordinary walking and the
  // short reach assist stay quiet. Test the swept step, including at low FPS.
  brushDoors(dt) {
    if (dt <= 0) return;
    for (const d of this.world.doors) {
      const turn = d.angle - d.previousAngle;
      if (!(Math.abs(turn) > 0.0005)) continue;
      const steps = Math.ceil(Math.abs(turn) / 0.04),
        side = -Math.sign(turn);
      for (const item of this.items) {
        if (item.state !== "loose") continue;
        const p = item.mesh.position,
          r = THROWABLES[item.kind].radius;
        if (p.y > 0.17) continue;
        const arm = Math.hypot(p.x - d.x, p.z - d.z);
        if (arm > d.width + r || arm < r) continue;
        const lead =
          ((p.x - d.x) * Math.sin(d.previousAngle) +
            (p.z - d.z) * Math.cos(d.previousAngle)) *
          side;
        if (lead < 0) continue;
        for (let i = 1; i <= steps; i++) {
          if (!circleDoor(p.x, p.z, r, d, d.previousAngle + (turn * i) / steps))
            continue;
          const speed = Math.min(3.3, (Math.abs(turn) * arm) / dt);
          const normal = new THREE.Vector3(
            side * Math.sin(d.angle),
            0,
            side * Math.cos(d.angle),
          );
          const offset = (p.x - d.x) * normal.x + (p.z - d.z) * normal.z;
          const origin = p.clone().addScaledVector(normal, r + 0.058 - offset);
          origin.y = Math.max(origin.y, r + 0.002);
          const velocity = normal.multiplyScalar(Math.max(0.32, speed));
          velocity.y = 0.19 * speed;
          this.jostle(item, origin, velocity);
          break;
        }
      }
    }
  }
  jostle(item, origin, v) {
    item.body = launchBody(item.kind, origin, v);
    item.state = "flying";
    const speed = v.length();
    if (speed < 0.68) return;
    this.sound.distraction?.(
      item.kind,
      speed,
      origin,
      this.world.floorSound ?? "concrete",
      false,
    );
    this.emit(item.kind === "nut" ? "metal" : "clatter", origin);
  }
  brushPast(player, dt) {
    if (!this.lastFeet) this.lastFeet = player.clone();
    const oldX = this.lastFeet.x,
      oldZ = this.lastFeet.z;
    this.lastFeet.copy(player);
    if (dt <= 0 || this.action) return;
    const dx = player.x - oldX,
      dz = player.z - oldZ;
    const distance = Math.hypot(dx, dz),
      speed = distance / dt;
    if (speed < 2.31 || speed > 3.65) return;
    for (const item of this.items) {
      if (item.state !== "loose") continue;
      const p = item.mesh.position;
      if (p.y - player.y > 0.16 || p.y < player.y - 0.04) continue;
      const t = THREE.MathUtils.clamp(
        ((p.x - oldX) * dx + (p.z - oldZ) * dz) / (distance * distance),
        0,
        1,
      );
      const x = p.x - oldX - t * dx,
        z = p.z - oldZ - t * dz;
      if (Math.hypot(x, z) > 0.224 || !this.world.sightClear(player, p))
        continue;
      const v = new THREE.Vector3(
        dx / distance + x * 2,
        0,
        dz / distance + z * 2,
      );
      v.setLength(speed * (item.kind === "can" ? 0.94 : 0.59));
      v.y = item.kind === "can" ? 0.89 : 0.62;
      const origin = p.clone();
      origin.y = Math.max(
        origin.y,
        player.y + THROWABLES[item.kind].radius + 0.002,
      );
      this.jostle(item, origin, v);
    }
  }
  update(dt, player, { paused = false } = {}) {
    const a = this.action;
    if (a && !paused) a.time += dt;
    if (!paused) this.time += dt;
    // Bending to grasp/place is part of the filmed motion; gameplay position stays collision-safe.
    if (a && ["pickup", "place"].includes(a.kind)) {
      const down =
        a.kind === "pickup"
          ? smooth(a.time / 0.32) * (1 - smooth((a.time - 0.44) / 0.43))
          : Math.sin(Math.min(1, a.time / 0.8) * Math.PI);
      const depth = THREE.MathUtils.clamp(
        this.camera.position.y - a.point.y - 0.33,
        0,
        1.174,
      );
      this.camera.position.y -= down * depth;
      const delta = a.point.clone().sub(this.camera.position);
      const yaw = Math.atan2(-delta.x, -delta.z) - this.camera.rotation.y;
      this.camera.rotation.y +=
        THREE.MathUtils.clamp(
          Math.atan2(Math.sin(yaw), Math.cos(yaw)),
          -0.97,
          0.97,
        ) *
        down *
        0.77;
      this.camera.rotation.x += (-0.71 - this.camera.rotation.x) * down * 0.76;
      const lean = a.point
        .clone()
        .sub(player)
        .setY(0)
        .normalize()
        .multiplyScalar(
          down *
            THREE.MathUtils.clamp(
              Math.hypot(delta.x, delta.z) - 0.365,
              0,
              0.71,
            ),
        );
      const to = this.camera.position.clone().add(lean);
      if (!sweepObject(this.world, this.camera.position, to, 0.07))
        this.camera.position.copy(to);
    }
    this.camera.updateMatrixWorld(true);
    if (
      a &&
      a.kind !== "throw" &&
      !a.committed &&
      a.time >= (a.kind === "pickup" ? 0.38 : 0.42)
    ) {
      a.committed = true;
      if (a.kind === "pickup") {
        this.held = a.item;
        a.item.state = "held";
      } else {
        a.item.mesh.position.copy(a.point);
        a.item.mesh.rotation.set(0, 0, 0);
        a.item.state = "loose";
        a.item.body = null;
        this.held = null;
        this.sound.distraction?.(a.item.kind, 0.7, a.point, "concrete", false);
        this.emit("quiet", a.point);
      }
    }
    const visible = !!this.held || !!a;
    this.handRoot.visible = visible;
    if (visible) {
      this.weapon.root.visible = false;
      const left = this.targets[0],
        right = this.targets[1];
      left.position.set(-0.22, -0.47, -0.22);
      left.rotation.set(0, 0, 0);
      const gesture = this.weapon.reach;
      if (gesture?.target) {
        const goal =
          typeof gesture.target === "function"
            ? gesture.target()
            : gesture.target;
        const mix = envelope(
          gesture.time,
          0.04,
          gesture.contact,
          gesture.hold,
          gesture.end,
        );
        left.position.lerp(
          this.camera.worldToLocal(goal.clone()).clampLength(0, 0.648),
          mix,
        );
        left.rotation.set(-0.3 * mix, -0.3 * mix, -0.46 * mix);
      }
      right.rotation.set(-0.08, 0.08, -0.08);
      if (!a) right.rotation.x += Math.sin(this.time * 1.6) * 0.02;
      right.position.set(0.153, -0.129, -0.421);
      if ((a?.kind === "pickup" && a.time < 0.44) || a?.kind === "place") {
        const target = a.point.clone();
        target.y += a.item.kind === "bottle" ? 0.075 : 0;
        const local = this.camera.worldToLocal(target);
        right.position.lerp(local, smooth(a.time / 0.32));
      } else if (a?.kind === "pickup") {
        const old = this.camera.worldToLocal(
          a.point
            .clone()
            .add(new THREE.Vector3(0, a.item.kind === "bottle" ? 0.075 : 0, 0)),
        );
        right.position
          .copy(old)
          .lerp(
            new THREE.Vector3(0.153, -0.129, -0.421),
            smooth((a.time - 0.44) / 0.4),
          );
      }
      if (a?.kind === "throw") {
        const t = a.time;
        right.rotation.x +=
          0.63 * envelope(t, 0, 0.24, 0.255, 0.37) -
          0.42 * envelope(t, 0.26, 0.39, 0.42, 0.68);
        right.rotation.z -= 0.32 * envelope(t, 0, 0.23, 0.26, 0.49);
        if (t < 0.25)
          right.position.lerp(
            new THREE.Vector3(0.3, -0.02, -0.22),
            smooth(t / 0.25),
          );
        else if (t < 0.4)
          right.position
            .set(0.3, -0.02, -0.22)
            .lerp(
              new THREE.Vector3(0.08, -0.01, -0.72),
              smooth((t - 0.25) / 0.15),
            );
        else
          right.position
            .set(0.08, -0.01, -0.72)
            .lerp(
              new THREE.Vector3(0.2, -0.5, -0.25),
              smooth((t - 0.4) / 0.38),
            );
      }
      this.camera.updateMatrixWorld(true);
      if (a && a.kind !== "throw") {
        const amount = envelope(a.time, 0, 0.31, 0.45, 0.77);
        right.rotation.set(
          -0.08 - 0.46 * amount,
          0.08 - 0.1 * amount,
          -0.08 + 0.32 * amount,
        );
        if (a.kind === "place")
          right.position.lerp(
            new THREE.Vector3(0.23, -0.47, -0.21),
            smooth((a.time - 0.42) / 0.35),
          );
      }
      const kind = this.held?.kind ?? a?.item?.kind;
      if (kind) right.position.sub(seatOffset(kind, right.quaternion));
      if (gesture?.kind === "headlight") this.rig.temple(left, gesture.time);
      this.rig.pose(this.targets);
      this.rig.fingerGrip(
        "r",
        a?.kind === "throw"
          ? 1 - smooth((a.time - 0.29) / 0.08)
          : a?.kind === "place"
            ? 1 - smooth((a.time - 0.37) / 0.1)
            : a?.kind === "pickup"
              ? smooth((a.time - 0.26) / 0.12)
              : 1,
      );
      this.rig.fingerGrip(
        "l",
        gesture?.kind === "door"
          ? 0.15 + 0.74 * envelope(gesture.time, 0.19, 0.32, 0.38, 0.51)
          : 0.15,
      );
      if (kind)
        wrapGlove(
          this.rig,
          kind,
          right.quaternion,
          a?.kind === "throw"
            ? 1 - smooth(a.time, 0.275, 0.36)
            : a?.kind === "place"
              ? 1 - smooth(a.time, 0.39, 0.49)
              : a?.kind === "pickup"
                ? smooth(a.time, 0.246, 0.383)
                : 1,
        );
      if (gesture?.kind === "headlight")
        wrapGlove(
          this.rig,
          "headlight",
          left.quaternion,
          envelope(gesture.time, 0.02, 0.129, 0.243, 0.407),
        );
      if (this.held) {
        const grip = this.rig.limbs[1].anchor.getWorldPosition(
          new THREE.Vector3(),
        );
        const q = this.camera
          .getWorldQuaternion(new THREE.Quaternion())
          .multiply(right.quaternion);
        this.held.mesh.quaternion.copy(q);
        this.held.mesh.position
          .copy(grip)
          .add(seatOffset(kind, q))
          .add(
            new THREE.Vector3(
              0,
              this.held.kind === "bottle" ? -0.075 : 0,
              0,
            ).applyQuaternion(q),
          );
      }
      if (a?.kind === "throw" && !a.committed && a.time >= 0.34 && !paused) {
        a.committed = true;
        this.release(a.item);
      }
    }
    if (a && a.time > (a.kind === "throw" ? 0.8 : 0.9)) {
      this.action = null;
      this.handRoot.visible = !!this.held;
      if (!this.held) this.weapon.drawn = this.restoreDrawn;
    }
    if (paused) return;
    this.brushPast(player, dt);
    for (const item of this.items)
      if (item.state === "flying") {
        const hits = stepBody(item.body, dt, (from, to, r) =>
          sweepObject(this.world, from, to, r),
        );
        item.mesh.position.copy(item.body.position);
        const body = item.body;
        if (!body.landed) {
          item.mesh.rotateX(body.spin.x * dt);
          item.mesh.rotateZ(body.spin.z * dt);
        } else {
          // Tilt the cylinder onto its side and roll by distance travelled.
          // Preserve its last orientation through sleep and subsequent pickup.
          const radius = item.kind === "nut" ? 0.016 : 0.034;
          if (!body.rest) {
            const direction = Math.atan2(body.velocity.x, body.velocity.z);
            body.rest = new THREE.Quaternion().setFromEuler(
              new THREE.Euler(
                0,
                direction,
                item.kind === "nut" ? 0 : -Math.PI / 2,
                "YXZ",
              ),
            );
            body.roll = 0;
          }
          if (item.kind !== "nut") {
            const turn =
              (Math.hypot(body.velocity.x, body.velocity.z) * dt) / radius;
            body.rest.multiply(
              new THREE.Quaternion().setFromAxisAngle(
                new THREE.Vector3(0, 1, 0),
                turn,
              ),
            );
          }
          body.roll = 1 - (1 - body.roll) * Math.exp(-15 * dt);
          item.mesh.position.y -=
            (THROWABLES[item.kind].radius - radius) * body.roll;
          item.mesh.quaternion.slerp(body.rest, 1 - Math.exp(-22 * dt));
        }
        for (const hit of hits) {
          const blocked = !(
            this.world.sightClear?.(player, hit.position) ?? true
          );
          this.sound.distraction?.(
            item.kind,
            hit.speed,
            hit.position,
            hit.material,
            blocked,
          );
          if (hit.speed > 1.1)
            this.emit(
              hit.broken ? "glass" : THROWABLES[item.kind].noise,
              hit.position,
            );
          if (hit.broken) this.break(item, hit);
        }
        if (body.sleeping && (!body.rest || body.roll > 0.997)) {
          item.state = "loose";
          if (body.rest) item.mesh.quaternion.copy(body.rest);
        }
      }
    for (const shard of this.shards) {
      if (shard.time > 2) continue;
      shard.time += dt;
      shard.velocity.y -= 9.81 * dt;
      const next = shard.mesh.position
        .clone()
        .addScaledVector(shard.velocity, dt);
      const hit = sweepObject(this.world, shard.mesh.position, next, 0.008);
      if (hit) {
        shard.mesh.position
          .lerp(next, hit.time)
          .addScaledVector(hit.normal, 0.005);
        shard.velocity.multiplyScalar(0.12);
        shard.time = 3;
      } else shard.mesh.position.copy(next);
    }
  }
}
