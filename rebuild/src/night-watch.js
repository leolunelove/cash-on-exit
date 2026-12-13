import * as T from "three";
import { Actors } from "./actors.js";
import { World } from "./world.js";
import { nightRooms } from "./night-rooms.js";
import { finishRoom } from "./locations.js";
import { capturePose, resetPose } from "./dynamics.js";
import { followBody } from "./drape.js";
import { selectCharacterDetail } from "./cast.js";
import {
  facialPerformance,
  rotateBoneWorld,
  fixate,
} from "./character-performance.js";
import { aim, limb } from "./recovery.js";
import {
  bell,
  dropout,
  hinge,
  reply,
  shotAt,
  soundtrack,
  taps,
} from "./watch-score.js";
const up = new T.Vector3(0, 1, 0);
const ease = T.MathUtils.smoothstep;
const pulse = (t, at, width) => 1 - ease(Math.abs(t - at), 0, width);
function turn(a, bone, pitch) {
  const yaw = a.root.rotation.y;
  rotateBoneWorld(
    a.bones.get(bone),
    new T.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)),
    pitch,
  );
}
function incline(a, yaw, pitch, roll) {
  rotateBoneWorld(a.neck, up, yaw * 0.36);
  rotateBoneWorld(a.head, up, yaw * 0.64);
  turn(a, "head", pitch);
  const facing = a.root.rotation.y + yaw;
  rotateBoneWorld(
    a.head,
    new T.Vector3(Math.sin(facing), 0, Math.cos(facing)),
    roll,
  );
}
// Reuse the balance solver to keep the wrist pinned as the torso moves.
function reach(a, side, target, pole, tangent, normal, weight, curl) {
  const bone = (name) => a.bones.get(name + "_" + side);
  const pos = (name) => bone(name).getWorldPosition(new T.Vector3());
  limb(a, side, ["upperarm", "lowerarm", "hand"], target, pole, weight);
  const wrist = bone("hand");
  aim(wrist, pos("middle_1").sub(pos("hand")), tangent, weight);
  const axis = pos("middle_1").sub(pos("hand")).normalize();
  const across = pos("index_1").sub(pos("pinky_1")).normalize();
  const palm = axis
    .clone()
    .cross(across)
    .multiplyScalar(side === "r" ? 1 : -1);
  rotateBoneWorld(
    wrist,
    axis,
    Math.atan2(axis.dot(palm.clone().cross(normal)), palm.dot(normal)) * weight,
  );
  for (const digit of ["index", "middle", "ring", "pinky"]) {
    const knuckle = digit + "_1",
      end = digit + "_2";
    aim(
      bone(knuckle),
      pos(end).sub(pos(knuckle)),
      tangent.clone().lerp(normal.clone().negate(), curl),
      weight,
    );
    aim(
      bone(end),
      pos(digit + "_3").sub(pos(end)),
      tangent
        .clone()
        .multiplyScalar(1 - 2 * curl)
        .addScaledVector(normal, -0.13),
      weight,
    );
  }
}
function television(w) {
  const data = new Uint8Array(192 * 144 * 4);
  let seed = 28;
  for (let i = 0; i < data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const grey =
      (0.15 + (0.85 * seed) / 4294967296) *
      (Math.floor(i / 768) % 2 ? 0.59 : 1);
    data.set([grey * 161, grey * 225, grey * 248, 255], i);
  }
  const map = w.own(new T.DataTexture(data, 192, 144));
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.needsUpdate = true;
  const tv = new T.Mesh(
    w.own(new T.PlaneGeometry(0.636, 0.47)),
    w.own(new T.MeshBasicMaterial({ map })),
  );
  tv.position.set(-2.88, 1.065, -8.857);
  w.root.add(tv);
  for (const side of [-1, 1]) {
    w.box(-2.88 + 0.329 * side, 1.065, -8.875, 0.025, 0.504, 0.054, "#201e1d");
    w.box(-2.88, 1.065 + 0.245 * side, -8.875, 0.645, 0.02, 0.054, "#242221");
  }
  for (const y of [1.12, 1.215]) {
    w.cylinder(-3.226, y, -8.886, 0.032, 0.036, "#292728").rotation.x =
      Math.PI / 2;
  }
  for (let i = 0; i < 12; i++)
    w.box(-3.226, 0.856 + i * 0.014, -8.903, 0.074, 0.006, 0.011, "#090909");
  return tv;
}
export function nightWatch(library, environment, bus) {
  const stage = new T.Scene(),
    camera = new T.PerspectiveCamera(44, 1, 0.034, 14);
  stage.environment = environment;
  stage.environmentIntensity = 0.095;
  stage.background = new T.Color("#0b0f10");
  stage.fog = new T.FogExp2("#243537", 0.079);
  const w = new World(stage, library);
  w.mode = "site";
  w.siteId = "motel";
  w.floor(0, -5, 9, 10, "wood");
  w.ceiling(0, -5, 9, 10);
  w.wall(0, -10, 9, 0.2);
  w.wall(0, 0, 9, 0.19);
  for (const s of [-1, 1]) w.wall(s * 4.5, -5, 0.16, 10);
  nightRooms.motel(w, {
    customScreen: true,
    cabinet(w, x, z, width, h, d, paint) {
      w.box(x, h * 0.5, z, width, h, d, paint);
    },
  });
  const screen = television(w);
  finishRoom(w);
  const people = new Actors(stage, library, w, {});
  const cast = ["female", "resident", "worker"].map((role, i) =>
    people.add("infected", new T.Vector3(), "", role, [0, 2, 1][i]),
  );
  for (const light of w.lights) {
    light.castShadow = false;
    light.intensity *= 0.38;
    light.tube.material.emissiveIntensity = 0.8;
  }
  const rim = new T.PointLight("#85ceda", 4.5, 3.2),
    red = new T.PointLight("#ff5426", 3.6, 3.1);
  rim.position.set(0.74, 1.95, -3.93);
  red.position.set(-0.88, 1.83, -6.14);
  stage.add(rim, red, new T.HemisphereLight("#9ebabc", "#282420", 0.21));
  const door = w.doors.find((d) => d.id === "room 102");
  const key = new T.SpotLight("#ecddbb", 4, 4, 1.06, 0.76);
  key.castShadow = true;
  key.shadow.mapSize.set(512, 512);
  key.shadow.camera.near = 0.09;
  key.shadow.bias = -0.00045;
  key.shadow.normalBias = 0.007;
  stage.add(key, key.target);
  const score = soundtrack(bus);
  let current;
  function frame(time, dt, aspect, audible = true) {
    const shot = shotAt(time);
    const { id, seconds: s, duration } = shot;
    const t = s / duration;
    score.follow(shot, audible);
    const changed = current !== id;
    current = id;
    camera.aspect = aspect;
    for (const a of cast) a.root.visible = false;
    function place(index, x, z, yaw, clip, stamp) {
      const a = cast[index];
      a.root.visible = true;
      a.root.position.set(x, 0, z);
      a.root.rotation.y = yaw;
      if (changed) {
        // These three figures occupy a fraction of the high-angle shot.
        selectCharacterDetail(a, id === "queue" ? 16 : 0);
        a.mixer.stopAllAction();
        a.clips[clip].reset().play();
        a.action = clip;
        a.closedAt = a.blinkAt = undefined;
        a.drape.yaw = yaw;
      }
      resetPose(a);
      a.phase = 2 + index * 3.38 + s;
      a.clips[clip].time = stamp;
      a.mixer.update(0);
      capturePose(a);
      facialPerformance(a, changed ? 0.3 : dt);
      followBody(a, dt);
      return a;
    }
    // Focal point and optical offset are independent so the performance
    // stays beside the menu even when the player's aspect ratio changes.
    function lens(fov, x, y, z, tx, ty, tz, offset, roll) {
      camera.position.set(x, y, z);
      camera.lookAt(tx, ty, tz);
      camera.rotateZ(roll);
      camera.fov = fov;
      camera.setViewOffset(
        1000,
        1000,
        -1000 * offset * (aspect < 1 ? 0.55 : 1),
        0,
        1000,
        1000,
      );
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    }
    function light(color, strength, x, y, z, tx, ty, tz) {
      key.color.set(color);
      key.intensity = strength;
      key.position.set(x, y, z);
      key.target.position.set(tx, ty, tz);
    }
    door.pivot.rotation.y = door.base;
    rim.intensity = 3.2;
    red.intensity = 3.5;
    screen.visible = false;
    if (id === "sleeve") {
      const look = ease(s, 4.53, 5.39),
        flinch = pulse(s, 2.16, 0.18) + pulse(s, 2.79, 0.15);
      const a = place(
        0,
        0.198,
        -3.36,
        -0.64,
        "cough",
        0.33 +
          0.65 * ease(s, 0, 2.15) +
          0.38 * ease(s, 2.13, 3.34) +
          1.77 * ease(s, 3.62, 6.7),
      );
      incline(
        a,
        -0.06 + 0.35 * look,
        0.095 + 0.12 * flinch - 0.13 * look,
        -0.09 + 0.22 * look,
      );
      turn(a, "spine_02", 0.08 + 0.078 * flinch);
      light("#bfd7ce", 3.52, -0.71, 2.16, -2.62, 0.19, 1.45, -3.38);
      lens(
        36,
        -0.165 + 0.204 * t,
        1.44 + 0.064 * t,
        -2.38 - 0.142 * t,
        0.19,
        1.413 + 0.102 * look,
        -3.32,
        0.251,
        -0.037 + 0.021 * t,
      );
    } else if (id === "visitor") {
      const wait = ease(s, 4.1, 5.06),
        hear = ease(s, reply + 0.1, reply + 0.43);
      const a = place(2, 0.45, -2.44, 1.51, "idle", 1.32 + 0.23 * s);
      turn(a, "spine_02", 0.09 + 0.115 * wait);
      incline(a, -0.17 - 0.5 * hear, 0.17 - 0.18 * hear, -0.07 - 0.2 * wait);
      const hit = taps.reduce((v, at) => v + pulse(s, at, 0.14), 0);
      const up = ease(s, 0.63, 1.86) - ease(s, 4.57, 6.04);
      reach(
        a,
        "r",
        new T.Vector3(
          0.72 + 0.044 * up + 0.107 * hit,
          1.02 + 0.443 * up + 0.009 * hit,
          -2.19,
        ),
        new T.Vector3(-0.21, -1, 0.42),
        new T.Vector3(1, 0.18, 0),
        new T.Vector3(0, 1, 0),
        up,
        0.93,
      );
      door.pivot.rotation.y += 0.0024 * hit;
      light("#ffc997", 4.76, 0.29, 2.167, -1.353, 0.56, 1.36, -2.37);
      lens(
        51,
        -0.176 + 0.065 * t,
        1.297 + 0.105 * t,
        -1.155 - 0.069 * t,
        0.573,
        1.41,
        -2.35,
        -0.294,
        0.021,
      );
    } else if (id === "broadcast") {
      const blank =
        ease(s, dropout, dropout + 0.065) -
        ease(s, dropout + 0.68, dropout + 0.93);
      const wake = ease(s, dropout + 0.08, dropout + 0.66);
      const a = place(1, -2.49, -8.466, -2.73, "idle", 2.63 + 0.25 * s);
      turn(a, "spine_02", 0.246 + 0.025 * Math.sin(3 * s));
      const touch = ease(s, 0.84, 2.68) - ease(s, 5.13, 6.56);
      reach(
        a,
        "l",
        new T.Vector3(
          -2.927,
          1.047 + 0.068 * touch + 0.011 * Math.sin(s * 2.4),
          -8.82,
        ),
        new T.Vector3(-0.39, -1, 0.22),
        new T.Vector3(0, 1, -0.125),
        new T.Vector3(0, 0, 1),
        touch,
        0.032,
      );
      incline(
        a,
        0.04 + 0.82 * wake,
        0.36 - 0.39 * wake,
        -0.12 + 0.1 * Math.sin(s * 2.9),
      );
      const glow =
        (1 - 0.98 * blank) *
        (0.92 + 0.052 * Math.sin(38 * s) + 0.035 * Math.sin(21 * s));
      screen.visible = true;
      screen.material.color.setScalar(0.55 * glow);
      screen.material.map.offset.set(
        (Math.floor(s * 12) * 0.284) % 1,
        (Math.floor(s * 12) * 0.61) % 1,
      );
      light("#9cd9eb", 1.42 * glow, -2.815, 1.356, -8.762, -2.42, 1.53, -8.15);
      red.intensity = 1.6;
      lens(
        54,
        -3.261 + 0.055 * t,
        1.284 + 0.105 * t,
        -8.247 - 0.032 * t,
        -2.74,
        1.36 + 0.064 * wake,
        -8.683,
        0.085,
        -0.04,
      );
    } else if (id === "queue") {
      for (const [i, x, z] of [
        [0, -0.11, -3.51],
        [1, -0.18, -5.665],
        [2, 0.037, -4.592],
      ]) {
        const a = place(
          i,
          x,
          z,
          1.58,
          i === 0 ? "femaleIdle" : "idle",
          0.24 + i * 0.6 + 0.21 * s,
        );
        const start = bell + 0.12 + 0.129 * i;
        const listen = ease(s, start, start + 0.416);
        turn(a, "spine_02", 0.16 - 0.13 * listen);
        rotateBoneWorld(a.bones.get("spine_03"), up, -0.52 * listen);
        incline(a, -1.05 * listen, 0.17 - 0.44 * listen, (i - 1) * 0.15);
      }
      light("#bfd9cf", 8.6, 0.638, 2.077, -2.518, 0, 1.24, -4.45);
      rim.intensity = 2.34;
      lens(
        47,
        -0.856 + 0.061 * t,
        2.302,
        -1.62 - 0.23 * t,
        0,
        1.27,
        -4.15,
        -0.225,
        0.069,
      );
    } else {
      const open = ease(s, hinge, hinge + 1.56) - ease(s, 7, 7.34);
      door.pivot.rotation.y -= 0.145 + 0.585 * open;
      const a = place(2, 0.483, -2.407, 2.11, "idle", 1.71 + 0.135 * s);
      const murmur =
        pulse(s, 5.54, 0.17) +
        0.6 * pulse(s, 5.79, 0.11) +
        pulse(s, 6.39, 0.18);
      turn(a, "spine_02", 0.102 + 0.087 * open);
      incline(a, 0.31, 0.028, -0.29 + 0.17 * ease(s, 4.05, 4.79));
      for (const face of a.faces) {
        for (const [name, amount] of [
          ["jaw_open", 0.038 + 0.23 * murmur],
          ["smile_left", 0.47 * ease(s, 4.65, 6.59)],
          ["mouth_funnel", 0.42 * murmur],
        ]) {
          const j = face.morphTargetDictionary[name];
          if (j !== undefined) face.morphTargetInfluences[j] = amount;
        }
      }
      light("#c5d2bb", 2.34, 0.91, 2.025, -2.83, 0.53, 1.596, -2.415);
      lens(
        21,
        1.817 - 0.078 * t,
        1.553 + 0.04 * t,
        -3.274 + 0.059 * t,
        0.61,
        1.574,
        -2.5,
        0.211,
        -0.019,
      );
    }
    // Let the eyes find the operator before the shoulders finish turning.
    if (id === "sleeve") fixate(cast[0], camera.position, ease(s, 4.37, 4.61));
    if (id === "broadcast")
      fixate(cast[1], s < dropout ? screen.position : camera.position);
    if (id === "inside")
      fixate(cast[2], camera.position, ease(s, hinge + 0.3, hinge + 1));
    return ease(s, 0, 0.34) * (1 - ease(s, duration - 0.37, duration));
  }

  return {
    stage,
    camera,
    frame,
    dispose() {
      score.stop();
      key.dispose();
      people.clear();
      people.shade.dispose();
      people.shadeMaterial.dispose();
      w.clear();
      for (const mat of w.materials.values()) mat.dispose();
      rim.dispose();
      red.dispose();
      stage.clear();
    },
  };
}
