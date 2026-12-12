import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { World } from "../src/world.js";
import { Impacts, visibleHit } from "../src/impacts.js";
import { Match, findOpponent } from "../src/match.js";
import { contactPCM, roomPCM } from "../src/sound-design.js";
const v = (...a) => new T.Vector3(...a);
function swing(x, z, fps = 60) {
  const world = new World(new T.Scene(), {}),
    d = world.doorway(0, 0);
  world.strikeDoor(d, v(x, 1, 0), v(0, 0, z));
  for (let i = 0; i < fps; i++) world.updateDoors(1 / fps, v(5, 0, 5));
  return d.angle;
}
test("free hinges respond to torque, reverse by side, and damp at different frame rates", () => {
  assert.ok(swing(1, -1) > swing(0.2, -1) * 3);
  assert.ok(swing(1, 1) < 0);
  assert.ok(Math.abs(swing(0.8, -1, 30) - swing(0.8, -1, 120)) < 0.0001);
  assert.equal(swing(0, 1), 0);
});
test("shot doors cannot sweep through people and a manual interaction retakes control", () => {
  const world = new World(new T.Scene(), {}),
    d = world.doorway(0, 0);
  world.strikeDoor(d, v(1, 1, 0), v(0, 0, -1), 2);
  world.updateDoors(0.5, v(4, 0, 4), [{ pos: v(0.7, 0, -0.45) }]);
  assert.ok(d.blocked && d.angle < 0.5);
  world.toggle(d, v(4, 0, 4));
  assert.equal(d.free, false);
  assert.equal(d.velocity, 0);
});
test("door marks follow the rotating leaf and invisible broken objects cannot intercept hits", () => {
  const scene = new T.Scene(),
    world = new World(scene, {}),
    d = world.doorway(0, 0);
  const fake = world.box(0.65, 1.42, 0.5, 0.1, 0.1, 0.1, "#fafafa");
  fake.visible = false;
  world.root.updateMatrixWorld(true);
  const ray = new T.Raycaster(v(0.65, 1.42, 2), v(0, 0, -1)),
    hit = visibleHit(ray, world);
  const effects = new Impacts(scene);
  effects.strike(
    hit,
    ray.ray.direction,
    1,
    world,
    { strike: () => false },
    { surface() {} },
  );
  const mark = effects.marks[0];
  assert.equal(mark.parent, d.pivot);
  const before = mark.getWorldPosition(v());
  world.updateDoors(0.33, v(6, 0, 3));
  assert.ok(mark.getWorldPosition(v()).distanceTo(before) > 0.18);
  effects.reset();
  assert.equal(mark.parent, null);
});
test("casings are bounded, fall under gravity and sound on first contact", () => {
  const fx = new Impacts(new T.Scene()),
    world = { boxes: [], doors: [] };
  for (let i = 0; i < 35; i++)
    fx.eject("pistol", v(0, 1, 0), new T.Quaternion());
  let sounds = 0;
  for (let i = 0; i < 175; i++)
    fx.update(1 / 60, world, {
      surface() {
        sounds++;
      },
    });
  assert.equal(sounds, 32);
  assert.equal(fx.brass.count, 32);
  assert.ok(fx.casings.every((c) => c.p.y < 0.02));
});
test("the bot free for all scores opponents independently and locks the first winner", () => {
  const match = new Match(2);
  match.point("Crow");
  match.point("You");
  match.point("Crow");
  match.point("You");
  assert.equal(match.winner, "Crow");
  assert.equal(match.table[0][1], 2);
  assert.equal(match.scores.get("You"), 1);
  const a = { kind: "bot", pos: v(1, 0, 1) },
    b = { kind: "bot", pos: v(2, 0, 1) };
  assert.equal(
    findOpponent(a, [a, b], v(5, 0, 5), { sightClear: () => true }),
    b,
  );
  b.dead = true;
  assert.equal(findOpponent(a, [a, b], null, { sightClear: () => true }), null);
});
test("room tone and surface impacts are distinct and bounded with quiet endings", () => {
  const samples = [
    roomPCM(124),
    ...["bot", "wood", "metal", "plaster", "case", "body"].map((k) =>
      contactPCM(k),
    ),
  ];
  for (const pcm of samples) {
    assert.ok(pcm.every((n) => Math.abs(n) <= 1));
    assert.ok(Math.abs(pcm.at(-1)) < 0.001);
  }
  assert.equal(new Set(samples.map((p) => p[500])).size, samples.length);
});
