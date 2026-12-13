import test from "node:test";
import assert from "node:assert/strict";
import { Vector3, PerspectiveCamera } from "three";
import { RoomTone } from "../src/atmosphere.js";
import { Sound } from "../src/sound.js";
import { Player } from "../src/camera.js";

function setup() {
  const player = { pos: new Vector3(0, 0, 7), speed: 0 };
  const actors = { list: [], hearing: { events: [] } };
  const world = {
    lights: [],
    sightClear: () => false,
    doors: [],
    machine: { origin: new Vector3(-3, 0.9, -2), update() {} },
  };
  const cues = [],
    zones = [],
    tone = new RoomTone(() => 0);
  const update = (dt) =>
    tone.update(
      dt,
      { mode: "contracts", phase: "inside", job: { location: "market" } },
      player,
      world,
      { unease: (...c) => cues.push(c), space: (z) => zones.push(z) },
      true,
      actors,
    );
  return { player, actors, world, cues, zones, tone, update };
}
test("arrival keeps the van quiet and the equipment sound stays at the actual fixture", () => {
  const { player, world, cues, zones, tone, update } = setup();
  update(15);
  assert.equal(cues.length, 0);
  player.pos.z = 4;
  update(0.4);
  assert.equal(cues[0][2], "approach");
  player.pos.z = -0.4;
  const before = tone.shade;
  update(0.016);
  assert.ok(tone.shade > before && tone.shade < 0.4);
  update(1.8);
  assert.deepEqual(zones, ["van", "yard", "inside"]);
  assert.deepEqual(cues[1], [world.machine.origin, true, "market"]);
  player.pos.x = 3;
  assert.equal(cues[1][0].x, -3);
});
test("pursuit and loud distractions reserve space in the mix, including a quiet tail", () => {
  const { player, actors, cues, update } = setup();
  player.pos.z = -2;
  actors.list = [{ awareness: { state: "chase" }, pos: new Vector3(0, 0, -4) }];
  update(6);
  actors.list.length = 0;
  update(4.4);
  actors.hearing.events.push({ weight: 1.9 });
  update(0.6);
  actors.hearing.events.length = 0;
  update(4.7);
  assert.equal(cues.length, 0);
  update(0.2);
  assert.equal(cues.length, 1);
});
test("a source already playing regains clarity and volume when a door opens", () => {
  const sound = new Sound(),
    target = () => ({
      setTargetAtTime(value) {
        this.value = value;
      },
    });
  const e = {
    origin: new Vector3(2, 0, 0),
    volume: 0.54,
    filter: { frequency: target() },
    gain: { gain: target() },
    pan: { pan: target() },
  };
  sound.characterSources.add(e);
  sound.ctx = { currentTime: 0 };
  sound.listen(new Vector3(), 0, false, { sightClear: () => false });
  const low = e.filter.frequency.value,
    quiet = e.gain.gain.value;
  sound.ctx.currentTime = 0.11;
  sound.listen(new Vector3(), 0, false, { sightClear: () => true });
  assert.ok(e.filter.frequency.value > low && e.gain.gain.value > quiet);
});
test("breathing is small at rest and reduced motion leaves the lens still", () => {
  const previous = globalThis.matchMedia;
  try {
    for (const reduced of [false, true]) {
      globalThis.matchMedia = () => ({ matches: reduced });
      const p = new Player(new PerspectiveCamera(), {
        move() {},
        blocked: () => false,
      });
      p.place({ spawn: new Vector3() });
      for (let i = 0; i < 60; i++) p.update(1 / 60, new Set());
      assert.ok(Math.abs(p.chest) < 0.005);
      assert.equal(p.chest === 0, reduced);
      p.look(40, 5);
      p.update(0.02, new Set());
      assert.equal(p.shutterYaw === 0, reduced);
    }
  } finally {
    globalThis.matchMedia = previous;
  }
});
