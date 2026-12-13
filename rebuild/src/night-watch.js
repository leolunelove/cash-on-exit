import * as T from "three";
import { Actors } from "./actors.js";
import { World } from "./world.js";
import { nightRooms } from "./night-rooms.js";
import { finishRoom } from "./locations.js";
import { capturePose, resetPose } from "./dynamics.js";
import { followBody } from "./drape.js";
import { facialPerformance, reactionPose } from "./character-performance.js";

// Silent, self-contained title tableau. No game state, input or AI callbacks.
export function nightWatch(library, environment) {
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
    cabinet(w, x, z, width, h, d, paint) {
      w.box(x, h * 0.5, z, width, h, d, paint);
    },
  });
  finishRoom(w);
  const people = new Actors(stage, library, w, {});
  const cast = [
    ["female", 0.198, -3.36, -0.64],
    ["resident", -0.248, -6.81, 1.44],
    ["worker", 0.668, -8.749, 1.82],
  ].map(([role, x, z, yaw], i) => {
    const a = people.add(
      "infected",
      new T.Vector3(x, 0, z),
      "",
      role,
      [0, 2, 1][i],
    );
    people.action(a, i === 1 ? "idle" : "cough");
    a.phase = 2 + i * 3.38;
    a.root.rotation.y = yaw;
    a.clips[a.action].time = 0.53 + i * 0.32;
    a.mixer.update(0.32);
    return a;
  });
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
  const target = new T.Vector3();
  function frame(time, dt, aspect) {
    const cut = Math.floor(time / 7) % 3,
      t = (time % 7) / 7;
    w.machine?.update(time, 1, false);
    for (const [i, a] of cast.entries()) {
      resetPose(a);
      a.phase += dt;
      a.mixer.update(dt * (0.19 + 0.066 * i));
      capturePose(a);
      a.tic =
        i === 0 && time % 7 > 5.35
          ? Math.max(0, 0.42 - ((time % 7) - 5.35))
          : 0;
      facialPerformance(a, dt);
      followBody(a, dt);
      reactionPose(a, dt);
      a.head.rotateY(0.23 * Math.sin(i * 3.54 + time * 0.61));
      a.root.updateMatrixWorld(true);
    }
    camera.aspect = aspect;
    camera.fov = cut === 0 ? 39 : cut === 1 ? 49 : 35;
    if (cut === 0) {
      camera.position.set(
        -0.136 + 0.215 * t,
        1.456 + 0.047 * t,
        -2.486 - 0.119 * t,
      );
      target.set(0.184, 1.424, -3.32);
    } else if (cut === 1) {
      camera.position.set(-0.684 + 0.31 * t, 1.039, -0.594 - 0.56 * t);
      target.set(-0.091, 1.181, -3.97);
    } else {
      camera.position.set(0.546, 1.627 - 0.12 * t, -5.872 - 0.14 * t);
      target.set(-0.248, 1.507, -6.81);
    }
    camera.lookAt(target);
    camera.setViewOffset(1000, 1000, aspect < 1 ? -110 : -211, 0, 1000, 1000);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    return (
      T.MathUtils.smoothstep(t, 0, 0.059) *
      (1 - T.MathUtils.smoothstep(t, 0.927, 1))
    );
  }
  return {
    stage,
    camera,
    frame,
    dispose() {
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
