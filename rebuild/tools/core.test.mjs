import test from "node:test";
import assert from "node:assert/strict";
import {
  Magazine,
  Session,
  JOBS,
  loadProfile,
  saveProfile,
} from "../src/state.js";
import { circleBox, circleDoor, route } from "../src/math.js";
const passTime = (m, seconds) => {
  for (let t = 0; t < seconds; t += 0.01) m.update(0.01);
};
test("shotgun interruption preserves every seated shell and fires on the same press", () => {
  const m = new Magazine("shotgun");
  m.ammo = 2;
  assert.ok(m.reload());
  passTime(m, 0.8);
  assert.equal(m.ammo, 3);
  assert.equal(m.reserve, 23);
  assert.ok(m.fire());
  assert.equal(m.ammo, 2);
  assert.equal(m.reserve, 23);
  assert.equal(m.plan, null);
  passTime(m, 4);
  assert.equal(m.ammo, 2);
});
test("empty shotgun trigger cannot discard an unfinished insertion", () => {
  const m = new Magazine("shotgun");
  m.ammo = 0;
  m.reload();
  passTime(m, 0.4);
  assert.equal(m.fire(), false);
  assert.ok(m.plan);
  passTime(m, 0.4);
  assert.equal(m.ammo, 1);
  assert.ok(m.fire());
  assert.equal(m.ammo, 0);
  assert.equal(m.reserve, 23);
});
test("partial reserve top-up cannot invent rounds under a long frame", () => {
  const m = new Magazine("shotgun");
  m.ammo = 1;
  m.reserve = 2;
  m.reload();
  m.update(20);
  assert.equal(m.ammo, 3);
  assert.equal(m.reserve, 0);
  assert.equal(m.plan, null);
});
test("magazine reload remains atomic and refuses to fire before completion", () => {
  const m = new Magazine("carbine");
  m.ammo = 3;
  m.reload();
  m.update(1);
  assert.equal(m.ammo, 3);
  assert.equal(m.fire(), false);
  m.update(2);
  assert.equal(m.ammo, 30);
  assert.equal(m.reserve, 63);
  assert.ok(m.fire());
});
test("extraction requires completed work, a living operator and a continuous hold", () => {
  const s = new Session();
  s.begin(JOBS[0]);
  s.phase = "inside";
  assert.equal(s.extract(3, true, true, true), false);
  s.complete = true;
  s.extract(1.2, true, true, true);
  s.extract(0.1, false, true, true);
  assert.equal(s.extraction, 0);
  assert.equal(s.extract(1.1, true, true, true), false);
  assert.equal(s.extract(1, true, true, true), true);
  assert.equal(s.phase, "settled");
  assert.equal(s.extract(4, true, true, true), false);
});
test("carrying the payment does not make the operator invulnerable", () => {
  const s = new Session();
  s.begin(JOBS[0]);
  s.phase = "inside";
  s.complete = true;
  s.hit(40);
  assert.equal(s.hp, 60);
  s.hit(60);
  assert.equal(s.dead, true);
  assert.equal(s.extract(3, true, true, true), false);
  assert.equal(s.payout, 0);
});
test("profile storage failure is safe and a reload retains earned currency", () => {
  const store = new Map(),
    storage = {
      getItem: (k) => store.get(k),
      setItem: (k, v) => store.set(k, v),
    };
  const p = loadProfile(storage);
  p.cash = 788;
  p.owned.push("shotgun");
  p.weapon = "shotgun";
  saveProfile(p, storage);
  assert.equal(loadProfile(storage).cash, 788);
  assert.equal(loadProfile(storage).weapon, "shotgun");
  assert.equal(
    saveProfile(p, {
      setItem() {
        throw Error("denied");
      },
    }),
    false,
  );
  assert.equal(
    loadProfile({
      getItem() {
        throw Error("denied");
      },
    }).cash,
    0,
  );
});
test("corrupt or invalid saves cannot introduce unknown weapons or negative balances", () => {
  for (const raw of ["{", '{"cash":-1}', "null"])
    assert.equal(loadProfile({ getItem: () => raw }).cash, 0);
  const p = loadProfile({
    getItem: () =>
      '{"cash":10,"owned":["pistol","unknown"],"weapon":"unknown"}',
  });
  assert.equal(p.weapon, "pistol");
  assert.equal(p.owned.includes("unknown"), false);
});
test("capsule and rotated door checks respect physical edges", () => {
  assert.ok(circleBox(0.6, 0, 0.25, { x: 0, z: 0, w: 1, d: 1 }));
  assert.equal(circleBox(1, 0, 0.25, { x: 0, z: 0, w: 1, d: 1 }), false);
  const door = { x: 0, z: 0, width: 1, angle: 0 };
  assert.ok(circleDoor(0.6, 0.1, 0.2, door));
  assert.equal(circleDoor(0.6, 0.5, 0.2, door), false);
  assert.ok(circleDoor(0, -0.6, 0.2, door, Math.PI / 2));
});
test("navigation routes around a solid partition rather than crossing it", () => {
  const points = route(
    (x, z) => x >= 0 && x <= 5 && z >= 0 && z <= 5 && !(x === 2 && z < 4),
    { x: 0, z: 0 },
    { x: 5, z: 0 },
  );
  assert.ok(points.length > 5);
  assert.ok(points.every((p) => !(p.x === 2 && p.z < 4)));
});

test("the browser runtime imports only its own modules or the Three.js library", async () => {
  const fs = await import("node:fs/promises");
  const base = new URL("../src/", import.meta.url);
  for (const name of await fs.readdir(base)) {
    if (!name.endsWith(".js")) continue;
    const source = await fs.readFile(new URL(name, base), "utf8");
    for (const match of source.matchAll(/from\s+['"]([^'"]+)['"]/g)) {
      const path = match[1];
      assert.ok(
        path.startsWith("three") ||
          new URL(path, new URL(name, base)).href.startsWith(base.href),
        name + " imports inherited code: " + path,
      );
    }
  }
});
test("every external model buffer and texture has an explicit packaged asset declaration", async () => {
  const { assets } = await import("../assets.mjs");
  const fs = await import("node:fs/promises");
  const publicRoot = new URL("../../public/", import.meta.url);
  for (const [target, source] of Object.entries(assets)) {
    await fs.access(new URL(source, publicRoot));
    if (!/\.(?:glb|gltf)$/.test(target)) continue;
    const data = await fs.readFile(new URL(source, publicRoot)),
      length = target.endsWith(".glb") ? data.readUInt32LE(12) : 0,
      gltf = JSON.parse(
        target.endsWith(".glb")
          ? data.subarray(20, 20 + length).toString()
          : data.toString(),
      );
    for (const image of [...(gltf.images ?? []), ...(gltf.buffers ?? [])]) {
      if (!image.uri) continue;
      const texture = target.slice(0, target.lastIndexOf("/") + 1) + image.uri;
      assert.ok(assets[texture], target + " lacks " + texture);
    }
  }
});

test("opposing trainees cannot attack through a solid wall", async () => {
  const THREE = await import("three");
  const { Actors } = await import("../src/actors.js");
  const root = new THREE.Group(),
    wall = new THREE.Mesh(
      new THREE.BoxGeometry(4, 3, 0.2),
      new THREE.MeshBasicMaterial(),
    );
  wall.position.set(0, 1.5, 0);
  root.add(wall);
  root.updateMatrixWorld(true);
  const actorRoot = new THREE.Group();
  actorRoot.position.set(0, 0, -2);
  const a = {
    kind: "bot",
    root: actorRoot,
    pos: actorRoot.position,
    dead: false,
    mixer: { update() {} },
    faces: [],
    phase: 0,
    stagger: 0,
    attack: 0,
    repath: 1,
    path: [],
    speed: 0,
    clips: {},
    action: "idle",
  };
  const world = {
    root,
    doors: [],
    blocked() {
      return false;
    },
    move() {},
  };
  const actors = new Actors(new THREE.Scene(), {}, world, { noise() {} });
  actors.list = [a];
  let hits = 0;
  actors.update(0.1, new THREE.Vector3(0, 0, 2), {
    onAttack() {
      hits++;
    },
  });
  assert.equal(hits, 0);
  root.remove(wall);
  actors.update(0.1, new THREE.Vector3(0, 0, 2), {
    onAttack() {
      hits++;
    },
  });
  assert.equal(hits, 1);
  actors.update(0.05, new THREE.Vector3(0, 0, 2), {
    onAttack() {
      hits++;
    },
  });
  assert.equal(hits, 1);
});
test("inactive infected remain harmless during the arrival briefing", async () => {
  const THREE = await import("three");
  const { Actors } = await import("../src/actors.js");
  const group = new THREE.Group(),
    a = {
      kind: "infected",
      root: group,
      pos: group.position,
      dead: false,
      mixer: { update() {} },
      faces: [],
      phase: 0,
      stagger: 0,
      attack: 0,
      repath: 1,
      path: [],
      speed: 0,
      clips: {},
      action: "idle",
    };
  const actors = new Actors(
    new THREE.Scene(),
    {},
    {
      root: new THREE.Group(),
      doors: [],
      move() {},
      blocked() {
        return false;
      },
    },
    { infected() {} },
  );
  actors.list = [a];
  let hits = 0;
  actors.update(0.1, new THREE.Vector3(0, 0, 0.6), {
    active: false,
    onAttack() {
      hits++;
    },
  });
  assert.equal(hits, 0);
  actors.update(0.1, new THREE.Vector3(0, 0, 0.6), {
    active: true,
    onAttack() {
      hits++;
    },
  });
  assert.equal(hits, 0, "an attack must visibly wind up before contact");
  actors.update(0.35, new THREE.Vector3(0, 0, 0.6), {
    active: true,
    onAttack() {
      hits++;
    },
  });
  assert.equal(hits, 1);
});

test("opening a door leaves its frame fixed and chooses the side away from the operator", async () => {
  const THREE = await import("three");
  const { World } = await import("../src/world.js");
  const world = new World(new THREE.Scene(), {
      materials: {
        metal: new THREE.MeshStandardMaterial(),
        timber: new THREE.MeshStandardMaterial(),
      },
    }),
    door = world.doorway(0, 0);
  world.toggle(door, new THREE.Vector3(0.5, 0, 1));
  assert.ok(door.target > 0);
  world.update(0.25, new THREE.Vector3(3, 0, 3));
  assert.ok(door.pivot.rotation.y > 0.5);
  assert.equal(door.frame.rotation.y, 0);
  door.open = false;
  door.angle = door.base;
  world.toggle(door, new THREE.Vector3(0.5, 0, -1));
  assert.ok(door.target < 0);
});
test("a moving door cannot skip through the operator during a long frame", async () => {
  const THREE = await import("three");
  const { World } = await import("../src/world.js");
  const world = new World(new THREE.Scene(), {
      materials: {
        metal: new THREE.MeshStandardMaterial(),
        timber: new THREE.MeshStandardMaterial(),
      },
    }),
    door = world.doorway(0, 0);
  door.target = 1.47;
  world.update(1, new THREE.Vector3(0.6, 0, -0.4));
  assert.equal(door.blocked, true);
  assert.ok(door.angle < 0.5);
  world.update(1, new THREE.Vector3(3, 0, 3));
  assert.equal(door.blocked, false);
  assert.ok(door.angle > 1);
});

// Regress the original stretched-box texture problem across every wall face.
test("architectural texture coordinates retain one metre per UV unit on every face", async () => {
  const { architecturalBox } = await import("../src/surfaces.js");
  const g = architecturalBox(12, 2.7, 0.18),
    uv = g.attributes.uv;
  for (const [face, w, h] of [
    [0, 0.18, 2.7],
    [1, 0.18, 2.7],
    [2, 12, 0.18],
    [3, 12, 0.18],
    [4, 12, 2.7],
    [5, 12, 2.7],
  ]) {
    const u = [],
      v = [];
    for (let i = face * 4; i < face * 4 + 4; i++) {
      u.push(uv.getX(i));
      v.push(uv.getY(i));
    }
    assert.ok(Math.abs(Math.max(...u) - Math.min(...u) - w) < 0.00001);
    assert.ok(Math.abs(Math.max(...v) - Math.min(...v) - h) < 0.00001);
  }
  g.dispose();
});

test("paired van doors open away together and leave a clear cargo opening", async () => {
  const THREE = await import("three"),
    { World } = await import("../src/world.js");
  const world = new World(new THREE.Scene(), { materials: {} });
  const left = world.doorway(-1.12, 0, "z", 2.24, "van"),
    right = left.pair;
  assert.equal(world.doors.length, 2);
  assert.equal(left.width, 1.12);
  world.toggle(left, new THREE.Vector3(0, 0, 1));
  assert.ok(left.target > 0);
  assert.ok(right.target < Math.PI);
  for (let i = 0; i < 80; i++)
    world.update(1 / 60, new THREE.Vector3(0, 0, 1.5));
  assert.equal(world.blocked(0, -0.3, 0.25), false);
  assert.equal(left.frame.rotation.y, 0);
  assert.equal(right.frame.rotation.y, Math.PI);
  world.toggle(right, new THREE.Vector3(0, 0, -1.5));
  assert.equal(left.open, false);
  assert.equal(right.open, false);
});
test("photographed operator arms meet both gun grips under a rotated camera without stretching", async () => {
  const THREE = await import("three");
  const { loadPistolFixture } = await import("../../tools/pistol-fixture.mjs");
  const { OperatorRig } = await import("../src/operator-rig.js");
  const f = (await loadPistolFixture())(),
    parent = new THREE.Group();
  const rig = new OperatorRig(
    parent,
    { scene: f.model, animations: f.animations },
    true,
  );
  parent.position.set(2, 1.5, 4);
  parent.rotation.set(0.15, 1.4, -0.1);
  const targets = [
    [-0.04, 0.02, -0.32],
    [0, 0, 0],
  ].map((p) => {
    const n = new THREE.Object3D();
    n.position.fromArray(p);
    parent.add(n);
    return n;
  });
  parent.updateMatrixWorld(true);
  rig.pose(targets);
  for (const [i, l] of rig.limbs.entries()) {
    const at = (o) => o.getWorldPosition(new THREE.Vector3());
    assert.ok(at(l.anchor).distanceTo(at(targets[i])) < 0.00001);
    assert.ok(Math.abs(at(l.upper).distanceTo(at(l.elbow)) - l.a) < 0.00001);
    assert.ok(Math.abs(at(l.elbow).distanceTo(at(l.wrist)) - l.b) < 0.00001);
  }
});
