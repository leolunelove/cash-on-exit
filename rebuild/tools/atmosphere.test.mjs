import test from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { RoomTone } from "../src/atmosphere.js";
import { locationPCM } from "../src/sound-design.js";
function room() {
  const calls = [];
  const sound = { unease: (...args) => calls.push(args) };
  const player = { pos: new Vector3(0, 0, -2), speed: 0 };
  const session = {
    mode: "contracts",
    phase: "inside",
    job: { location: "wash" },
  };
  const lamps = [-2, -5].map((z) => ({
    position: new Vector3(0, 2, z),
    powerLevel: 1,
    tube: { material: {} },
  }));
  const world = { lights: lamps, sightClear: () => false };
  const clock = new RoomTone(() => 0);
  const step = (dt, quiet = true) =>
    clock.update(dt, session, player, world, sound, quiet);
  return { calls, player, session, lamps, clock, step };
}
test("a dimming fixture has one fixed sound origin and recovers while the others stay lit", () => {
  const { calls, player, lamps, clock, step } = room();
  step(2, false);
  assert.equal(calls.length, 0);
  step(0.1);
  player.pos.z = -5;
  step(1.04);
  assert.deepEqual(calls, [[lamps[0].position, true, "wash"]]);
  assert.ok(lamps[0].intensity < 0.3 && lamps[1].intensity > 0.6);
  assert.ok(clock.signal > 0);
  step(1.4);
  assert.ok(lamps[0].intensity > 0.6 && clock.signal === 0);
  step(5.1);
  assert.equal(calls[1][2], "overhead");
});
test("reduced motion preserves steady lamps and the bot arena has no staged sounds", () => {
  const { calls, session, player, lamps, clock, step } = room();
  player.reduced = true;
  step(1.2);
  step(1.04);
  assert.equal(lamps[0].intensity, 0.73);
  assert.equal(clock.signal, 0);
  clock.reset();
  session.mode = "bots";
  step(20);
  assert.equal(calls.length, 1);
  assert.equal(clock.shade, 0);
});
test("each location has a finite, distinct ambient cue that fades out", () => {
  const values = new Set();
  for (const name of [
    "approach",
    "clinic",
    "wash",
    "market",
    "flat",
    "press",
    "relay",
    "mic",
    "settling",
  ]) {
    const clip = locationPCM(name, 1300, 8000);
    assert.ok(clip.every((n) => Math.abs(n) <= 1));
    assert.ok(Math.abs(clip.at(-1)) < 0.001);
    values.add(clip[3800]);
  }
  assert.equal(values.size, 9);
});
test("the street has one gradual power dip and reduced motion keeps the light steady and hides rain", () => {
  for (const reduced of [false, true]) {
    const source = {
      tube: { material: {} },
      position: new Vector3(1, 3, 2),
      powerLevel: 13,
    };
    const world = {
      lights: [source],
      streetLamp: source,
      street: {},
      rain: { material: { uniforms: { time: { value: 0 } } } },
      sightClear: () => false,
    };
    const tone = new RoomTone(() => 0),
      player = { pos: new Vector3(0, 0, 7), speed: 0, reduced },
      calls = [];
    const step = (t) =>
      tone.update(
        t,
        { mode: "contracts", phase: "contact", job: { location: "wash" } },
        player,
        world,
        { unease: (...args) => calls.push(args) },
        true,
      );
    step(1);
    player.pos.z = 4;
    step(0.4);
    step(1.25);
    assert.equal(calls.length, 1);
    assert.ok(calls[0][0].x > 2);
    assert.equal(world.rain.visible, !reduced);
    assert.equal(source.intensity === source.powerLevel, reduced);
    step(2);
    assert.equal(source.intensity, source.powerLevel);
    player.pos.z = -2;
    step(0.4);
    assert.equal(world.rain.visible, false);
  }
});
