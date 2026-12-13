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
