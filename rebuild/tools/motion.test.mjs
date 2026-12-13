import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { Vector3, PerspectiveCamera, Group } from "three";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { loadPistolFixture } from "../../tools/pistol-fixture.mjs";
import { Weapon } from "../src/weapon.js";
import { Handling, gestures, Spring, reloadPose } from "../src/motion.js";
import { Player } from "../src/camera.js";
import { shotDirection, cycle } from "../src/shot-response.js";
import { Magazine, WEAPONS } from "../src/state.js";
import { reportPCM, handlingPCM } from "../src/sound-design.js";

const fixture = (await loadPistolFixture())();
const library = {
  operator: { scene: fixture.model, animations: fixture.animations },
  models: {},
};
globalThis.self = globalThis;
globalThis.createImageBitmap = async () => ({
  width: 1,
  height: 1,
  close() {},
});
globalThis.ProgressEvent ??= class {};
for (const [id, file] of Object.entries({
  carbine: "m4a1",
  shotgun: "shotgun",
  marker: "paintball",
})) {
  const b = fs.readFileSync(
    new URL("../../public/weapons/" + file + ".glb", import.meta.url),
  );
  library.models[id] = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), "");
}
function prepare(id) {
  const camera = new PerspectiveCamera(100, 16 / 9, 0.04, 50);
  camera.position.set(2, 1.5, 3);
  camera.rotation.set(-0.27, 0.6, 0.13, "YXZ");
  const events = [];
  const w = new Weapon(camera, library, {
    gear: (k) => events.push(k),
    shell: () => events.push("insert"),
    shot: (k) => events.push(k),
    tone: () => {},
  });
  w.equip(id);
  w.drawn = true;
  w.update(1);
  return { w, events };
}
const position = (node) => node.getWorldPosition(new Vector3());
const close = (a, b, limit = 0.00001) =>
  assert.ok(Math.abs(a - b) < limit, a + " vs " + b);
test("handling has the same spring response at 30 and 144 fps", () => {
  const run = (fps) => {
    const spring = new Spring(19, 14);
    spring.v = 2;
    for (let i = 0; i < fps / 6; i++) spring.step(1 / fps, 0.3);
    return spring;
  };
  close(run(30).x, run(144).x);
  close(run(30).v, run(144).v);
});
test("a heavy impulse settles more slowly and reduced motion softens it", () => {
  const sample = (id, reduced = false) => {
    const h = new Handling();
    h.reset(id);
    h.impulse();
    return h.update(0.065, { reduced }).pulse;
  };
  assert.ok(sample("shotgun") > sample("marker"));
  close(sample("shotgun", true), sample("shotgun") * 0.5);
});
for (const id of ["carbine", "marker", "shotgun"]) {
  test(
    id + " palms remain seated through camera rotation, turn and focus",
    () => {
      const { w } = prepare(id);
      for (const aim of [false, true]) {
        for (let i = 0; i < 24; i++)
          w.update(1 / 60, { aim, turn: 0.35, lean: 0.5 });
        for (const [i, limb] of w.photoHands.limbs.entries()) {
          const p = position(limb.anchor);
          close(p.distanceTo(position(w.palms[i])), 0, 0.003);
          close(position(limb.upper).distanceTo(position(limb.elbow)), limb.a);
          close(position(limb.elbow).distanceTo(position(limb.wrist)), limb.b);
          w.update(0, { aim, turn: 0.35, lean: 0.5 });
          close(p.distanceTo(position(limb.anchor)), 0);
        }
      }
    },
  );
}
test("shotgun inventory, visible shell, hand lift and sound share a clock, including interruption", () => {
  const { w, events } = prepare("shotgun");
  w.mag.ammo = 0;
  assert.ok(w.reload());
  w.update(0.65);
  assert.ok(w.shellProp.visible);
  assert.ok(reloadPose(w.mag.plan).lift > 0.9);
  assert.equal(w.fire(), false);
  w.update(0.06);
  assert.equal(w.mag.ammo, 1);
  assert.equal(w.shellProp.visible, false);
  w.update(0.48);
  assert.equal(w.mag.ammo, 2);
  assert.ok(w.fire());
  assert.equal(w.mag.plan, null);
  w.update(0.2);
  assert.equal(w.mag.ammo, 1);
  assert.equal(w.mag.reserve, 22);
  assert.equal(events.filter((e) => e === "insert").length, 2);
  assert.equal(w.recover, 0);
});
test("a long reload frame crosses each sound marker once", () => {
  const { w, events } = prepare("carbine");
  w.mag.ammo = 4;
  w.reload();
  w.update(3);
  w.update(0.12);
  assert.deepEqual(events, ["fabric", "release", "fabric", "catch", "settle"]);
  assert.equal(w.mag.ammo, 30);
});
test("swapping while moving cannot duplicate ammunition or skip the draw", () => {
  const { w } = prepare("pistol");
  w.mag.ammo = 3;
  w.swap("carbine");
  assert.equal(w.fire(), false);
  w.update(0.17);
  assert.equal(w.id, "carbine");
  assert.equal(w.fire(), false);
  w.update(0.4);
  w.swap("pistol");
  w.update(0.2);
  w.update(0.4);
  assert.equal(w.mag.ammo, 3);
  assert.ok(w.fire());
});
test("case, door, visor, collection and barrier gestures commit once and freeze on pause", () => {
  const { w } = prepare("pistol");
  for (const [kind, timing] of Object.entries(gestures)) {
    let called = 0;
    w.interact(kind, null, () => called++);
    w.update(timing.contact - 0.01);
    w.update(0);
    assert.equal(called, 0);
    assert.ok(w.hands.visible);
    assert.equal(w.fire(), false);
    w.update(0.02);
    w.update(1);
    assert.equal(called, 1);
    assert.equal(w.reach, null);
  }
});
test("the stowed model leaves the case when the hands return", () => {
  for (const id of ["pistol", "shotgun", "carbine"]) {
    const { w } = prepare(id);
    w.holster();
    w.update(1);
    w.stow({ group: new Group() });
    assert.ok(w.caseProp);
    w.interact("case", null, () => (w.drawn = true));
    w.update(0.41);
    assert.ok(w.hands.visible);
    assert.ok(w.caseProp);
    w.update(0.5);
    assert.equal(w.caseProp, null);
    w.update(0.3);
    assert.equal(w.hands.visible, id !== "pistol");
  }
});
test("footfalls follow actual travel and stop at a wall", () => {
  globalThis.matchMedia = () => ({ matches: false });
  const world = {
    move(p, x, z) {
      p.x += x;
      p.z += z;
    },
    blocked: () => false,
  };
  const p = new Player(new PerspectiveCamera(), world);
  p.place({ spawn: new Vector3() });
  let count = 0;
  const walk = () => {
    for (let i = 0; i < 60; i++) {
      p.update(1 / 60, new Set(["KeyW"]));
      if (p.footfall) count++;
    }
  };
  walk();
  assert.ok(count >= 2 && count <= 3);
  world.move = () => {};
  count = 0;
  walk();
  assert.equal(count, 0);
});
test("procedural impact tails are finite, bounded and decay to silence", () => {
  for (const id of ["marker", "pistol", "carbine", "shotgun"]) {
    const pcm = reportPCM(id);
    assert.ok(pcm.every((x) => Math.abs(x) <= 1));
    assert.ok(pcm.some((x) => Math.abs(x) > 0.3));
    assert.ok(Math.abs(pcm.at(-1)) < 0.001);
  }
});

test("glove contact stays fixed relative to the animated art across recoil, cycling and focus", () => {
  for (const id of ["carbine", "shotgun"]) {
    const { w } = prepare(id);
    const sample = () => {
      const rig = w.photoHands;
      const near = w.parts.Pump?.part ?? w.gun;
      return [
        near.worldToLocal(position(rig.bones.get("L_thumb4_07"))),
        near.worldToLocal(position(rig.bones.get("L_middle4_015"))),
        w.gun.worldToLocal(position(rig.bones.get("R_pink4_049"))),
      ];
    };
    const held = sample();
    assert.ok(w.fire());
    for (let i = 0; i < 40; i++) {
      w.update(1 / 60, { turn: 0.55, aim: i > 6, lean: 0.4 });
      sample().forEach((v, j) => close(v.distanceTo(held[j]), 0, 0.0005));
    }
    w.reload();
    w.update(0.42);
    w.update(3.1);
    sample().forEach((v, j) => close(v.distanceTo(held[j]), 0, 0.0005));
  }
});
test("flash aligns with the first frame and the haze stays behind when turning", () => {
  for (const id of ["pistol", "carbine", "shotgun"]) {
    const { w } = prepare(id);
    assert.ok(w.fire());
    w.update(1 / 30);
    assert.ok(w.muzzle.intensity > 0 && w.discharge.card.visible);
    close(w.discharge.origin.distanceTo(position(w.muzzle)), 0);
    const at = position(w.discharge.card);
    w.camera.rotation.y += 0.32;
    w.update(0.09);
    assert.equal(w.muzzle.intensity, 0);
    assert.ok(position(w.discharge.card).distanceTo(at) < 0.04);
    w.update(1);
    assert.ok(!w.discharge.card.visible);
    assert.ok(w.fire());
    w.update(0.016, { reduced: true });
    assert.ok(!w.discharge.card.visible);
    assert.equal(w.muzzle.intensity, 0);
  }
});
test("stereo centre is stable, reflections differ and repeated takes vary", () => {
  for (const id of ["pistol", "carbine", "shotgun"]) {
    const l = reportPCM(id),
      r = reportPCM(id, 22050, 0, 1);
    assert.deepEqual(l.subarray(0, 180), r.subarray(0, 180));
    assert.ok(l.some((v, i) => Math.abs(v - r[i]) > 0.08));
    assert.notEqual(l[71], reportPCM(id, 22050, 1)[71]);
    assert.ok(reportPCM(id, 22050, 0, 0, "hall").length > l.length);
    assert.ok(reportPCM(id, 22050, 0, 0, "street").length < l.length);
  }
});

test("the glove lands at the van latch and the camera stays braced as the door travels", () => {
  const { w } = prepare("pistol"),
    camera = w.camera;
  const previous = globalThis.matchMedia;
  globalThis.matchMedia = () => ({ matches: false });
  try {
    const p = new Player(camera, { move() {}, blocked: () => false });
    p.place({ spawn: new Vector3(0, 0, 7), pitch: -0.28 });
    const handle = new Vector3(-0.14, 0.997, 5.942);
    w.interact("door", () => handle);
    for (let frame = 0; frame < 19; frame++) {
      p.update(1 / 60, new Set());
      w.advanceGesture(1 / 60);
      p.reach(w.reach);
      w.update(1 / 60, { gestureAdvanced: true });
    }
    const palm = position(w.photoHands.limbs[0].anchor);
    assert.ok(palm.distanceTo(handle) < 0.05);
    const braced = camera.position.clone();
    handle.z -= 0.45;
    p.update(1 / 60, new Set());
    p.reach(w.reach);
    assert.ok(camera.position.distanceTo(braced) < 0.009);
    p.world.blocked = (_, z) => z < 6.78;
    p.update(1 / 60, new Set());
    p.reach(w.reach);
    assert.ok(camera.position.z >= 6.78);
    assert.equal(p.pos.z, 7);
  } finally {
    globalThis.matchMedia = previous;
  }
});

test("the player steps into a distant oblique interaction and the palm reaches the latch", () => {
  const previous = globalThis.matchMedia;
  globalThis.matchMedia = () => ({ matches: false });
  try {
    const { w } = prepare("pistol");
    const p = new Player(w.camera, {
      move(pos, x, z) {
        pos.x += x;
        pos.z += z;
      },
      blocked: () => false,
    });
    p.place({ spawn: new Vector3(), pitch: -0.24 });
    const handle = new Vector3(0.54, 1.08, -1.47);
    w.interact("door", () => handle);
    for (let frame = 0; frame < 19; frame++) {
      p.approach(w.reach, 1 / 60);
      p.update(1 / 60, new Set());
      w.advanceGesture(1 / 60, (a) => p.reach(a));
      w.update(1 / 60, { gestureAdvanced: true });
    }
    assert.ok(p.pos.length() > 0.45 && p.pos.length() <= 0.62);
    const error = position(w.photoHands.limbs[0].anchor).distanceTo(handle);
    assert.ok(error < 0.055, "palm error " + error);
  } finally {
    globalThis.matchMedia = previous;
  }
});

test("held fire retains its fractional beat without carrying time into a fresh tap", () => {
  for (const rate of [30, 60, 90, 120, 144]) {
    const mag = new Magazine("carbine");
    assert.ok(mag.fire());
    for (let frame = 1; frame <= rate * 3; frame++) {
      mag.update(1 / rate);
      if (mag.fire(true)) {
        const error = frame / rate - (mag.shot - 1) * mag.weapon.delay;
        assert.ok(
          error >= -1e-7 && error < 1 / rate + 1e-7,
          rate + " Hz drift " + error,
        );
      }
    }
    assert.equal(mag.shot, 24);
    mag.update(1);
    assert.ok(mag.fire());
    assert.equal(mag.cooldown, mag.weapon.delay);
    mag.update(1);
    assert.ok(mag.fire(true));
    assert.ok(mag.cooldown > 0.08);
  }
});

test("early reload waits for recovery and cancels on a switch or gesture", () => {
  for (const id of ["shotgun", "carbine"]) {
    for (const cancel of ["swap", "reach", "holster", null]) {
      const { w } = prepare(id);
      assert.ok(w.fire());
      w.update(0.062);
      assert.ok(w.reload());
      assert.equal(w.mag.plan, null);
      if (cancel === "swap") w.swap("pistol");
      if (cancel === "reach") w.interact("door");
      if (cancel === "holster") w.holster();
      w.update(1);
      assert.equal(w.reloadQueued, false);
      assert.equal(!!w.mag.plan, !cancel);
      if (!cancel) assert.equal(w.mag.ammo, w.mag.weapon.capacity - 1);
    }
  }
});
test("lens-plane spread follows camera rotation, including a sideways view", () => {
  const camera = new PerspectiveCamera();
  for (const id of ["shotgun", "carbine"]) {
    const spec = WEAPONS[id];
    for (let i = 0; i < (spec.pellets ?? 1); i++) {
      const at = () =>
        shotDirection(
          camera.getWorldDirection(new Vector3()),
          camera.quaternion,
          spec,
          i,
          0.4,
          false,
          () => 0.8,
        );
      camera.rotation.set(0, 0, 0);
      const start = at();
      if (id === "shotgun" && i === 0) close(start.z, -1);
      else assert.ok(Math.hypot(start.x, start.y) > 0.001);
      camera.rotation.set(0.32, Math.PI / 2, -0.11, "YXZ");
      close(at().distanceTo(start.applyQuaternion(camera.quaternion)), 0);
    }
  }
});
test("the pump sounds and prop cue survive a dropped frame and pause", () => {
  const { w, events } = prepare("shotgun");
  w.onEject = (id, at) => {
    close(position(w.ejectSocket).distanceTo(at), 0);
    events.push("eject");
  };
  w.fire();
  w.update(cycle.pull + 0.01);
  assert.deepEqual(events, ["shotgun", "slideBack"]);
  const hand = position(w.palms[0]);
  w.update(0);
  close(hand.distanceTo(position(w.palms[0])), 0);
  w.update(0.19);
  w.update(0.2);
  assert.deepEqual(events, ["shotgun", "slideBack", "eject", "slideForward"]);
});
test("gear sounds have distinct bounded attacks and silent ends", () => {
  const sounds = [
    "slideBack",
    "slideForward",
    "insert",
    "catch",
    "release",
    "settle",
  ].map((c) => handlingPCM(c));
  assert.equal(new Set(sounds.map((s) => s[1])).size, sounds.length);
  for (const pcm of sounds) {
    assert.ok(pcm.every((x) => Math.abs(x) <= 1));
    assert.ok(pcm.some((x) => Math.abs(x) > 0.1));
    close(pcm.at(-1), 0);
  }
});
