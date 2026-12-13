import test from "node:test";
import assert from "node:assert/strict";
import { Vector3, Color, Group } from "three";
import { Session, JOBS } from "../src/state.js";
import { returnRoute, updateReturn, rollOut } from "../src/extraction.js";
import { World } from "../src/world.js";

function ride() {
  const s = new Session();
  s.begin(JOBS[0]);
  s.phase = "inside";
  s.complete = true;
  const player = { pos: new Vector3(-1, 0, 7), speed: 0, bump() {} };
  const world = new World(new Group(), {});
  world.street = { park: -1 };
  world.doorway(-2.12, 5.85, "z", 2.24, "van");
  world.cargo = world.doors;
  world.cabin = { powerLevel: 7, tube: { material: {} }, color: new Color() };
  world.tailLights = {};
  world.parcel = { group: new Group() };
  const people = [];
  const sound = { gear() {}, door() {}, tone() {}, latch() {}, noise() {} };
  const weapon = {
    drawn: true,
    holster() {
      this.drawn = false;
    },
  };
  const tick = (held = true, dt = 1 / 60) => {
    world.updateDoors(dt, player.pos, people);
    s.route = returnRoute(world, player.pos, people);
    return updateReturn(s, world, held, dt, player, sound, weapon);
  };
  return { s, world, people, player, weapon, tick };
}

test("the entrance and the kerb are not extraction points, even with the case", () => {
  const { s, world, player, tick } = ride();
  for (const [x, z, stage] of [
    [0, -1, "exit"],
    [0, 0.3, "open"],
    [-1, 6.14, "open"],
    [0.23, 7, "open"],
  ]) {
    player.pos.set(x, 0, z);
    for (let i = 0; i < 150; i++) assert.equal(tick(), false);
    assert.equal(s.route.stage, stage);
    assert.equal(s.extraction, 0);
    assert.equal(s.payout, 0);
  }
  assert.equal(s.route.destination.x, world.street.park);
});
test("reopening from outside, interrupted holds and one payment after both leaves seat", () => {
  const { world, player, s, tick, weapon } = ride();
  world.toggle(world.cargo[0], new Vector3(-1, 0, 4));
  for (let i = 0; i < 60; i++) tick(false);
  assert.ok(world.cargo[0].angle > 1.4 && world.cargo[1].angle < Math.PI - 1.4);
  for (let i = 0; i < 60; i++) tick();
  assert.equal(world.parcel.group.visible, true);
  assert.equal(weapon.drawn, false);
  tick(false);
  assert.ok(world.cargo.every((d) => d.open));
  assert.equal(world.parcel.group.visible, false);
  assert.equal(weapon.drawn, true);
  assert.equal(s.extraction, 0);
  for (let i = 0; i < 42; i++) tick();
  player.speed = 1;
  tick();
  assert.equal(s.extraction, 0);
  player.speed = 0;
  let paid = 0;
  for (let i = 0; i < 280; i++)
    if (tick()) {
      paid++;
      assert.ok(s.route.sealed);
      assert.ok(s.payout >= s.job.fee);
    }
  assert.equal(paid, 1);
});
test("a blocked swing, a live intruder, and an unlatched panel prevent departure", () => {
  const { player, s, people, world, tick } = ride();
  const a = { kind: "infected", pos: player.pos.clone() };
  people.push(a);
  for (let i = 0; i < 150; i++) tick();
  assert.equal(s.route.stage, "occupied");
  a.dead = true;
  assert.equal(returnRoute(world, player.pos, people).stage, "aboard");
  const door = world.cargo[0];
  door.blocked = true;
  assert.equal(returnRoute(world, player.pos, people).stage, "blocked");
  door.blocked = false;
  assert.equal(s.extract(17, true, true, false), false);
  assert.equal(s.extraction, 1.1);
  s.hit(100);
  assert.equal(tick(), false);
  assert.equal(s.payout, 0);
});
test("the departure carries every fixture with the camera and respects reduced motion", () => {
  for (const reduced of [false, true]) {
    const { world, s } = ride(),
      cam = new Group(),
      fixture = new Group();
    fixture.position.z = 3;
    fixture.matrixAutoUpdate = false;
    fixture.updateMatrix();
    world.vehicle = [fixture];
    for (let i = 0; i < 90; i++) rollOut(s, world, cam, 1 / 60, reduced);
    assert.ok(
      Math.abs(fixture.matrix.elements[14] - cam.position.z - 3) < 1e-8,
    );
    assert.equal(cam.position.z, world.parcel.group.position.z);
    assert.ok(reduced ? cam.position.z === 0 : cam.position.z > 3);
  }
});
