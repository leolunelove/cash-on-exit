import test from "node:test";
import assert from "node:assert/strict";
import {
  Object3D,
  Vector3 as V,
  Vector4,
  PerspectiveCamera,
  Color,
} from "three";
import { animateBoards, loosen, detached, refit } from "../src/barricades.js";
import { World } from "../src/world.js";
import { Distractions } from "../src/distractions.js";
import { launchBody, stepBody, sweepObject } from "../src/throw-physics.js";
import { beamPower, updateReflections } from "../src/practicals.js";

function breach(hz, seconds = 3) {
  const plank = new Object3D();
  plank.scale.set(1.916, 0.205, 0.075);
  plank.position.set(0, 1.47, 0.19);
  plank.rotateZ(0.112);
  const w = {
    x: 0,
    z: 0,
    spawn: new V(0, 0, 0.839),
    progress: 0,
    boards: [plank],
  };
  loosen(w, plank);
  let hits = 0;
  for (let i = 0; i < hz * seconds; i++) animateBoards(w, 1 / hz, () => hits++);
  return { plank, w, hits, b: plank.userData.plank };
}
test("planks hang by one nail then keep their length through impact at 30 and 120 Hz", () => {
  const early = breach(120, 0.1);
  assert.ok(early.b.ends[0].nail);
  assert.ok(early.b.ends[1].p.z > 0.3);
  const slow = breach(30),
    fast = breach(120);
  for (const { b, hits, plank } of [slow, fast]) {
    assert.ok(b.resting);
    assert.equal(hits, 1);
    assert.ok(Math.abs(b.ends[0].p.distanceTo(b.ends[1].p) - 1.916) < 0.001);
    assert.ok(Math.abs(plank.position.y - 0.0395) < 0.001);
  }
  assert.ok(slow.plank.position.distanceTo(fast.plank.position) < 1e-6);
});
test("a cancelled lift falls again and a complete lift can only commit once", () => {
  const { plank, w, b } = breach(60);
  w.progress = 0.235;
  animateBoards(w, 0.016);
  const lifted = plank.position.clone();
  assert.ok(lifted.y > 0.45);
  w.progress = 0;
  animateBoards(w, 0.016);
  assert.ok(plank.position.distanceTo(lifted) < 0.03);
  for (let i = 0; i < 200; i++) animateBoards(w, 1 / 60);
  assert.ok(b.resting && detached(plank));
  assert.ok(
    Math.abs(new V(0, 0, 1).applyQuaternion(plank.quaternion).y) > 0.98,
  );
  assert.ok(refit(plank));
  assert.ok(
    plank.position.equals(b.origin) && plank.quaternion.equals(b.rotation),
  );
  assert.equal(refit(plank), false);
});
const door = () => ({
  id: "van",
  x: 0,
  z: 0,
  width: 1,
  base: 0,
  target: 1.45,
  angle: 0,
  velocity: 0,
  latchTime: 0.235,
  lever: new Object3D(),
  pivot: new Object3D(),
});
function swing(hz, people = []) {
  const d = door();
  for (let i = 0; i < hz / 2; i++)
    World.prototype.updateDoors.call(
      { items: [], doors: [d] },
      1 / hz,
      new V(3, 0, 2),
      people,
    );
  return d;
}
test("van door motion with a latch delay agrees across frame rates", () => {
  assert.ok(Math.abs(swing(30).angle - swing(120).angle) < 1e-6);
  assert.ok(swing(60, [{ pos: new V(0.7, 0, -0.4) }]).blocked);
});
test("the swept door wakes a resting body only on contact", () => {
  const prop = (x) => ({
    dead: true,
    collapse: {
      time: 2,
      body: {
        asleep: true,
        culled: true,
        points: [{ pos: new V(x, 0.11, -0.4), radius: 0.11 }],
      },
    },
  });
  const near = prop(0.65),
    far = prop(1.9);
  swing(60, [near, far]);
  assert.ok(!near.collapse.body.asleep && !near.collapse.body.culled);
  assert.ok(far.collapse.body.asleep);
});
function floorTin() {
  const item = { mesh: new Object3D(), kind: "can", state: "loose" };
  const sounds = [];
  const sim = Object.assign(Object.create(Distractions.prototype), {
    items: [item],
    sound: {},
    world: { sightClear: () => true, doors: [] },
    emit: (kind) => sounds.push(kind),
  });
  return { sim, sounds, item };
}
test("sprinting and door contact make a loose tin audible, slow movement does not", () => {
  const { sim, item, sounds } = floorTin();
  sim.brushPast(new V(), 0.016);
  sim.brushPast(new V(0.02, 0, 0), 0.016);
  assert.equal(item.state, "loose");
  sim.brushPast(new V(0.07, 0, 0), 0.016);
  assert.deepEqual(sounds, ["clatter"]);
  assert.ok(item.body.velocity.x > 0);
  const other = floorTin();
  other.item.mesh.position.set(0.84, 0.032, -0.2);
  other.sim.world.doors = [{ ...door(), previousAngle: 0, angle: 0.23 }];
  other.sim.brushDoors(0.05);
  assert.deepEqual(other.sounds, ["clatter"]);
  assert.ok(other.item.body.velocity.z < 0);
});
test("thrown objects land at the same location independently of display refresh", () => {
  function run(hz) {
    const can = launchBody("can", new V(0, 1, 0), new V(2, 1, 0));
    for (let i = 0; i < 4 * hz; i++)
      stepBody(can, 1 / hz, (...args) =>
        sweepObject({ doors: [], boxes: [] }, ...args),
      );
    assert.ok(can.sleeping);
    return can.position;
  }
  assert.ok(run(30).distanceTo(run(144)) < 0.000001);
});
test("a hard glass impact is not lost during a smaller impact's audio cooldown", () => {
  const bottle = launchBody("bottle", new V(0, 0.074, 0), new V(0, -4, 0));
  bottle.cooldown = 0.15;
  const [event] = stepBody(bottle, 1 / 60, (...args) =>
    sweepObject({ doors: [], boxes: [] }, ...args),
  );
  assert.ok(bottle.broken && event.broken);
});
test("beam rolls back on a nearby face but ignores people outside the cone", () => {
  const camera = new PerspectiveCamera(),
    sample = new V(),
    power = (x, z) => beamPower(camera, [{ pos: new V(x, 0, z) }], sample);
  camera.position.y = 1.48;
  assert.ok(power(0, -0.7) < power(0, -2));
  assert.equal(power(0, 0.65), power(4, -0.7));
});
test("broken tubes stop reflecting in the same update", () => {
  const lamp = {
    tube: new Object3D(),
    position: new V(0, 2, -2),
    color: new Color(),
    intensity: 2,
  };
  const surface = {
    locations: Array.from({ length: 6 }, () => new Vector4()),
    radiance: [new Color()],
    street: false,
  };
  const world = { lights: [lamp], polished: [surface] };
  updateReflections(world);
  assert.ok(surface.locations[0].w > 0);
  lamp.broken = true;
  updateReflections(world);
  assert.equal(surface.locations[0].w, 0);
});
