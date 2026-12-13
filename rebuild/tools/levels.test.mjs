import {
  fieldObjective,
  unlockBlock,
  callPager,
  updateField,
  recordEvidence,
} from "../src/field-work.js";
import { Session } from "../src/state.js";
import { assignment, Dispatch, sample } from "../src/dispatch.js";
import { switchSupply } from "../src/field-equipment.js";
import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { World } from "../src/world.js";
import { Actors } from "../src/actors.js";
import { JOBS, readyForPickup } from "../src/state.js";

// Canvas painting is checked in the browser. Exercise actual level builders,
// collision volumes, movable doors and pathfinding without a WebGL context.
function setup() {
  const ctx = new Proxy(
    {
      createRadialGradient() {
        return { addColorStop() {} };
      },
    },
    { get: (o, k) => o[k] ?? (() => {}) },
  );
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  const dummy = new T.Mesh(new T.BoxGeometry(), new T.MeshBasicMaterial());
  const w = new World(new T.Scene(), {
    materials: new Proxy({}, { get: () => dummy.material }),
    decals: new Proxy({}, { get: () => null }),
    props: new Proxy({}, { get: () => dummy }),
  });
  return w;
}
function route(w, from, to) {
  const path = Actors.prototype.pathTo.call({ world: w }, { pos: from }, to);
  assert.ok(
    path.length > 0,
    "no route from " + from.toArray() + " to " + to.toArray(),
  );
  return path;
}
const point = (x, z) => new T.Vector3(x, 0, z);
test("eleven contracts with distinct footprints and accessible objectives", () => {
  const w = setup(),
    layouts = new Set();
  assert.equal(JOBS.length, 11);
  for (const job of JOBS) {
    const { spawn } = w.site(job);
    assert.ok(!w.blocked(spawn.x, spawn.z));
    const entry = point(0, -1.17);
    assert.ok(!w.blocked(entry.x, entry.z), job.location);
    const goal = w.items.find((i) => i.id === job.item).pos;
    layouts.add(JSON.stringify(w.boxes));
    assert.deepEqual([goal.x, goal.z], job.goal);
    route(w, entry, goal);
    for (const [x, z] of job.spawns ?? [job.personAt]) {
      assert.ok(
        !w.blocked(x, z, 0.23),
        job.location + " person inside a solid at " + [x, z],
      );
      route(w, point(x, z), entry);
    }
    for (const [kind, x, y, z] of job.loose) {
      assert.ok(
        !w.boxes.some(
          (b) =>
            Math.abs(b.x - x) < b.w / 2 &&
            Math.abs(b.z - z) < b.d / 2 &&
            b.minY < y &&
            b.maxY > y,
        ),
        job.location + " blocked " + kind,
      );
    }
    assert.equal(
      readyForPickup({ job, kills: 0, step: 0 }),
      job.id === "recover",
    );
    assert.ok(readyForPickup({ job, kills: job.spawns?.length, step: 1 }));
    w.clear();
  }
  assert.equal(layouts.size, JOBS.length);
});
test("FFA rotates two arenas and every spawn is clear and connected", () => {
  const w = setup(),
    names = [];
  for (let i = 0; i < 3; i++) {
    const { spawn } = w.arena("bots");
    names.push(w.arenaName);
    for (const p of w.spawns) {
      assert.ok(!w.blocked(p.x, p.z, 0.26), w.arenaName + p.toArray());
      if (!p.equals(spawn)) route(w, p, spawn);
    }
  }
  assert.notEqual(names[0], names[1]);
  assert.equal(names[2], names[0]);
});
test("the gallery can be climbed from all breaches, but not through its retaining wall", () => {
  const w = setup(),
    { spawn } = w.arena("zombies");
  assert.equal(w.windows.length, 4);
  for (const win of w.windows) {
    assert.equal(win.boards.length, 4);
    assert.ok(!w.blocked(win.spawn.x, win.spawn.z, 0.23));
    route(w, win.spawn, spawn);
  }
  const p = point(4.19, 1.64);
  const rise = [];
  for (let i = 0; i < 54; i++) {
    w.move(p, 0, -0.1);
    rise.push(p.y);
  }
  assert.ok(p.y > 2);
  assert.ok(
    rise.every((y, i) => !i || (y >= rise[i - 1] && y - rise[i - 1] < 0.06)),
  );
  w.move(p, 0, 5.4);
  assert.equal(p.y, 0);
  const wall = point(0.16, -1.2);
  w.move(wall, 0, -3.4);
  assert.equal(wall.y, 0);
  assert.ok(wall.z > -2.95);
  w.arena("bots");
  assert.equal(w.ground(0, -4), 0);
  assert.equal(w.windows.length, 0);
});

test("batching keeps hinges, lamps, barriers and pickups independent", () => {
  const w = setup();
  for (const level of [...JOBS, "zombies", "bots"]) {
    if (typeof level === "string") w.arena(level);
    else w.site(level);
    const merged = w.root.children.filter(
      (n) => n.isMesh && !n.matrixAutoUpdate && n.geometry.attributes.color,
    );
    assert.ok(merged.length > 0);
    for (const light of w.lights) assert.equal(light.tube.parent, w.root);
    for (const door of w.doors) {
      assert.equal(door.leaf.parent, door.pivot);
      assert.ok(door.leaf.children.length);
    }
    for (const win of w.windows)
      for (const board of win.boards) assert.equal(board.parent, w.root);
    for (const item of w.items) assert.equal(item.lid.parent, item.group);
    const resource = merged[0].geometry;
    let disposed = false;
    resource.addEventListener("dispose", () => (disposed = true));
    w.clear();
    assert.ok(disposed);
    assert.equal(w.geometry.size, 0);
    assert.equal(w.resources.size, 0);
  }
});

test("each approach has its own parking and footprint, with the gear, doors and street aligned", () => {
  const w = setup(),
    curbs = new Set(),
    widths = new Set(),
    contacts = new Set();
  for (const job of JOBS) {
    const { spawn } = w.site(job);
    const kit = w.items.find((i) => i.id === "kit");
    const cargo = w.doors.filter((d) => d.id === "van");
    curbs.add(spawn.x);
    widths.add(w.street.width);
    contacts.add(w.street.person);
    assert.ok(w.streetLamp.tube.parent);
    assert.equal(!!w.rain, job.location === "wash");
    assert.equal(kit.pos.x, spawn.x + 0.7);
    assert.equal(kit.group.position.x, kit.pos.x);
    assert.ok(!w.blocked(w.contactAt.x, w.contactAt.z, 0.28), job.location);
    for (const side of [-1, 1]) {
      assert.ok(w.blocked(side * w.street.width, 4, 0.23));
      assert.ok(w.blocked(side * 4.63, 0, 0.22));
    }
    for (const d of cargo) {
      assert.equal(d.pivot.position.x, d.x);
      assert.equal(d.frame.position.x, d.x);
    }
    assert.ok(w.blocked(spawn.x, 5.85));
    w.toggle(cargo[0], spawn);
    for (let i = 0; i < 60; i++) {
      w.updateDoors(1 / 60, spawn);
      if (i === 3) assert.ok(cargo[0].lever.rotation.z < -0.18);
    }
    assert.equal(Math.abs(cargo[0].lever.rotation.z), 0);
    for (let z = 7; z >= 3.5; z -= 0.1)
      assert.ok(!w.blocked(spawn.x, z, 0.25), job.location);
    route(w, point(spawn.x, 3.6), w.contactAt);
    route(w, w.contactAt, point(0, 0.79));
    w.clear();
    assert.equal(w.rain, null);
    assert.equal(w.streetLamp, null);
  }
  assert.equal(curbs.size, JOBS.length);
  assert.equal(widths.size, JOBS.length);
  assert.equal(contacts.size, 4);
});

test("each job extends into a different wing and plays its local incident only once", () => {
  const w = setup(),
    shapes = new Set();
  for (const job of JOBS)
    for (let i = 0; i < 2; i++) {
      w.site(job);
      const [x, z] = job.goal,
        [l, b, r, f] = w.plan.wing;
      assert.ok(x >= l && x <= r && z >= b && z <= f, job.location);
      shapes.add(JSON.stringify(w.plan.wing));
      const event = w.incident;

      let events = 0;
      const sound = {
        unease(at) {
          events++;
          assert.equal(at, event.origin);
        },
      };
      event.update(0.016, point(0, 2), sound, false);
      assert.equal(events, 0);
      for (let j = 0; j < 310; j++)
        event.update(0.016, event.origin, sound, i === 1);
      assert.equal(events, 1);

      w.clear();
      assert.equal(w.incident, null);
      assert.equal(w.plan, null);
    }
  assert.equal(shapes.size, JOBS.length);
});

test("dispatch shuffles complete shifts, remembers the last job across reloads and never mutates the base contracts", () => {
  let value,
    seed = 2323;
  const rng = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const storage = { getItem: () => value, setItem: (_, v) => (value = v) };
  const original = JSON.stringify(JOBS);
  let last;
  const seen = new Map();
  for (let shift = 0; shift < 10; shift++) {
    const locations = new Set();
    for (let i = 0; i < JOBS.length; i++) {
      const offer = new Dispatch(JOBS, rng, storage).next();
      assert.notEqual(last?.location, offer.location);
      assert.notEqual(last?.id, offer.id);
      assert.notEqual(seen.get(offer.location), offer.variant);
      seen.set(offer.location, offer.variant);
      last = offer;
      locations.add(offer.location);
    }
    assert.equal(locations.size, JOBS.length);
  }
  assert.equal(JSON.stringify(JOBS), original);
});
test("every assignment and monitor placement has a connected return path and the correct equipment", () => {
  const w = setup(),
    entry = point(0, -1.17),
    names = new Set();
  for (const base of JOBS)
    for (const v of [0, 1, 2]) {
      for (const r of v === 2 && base.id === "clear" ? [0.22, 0.84] : [0.88]) {
        const j = assignment(base, v, () => r);
        names.add(j.name);
        w.site(j);
        assert.equal(!!w.parcel, !!j.item);
        assert.equal(
          w.instruments.length,
          j.id === "survey" ? 2 : j.id === "power" ? 1 : 0,
        );
        assert.ok(j.fee > 0 && j.lines.every(Boolean) && j.brief);
        if (j.person) route(w, entry, point(...j.personAt));
        if (j.id === "power") {
          assert.equal(w.mains, !j.restore);
          switchSupply(w, j.restore);
          assert.equal(w.mains, j.restore);
        }
        for (const device of w.instruments) {
          route(w, entry, device.pos);
          assert.ok(device.lamp.emissiveIntensity > 0);
        }
        for (const [i, pos] of (j.spawns ?? []).entries()) {
          assert.equal(j.cast[i], base.cast[j.slots[i]]);
          assert.ok(Number.isFinite(j.headings[i]));
          assert.ok(!w.blocked(...pos, 0.23));
          route(w, point(...pos), entry);
          assert.ok(!j.checkpoints?.some((c) => c.at === pos));
        }
        w.clear();
      }
    }
  assert.equal(names.size, 33);
});
test("a cancelled monitor read keeps the preceding reading but pays nothing early", () => {
  const s = { phase: "inside", step: 0 };
  for (let i = 0; i < 17; i++) sample(s, true, 0.1);
  assert.equal(s.step, 1);
  sample(s, false, 0.1);
  for (let i = 0; i < 10; i++) sample(s, true, 0.1);
  sample(s, false, 0.1);
  assert.equal(s.readTime, 0);
  assert.equal(s.step, 1);
  for (let i = 0; i < 16; i++) sample(s, true, 0.1);
  assert.equal(s.step, 2);
  s.complete = true;
  assert.equal(sample(s, true, 2), false);
  assert.equal(s.step, 2);
});

test("the block stays connected through both key locations, and buzzing brings the lift forward", () => {
  const w = setup();
  for (const [r, noisy] of [
    [0.4, false],
    [0.41, true],
  ]) {
    const job = assignment(JOBS[0], 0, () => r),
      s = new Session();
    s.begin(job);
    s.phase = "inside";
    w.site(job);
    const b = w.block,
      entry = point(0, -1.34);
    assert.ok(b.entry.locked && b.service.locked);
    assert.ok(job.goal[1] < -25);
    assert.equal(w.incident.origin.z, -8.42 - job.block);
    assert.ok(w.blocked(0, -job.block));
    w.toggle(b.entry, entry);
    assert.equal(b.entry.open, false);
    w.update(0.016, entry);
    assert.ok(b.interior.length > 30 && b.interior.every((o) => !o.visible));
    assert.equal(fieldObjective(s, w)[1], b.book);
    route(w, entry, b.book);
    s.logRead = true;
    assert.equal(fieldObjective(s, w)[1], b.keys.position);
    route(w, entry, b.keys.position);
    const heard = [],
      actors = { noise: (kind) => heard.push(kind) },
      player = { pos: entry },
      sound = { latch() {}, tone() {}, unease() {} };
    s.spare = !noisy;
    unlockBlock(w, s, actors, sound);
    w.toggle(b.entry, entry);
    for (let t = 0; t < 90; t++) w.update(1 / 60, entry);
    assert.ok(b.interior.every((o) => o.visible));
    assert.ok(!w.blocked(0, -job.block));
    route(w, entry, point(...job.personAt));
    updateField(s, w, actors, player, sound, 0.01);
    assert.equal(b.service.open, noisy);
    assert.equal(heard.includes("release"), noisy);
    s.complete = true;
    updateField(s, w, actors, player, sound, 0.01);
    assert.ok(b.service.open);
    w.clear();
    assert.equal(w.block, null);
  }
});
test("both return circuits and all evidence objects can be approached without crossing a solid", () => {
  const w = setup();
  for (const base of JOBS)
    for (const v of [0, 1, 2]) {
      const job = assignment(base, v, () => 0.4);
      w.site(job);
      const f = w.field;
      for (const at of [
        ...(f.feeds ?? []).map((d) => d.at),
        f.proof,
        f.pager?.at,
      ].filter(Boolean)) {
        const path = route(w, point(0, -1.34), at);
        assert.ok(
          Math.hypot(at.x - path.at(-1).x, at.z - path.at(-1).z) < 1.4,
          job.name,
        );
        assert.ok(
          !w.boxes.some(
            (b) =>
              b.minY < at.y &&
              b.maxY > at.y &&
              Math.abs(at.x - b.x) < b.w / 2 &&
              Math.abs(at.z - b.z) < b.d / 2,
          ),
          job.name + " buried",
        );
      }
      w.clear();
    }
});
test("the fob gates the case and remote recall is a single spatial noise burst per attempt", () => {
  const w = setup(),
    job = assignment(JOBS[2], 0, () => 0.38),
    s = new Session();
  w.site(job);
  s.begin(job);
  s.phase = "inside";
  assert.equal(readyForPickup(s), false);
  assert.equal(callPager(s, w), false);
  s.hasFob = true;
  assert.ok(readyForPickup(s));
  assert.ok(callPager(s, w));
  assert.ok(!callPager(s, w));
  const heard = [];
  for (let i = 0; i < 400; i++)
    updateField(
      s,
      w,
      { noise: (kind, at) => heard.push([kind, at]) },
      { pos: point(0, -1.88) },
      { character() {} },
      0.016,
    );
  assert.equal(heard.length, 4);
  assert.ok(heard.every((e) => e[1] === w.field.pager.at));
  s.begin(job);
  assert.ok(!s.hasFob && !s.recall);
  w.clear();
});
test("evidence needs uninterrupted framing after a statement", () => {
  const s = { step: 0 };
  assert.ok(!recordEvidence(s, true, 2));
  s.step = 1;
  assert.ok(!recordEvidence(s, true, 1.3));
  assert.ok(!recordEvidence(s, false, 0.1));
  assert.ok(!recordEvidence(s, true, 1.1));
  assert.ok(recordEvidence(s, true, 0.8));
});
