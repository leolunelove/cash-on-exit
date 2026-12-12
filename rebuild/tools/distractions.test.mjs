import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {
  launchBody,
  stepBody,
  sweepObject,
  THROWABLES,
} from "../src/throw-physics.js";
import { impactPCM } from "../src/sound-design.js";
import { NoiseField, newAwareness, updateAwareness } from "../src/awareness.js";
import { Distractions } from "../src/distractions.js";
import { loadPistolFixture } from "../../tools/pistol-fixture.mjs";
const vec = (x, y, z) => new THREE.Vector3(x, y, z);
const world = () => ({
  root: new THREE.Group(),
  mode: "arena",
  boxes: [],
  doors: [],
  blocked() {
    return false;
  },
  sightClear() {
    return true;
  },
});
const step = (w, b, dt) =>
  stepBody(b, dt, (a, z, r) => sweepObject(w, a, z, r));
test("fast glass hits a thin wall at the near face and shatters once, never tunnels through", () => {
  const w = world();
  w.boxes.push({ x: 0, z: -1, w: 5, d: 0.08, minY: 0, maxY: 3 });
  const b = launchBody("bottle", vec(0, 1.4, 0), vec(0, 0, -38));
  const hits = step(w, b, 0.16);
  assert.equal(b.broken, true);
  assert.equal(hits.length, 1);
  assert.ok(b.position.z > -0.9);
  assert.equal(step(w, b, 0.16).length, 0);
});
test("closed and rotated open door leaves collide at their actual positions", () => {
  const w = world();
  w.doors.push({ x: 0, z: 0, width: 1.12, angle: 0 });
  assert.ok(sweepObject(w, vec(0.5, 1, -1), vec(0.5, 1, 1), 0.05));
  w.doors[0].angle = Math.PI / 2;
  assert.equal(sweepObject(w, vec(0.5, 1, -1), vec(0.5, 1, 1), 0.05), null);
  assert.ok(sweepObject(w, vec(-1, 1, -0.5), vec(1, 1, -0.5), 0.05));
});
test("cans bounce and settle, limit impact events and can be launched again", () => {
  const w = world(),
    b = launchBody("can", vec(0, 1.4, 0), vec(2, 1, -5));
  let hits = [];
  for (let i = 0; i < 500; i++) hits.push(...step(w, b, 0.02));
  assert.ok(hits.length >= 2 && hits.length < 14);
  assert.equal(b.sleeping, true);
  assert.equal(b.broken, false);
  assert.ok(b.position.y >= THROWABLES.can.radius - 0.005);
  const next = launchBody("can", b.position, vec(0, 2, 3));
  assert.equal(next.sleeping, false);
  assert.equal(next.contacts, 0);
});
test("an impact lures an infected to the landing point, independent of the concealed thrower", () => {
  const n = new NoiseField(),
    b = newAwareness({ x: 0, z: 0 }),
    land = vec(4, 0.1, 0);
  n.emit("glass", land);
  land.x = 8;
  updateAwareness(b, 0.1, {
    position: { x: 0, z: 0 },
    heading: 0,
    player: { x: -5, z: 3 },
    visible: false,
    events: n.events,
  });
  assert.equal(b.state, "investigate");
  assert.deepEqual(b.target, { x: 4, z: 0 });
  updateAwareness(b, 1, {
    position: { x: 0, z: 0 },
    heading: 0,
    player: { x: -9, z: 3 },
    visible: false,
    events: n.events,
  });
  assert.deepEqual(b.target, { x: 4, z: 0 });
});
test("glass, tin and steel impact palettes are distinct finite signals with quiet endpoints", () => {
  const clips = ["bottle", "can", "nut"].map((k) =>
    impactPCM(k, 6, "concrete", 17),
  );
  assert.notEqual(clips[0].length, clips[1].length);
  for (const pcm of clips) {
    let power = 0;
    for (const n of pcm) {
      assert.ok(Number.isFinite(n) && Math.abs(n) <= 0.86);
      power += n * n;
    }
    assert.ok(power / pcm.length > 0.0001);
    assert.ok(Math.abs(pcm[0]) < 0.001 && Math.abs(pcm.at(-1)) < 0.005);
  }
});
async function system() {
  const f = (await loadPistolFixture())(),
    w = world(),
    camera = new THREE.PerspectiveCamera(100, 16 / 9, 0.04, 80);
  camera.position.set(0, 1.58, 0);
  w.root.add(camera);
  camera.updateMatrixWorld(true);
  const weapon = {
    drawn: true,
    mag: { plan: { inserted: 1 } },
    root: new THREE.Group(),
  };
  const noises = [];
  const s = new Distractions(
    w,
    camera,
    { operator: { scene: f.model, animations: f.animations }, materials: {} },
    weapon,
    { noise() {}, distraction() {} },
    (kind, p) => noises.push({ kind, at: p.clone() }),
  );
  return { s, w, camera, weapon, noises };
}
function tick(s, camera, t, player = vec(0, 0, 0)) {
  camera.position.set(player.x, 1.58, player.z);
  camera.rotation.set(0, 0, 0);
  camera.updateMatrixWorld(true);
  s.update(t, player);
}
test("pickup and throw commit once, preserve ammunition and use independent photographed arms", async () => {
  const { s, camera, weapon, noises } = await system();
  const item = s.add("bottle", 0.3, 0.13, -0.5);
  assert.equal(s.pick(item, vec(0, 0, 0)), true);
  assert.equal(s.pick(item, vec(0, 0, 0)), false);
  assert.equal(weapon.drawn, false);
  assert.equal(weapon.mag.plan, null);
  tick(s, camera, 0.2);
  assert.equal(s.held, null);
  for (let i = 0; i < 40; i++) tick(s, camera, 0.02);
  assert.equal(s.held, item);
  assert.equal(item.state, "held");
  const at = (o) => o.getWorldPosition(new THREE.Vector3());
  for (const l of s.rig.limbs) {
    assert.ok(Math.abs(at(l.upper).distanceTo(at(l.elbow)) - l.a) < 0.00001);
    assert.ok(Math.abs(at(l.elbow).distanceTo(at(l.wrist)) - l.b) < 0.00001);
  }
  assert.equal(s.throw(), true);
  assert.equal(s.throw(), false);
  tick(s, camera, 0.2);
  assert.equal(item.state, "held");
  tick(s, camera, 0.15);
  assert.equal(item.state, "flying");
  assert.equal(s.held, null);
  const body = item.body;
  tick(s, camera, 0.16);
  assert.equal(item.body, body);
  for (let i = 0; i < 30; i++) tick(s, camera, 0.02);
  assert.equal(weapon.drawn, true);
  for (let i = 0; i < 80; i++) tick(s, camera, 0.02);
  assert.equal(noises.length, 1);
  assert.equal(noises[0].kind, "glass");
  assert.ok(
    noises[0].at.distanceTo(vec(0, 0, 0)) > 2,
    "the heard location must be the distant landing point",
  );
  const brain = newAwareness({ x: 0, z: -4 }),
    field = new NoiseField();
  field.emit(noises[0].kind, noises[0].at);
  updateAwareness(brain, 0.1, {
    position: { x: 0, z: -4 },
    heading: 0,
    player: { x: 0, z: 0 },
    visible: false,
    events: field.events,
  });
  assert.deepEqual(brain.target, { x: noises[0].at.x, z: noises[0].at.z });
});
test("release cannot spawn a projectile on the far side of a wall beside the hand", async () => {
  const { s, w, camera } = await system();
  const item = s.add("can", 0, 0.065, -0.4);
  s.held = item;
  item.state = "held";
  s.restoreDrawn = false;
  w.boxes.push({ x: 0, z: -0.27, w: 2, d: 0.08, minY: 0, maxY: 2.7 });
  item.mesh.position.set(0.1, 1.5, -0.7);
  s.release(item);
  assert.ok(item.body.position.z > -0.17);
  tick(s, camera, 0.05);
  assert.ok(item.body.position.z > -0.2);
});
test("paused pickup does not commit, clear cancels ownership, and a set-down remains recoverable", async () => {
  const { s, camera, weapon } = await system();
  const item = s.add("can", 0, 0.065, -0.5);
  s.pick(item, vec(0, 0, 0));
  s.update(1, vec(0, 0, 0), { paused: true });
  assert.equal(s.held, null);
  for (let i = 0; i < 50; i++) tick(s, camera, 0.02);
  assert.equal(s.place(vec(0, 0, 0)), true);
  for (let i = 0; i < 50; i++) tick(s, camera, 0.02);
  assert.equal(item.state, "loose");
  assert.equal(s.held, null);
  assert.equal(weapon.drawn, true);
  assert.ok(item.mesh.position.y < 0.1);
  s.clear();
  assert.equal(s.items.length, 0);
  assert.equal(s.action, null);
  assert.equal(s.handRoot.visible, false);
});
test("an impact breaks loose glass once and gives a tin recoverable momentum", async () => {
  const { s, noises } = await system();
  const origin = vec(0.1, 0.13, -0.5),
    direction = vec(0, 0, -1);
  const bottle = s.add("bottle", ...origin.toArray());
  assert.ok(s.strike(bottle.mesh, origin, direction));
  assert.equal(s.strike(bottle.mesh, origin, direction), false);
  assert.equal(bottle.state, "broken");
  assert.equal(noises.length, 1);
  const can = s.add("can", ...origin.toArray());
  s.strike(can.mesh, origin, direction);
  assert.ok(can.body.velocity.z < 0 && can.body.velocity.y > 0);
  assert.equal(can.state, "flying");
});
