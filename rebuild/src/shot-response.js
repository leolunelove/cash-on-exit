import { envelope, smooth } from "./motion.js";

// Resolve the pattern in the lens plane. World X/Y offsets collapse to
// a vertical stripe when the camera faces along the X axis.
export function shotDirection(
  out,
  rotation,
  spec,
  index,
  spin,
  focused,
  random = Math.random,
) {
  const spread = (spec.spread ?? 0.007) * (focused ? 0.45 : 1);
  if (spec.id === "shotgun") {
    // Keep a centre sample. Rotate and jitter the other samples as a group
    // so a single click cannot bunch the entire pattern on one side.
    if (index === 0) return out;
    const theta =
      spin +
      ((index - 1) * 2 * Math.PI) / (spec.pellets - 1) +
      (random() - 0.5) * 0.44;
    const r = spread * (0.32 + 0.24 * random());
    return out
      .set(Math.cos(theta) * r, Math.sin(theta) * r, -1)
      .applyQuaternion(rotation)
      .normalize();
  }
  const x = (random() - 0.5) * spread,
    y = (random() - 0.5) * spread;
  if (spec.id === "carbine")
    return out.set(x, y, -1).applyQuaternion(rotation).normalize();
  out.x += x;
  out.y += y;
  return out.normalize();
}

// Animation, foley and prop travel all use seconds since the same shot.
export const cycle = {
  pull: 0.147,
  eject: 0.233,
  stop: 0.279,
  return: 0.324,
  seat: 0.458,
};

export function pumpTravel(age) {
  return (
    0.077 * envelope(age, cycle.pull, cycle.stop, cycle.return, cycle.seat)
  );
}

// The hands and prop share the motion, separate from the camera spring.
// All offsets are recomputed from age so pause, replay and low refresh rates
// never accumulate drift. The slower press into the shoulder outlasts the snap.
export function longGunPose(root, id, age, motion, pose, reduced) {
  const shot = id === "shotgun";
  const f = motion.focus,
    rand = Math.sin(motion.round * 2.39996);
  const weight = (reduced ? 0.19 : 1) * (1 - f * 0.42);
  const p = root.position,
    r = root.rotation;
  // Imported art has different grip origins. Clear a small window above
  // the rear of the prop so the point of impact stays visible under focus.
  p.x += shot ? 0.019 * f : 0.002 * f;
  p.y -= f * (shot ? 0.009 : 0.008);
  r.x +=
    (shot ? 0.034 : 0.037) *
    (1 - f) *
    (1 - motion.clearance) *
    (1 - pose.tilt) *
    (1 - motion.run);
  if (age < 0.75) {
    const drive = envelope(age, -0.008, 0.021, 0.029, shot ? 0.115 : 0.078);
    const settle = envelope(
      age,
      0.018,
      shot ? 0.088 : 0.055,
      shot ? 0.105 : 0.064,
      shot ? 0.218 : 0.132,
    );
    const returnBeat = envelope(age, 0.066, 0.1, 0.112, 0.178);
    p.z += weight * (drive * (shot ? 0.024 : 0.019) - settle * 0.006);
    p.x += weight * ((shot ? 0.006 : 0.003) * drive + 0.003 * rand * settle);
    r.y += weight * (rand * 0.009 * drive - 0.005 * settle);
    r.z += weight * (rand * 0.024 * drive - 0.016 * settle);
    if (shot) {
      const rack = pumpTravel(age) / 0.077;
      const tug = envelope(age, cycle.pull, cycle.stop, cycle.return, 0.55);
      const seat = envelope(age, 0.412, cycle.seat, 0.474, 0.566);
      const brace = envelope(age, 0.114, 0.263, 0.366, 0.648);
      p.y += weight * (-0.019 * brace + 0.006 * seat);
      p.x += weight * (0.022 * brace - 0.004 * seat);
      p.z += weight * (0.023 * rack - 0.012 * seat);
      r.x += weight * (-0.052 * tug + 0.021 * seat);
      r.z += weight * (-0.152 * brace - 0.039 * rack + 0.021 * seat);
      r.y -= weight * 0.025 * brace;
    } else {
      // A short press builds over successive shots and relaxes on release.
      const hold = motion.pressure * (1 - smooth(age, 0.45, 0.75));
      p.y += weight * (hold * 0.005 - settle * 0.004);
      p.z += weight * 0.012 * hold;
      r.x += weight * (0.017 * hold - 0.009 * returnBeat);
      r.z -= weight * 0.046 * hold;
    }
  }
  if (pose.tilt) {
    const arc = Math.sin(Math.PI * pose.withdraw);
    const seat = shot ? pose.lift : pose.latch;
    const amount = (reduced ? 0.2 : 1) * pose.tilt;
    p.y += amount * (0.008 * seat - 0.014 * arc);
    p.z += amount * (0.016 * arc - 0.007 * seat);
    r.z += amount * (0.052 * seat - 0.062 * arc);
    r.x += amount * (0.023 * seat - 0.023 * arc);
  }
}
