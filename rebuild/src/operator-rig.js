import * as THREE from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { firstPersonSurface } from "./weapon-surface.js";

const point = () => new THREE.Vector3();
// DJMaesen's CC BY pistol/arm art, driven here by a separate animation controller.
// The artist's 30 fps timeline contains fire 0–12, reload 12–84,
// last-round fire 84–96 and empty reload 96–177.
export class OperatorRig {
  constructor(parent, source, armsOnly = false) {
    this.root = new THREE.Group();
    parent.add(this.root);
    if (armsOnly) this.root.position.z = -0.605;
    this.model = clone(source.scene);
    this.fingerRest = new Map();
    this.model.traverse((n) => {
      if (n.isBone && /^[LR]_(point|middle|ring|pink|thumb)/.test(n.name))
        this.fingerRest.set(n.name, n.quaternion.clone());
    });
    this.holder = new THREE.Group();
    this.holder.add(this.model);
    this.root.add(this.holder);
    this.mixer = new THREE.AnimationMixer(this.model);
    this.mixer.clipAction(source.animations[0]).play();
    this.mixer.setTime(0.4);
    this.model.updateMatrixWorld(true);
    const bounds = new THREE.Box3();
    this.bones = new Map();
    this.model.traverse((node) => {
      if (node.isBone) this.bones.set(node.name, node);
      if (!node.isMesh) return;
      const arms = /arm/i.test(node.material.name);
      if (!arms) bounds.expandByObject(node);
      node.visible = !armsOnly || arms;
      node.frustumCulled = false;
      node.castShadow = false;
      node.receiveShadow = true;
      node.material = firstPersonSurface(node.material.clone());
      if (arms) {
        node.material.metalness = 0;
        node.material.metalnessMap = null;
        node.material.roughness = 0.9;
      }
      for (const slot of ["map", "normalMap", "roughnessMap", "metalnessMap"])
        if (node.material[slot]) node.material[slot].anisotropy = 8;
    });
    const size = bounds.getSize(point()),
      center = bounds.getCenter(point()),
      unit = 0.217 / size.z;
    this.holder.scale.setScalar(unit);
    this.holder.rotation.y = Math.PI;
    this.holder.position.set(
      center.x * unit,
      -center.y * unit,
      center.z * unit,
    );
    this.root.updateMatrixWorld(true);
    // Sample the artist's open and closed fingers once. Repeated IK solves must
    // start from fresh local transforms, even when the mixer time is unchanged.
    if (armsOnly) {
      const sample = (time) => {
        this.mixer.setTime(time);
        return new Map(
          [...this.fingerRest.keys()].map((name) => [
            name,
            this.bones.get(name).quaternion.clone(),
          ]),
        );
      };
      this.openFingers = sample(104 / 30);
      this.closedFingers = sample(32 / 30);
      this.mixer.setTime(0.4);
      this.home = [...this.bones.values()].map((b) => [
        b,
        b.position.clone(),
        b.quaternion.clone(),
      ]);
      this.root.updateMatrixWorld(true);
    }
    this.limbs = [];
    for (const [side, upper, elbow, wrist] of [
      ["l", "L_arm_00", "L_elbow_01", "L_wrist_03"],
      ["r", "R_arm_025", "R_elbow_026", "R_wrist_028"],
    ]) {
      const a = this.bones.get(upper),
        b = this.bones.get(elbow),
        c = this.bones.get(wrist),
        anchor = new THREE.Object3D();
      anchor.position.set(0, 0, -6.5);
      c.add(anchor);
      this.root.updateMatrixWorld(true);
      this.limbs.push({
        side,
        upper: a,
        elbow: b,
        wrist: c,
        anchor,
        a: a.getWorldPosition(point()).distanceTo(b.getWorldPosition(point())),
        b: b.getWorldPosition(point()).distanceTo(c.getWorldPosition(point())),
      });
    }
  }
  timeline(time) {
    this.mixer.setTime(time);
    this.root.updateMatrixWorld(true);
  }
  fingerGrip(side, amount) {
    const left = side === "l";
    for (const [name, rest] of this.fingerRest) {
      if (name[0] !== side.toUpperCase()) continue;
      const finger = this.bones.get(name);
      const delay = /pink|ring/.test(name)
        ? 0.11
        : /thumb/.test(name)
          ? 0.07
          : 0;
      const amountHere = THREE.MathUtils.smoothstep(amount, delay, 1);
      if (left && this.openFingers)
        finger.quaternion.slerpQuaternions(
          this.openFingers.get(name),
          this.closedFingers.get(name),
          amountHere,
        );
      else finger.quaternion.slerp(rest, 1 - amountHere);
    }
    this.limbs[left ? 0 : 1].wrist.updateMatrixWorld(true);
  }
  trigger(amount) {
    for (const [name] of this.fingerRest) {
      if (!name.startsWith("R_point")) continue;
      const finger = this.bones.get(name);
      finger.quaternion.slerp(this.fingerRest.get(name), 0.22 * (1 - amount));
    }
    this.limbs[1].wrist.updateMatrixWorld(true);
  }
  updatePistol(reload, shotAge, empty, emptyReload = false) {
    const time = reload
      ? (emptyReload ? 3.2 : 0.4) +
        Math.min(1, reload.elapsed / reload.duration) *
          (emptyReload ? 2.69 : 2.39)
      : shotAge < 0.4
        ? shotAge + (empty ? 2.8 : 0)
        : empty
          ? 3.199
          : 0.4;
    this.timeline(time);
  }
  turn(joint, tip, target) {
    const origin = joint.getWorldPosition(point()),
      a = tip.getWorldPosition(point()).sub(origin).normalize(),
      b = target.clone().sub(origin).normalize();
    const rotation = new THREE.Quaternion()
      .setFromUnitVectors(a, b)
      .multiply(joint.getWorldQuaternion(new THREE.Quaternion()));
    joint.quaternion.copy(
      joint.parent
        .getWorldQuaternion(new THREE.Quaternion())
        .invert()
        .multiply(rotation),
    );
    joint.updateMatrixWorld(true);
  }
  pose(targets) {
    for (const [bone, pos, rot] of this.home) {
      bone.position.copy(pos);
      bone.quaternion.copy(rot);
    }
    this.root.updateWorldMatrix(true, true);
    const space = this.root.getWorldQuaternion(new THREE.Quaternion());
    for (let i = 0; i < 2; i++) {
      const limb = this.limbs[i],
        target = targets[i].getWorldPosition(point());
      const orientation = limb.wrist.getWorldQuaternion(new THREE.Quaternion());
      if (i === 0)
        orientation.premultiply(
          new THREE.Quaternion().setFromAxisAngle(
            new THREE.Vector3(0, 0, -1).applyQuaternion(space),
            -0.8,
          ),
        );
      // Targets carry wrist offsets in chest space. Rotating about the palm
      // keeps the contact point fixed even during a twist or a handoff.
      const local = targets[i].quaternion;
      orientation.premultiply(
        space.clone().multiply(local).multiply(space.clone().invert()),
      );
      // The grip is inside the palm, rather than at the wrist joint.
      const offset = limb.anchor.position
        .clone()
        .multiply(limb.wrist.getWorldScale(point()))
        .applyQuaternion(orientation);
      const wrist = target.clone().sub(offset),
        shoulder = limb.upper.getWorldPosition(point()),
        direction = wrist.clone().sub(shoulder);
      // Scapular travel brings the shoulder forward on a long reach.
      // Move the entire chain at its root, never scale the skinned bones.
      shoulder.add(
        new THREE.Vector3(
          i === 0 ? -0.065 : 0.07,
          i === 0 ? -0.135 : -0.115,
          0,
        ).applyQuaternion(space),
      );
      direction.copy(wrist).sub(shoulder);
      const travel = THREE.MathUtils.clamp(
        direction.length() - (limb.a + limb.b - 0.04),
        0,
        0.16,
      );
      shoulder.addScaledVector(
        direction,
        travel / Math.max(0.001, direction.length()),
      );
      limb.upper.position.copy(
        limb.upper.parent.worldToLocal(shoulder.clone()),
      );
      limb.upper.updateMatrixWorld(true);
      direction.copy(wrist).sub(shoulder);
      const distance = THREE.MathUtils.clamp(
        direction.length(),
        0.04,
        limb.a + limb.b - 0.002,
      );
      direction.normalize();
      const bend = new THREE.Vector3(
        i === 0 ? -0.65 : 0.65,
        -0.85,
        0.2,
      ).applyQuaternion(space);
      bend.addScaledVector(direction, -bend.dot(direction)).normalize();
      const along =
        (limb.a * limb.a - limb.b * limb.b + distance * distance) /
        (2 * distance);
      const height = Math.sqrt(Math.max(0, limb.a * limb.a - along * along));
      const elbow = shoulder
        .clone()
        .addScaledVector(direction, along)
        .addScaledVector(bend, height);
      this.turn(limb.upper, limb.elbow, elbow);
      this.turn(limb.elbow, limb.wrist, wrist);
      limb.wrist.quaternion.copy(
        limb.wrist.parent
          .getWorldQuaternion(new THREE.Quaternion())
          .invert()
          .multiply(orientation),
      );
      limb.wrist.updateMatrixWorld(true);
    }
    this.fingerGrip("l", 0.8);
  }
}
