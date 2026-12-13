import * as THREE from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { firstPersonSurface } from "./weapon-surface.js";

const point = () => new THREE.Vector3();
// DJMaesen's CC BY pistol/arm art, driven here by a separate animation controller.
// The artist's 30 fps timeline contains fire 0–12, reload 12–84,
// last-round fire 84–96 and empty reload 96–177.
// The source sleeves end above the elbow. Extend just the cut edge in
// bind space so a straight reach cannot expose the open back of the mesh.
// The original shared arm mesh and all hand weights stay untouched.
function fullSleeves(mesh) {
  const g = mesh.geometry.clone(),
    { position, skinIndex, skinWeight } = g.attributes;
  const joint = (i) =>
    point()
      .setFromMatrixPosition(mesh.skeleton.boneInverses[i].clone().invert())
      .applyMatrix4(mesh.bindMatrix.clone().invert());
  for (const [a, b] of [
    ["L_arm_00", "L_elbow_01"],
    ["R_arm_025", "R_elbow_026"],
  ]) {
    const index = (name) =>
      mesh.skeleton.bones.findIndex((bone) => bone.name === name);
    const at = index(a),
      end = index(b);
    if (at < 0 || end < 0) continue;
    const shoulder = joint(at),
      axis = joint(end).sub(shoulder);
    const p = point(),
      relative = point();
    for (let j = 0; j < position.count; j++) {
      if (skinIndex.getX(j) !== at || skinWeight.getX(j) < 0.76) continue;
      p.fromBufferAttribute(position, j);
      const u = relative.subVectors(p, shoulder).dot(axis) / axis.lengthSq();
      p.addScaledVector(
        axis,
        -0.82 * (1 - THREE.MathUtils.smoothstep(u, 0.26, 0.68)),
      );
      position.setXYZ(j, p.x, p.y, p.z);
    }
  }
  mesh.geometry = g;
}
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
        if (armsOnly && node.isSkinnedMesh) fullSleeves(node);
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
      // Straighten the four gloved fingers along the first knuckle for
      // the approach to the case. Keep the original closed hand for grips.
      this.openRight = new Map(this.fingerRest);
      for (const digit of ["middle", "ring", "pink", "point"]) {
        const chain = [...this.bones].filter(([n]) =>
          n.startsWith("R_" + digit),
        );
        if (chain.length < 3) continue;
        const start = chain[0][1].getWorldPosition(point());
        const direction = chain[1][1]
          .getWorldPosition(point())
          .sub(start)
          .normalize();
        for (let j = 1; j < chain.length - 1; j++) {
          const [name, bone] = chain[j];
          this.turn(
            bone,
            chain[j + 1][1],
            bone.getWorldPosition(point()).add(direction),
          );
          this.openRight.set(name, bone.quaternion.clone());
        }
      }
      for (const [b, , q] of this.home) b.quaternion.copy(q);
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
  temple(left, t) {
    const lift =
      THREE.MathUtils.smoothstep(t, 0, 0.17) *
      (1 - THREE.MathUtils.smoothstep(t, 0.217, 0.44));
    const arc = Math.sin(lift * Math.PI);
    left.position.set(
      -0.207 - 0.039 * arc + 0.096 * lift,
      -0.4 + 0.539 * lift,
      -0.255 - 0.04 * arc + 0.13 * lift,
    );
    left.rotation.set(
      0.47 + lift * 0.81,
      -0.24 + 0.26 * lift,
      -0.23 - 0.31 * lift,
    );
    return 0.38 + 0.15 * arc;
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
      else if (!left && this.openRight)
        finger.quaternion.slerp(this.openRight.get(name), 1 - amountHere);
      else finger.quaternion.slerp(rest, 1 - amountHere);
    }
    this.limbs[left ? 0 : 1].wrist.updateMatrixWorld(true);
  }
  // Fit a glove once, then blend its local joint rotations. Directions are
  // in the art frame so changing camera attitude never moves a fingertip.
  fitGloves(id, frame) {
    const shotgun = id === "shotgun";
    const pose = [];
    const shape = (prefix, ...directions) => {
      const chain = [...this.bones]
        .filter(([name]) => name.startsWith(prefix))
        .map(([, bone]) => bone);
      directions.forEach(([x, y, z], i) => {
        const joint = chain[i],
          rest = joint.quaternion.clone();
        const target = new THREE.Vector3(x, y, z)
          .applyQuaternion(frame)
          .add(joint.getWorldPosition(point()));
        this.turn(joint, chain[i + 1], target);
        pose.push({
          joint,
          rotation: joint.quaternion.clone(),
          rest,
          left: prefix[0] === "L",
          index: prefix === "R_point",
        });
      });
    };
    shape("L_thumb", [27, 21, -26], [6, 9, -21], [0, 4, -32]);
    shape("L_point", [25, 15, -4], [11, 21, -2], [-4, 26, 4]);
    shape("L_middle", [19, 27, -3], [5, 24, -2], [-2, 29, 1]);
    shape("L_ring", [13, 27, -1], [4, 24, -2], [-1, 27, 1]);
    shape("L_pink", [10, 19, 2], [4, 17, -1], [0, 20, -2]);
    if (shotgun) {
      shape("R_middle", [-27, -17, 9], [-24, 2, 1], [-8, 25, 4]);
      shape("R_ring", [-23, -18, 11], [-23, 5, 3], [-6, 25, 0]);
      shape("R_pink", [-16, -10, 9], [-16, 7, 1], [-1, 21, -4]);
      shape("R_thumb", [-24, -7, -34], [0, -6, -22], [1, -7, -33]);
      shape("R_point", [-1, -2, -30], [-10, -3, -22], [-25, -2, -8]);
    } else {
      shape("R_point", [1, -8, -29], [-14, -4, -19], [-25, 1, -5]);
      shape("R_middle", [-26, -12, -16], [-22, -2, 8], [-4, 0, 27]);
      shape("R_ring", [-24, -1, -14], [-22, 2, 11], [-2, 3, 26]);
      shape("R_pink", [-17, 1, -8], [-14, 4, 10], [-3, 3, 20]);
    }
    for (const { joint, rest } of pose) joint.quaternion.copy(rest);
    return pose;
  }
  seatGloves(id, prop, support, press, weight) {
    this.shapes ??= new Map();
    if (!this.shapes.has(id)) {
      if (support < 1 || weight < 1) return;
      this.fingerGrip("l", 0.75);
      this.shapes.set(
        id,
        this.fitGloves(id, prop.getWorldQuaternion(new THREE.Quaternion())),
      );
    }
    for (const { joint, rotation, left, index } of this.shapes.get(id)) {
      joint.quaternion.slerp(rotation, weight * (left ? support : 1));
      if (index) joint.rotateY(-0.095 * press * weight);
    }
    for (const limb of this.limbs) limb.wrist.updateMatrixWorld(true);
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
