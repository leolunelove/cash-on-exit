import * as THREE from "three";
import { clamp, damp, angleDelta } from "./math.js";

export function rotateBoneWorld(bone, axis, angle) {
  if (!bone || Math.abs(angle) < 0.0001) return;
  bone.updateWorldMatrix(true, false);
  const world = bone.getWorldQuaternion(new THREE.Quaternion());
  world.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  bone.quaternion.copy(
    bone.parent
      .getWorldQuaternion(new THREE.Quaternion())
      .invert()
      .multiply(world),
  );
  bone.updateWorldMatrix(false, true);
}

export function facialPerformance(a, dt) {
  const fear = a.fear ?? 0,
    hurt = a.stagger > 0 ? a.stagger / 0.45 : 0;
  const cycle =
    (a.phase + (a.id ?? 1) * 1.31) % (3.7 + ((a.id ?? 1) % 4) * 0.43);
  const blink = a.dead
    ? 0.45
    : Math.max(0, Math.sin(Math.min(1, cycle / 0.17) * Math.PI)) ** 2;
  const syllable = a.speech?.open ?? 0;
  const talking = a.speaking && !a.dead ? 1 : 0;
  const phoneme = a.speech?.phoneme ?? 0;
  const vocal = a.vocal
    ? Math.max(
        0,
        Math.sin(Math.PI * Math.min(1, a.vocal.time / a.vocal.duration)),
      )
    : 0;
  const values = {
    blink_left: Math.max(blink, hurt * 0.75),
    blink_right: Math.max(blink * 0.97, hurt * 0.68),
    brow_down_left: a.kind === "infected" ? 0.22 : fear * 0.13,
    brow_down_right: a.kind === "infected" ? 0.17 : fear * 0.09,
    brow_up: a.dead
      ? 0
      : fear * 0.28 + talking * 0.08 * (0.5 + 0.5 * Math.sin(a.phase * 2)),
    jaw_open: a.dead
      ? 0.13
      : a.kind === "infected"
        ? 0.1 + vocal * 0.2 + 0.018 * Math.sin(a.phase * 2)
        : talking * syllable * 0.28,
    mouth_close: talking && phoneme === 0 ? syllable * 0.18 : 0,
    mouth_funnel: talking && phoneme === 4 ? syllable * 0.2 : 0,
    smile_left: talking && !fear ? 0.035 : 0,
    smile_right: talking && !fear ? 0.025 : 0,
    squint_left: a.kind === "infected" ? 0.16 + hurt * 0.4 : hurt * 0.45,
    squint_right: a.kind === "infected" ? 0.12 + hurt * 0.35 : hurt * 0.4,
    sneer_left: a.kind === "infected" ? 0.12 : 0,
  };
  for (const [i, name] of [
    "viseme_p",
    "viseme_f",
    "viseme_a",
    "viseme_e",
    "viseme_o",
  ].entries())
    values[name] = talking && i === phoneme ? syllable * 0.32 : 0;
  for (const face of a.faces ?? [])
    for (const [name, value] of Object.entries(values)) {
      const index = face.morphTargetDictionary[name];
      if (index !== undefined)
        face.morphTargetInfluences[index] = damp(
          face.morphTargetInfluences[index],
          value,
          name.startsWith("blink") ? 40 : 20,
          dt,
        );
    }
}

export function lookAtPlayer(a, player, distance, dt) {
  if (!a.head || !a.lookAxis || distance > 5 || a.dead) return;
  a.root.updateMatrixWorld(true);
  const at = a.head.getWorldPosition(new THREE.Vector3());
  const target = player.clone().setY(1.57).sub(at);
  const yaw = Math.atan2(target.x, target.z);
  const relative = clamp(angleDelta(a.root.rotation.y, yaw), -0.65, 0.65);
  const glance =
    a.kind === "infected"
      ? Math.sin(a.phase * 0.91 + a.id) * 0.075
      : a.engaged && !a.speaking
        ? Math.sin(a.phase * 1.6) * 0.045
        : 0;
  a.lookYaw = damp(
    a.lookYaw ?? 0,
    relative + glance,
    a.speaking ? 10 : a.kind === "infected" ? 3.5 : 6,
    dt,
  );
  a.lookPitch = damp(
    a.lookPitch ?? 0,
    clamp(Math.atan2(target.y, Math.hypot(target.x, target.z)), -0.22, 0.22),
    6,
    dt,
  );
  const heading = a.root.rotation.y + a.lookYaw;
  const desired = new THREE.Vector3(
    Math.sin(heading),
    Math.tan(a.lookPitch),
    Math.cos(heading),
  ).normalize();
  const current = a.lookAxis
    .clone()
    .applyQuaternion(a.head.getWorldQuaternion(new THREE.Quaternion()));
  const delta = new THREE.Quaternion().setFromUnitVectors(current, desired);
  delta
    .identity()
    .slerp(
      new THREE.Quaternion().setFromUnitVectors(current, desired),
      a.speaking ? 0.85 : 0.65,
    );
  const orientation = delta.multiply(
    a.head.getWorldQuaternion(new THREE.Quaternion()),
  );
  a.head.quaternion.copy(
    a.head.parent
      .getWorldQuaternion(new THREE.Quaternion())
      .invert()
      .multiply(orientation),
  );
  a.head.updateWorldMatrix(false, true);
}

export function reactionPose(a, dt) {
  if (!a.bones || a.dead) return;
  const yaw = a.root.rotation.y;
  const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  const forward = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  if (a.kind === "infected") {
    // Weight shifts happen through the spine, not by tipping the entire body.
    rotateBoneWorld(
      a.bones.get("spine_02"),
      forward,
      Math.sin(a.phase * 2.15 + a.id) * 0.025,
    );
    rotateBoneWorld(a.bones.get("spine_01"), right, 0.055);
    const tic = a.tic > 0 ? Math.sin(Math.PI * Math.min(1, a.tic / 0.42)) : 0;
    rotateBoneWorld(
      a.bones.get("neck_01"),
      forward,
      (Math.sin(a.phase * 0.7 + a.id) * 0.045 + tic * 0.13) *
        (a.id % 2 ? 1 : -1),
    );
    rotateBoneWorld(a.bones.get("spine_03"), right, tic * -0.055);
    if (a.vocal)
      rotateBoneWorld(
        a.bones.get("spine_02"),
        right,
        Math.sin(Math.PI * Math.min(1, a.vocal.time / a.vocal.duration)) *
          0.045,
      );
  } else {
    a.response = Math.max(0, (a.response ?? 0) - dt * 1.5);
    const nod = Math.sin((1 - a.response) * Math.PI * 2) * a.response * 0.065;
    if (a.response > 0) rotateBoneWorld(a.bones.get("neck_01"), right, nod);
    if (a.speaking && a.speech)
      rotateBoneWorld(
        a.bones.get("spine_03"),
        forward,
        Math.sin(a.phase * 1.8) * a.speech.accent * 0.018,
      );
  }
  if (a.impact) {
    a.impact.time += dt;
    const t = a.impact.time,
      envelope = Math.sin(Math.min(1, t / 0.36) * Math.PI) * Math.exp(-t * 3);
    rotateBoneWorld(
      a.bones.get("spine_02"),
      right,
      a.impact.forward * envelope * 0.34,
    );
    rotateBoneWorld(
      a.bones.get("spine_03"),
      forward,
      -a.impact.side * envelope * 0.22,
    );
    rotateBoneWorld(a.head, right, (a.impact.head ? -0.31 : -0.1) * envelope);
    if (t > 0.7) a.impact = null;
  }
  if (a.swing)
    rotateBoneWorld(
      a.bones.get("spine_02"),
      right,
      Math.sin(Math.min(1, a.swing.time / 0.72) * Math.PI) * 0.16,
    );
}

export function beginCollapse(a, direction) {
  if (!a.visual) return;
  a.collapse = {
    time: 0,
    side:
      direction.x * Math.cos(a.root.rotation.y) -
        direction.z * Math.sin(a.root.rotation.y) <
      0
        ? -1
        : 1,
    baseY: a.visual.position.y,
  };
  a.finalPose = new Map(
    [...a.bones].map(([name, bone]) => [name, bone.quaternion.clone()]),
  );
  a.mixer.stopAllAction();
  const rest =
    a.clips[a.variant === "female" ? "femaleIdle" : "idle"] ?? a.clips.idle;
  rest?.reset().play();
  a.mixer.update(0);
  a.relaxedPose = new Map(
    [...a.bones].map(([name, bone]) => [name, bone.quaternion.clone()]),
  );
  for (const action of Object.values(a.clips)) action.paused = true;
}

export function collapsePose(a, dt) {
  if (!a.collapse || !a.visual || a.collapse.time > 2.1) return;
  const c = a.collapse;
  c.time += dt;
  const t = c.time,
    buckle = Math.min(1, t / 0.4),
    fall = THREE.MathUtils.smoothstep(t, 0.2, 1.25);
  for (const [name, rotation] of a.finalPose)
    a.bones
      .get(name)
      .quaternion.copy(rotation)
      .slerp(a.relaxedPose.get(name) ?? rotation, fall);
  a.visual.rotation.z = -c.side * fall * 1.55;
  a.visual.rotation.x = fall * 0.1;
  a.visual.position.y =
    c.baseY - Math.sin(buckle * Math.PI * 0.5) * 0.19 * (1 - fall);
  a.root.updateMatrixWorld(true);
  const right = new THREE.Vector3(
    Math.cos(a.root.rotation.y),
    0,
    -Math.sin(a.root.rotation.y),
  );
  rotateBoneWorld(a.bones.get("spine_01"), right, buckle * 0.18 * (1 - fall));
  rotateBoneWorld(a.bones.get("calf_l"), right, -buckle * (0.62 - fall * 0.48));
  rotateBoneWorld(a.bones.get("calf_r"), right, -buckle * (0.8 - fall * 0.62));
  rotateBoneWorld(a.bones.get("thigh_l"), right, buckle * 0.35 * (1 - fall));
  rotateBoneWorld(a.bones.get("upperarm_l"), right, buckle * 0.18 * (1 - fall));
  a.root.updateMatrixWorld(true);
  const bounds = new THREE.Box3();
  a.visual.traverse((n) => {
    if (n.isSkinnedMesh) {
      n.computeBoundingBox();
      bounds.expandByObject(n);
    }
  });
  if (!bounds.isEmpty()) a.visual.position.y += 0.018 - bounds.min.y;
}
