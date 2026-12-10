import * as THREE from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
const v = () => new THREE.Vector3();
// First-person arms derived from the independently licensed CC0 human mesh.
// Geometry keeps its skin weights, photographic maps and full finger rig.
export class Hands {
  constructor(parent, source) {
    this.root = clone(source.scene);
    parent.add(this.root);
    const bounds = new THREE.Box3().setFromObject(this.root),
      scale = 1.77 / (bounds.max.y - bounds.min.y);
    this.root.scale.multiplyScalar(scale);
    this.root.rotation.y = Math.PI;
    this.root.position.set(0, -1.39, 0.15);
    this.bones = new Map();
    this.rest = new Map();
    this.root.traverse((n) => {
      if (n.isBone) {
        this.bones.set(n.name, n);
        this.rest.set(n, n.quaternion.clone());
      }
      if (!n.isMesh) return;
      if (!n.isSkinnedMesh) {
        n.visible = false;
        return;
      }
      const g = n.geometry,
        skin = g.attributes.skinIndex,
        weights = g.attributes.skinWeight;
      if (!skin || !weights) {
        n.visible = false;
        return;
      }
      const armIndex = new Set(
        n.skeleton.bones.map((b, i) =>
          /^(upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)_/.test(
            b.name,
          )
            ? i
            : -1,
        ),
      );
      const accepted = (index) => {
          let weight = 0;
          for (let k = 0; k < 4; k++)
            if (armIndex.has(skin.array[index * 4 + k]))
              weight += weights.array[index * 4 + k];
          return weight > 0.6;
        },
        indices =
          g.index?.array ??
          Array.from({ length: g.attributes.position.count }, (_, i) => i),
        out = [],
        groups = [];
      for (const group of g.groups.length
        ? g.groups
        : [{ start: 0, count: indices.length, materialIndex: 0 }]) {
        const start = out.length;
        for (let i = group.start; i < group.start + group.count; i += 3) {
          if (
            accepted(indices[i]) &&
            accepted(indices[i + 1]) &&
            accepted(indices[i + 2])
          )
            out.push(indices[i], indices[i + 1], indices[i + 2]);
        }
        groups.push({
          start,
          count: out.length - start,
          materialIndex: group.materialIndex,
        });
      }
      if (!out.length) {
        n.visible = false;
        return;
      }
      n.geometry = g.clone();
      n.geometry.setIndex(out);
      n.geometry.clearGroups();
      groups.forEach((group) =>
        n.geometry.addGroup(group.start, group.count, group.materialIndex),
      );
      n.frustumCulled = false;
      n.castShadow = false;
      n.receiveShadow = true;
    });
  }
  aim(bone, tip, target) {
    this.root.updateMatrixWorld(true);
    const origin = bone.getWorldPosition(v()),
      current = tip.getWorldPosition(v()).sub(origin).normalize(),
      direction = target.clone().sub(origin).normalize(),
      q = bone.getWorldQuaternion(new THREE.Quaternion()),
      parent = bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert(),
      delta = new THREE.Quaternion().setFromUnitVectors(current, direction);
    bone.quaternion.copy(parent.multiply(delta.multiply(q)));
    this.root.updateMatrixWorld(true);
  }
  solve(side, target) {
    const upper = this.bones.get("upperarm_" + side),
      lower = this.bones.get("lowerarm_" + side),
      hand = this.bones.get("hand_" + side);
    if (!upper || !lower || !hand) return;
    const shoulder = upper.getWorldPosition(v()),
      elbow = lower.getWorldPosition(v()),
      wrist = hand.getWorldPosition(v()),
      a = shoulder.distanceTo(elbow),
      b = elbow.distanceTo(wrist),
      dir = target.clone().sub(shoulder),
      d = Math.min(a + b - 0.005, Math.max(0.03, dir.length()));
    dir.normalize();
    const pole = new THREE.Vector3(side === "l" ? 0.5 : -0.5, -0.5, 0.2)
        .applyQuaternion(
          this.root.parent.getWorldQuaternion(new THREE.Quaternion()),
        )
        .add(shoulder),
      bend = pole.sub(shoulder);
    bend.addScaledVector(dir, -bend.dot(dir)).normalize();
    const x = (a * a - b * b + d * d) / (2 * d),
      y = Math.sqrt(Math.max(0, a * a - x * x)),
      desired = shoulder
        .clone()
        .addScaledVector(dir, x)
        .addScaledVector(bend, y);
    this.aim(upper, lower, desired);
    this.aim(lower, hand, target);
    hand.rotateY(side === "l" ? -1.25 : 1.25);
    for (const [name, bone] of this.bones)
      if (
        name.endsWith("_" + side) &&
        /^(index|middle|ring|pinky|thumb)_/.test(name)
      ) {
        const stage = name.includes("_01_") ? -0.8 : -0.95;
        bone.rotateX(stage);
      }
  }
  pose(targets) {
    for (const [bone, q] of this.rest) bone.quaternion.copy(q);
    this.root.updateMatrixWorld(true);
    const left = targets[0].getWorldPosition(v()),
      right = targets[1].getWorldPosition(v());
    this.solve("l", left);
    this.solve("r", right);
  }
}
