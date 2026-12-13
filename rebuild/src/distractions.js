import * as THREE from "three";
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
      this.world.root.add(mesh);
      this.shards.push({ mesh, velocity, time: 0 });
    }
    while (this.shards.length > 80) {
      const s = this.shards.shift();
      s.mesh.geometry.dispose();
      s.mesh.removeFromParent();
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
      right.position.set(0.17, -0.17, -0.48);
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
            new THREE.Vector3(0.17, -0.17, -0.48),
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
    for (const item of this.items)
      if (item.state === "flying") {
        const hits = stepBody(item.body, dt, (from, to, r) =>
          sweepObject(this.world, from, to, r),
        );
        item.mesh.position.copy(item.body.position);
        item.mesh.rotation.x += item.body.spin.x * dt;
        item.mesh.rotation.z += item.body.spin.z * dt;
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
        if (item.body.sleeping) {
          item.state = "loose";
          if (item.kind === "can") item.mesh.position.y -= 0.031;
          if (item.kind === "nut") item.mesh.position.y -= 0.026;
          item.mesh.rotation.set(item.kind === "can" ? Math.PI / 2 : 0, 0, 0);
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
