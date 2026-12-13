import { Vector3, Quaternion, MathUtils } from "three";
import { smooth } from "./motion.js";

// Centres in the neutral palm frame, measured on the loaded glove skeleton.
// A separate pad radius is included when bending each phalanx.
const profiles = {
  door: [0, 0.028, -0.029, 0.014],
  collect: [0, 0.028, -0.029, 0.014],
  case: [0, 0.026, -0.032, 0.016],
  bottle: [-0.019, 0, -0.021, 0.017],
  can: [-0.024, 0, -0.019, 0.033],
  nut: [-0.019, 0, -0.017, 0.031],
  board: [0, 0.047, -0.052, 0.036],
  headlight: [0, 0.03, -0.04, 0.018],
};
export function seatOffset(kind, q) {
  const [x, y, z] = profiles[kind];
  return new Vector3(x, y, z).applyQuaternion(q);
}
// Solve once in palm space. Chords between knuckles stay outside the
// handle. The thumb closes against the fingers from the opposite side.
function fit(rig, kind, side, q) {
  const left = side === "l",
    limb = rig.limbs[left ? 0 : 1],
    prefix = side.toUpperCase() + "_";
  const ref = rig.root.getWorldQuaternion(new Quaternion()).multiply(q);
  const origin = limb.anchor.getWorldPosition(new Vector3());
  const [x, y, z, radius] = profiles[kind],
    center = new Vector3(x, y, z);
  const inv = ref.clone().invert(),
    pose = [];
  const local = (b) =>
    b
      .getWorldPosition(new Vector3())
      .sub(origin)
      .applyQuaternion(inv)
      .sub(center);
  for (const [i, digit] of [
    "point",
    "middle",
    "ring",
    "pink",
    "thumb",
  ].entries()) {
    const chain = [...rig.bones]
      .filter(([k]) => k.startsWith(prefix + digit))
      .map(([, b]) => b);
    const thumb = i === 4;
    for (let j = 0; j < chain.length - 1; j++) {
      const bone = chain[j],
        end = chain[j + 1],
        p = local(bone),
        length = p.distanceTo(local(end));
      const axis = left ? "y" : "x",
        along = left ? "x" : "y";
      const r = radius + (i === 3 ? 0.007 : 0.009);
      const d = Math.hypot(p[axis], p.z);
      const theta = Math.atan2(p.z, p[axis]);
      const sign = (left ? 1 : -1) * (thumb ? -1 : 1);
      const turn = Math.acos(
        MathUtils.clamp(
          (d * d + length * length - r * r) / (2 * d * length),
          -1,
          1,
        ),
      );
      const dir = new Vector3();
      const angle = theta + Math.PI - sign * Math.max(turn, 0.65);
      dir[axis] = Math.cos(angle);
      dir.z = Math.sin(angle);
      dir[along] = thumb ? (left ? 0.34 : -0.23) : 0.08 - i * 0.05;
      if (kind === "headlight" && i < 2) dir.set(0.06, 0.12 + j * 0.17, -1);
      if (kind === "board") dir.set((i - 2) * 0.064, 0.74, -1 + j * 0.49);
      if (kind === "nut" && i > 1 && !thumb) dir.set(-0.7, 0, j - 0.7);
      const from = bone.quaternion.clone();
      rig.turn(
        bone,
        end,
        dir.applyQuaternion(ref).add(bone.getWorldPosition(new Vector3())),
      );
      pose.push({
        bone,
        from,
        to: bone.quaternion.clone(),
        delay: [0, 0.034, 0.074, 0.109, 0.14][i] + j * 0.028,
      });
    }
  }
  for (const p of pose) p.bone.quaternion.copy(p.from);
  limb.wrist.updateMatrixWorld(true);
  return pose;
}
export function wrapGlove(rig, kind, q, amount) {
  if (!profiles[kind] || amount <= 0) return;
  const side = ["bottle", "can", "nut"].includes(kind) ? "r" : "l";
  const cache = (rig.contactPoses ??= new Map());
  if (!cache.has(kind)) cache.set(kind, fit(rig, kind, side, q));
  for (const { bone, to, delay } of cache.get(kind))
    bone.quaternion.slerp(to, smooth(amount, delay, 1));
  rig.limbs[side === "l" ? 0 : 1].wrist.updateMatrixWorld(true);
}
