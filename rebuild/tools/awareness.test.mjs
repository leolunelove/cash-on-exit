import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {
  NoiseField,
  audibleScore,
  crossesDoor,
  newAwareness,
  seesPlayer,
  updateAwareness,
} from "../src/awareness.js";
import { World } from "../src/world.js";
import { Player } from "../src/camera.js";
const at = (x, z) => ({ x, z });
const update = (b, dt, extra = {}) =>
  updateAwareness(b, dt, {
    position: at(0, 0),
    heading: 0,
    player: at(3, 4),
    visible: false,
    ...extra,
  });

test("silent concealed players do not provide a target or tracking information", () => {
  const b = newAwareness(at(0, 0));
  for (let i = 0; i < 100; i++) update(b, 0.1, { player: at(i / 10, 4) });
  assert.equal(b.state, "idle");
  assert.equal(b.target, null);
  assert.equal(seesPlayer(at(0, 0), 0, at(0, -3), true), false);
  assert.equal(seesPlayer(at(0, 0), 0, at(0, 3), false), false);
  assert.equal(seesPlayer(at(0, 0), 0, at(0, 3), true), true);
});
test("a sound stores a snapshot; moving quietly afterwards does not move the investigation target", () => {
  const sounds = new NoiseField(),
    origin = at(3, 0),
    b = newAwareness(at(0, 0));
  sounds.emit("pistol", origin);
  origin.x = 9;
  update(b, 0.1, { events: sounds.events });
  assert.equal(b.state, "investigate");
  assert.deepEqual(b.target, at(3, 0));
  for (let i = 0; i < 20; i++)
    update(b, 0.1, { player: at(-i, 5), events: sounds.events });
  assert.deepEqual(b.target, at(3, 0));
  assert.ok(b.reaction === 0);
});
test("footstep paces have materially different reach and a wall can hide quiet movement", () => {
  const n = new NoiseField(),
    origin = at(0, 0),
    listener = at(4, 0);
  const quiet = n.emit("quiet", origin),
    walk = n.emit("walk", origin),
    run = n.emit("sprint", origin),
    shot = n.emit("shotgun", origin);
  assert.equal(audibleScore(quiet, listener), 0);
  assert.ok(audibleScore(walk, listener) > 0.12);
  assert.ok(audibleScore(run, listener) > audibleScore(walk, listener) * 3);
  assert.ok(audibleScore(shot, at(15, 0)) > 0.12);
  assert.equal(audibleScore(walk, listener, 0.56), 0);
});
test("walls and actual rotated door leaves block sight and muffle hearing", () => {
  const w = new World(new THREE.Scene(), {}),
    a = at(0.5, -2),
    b = at(0.5, 2);
  w.doors = [{ x: 0, z: 0, width: 1.12, angle: 0, base: 0, open: false }];
  assert.equal(crossesDoor(a, b, w.doors[0]), true);
  assert.equal(w.sightClear(a, b), false);
  assert.equal(w.soundTransmission(a, b), 0.65);
  assert.equal(w.navigationBlocked(0.5, 0), false);
  assert.equal(w.blocked(0.5, 0), true);
  w.doors[0].angle = Math.PI / 2;
  w.doors[0].open = true;
  assert.equal(w.sightClear(a, b), true);
  assert.equal(w.soundTransmission(a, b), 1);
  w.boxes = [{ x: 0.5, z: 0, w: 2, d: 0.15, minY: 0, maxY: 2.7 }];
  assert.equal(w.sightClear(a, b), false);
  assert.equal(w.soundTransmission(a, b), 0.56);
  assert.equal(w.navigationBlocked(0.5, 0), true);
});
test("sight refreshes last known position, then pursuit searches the old location instead of the hidden player", () => {
  const b = newAwareness(at(0, 0));
  update(b, 0.24, { visible: true, player: at(0, 4) });
  assert.equal(b.state, "chase");
  assert.deepEqual(b.target, at(0, 4));
  for (let i = 0; i < 28; i++) update(b, 0.1, { player: at(8, 8) });
  assert.equal(b.state, "investigate");
  assert.deepEqual(b.target, at(0, 4));
  update(b, 0.1, { position: at(0, 4), player: at(8, 8) });
  assert.equal(b.state, "search");
  for (let i = 0; i < 70; i++)
    update(b, 0.1, { position: at(0, 4), player: at(8, 8) });
  assert.equal(b.state, "idle");
  assert.equal(b.target, null);
});
test("a new loud lure redirects a concealed search but cannot distract from a visible person", () => {
  const b = newAwareness(at(0, 0)),
    n = new NoiseField();
  update(b, 0.24, { visible: true });
  const seen = { ...b.target };
  n.emit("shotgun", at(-3, 0));
  update(b, 0.1, { visible: true, events: n.events });
  assert.deepEqual(b.target, seen);
  for (let i = 0; i < 30; i++) update(b, 0.1);
  n.emit("door", at(-2, 0));
  update(b, 0.1, { events: n.events });
  assert.equal(b.state, "investigate");
  assert.deepEqual(b.target, at(-2, 0));
});
test("fresh loud sounds win over faint steps; expired sounds and self-made doors do not retrigger", () => {
  const n = new NoiseField(),
    b = newAwareness(at(0, 0));
  n.emit("shotgun", at(3, 0));
  update(b, 0.1, { events: n.events, owner: 7 });
  n.emit("quiet", at(0, 1));
  update(b, 0.1, { events: n.events, owner: 7 });
  assert.deepEqual(b.target, at(3, 0));
  n.emit("door", at(-1, 0), 7);
  update(b, 0.1, { events: n.events, owner: 7 });
  assert.deepEqual(b.target, at(3, 0));
  n.update(2);
  assert.equal(n.events.length, 0);
  n.emit("door", at(2, 2));
  n.clear();
  assert.equal(n.events.length, 0);
});
test("quiet walking slows actual movement, and pushing a wall produces no travelled speed", () => {
  globalThis.matchMedia = () => ({ matches: false });
  const world = {
      blocked: () => false,
      move(p, x, z) {
        p.x += x;
        p.z += z;
      },
    },
    p = new Player(new THREE.PerspectiveCamera(), world);
  for (let i = 0; i < 30; i++) p.update(0.02, new Set(["KeyW", "ControlLeft"]));
  assert.ok(p.speed > 0.7 && p.speed < 0.8);
  assert.equal(p.quiet, true);
  const quiet = p.speed;
  for (let i = 0; i < 30; i++) p.update(0.02, new Set(["KeyW", "ShiftLeft"]));
  assert.ok(p.speed > quiet * 3);
  world.move = () => {};
  p.update(0.02, new Set(["KeyW", "ShiftLeft"]));
  assert.equal(p.speed, 0);
});
