import { recover } from "./recovery.js";
import { createBody, settleBody, updateBalance } from "./dynamics.js";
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
    hurt = a.stagger > 0 ? Math.min(1, a.stagger / 0.45) : 0;
  // Fast closure, slower opening, and occasional paired blinks.
  const sick = a.kind === "infected";
  const seed = (a.id ?? 1) * 1.37 + (a.stature ?? 1) * 15;
  a.blinkAt ??= a.phase + 0.64 + Math.abs(Math.sin(seed)) * 2.27;
  if (a.phase >= a.blinkAt) {
    a.closedAt = a.phase;
    const beat = Math.sin(a.phase * 1.847 + seed);
    a.blinkAt =
      a.phase +
      (sick
        ? 6.6
        : beat > 0.95 && !a.doubleBlink
          ? 0.31
          : 2.3 + 1.47 * beat + fear * 0.3);
    a.doubleBlink = a.blinkAt - a.phase < 0.4;
  }
  const t = a.phase - (a.closedAt ?? -5);
  const blink = a.dead
    ? 0.45
    : clamp(Math.min(t / 0.049, (0.197 - t) / 0.148), 0, 1);
  const tension = sick
    ? 0
    : 0.12 + 0.08 * Math.sin(a.phase * 1.7 + seed) + 0.15 * fear;
  const emphasis = (a.speech?.accent ?? 0) * 0.17;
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
    blink_right: Math.max(blink * 0.96, hurt * 0.68),
    brow_down_left: a.kind === "infected" ? 0.22 : fear * 0.13 + tension,
    brow_down_right:
      a.kind === "infected" ? 0.17 : fear * 0.09 + tension * 0.55,
    brow_up: a.dead
      ? 0
      : fear * 0.28 +
        emphasis +
        talking * 0.08 * (0.5 + 0.5 * Math.sin(a.phase * 2)),
    jaw_open: a.dead
      ? 0.13
      : a.kind === "infected"
        ? 0.22 + vocal * 0.34 + 0.061 * Math.sin(a.phase * 2)
        : talking * syllable * (phoneme === 0 ? 0.11 : 0.278),
    mouth_close: talking && phoneme === 0 ? syllable * 0.31 : 0,
    mouth_funnel: talking && phoneme === 4 ? syllable * 0.26 : 0,
    mouth_pucker: talking && phoneme === 4 ? syllable * 0.18 : 0,
    smile_left: talking && !fear ? 0.035 : 0,
    smile_right: talking && !fear ? 0.025 : 0,
    squint_left:
      a.kind === "infected" ? 0.28 + hurt * 0.4 : hurt * 0.45 + tension * 0.51,
    squint_right:
      a.kind === "infected" ? 0.04 + hurt * 0.35 : hurt * 0.4 + tension * 0.32,
    sneer_left: a.kind === "infected" ? 0.48 : 0,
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
  const target = player
    .clone()
    .setY(player.y + 1.57)
    .sub(at);
  const yaw = Math.atan2(target.x, target.z);
  const relative = clamp(angleDelta(a.root.rotation.y, yaw), -0.65, 0.65);
  const glance =
    a.kind === "infected"
      ? Math.sin(a.phase * 0.91 + a.id) * 0.075
      : (a.speaking ? 0.124 : 0.28) *
        Math.max(0, Math.cos(a.phase * 1.17 + a.id)) ** 9 *
        Math.sin(a.phase * 0.72 + a.id);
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
  const attentive = a.kind === "contact" || a.kind === "civilian";
  const emphasis =
    {
      caretaker: 0.042,
      manager: 0.061,
      attendant: 0.035,
      nurse: 0.052,
      auditor: 0.026,
    }[a.identity] ?? 0.049;
  const nod = attentive
    ? (a.speech?.accent ?? 0) * emphasis - 0.14 * Math.abs(glance)
    : 0;
  const heading = a.root.rotation.y + a.lookYaw;
  const desired = new THREE.Vector3(
    Math.sin(heading),
    Math.tan(a.lookPitch + nod),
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
  if (attentive) {
    // The eyes acquire a new direction a fraction before the head.
    const quick = Math.sin(a.phase * 3.82 + a.id);
    const lead =
      clamp(relative + glance * 1.35 - a.lookYaw, -0.155, 0.155) +
      0.029 * quick ** 9;
    for (const eye of ["face_LEye", "face_REye"])
      rotateBoneWorld(a.bones.get(eye), new THREE.Vector3(0, 1, 0), lead);
  }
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
    const reach = a.lunge ?? 0,
      side = a.id % 2 ? "r" : "l";
    const breath = 0.5 + 0.5 * Math.cos(a.phase * 3.2 + a.id);
    const folded = a.awareness?.state === "idle" || a.waitToMove > 0;
    a.slump = damp(
      a.slump ?? 0,
      folded && !a.stagger ? 0.12 + 0.056 * (a.id % 3) : 0,
      3.4,
      dt,
    );
    rotateBoneWorld(
      a.bones.get("spine_01"),
      right,
      0.085 + 0.13 * reach + a.slump,
    );
    rotateBoneWorld(a.bones.get("neck_01"), right, a.slump * 0.81);
    if (!a.swing) {
      rotateBoneWorld(
        a.bones.get("upperarm_" + side),
        right,
        -0.13 - reach * (0.5 + breath * 0.39),
      );
      rotateBoneWorld(
        a.bones.get("lowerarm_" + side),
        right,
        -0.24 - reach * 0.44,
      );
      rotateBoneWorld(a.bones.get("hand_" + side), right, 0.22 * breath);
      rotateBoneWorld(
        a.bones.get("spine_03"),
        forward,
        (side === "r" ? 1 : -1) * (0.04 + reach * 0.09),
      );
    }
    const tic = a.tic > 0 ? Math.sin(Math.PI * Math.min(1, a.tic / 0.42)) : 0;
    rotateBoneWorld(
      a.bones.get("neck_01"),
      forward,
      (Math.sin(a.phase * 0.7 + a.id) * 0.075 +
        Math.sin(a.id * 4) * 0.155 +
        tic * 0.19) *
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
    if (a.kind === "contact") {
      const side = a.variant === "worker" || a.variant === "female" ? "r" : "l";
      const guarded = (a.fear ?? 0) * 0.56 + (a.speech?.accent ?? 0) * 0.11;
      const breath = Math.sin(a.phase * 1.74 + a.id);
      rotateBoneWorld(
        a.bones.get("spine_02"),
        forward,
        (side === "r" ? 1 : -1) * (0.038 + 0.015 * breath),
      );
      rotateBoneWorld(a.bones.get("neck_01"), right, 0.054 + 0.038 * breath);
      rotateBoneWorld(
        a.bones.get("upperarm_" + side),
        right,
        0.087 + 0.026 * breath,
      );
      rotateBoneWorld(
        a.bones.get("lowerarm_" + side),
        right,
        -0.37 - guarded + 0.062 * breath,
      );
      rotateBoneWorld(
        a.bones.get("hand_" + side),
        forward,
        0.16 + 0.093 * breath,
      );
    }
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
  if (a.swing)
    rotateBoneWorld(
      a.bones.get("spine_02"),
      right,
      Math.sin(Math.min(1, a.swing.time / 0.72) * Math.PI) * 0.16,
    );
}

export function beginCollapse(a, direction, world, point, force) {
  if (!a.visual) return;
  a.collapse = { time: 0, body: null };
  if (a.recovery) {
    a.collapse.pending = {
      world,
      point: point.clone(),
      direction: direction.clone(),
      force,
    };
  } else a.collapse.body = createBody(a, world, point, direction, force);
  if (a.gear) a.gear.visible = false;
}
export function collapsePose(a, dt, sound) {
  const c = a.collapse;
  if (!c || c.body?.asleep) return;
  // Scoring has already committed. Let the final impulse break the stance,
  // then seed the articulated solver from the last moving pose.
  if (c.pending) {
    const { world, point, direction, force } = c.pending;
    const r = a.recovery;
    const h = Math.min(dt, r.duration - r.time);
    for (const [bone, q] of r.previous) bone.quaternion.copy(q);
    updateBalance(a, h, world, rotateBoneWorld);
    recover(a, h, world, rotateBoneWorld, sound);
    if (r.time < r.duration - 1e-6) return;
    c.body = createBody(a, world, point, direction, force);
    c.pending = null;
    a.balance = a.recovery = null;
    dt -= h;
  }
  c.time += dt;
  settleBody(a, dt);
}
