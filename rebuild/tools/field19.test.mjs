import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { Visor, danger } from "../src/visor.js";
import { Headlight } from "../src/headlight.js";
import { Spray, pattern } from "../src/spray.js";
import { dress, followBody } from "../src/drape.js";
import { wrapGlove } from "../src/contact.js";
import { OperatorRig } from "../src/operator-rig.js";
import { loadPistolFixture } from "../../tools/pistol-fixture.mjs";

test("only an immediate infected threat pulls the visor down", () => {
  const v = new T.Vector3(),
    a = {
      pos: new T.Vector3(1, 0, 1),
      kind: "infected",
      awareness: { visible: false },
    };
  assert.equal(danger([a], v), false);
  a.awareness.visible = true;
  assert.equal(danger([a], v), true);
  assert.equal(
    danger(
      [
        { ...a, dead: true },
        { ...a, kind: "contact" },
      ],
      v,
    ),
    false,
  );
  a.pos.z = -6;
  assert.equal(danger([a], v), false);
  a.pos.z = 1;
  a.awareness.visible = false;
  a.swing = {};
  assert.equal(danger([a], v), true);
});
test("visor can reverse without snapping or double-latching, and respects reduced motion", () => {
  const visor = new Visor(),
    sounds = [],
    sound = { gear: (id) => sounds.push(id) };
  visor.set(true, sound, false);
  visor.update(0.25, sound);
  const half = visor.position;
  assert.ok(half > 0 && half < 1);
  visor.set(false, sound, false);
  visor.update(0.04, sound);
  assert.equal(half, visor.position);
  visor.set(true, sound, false, true);
  for (let i = 0; i < 25; i++) visor.update(1 / 60, sound);
  assert.equal(visor.gesture, null);
  assert.equal(visor.position, 1);
  assert.equal(sounds.filter((s) => s === "visor").length, 1);
  visor.set(false, sound, true);
  assert.equal(visor.position, 0);
  assert.equal(visor.gesture, null);
  visor.reset();
  assert.equal(visor.ready, false);
});
test("headlight toggles and fades with a constant light and projector count", () => {
  const c = new T.PerspectiveCamera(),
    h = new Headlight(c),
    map = h.lamp.map;
  const player = { reduced: false, shutterYaw: 0, shutterPitch: 0, chest: 0 };
  h.switch();
  h.update(0.046, player, []);
  assert.ok(h.glint > 0 && h.lamp.intensity > 0 && h.lamp.shadow.autoUpdate);
  h.switch();
  h.update(0.1, player, []);
  assert.equal(h.lamp.intensity, 0);
  assert.equal(h.lamp.shadow.autoUpdate, false);
  assert.ok(
    h.lamp.visible && h.lamp.map === map && c.children.includes(h.lamp),
  );
  player.reduced = true;
  h.switch();
  h.update(0.05, player, []);
  assert.equal(h.glint, 0);
});
const bead = (p, v) => ({
  p,
  v,
  age: 0,
  print: true,
  color: new T.Color(1, 0, 0),
  size: 0.008,
});
const mark = (s) => {
  const m = new T.Matrix4();
  s.marks.getMatrixAt(0, m);
  return new T.Vector3().setFromMatrixPosition(m);
};
test("marks sit on the surface and follow a rotating door pivot", () => {
  const s = new Spray(new T.Scene()),
    world = { boxes: [], doors: [] };
  s.active.push(bead(new T.Vector3(0, 0.021, 0), new T.Vector3(0, -3, 0)));
  s.update(1 / 30, world);
  assert.ok(Math.abs(mark(s).y - 0.003) < 1e-6);
  s.reset();
  const pivot = new T.Group();
  world.doors.push({ x: 0, z: 0, width: 1, angle: 0, pivot });
  s.active.push(bead(new T.Vector3(0.7, 1, 0.1), new T.Vector3(0, 0, -4)));
  s.update(1 / 30, world);
  const point = mark(s);
  assert.ok(Math.abs(point.z - 0.058) < 1e-6);
  pivot.rotation.y = 0.98;
  world.doors[0].angle = 0.98;
  s.update(0.1, world);
  assert.ok(mark(s).distanceTo(point.applyMatrix4(pivot.matrixWorld)) < 1e-5);
  s.reset();
  assert.equal(s.stains.length, 0);
  assert.equal(s.marks.count, 0);
});
test("impact styles fall off over distance and recycle both instance pools", () => {
  const s = new Spray(new T.Scene()),
    p = new T.Vector3(),
    axis = new T.Vector3(0, 1, 0);
  for (const id of ["pistol", "carbine", "shotgun", "marker"]) {
    const far = pattern(id, 12),
      near = pattern(id, 0.6);
    assert.ok(far.size < near.size && far.count < near.count);
    for (let i = 0; i < 12; i++) s.burst(p, axis, id, 0.6);
  }
  assert.ok(pattern("carbine", 1).angle < pattern("shotgun", 1).angle);
  assert.equal(s.active.length, s.drops.instanceMatrix.count);
  for (let i = 0; i < 250; i++) s.stamp(p, axis, bead(p, p));
  assert.equal(s.marks.count, s.marks.instanceMatrix.count);
});
test("garment folds settle at rest across a long frame", () => {
  const actor = {
    id: 7,
    phase: 1,
    visual: new T.Group(),
    root: new T.Group(),
    bones: new Map(),
  };
  dress(actor);
  actor.root.rotation.y = 1;
  followBody(actor, 0.16, 2);
  assert.ok(Math.abs(actor.drape.motion.x) > 0.01);
  actor.dead = true;
  for (let i = 0; i < 90; i++) followBody(actor, 1 / 30, 0);
  assert.ok(actor.drape.motion.length() < 0.001);
});
test("glove closure is repeatable and preserves the palm on the loaded arm rig", async () => {
  const f = (await loadPistolFixture())(),
    parent = new T.Group();
  const rig = new OperatorRig(
    parent,
    { scene: f.model, animations: f.animations },
    true,
  );
  parent.rotation.set(0.16, 1.4, -0.1);
  const targets = rig.limbs.map((_, i) => {
    const t = new T.Object3D();
    parent.add(t);
    t.position.set(i ? 0 : -0.04, 0.02, i ? 0 : -0.32);
    return t;
  });
  parent.updateMatrixWorld(true);
  rig.pose(targets);
  for (const [kind, i] of [
    ["case", 0],
    ["door", 0],
    ["bottle", 1],
    ["can", 1],
  ]) {
    const arm = rig.limbs[i],
      at = arm.anchor.getWorldPosition(new T.Vector3());
    wrapGlove(rig, kind, targets[i].quaternion, 1);
    const pose = rig.contactPoses.get(kind);
    assert.ok(pose.length >= 10);
    const first = pose.map((p) => p.bone.quaternion.clone());
    wrapGlove(rig, kind, targets[i].quaternion, 1);
    assert.ok(
      arm.anchor.getWorldPosition(new T.Vector3()).distanceTo(at) < 1e-6,
    );
    pose.forEach(({ bone }, j) =>
      assert.ok(Math.abs(first[j].dot(bone.quaternion) - 1) < 1e-6),
    );
  }
});
