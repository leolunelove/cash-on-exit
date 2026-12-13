import { settleKit } from "../src/uniform.js";
import { JOBS } from "../src/state.js";
import { casting, selectCharacterDetail } from "../src/cast.js";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { Actors } from "../src/actors.js";
import { World } from "../src/world.js";
import { fixate, collapsePose } from "../src/character-performance.js";
// Asset-only validation: image pixels are irrelevant to skeleton math.
globalThis.self = globalThis;
globalThis.createImageBitmap = async () => ({
  width: 1,
  height: 1,
  close() {},
});
globalThis.ProgressEvent = class {
  constructor(type, properties) {
    Object.assign(this, properties);
  }
};
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
async function load(name) {
  const b = await fs.readFile(
    new URL("../../public/people/field-04/" + name + ".glb", import.meta.url),
  );
  return loader.parseAsync(
    b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
    "",
  );
}
const cache = new Map();
async function model(name) {
  if (!cache.has(name)) cache.set(name, load(name));
  return cache.get(name);
}
function rigWorld() {
  return {
    root: new THREE.Group(),
    doors: [],
    blocked() {
      return false;
    },
    move(p, x, z) {
      p.x += x;
      p.z += z;
    },
  };
}
function bounds(root) {
  root.updateMatrixWorld(true);
  root.traverse((n) => {
    if (n.isSkinnedMesh) n.computeBoundingBox();
  });
  return new THREE.Box3().setFromObject(root);
}
async function actor(role = "resident", kind = "civilian") {
  const models = {};
  for (const n of [role, "motion"]) models[n] = await model(n);
  const system = new Actors(new THREE.Scene(), { models }, rigWorld(), {
    noise() {},
    infected() {},
  });
  return { system, a: system.add(kind, new THREE.Vector3(), "", role) };
}
test("every new person has independent face, fabric and hair materials and usable facial blendshapes", async () => {
  for (const role of ["resident", "contact", "worker", "female"]) {
    const g = await model(role),
      names = new Set(),
      morphs = new Set();
    g.scene.traverse((n) => {
      if (n.isMesh) {
        for (const m of [].concat(n.material)) names.add(m.name);
        for (const key of Object.keys(n.morphTargetDictionary ?? {}))
          morphs.add(key);
      }
    });
    assert.ok(names.has("Face"), role + " needs its own skin material");
    assert.ok(names.has("Fabric"), role + " needs its own clothing material");
    for (const key of [
      "blink_left",
      "blink_right",
      "jaw_open",
      "viseme_p",
      "viseme_a",
    ])
      assert.ok(morphs.has(key), role + " missing " + key);
  }
});
test("freshly cloned compressed characters retain human scale before their first rendered frame", async () => {
  for (const role of ["resident", "contact", "worker", "female"]) {
    const { a } = await actor(role);
    const b = bounds(a.root);
    assert.ok(a.visual.scale.x > 0.5 && a.visual.scale.x < 1.5);
    assert.ok(Math.abs(b.getSize(new THREE.Vector3()).y - a.stature) < 0.03);
    assert.ok(Math.abs(b.min.y) < 0.03);
    assert.ok(Math.abs(b.getCenter(new THREE.Vector3()).x) < 0.1);
  }
});
test("retargeted gait and conversation tracks stay finite and human-sized on every body", async () => {
  for (const role of ["resident", "contact", "worker", "female"]) {
    const { a } = await actor(role);
    for (const name of ["idle", "walk", "talk", "infected", "stumble"]) {
      a.mixer.stopAllAction();
      a.clips[name].reset().play();
      for (const fraction of [0.1, 0.35, 0.65, 0.9]) {
        a.mixer.setTime(a.clips[name].getClip().duration * fraction);
        const b = bounds(a.root),
          size = b.getSize(new THREE.Vector3());
        assert.ok(
          [...b.min.toArray(), ...b.max.toArray()].every(Number.isFinite),
        );
        assert.ok(
          size.y > 1 && size.y < 2.2,
          role + "/" + name + " distorted the body",
        );
        assert.ok(
          b.min.y > -0.22 && b.min.y < 0.22,
          role + "/" + name + " lost the floor",
        );
        assert.ok(
          Math.abs(b.getCenter(new THREE.Vector3()).x) < 0.7,
          role + "/" + name + " has root drift",
        );
      }
    }
  }
});
test("infected melee must wind up and cannot hit through a closed door", async () => {
  const { system, a } = await actor("worker", "infected");
  a.attack = 0;
  a.speed = 0;
  const wall = new THREE.Mesh(
    new THREE.BoxGeometry(3, 3, 0.12),
    new THREE.MeshBasicMaterial(),
  );
  wall.position.set(0, 1.5, 0.5);
  system.world.root.add(wall);
  system.world.root.updateMatrixWorld(true);
  let hits = 0;
  const player = new THREE.Vector3(0, 0, 0.85),
    options = {
      onAttack() {
        hits++;
      },
    };
  for (let i = 0; i < 20; i++) system.update(0.05, player, options);
  assert.equal(hits, 0);
  assert.equal(a.swing, null);
  wall.removeFromParent();
  system.update(0.05, player, options);
  assert.equal(hits, 0);
  assert.ok(a.swing);
  for (let i = 0; i < 8; i++) system.update(0.05, player, options);
  assert.equal(hits, 1);
});
test("a surviving hit cancels a swing and never pushes a person through collision", async () => {
  const { system, a } = await actor("worker", "infected");
  a.swing = { time: 0.2 };
  let collisionChecked = false;
  system.world.move = () => {
    collisionChecked = true;
  };
  const original = a.pos.clone();
  system.hit(a, 40, new THREE.Vector3(0, 1.5, 0), new THREE.Vector3(0, 0, -1));
  assert.ok(collisionChecked);
  assert.ok(a.pos.equals(original));
  assert.equal(a.swing, null);
  assert.ok(a.stagger > 0);
  assert.ok(a.impact.head);
  assert.equal(a.dead, false);
});
test("collapse settles the animated body onto the floor without moving its gameplay root", async () => {
  const { system, a } = await actor("resident", "infected");
  a.mixer.update(0.1);
  system.hit(
    a,
    200,
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(0.4, 0, -1).normalize(),
  );
  const root = a.pos.clone();
  for (let i = 0; i < 100; i++) collapsePose(a, 0.025);
  const b = bounds(a.root);
  assert.ok(a.dead);
  assert.ok(a.pos.equals(root));
  assert.ok(Math.abs(b.min.y - 0.018) < 0.035);
  assert.ok(b.getSize(new THREE.Vector3()).y < 0.75);
});

test("crowd separation cannot squeeze the front infected inside the player", async () => {
  const { system, a } = await actor("worker", "infected");
  a.pos.set(0, 0, 0.4);
  a.speed = 0;
  a.attack = 2;
  const b = system.add("infected", new THREE.Vector3(0, 0, 0.67), "", "worker");
  b.speed = 0;
  b.attack = 2;
  const player = new THREE.Vector3();
  for (let i = 0; i < 20; i++) system.update(0.025, player, { onAttack() {} });
  for (const person of system.list)
    assert.ok(Math.hypot(person.pos.x, person.pos.z) >= 0.97);
});

test("infected sounds use the actual actor and wall obstruction, with brief grounded hesitation", async () => {
  const { system, a } = await actor("worker", "infected");
  const sounds = [];
  system.sound.creature = (kind, source, blocked) =>
    sounds.push({ kind, source, blocked });
  system.lineOfSight = () => false;
  a.voiceTimer = 0;
  a.ticTimer = 0;
  const player = new THREE.Vector3(0, 0, 4);
  system.noise("door", player);
  system.update(0.05, player);
  assert.equal(sounds.length, 1);
  assert.equal(sounds[0].source, a);
  assert.equal(sounds[0].blocked, true);
  assert.ok(["call", "breath"].includes(sounds[0].kind));
  assert.equal(a.tic, 0.42);
  assert.ok(a.pos.length() < 0.001, "hesitation must not move the collider");
  for (let i = 0; i < 15; i++) system.update(0.05, player);
  assert.ok(
    a.pos.z > 0.1 && a.pos.z < 0.8,
    "approach resumes without a teleport or lunge",
  );
  const b = bounds(a.root);
  assert.ok(b.min.y > -0.2 && b.max.y < 2.2);
  assert.equal(
    sounds.filter((s) => s.kind !== "step").length,
    1,
    "no per-frame sound spam",
  );
});

test("a real infected rig holds when concealed, investigates a recorded gunshot and never follows an unseen moving player", async () => {
  const { system, a } = await actor("worker", "infected");
  system.lineOfSight = () => false;
  const player = new THREE.Vector3(-3, 0, 3);
  for (let i = 0; i < 30; i++) system.update(0.05, player);
  assert.equal(a.awareness.state, "idle");
  assert.ok(a.pos.length() < 0.001);
  system.noise("pistol", new THREE.Vector3(3, 0, 0));
  for (let i = 0; i < 30; i++) {
    player.x -= 0.03;
    system.update(0.05, player);
  }
  assert.equal(a.awareness.state, "investigate");
  assert.deepEqual(a.awareness.target, { x: 3, z: 0 });
  assert.ok(a.pos.x > 0.15 && Math.abs(a.pos.z) < 0.3);
});

test("an investigating infected routes through the doorway, waits at the closed leaf and opens it without crossing the wall", async () => {
  const { system, a } = await actor("worker", "infected");
  const w = new World(new THREE.Scene(), {
    materials: { plaster: new THREE.MeshStandardMaterial() },
  });
  w.mode = "site";
  w.wall(-1.5, 0, 3, 0.15);
  w.wall(2.62, 0, 3, 0.15);
  const door = w.doorway(0, 0, "z", 1.12);
  w.sightClear = () => false;
  system.world = w;
  a.pos.set(0.5, 0, -2);
  a.awareness.home = { x: 0.5, z: -2 };
  a.ticTimer = 100;
  const player = new THREE.Vector3(4, 0, 2);
  system.noise("pistol", new THREE.Vector3(0.5, 0, 2));
  let waited = false;
  for (let i = 0; i < 180; i++) {
    w.update(0.05, player);
    system.update(0.05, player);
    if (!door.open && a.doorWait > 0.25) waited = true;
    if (!door.open) assert.ok(a.pos.z < -0.2, "closed leaf cannot be crossed");
    assert.ok(
      a.pos.x > 0.1 && a.pos.x < 1.02,
      "use the aperture, not the wall",
    );
  }
  assert.ok(waited, "pursuit should hesitate and work the door");
  assert.equal(door.open, true);
  assert.ok(a.pos.z > 0.2, "the infected must actually enter after opening");
});

test("rays follow the animated shoulders and return the surface in front of the joint", async () => {
  const { system, a } = await actor("worker", "infected");
  system.update(0.04, new THREE.Vector3(0, 0, 3), { active: false });
  for (const side of ["l", "r"]) {
    const joint = a.bones
      .get("upperarm_" + side)
      .getWorldPosition(new THREE.Vector3());
    const origin = joint.clone().add(new THREE.Vector3(0, 0, 2)),
      direction = new THREE.Vector3(0, 0, -1);
    const hit = system.rayHit(origin, direction);
    assert.equal(hit.zone, "shoulder_" + side);
    assert.ok(hit.distance < 2 && hit.distance > 1.8);
    assert.equal(system.rayHit(origin, direction, 1.5), null);
  }
});
test("off-centre impulses twist the struck shoulder farther than the opposite one, then recover", async () => {
  for (const side of ["l", "r"]) {
    const { system, a } = await actor("resident", "infected");
    const player = new THREE.Vector3(0, 0, 3);
    system.update(0.04, player, { active: false });
    const joint = (s) =>
      a.bones.get("upperarm_" + s).getWorldPosition(new THREE.Vector3());
    const other = side === "l" ? "r" : "l",
      before = joint(side),
      opposite = joint(other);
    system.hit(a, 40, before, new THREE.Vector3(0, 0, -1), "shoulder_" + side);
    for (let i = 0; i < 6; i++)
      system.update(1 / 60, player, { active: false });
    assert.ok(joint(side).z - before.z < joint(other).z - opposite.z - 0.035);
    assert.ok(a.pos.z < -0.05);
    for (let i = 0; i < 100; i++)
      system.update(0.02, player, { active: false });
    assert.equal(a.balance, null);
  }
});
test("an articulated fall respects a wall and all four character skeletons settle", async () => {
  // Include a late twist against the wall as well as the neutral pose.
  for (const phase of [0, 10 / 3, 19 / 6])
    for (const role of ["worker", "resident", "contact", "female"]) {
      const { a, system } = await actor(role, "infected");
      a.phase = phase;
      a.clips[a.action].time = phase % a.clips[a.action].getClip().duration;
      system.world.boxes = [{ x: 0, z: -0.9, w: 4, d: 0.2, minY: 0, maxY: 3 }];
      system.update(0.05, new THREE.Vector3(0, 0, 4), { active: false });
      system.hit(
        a,
        200,
        new THREE.Vector3(0.15, 1.4, 0),
        new THREE.Vector3(0, 0, -1),
        "shoulder_l",
      );
      for (let i = 0; i < 110; i++)
        system.update(0.02, new THREE.Vector3(0, 0, 4));
      const body = a.collapse.body;
      if (phase === 0) assert.ok(body.asleep, role + " neutral pose");
      // Do not freeze a late roll to meet a fixed two-second deadline.
      // Check collision at 2.2 s and require natural sleep before the 3.8 s failsafe.
      for (const n of body.points) assert.ok(n.pos.y >= 0 && n.pos.z >= -0.801);
      for (let i = 0; i < 60 && !body.asleep; i++)
        system.update(0.02, new THREE.Vector3(0, 0, 4));
      assert.ok(body.asleep && body.still > 0.205, role + " phase " + phase);
      for (const n of body.points) assert.ok(n.pos.y >= 0 && n.pos.z >= -0.801);
      const b = bounds(a.root);
      assert.ok(Number.isFinite(b.max.y) && b.min.y > -0.09);
    }
});

const locationOf = (a, bone) =>
  a.bones.get(bone).getWorldPosition(new THREE.Vector3());
async function staggerFixture(height, zone = "shoulder_r") {
  const { system, a } = await actor("worker", "infected");
  const player = new THREE.Vector3(0, 0, 3);
  const hits = [];
  system.sound.surface = (kind, point) => hits.push({ kind, point });
  if (height)
    system.world.boxes = [{ x: 0.98, z: 0, w: 1, d: 2, minY: 0, maxY: height }];
  const advance = (n, dt = 1 / 60) => {
    for (let i = 0; i < n; i++) system.update(dt, player, { active: false });
  };
  a.phase = 1;
  a.clips[a.action].time = 0.1;
  advance(14);
  const rest = a.visual.position.y;
  system.hit(
    a,
    35,
    locationOf(a, zone.startsWith("leg") ? "calf_r" : "upperarm_r"),
    new THREE.Vector3(0.14, 0, -1).normalize(),
    zone,
    1,
  );
  return { system, a, player, advance, rest, hits };
}
for (const height of [2.6, 0.92]) {
  test(
    "a stagger braces the free hand on a " +
      (height > 2 ? "wall" : "counter") +
      " and releases it after regaining balance",
    async () => {
      const { a, advance, hits, rest } = await staggerFixture(height);
      advance(17);
      const g = a.recovery.grip;
      assert.equal(g.side, "l");
      assert.equal(g.locked, true);
      assert.equal(g.edge, height < 1.2);
      const pinned = locationOf(a, "hand_l");
      assert.ok(pinned.distanceTo(g.target) < 0.026);
      if (g.edge) assert.ok(Math.abs(pinned.y - height) < 0.065);
      else assert.ok(Math.abs(pinned.x - 0.48) < 0.065);
      advance(10);
      assert.ok(pinned.distanceTo(locationOf(a, "hand_l")) < 0.032);
      assert.equal(hits.length, 1);
      advance(48);
      assert.equal(a.recovery, null);
      assert.equal(a.visual.position.y, rest);
      assert.ok(pinned.distanceTo(locationOf(a, "hand_l")) > 0.12);
    },
  );
}
test("a low obstacle cannot catch a stumble, the injured leg lifts first and the hips buckle", async () => {
  const { a, advance, rest } = await staggerFixture(0.25, "leg_r");
  advance(12);
  assert.ok(locationOf(a, "foot_r").y > locationOf(a, "foot_l").y + 0.075);
  advance(15);
  assert.ok(!a.recovery.grip);
  assert.ok(a.visual.position.y < rest - 0.22);
  advance(55);
  assert.equal(a.visual.position.y, rest);
});
test("a repeat impact breaks a grip, blocks attacks and hands the moving skeleton off to gravity", async () => {
  const { system, a, advance, player } = await staggerFixture(2.6);
  advance(19);
  assert.ok(a.recovery.grip.locked);
  const dir = new THREE.Vector3(0, 0, -1);
  system.hit(a, 26, locationOf(a, "upperarm_l"), dir, "arm_l");
  assert.equal(a.recovery.grip, null);
  assert.ok(a.recovery.strain > 1);
  a.attack = 0;
  const close = player.clone().setZ(0.72);
  for (let i = 0; i < 7; i++) system.update(0.02, close);
  assert.equal(a.swing, null);
  system.hit(a, 100, locationOf(a, "spine_02"), dir, "abdomen");
  assert.equal(a.dead, true);
  const before = locationOf(a, "pelvis");
  assert.equal(a.collapse.body, null);
  advance(8);
  assert.ok(locationOf(a, "pelvis").y < before.y - 0.06);
  assert.equal(system.rayHit(new THREE.Vector3(0, 1.1, 3), dir), null);
  advance(58, 0.035);
  assert.ok(a.collapse.body.asleep);
  assert.equal(a.recovery, null);
});
test("the infection shader stays on infected materials and uses finite rest coordinates on every rig", async () => {
  for (const role of ["resident", "female", "worker"]) {
    const { system, a } = await actor(role, "infected");
    const healthy = system.add(
      "civilian",
      new THREE.Vector3(2, 0, 2),
      "",
      role,
    );
    for (const m of ["Face", "Fabric"]) {
      const find = (actor) =>
        actor.visual
          .getObjectByProperty("isSkinnedMesh", true)
          .parent.children.find((n) => n.material?.name === m);
      const sick = find(a),
        other = find(healthy);
      assert.notEqual(
        sick.material.customProgramCacheKey(),
        other.material.customProgramCacheKey(),
      );
      const attr = sick.geometry.getAttribute("neutral");
      assert.equal(attr.count, sick.geometry.attributes.position.count);
      assert.ok(attr.array.every(Number.isFinite));
    }
  }
});

test("the contact wardrobe leaves the skin atlas alone and spectacles remain attached to the head", async () => {
  const { system } = await actor("contact");
  system.world.siteId = "press";
  const a = system.add("contact", new THREE.Vector3(), "Auditor", "contact");
  const frames = a.head.children.find((child) => child.isGroup);
  assert.ok(frames?.children.length >= 5);
  assert.ok(a.beard > 0.8);
  a.visual.traverse((n) => {
    if (n.material?.name === "Fabric") {
      const mask = n.geometry.getAttribute("garment");
      assert.ok(mask.array.includes(0) && mask.array.includes(1));
    }
    if (n.material?.name === "Face") {
      assert.equal(n.material.customProgramCacheKey(), "portrait");
      assert.ok(
        n.geometry.getAttribute("neutral").array.every(Number.isFinite),
      );
    }
  });
  const eye = a.bones.get("face_LEye"),
    start = eye.quaternion.clone();
  a.engaged = true;
  for (let i = 0; i < 180; i++)
    system.update(1 / 60, new THREE.Vector3(0.44, 0, 1.4));
  assert.ok(eye.quaternion.angleTo(start) < 0.25);
  system.clear();
});

test("the eleven fitted contacts have distinct faces, working skin weights and preserved speech shapes", async () => {
  const ids = new Set(),
    meshes = new Set();
  for (const [site, role] of Object.entries({
    flat: "worker",
    market: "contact",
    wash: "resident",
    clinic: "female",
    press: "contact",
    motel: "female",
    diner: "resident",
    pool: "contact",
    chapel: "contact",
    studio: "female",
    storage: "resident",
  })) {
    const { system } = await actor(role);
    system.world.siteId = site;
    const contact = system.add("contact", new THREE.Vector3(), "", role);
    ids.add(contact.identity);
    let face;
    contact.visual.traverse((m) => {
      if (m.material?.name === "Face") face = m;
    });
    const g = face.geometry,
      a = g.attributes;
    meshes.add(g);
    assert.ok(g.morphAttributes.position.length > 5);
    assert.equal(a.portraitUV.count, a.position.count);
    assert.equal(g.morphAttributes.position[0].count, a.position.count);
    let mapped = 0;
    for (let i = 0; i < a.position.count; i++) {
      const weight = new THREE.Vector4().fromBufferAttribute(a.skinWeight, i);
      const norm = new THREE.Vector3()
        .fromBufferAttribute(a.normal, i)
        .length();
      assert.ok(Math.abs(weight.x + weight.y + weight.z + weight.w - 1) < 0.01);
      assert.ok(norm > 0.8 && norm < 1.2);
      if (a.portraitUV.getZ(i) > 0.5) mapped++;
    }
    assert.ok(mapped > 150);
    selectCharacterDetail(contact, 16);
    assert.equal(face.geometry.index.count * 4, g.index.count);
    assert.equal(
      face.geometry.attributes.portraitUV.array.buffer,
      g.attributes.portraitUV.array.buffer,
    );
    assert.equal(
      face.geometry.attributes.position.count,
      face.geometry.morphAttributes.position[0].count,
    );
    selectCharacterDetail(contact, 10);
    assert.notEqual(face.geometry, g);
    selectCharacterDetail(contact, 4);
    assert.equal(face.geometry, g);
  }
  assert.equal(ids.size, JOBS.length);
  assert.equal(meshes.size, JOBS.length);
});

test("each contract role gets a separate fitted face independent of spawn history", () => {
  const seen = new Set();
  for (const { location, person, spawns, cast } of JOBS) {
    function unique(kind, i = 0) {
      const face = casting(kind, location, cast?.[i], 0, i);
      assert.equal(face, casting(kind, location, cast?.[i], 31, i));
      assert.ok(
        face >= 0 && face < 43 && !seen.has(face),
        location + " duplicate face " + face,
      );
      seen.add(face);
    }
    unique("contact");
    if (person) unique("civilian");
    if (spawns) {
      assert.equal(spawns.length, cast.length);
      spawns.forEach((_, i) => unique("infected", i));
    }
  }
  assert.equal(seen.size, 41);
});

test("all four fitted heads isolate moving eyes from portrait color and aim both at the same point", async () => {
  for (const role of ["resident", "contact", "worker", "female"]) {
    const { a, system } = await actor(role, "infected");
    let g;
    a.visual.traverse((n) => {
      if (n.material?.name === "Face") g = n.geometry;
    });
    const { neutral, portraitUV, normal } = g.attributes;
    const count = [0, 0];
    assert.ok(normal.array.every(Number.isFinite));
    for (let i = 0; i < neutral.count; i++) {
      const sign = neutral.getW(i);
      if (!sign) continue;
      assert.equal(portraitUV.getZ(i), 0);
      assert.equal(Math.sign(neutral.getX(i)), sign);
      count[sign === 1 ? 0 : 1]++;
    }
    assert.ok(count.every((n) => n > 200));
    const eyes = ["face_LEye", "face_REye"].map((name) => a.bones.get(name));
    const rotation = (b) => b.getWorldQuaternion(new THREE.Quaternion());
    const forward = a.lookAxis.clone().applyQuaternion(rotation(a.head));
    const axes = eyes.map((b) =>
      forward.clone().applyQuaternion(rotation(b).invert()),
    );
    const points = eyes.map((b) => b.getWorldPosition(new THREE.Vector3()));
    const target = points[0]
      .clone()
      .lerp(points[1], 0.5)
      .addScaledVector(forward, 0.94);
    a.phase = (Math.PI - a.id) / 1.71;
    fixate(a, target);
    eyes.forEach((eye, i) => {
      const line = target.clone().sub(points[i]).normalize();
      assert.ok(
        axes[i].applyQuaternion(rotation(eye)).angleTo(line) < 0.016,
        role,
      );
    });
    system.clear();
  }
});

test("short hair follows the head, shares buffers at distance and switches detail per actor", async () => {
  for (const role of ["worker", "contact"]) {
    const { a, system } = await actor(role, "infected");
    const near = a.crop.geometry;
    const other = system.add("infected", new THREE.Vector3(1, 0, 0), "", role);
    assert.equal(other.crop.geometry, near);
    const { skinIndex, skinWeight, position } = near.attributes;
    assert.ok(position.array.every(Number.isFinite));
    for (let i = 0; i < position.count; i++) {
      assert.equal(a.crop.skeleton.bones[skinIndex.getX(i)].name, "head");
      assert.equal(skinWeight.getX(i), 1);
    }
    selectCharacterDetail(a, 16);
    const low = a.crop.geometry;
    assert.ok(low.index.count < near.index.count * 0.14);
    assert.equal(low.attributes.position, position);
    assert.equal(other.crop.geometry, near);
    selectCharacterDetail(a, 10);
    assert.equal(a.crop.geometry, low);
    selectCharacterDetail(a, 3);
    assert.equal(a.crop.geometry, near);
    system.clear();
  }
});

test("only bots wear the three fitted uniform pieces, retained on respawn", async () => {
  for (const [slot, role] of [
    "worker",
    "female",
    "resident",
    "contact",
  ].entries()) {
    const { system, a } = await actor(role);
    assert.equal(a.uniform, undefined);
    assert.equal(
      system.add("infected", new THREE.Vector3(), "", role).uniform,
      undefined,
    );
    system.library.models.carbine = {
      scene: new THREE.Mesh(
        new THREE.BoxGeometry(),
        new THREE.MeshBasicMaterial(),
      ),
    };
    const spawn = () =>
      system.add("bot", new THREE.Vector3(2, 0, 3), "Rook", role, slot);
    const bot = spawn();
    assert.equal(bot.outfit.cut, 4);
    assert.equal(bot.uniform.length, 3);
    const anchors = [
      bot.head,
      bot.bones.get("spine_03"),
      bot.bones.get("pelvis"),
    ];
    bot.uniform.forEach((mesh, i) => {
      assert.equal(mesh.parent, anchors[i]);
      assert.ok(
        mesh
          .getWorldPosition(new THREE.Vector3())
          .distanceTo(anchors[i].getWorldPosition(new THREE.Vector3())) < 0.25,
      );
    });
    bot.visual.traverse((n) => {
      if (n.material?.name === "Hair") assert.equal(n.visible, false);
    });
    system.clear();
    const next = spawn();
    next.uniform.forEach((m, i) => {
      assert.notEqual(m, bot.uniform[i]);
      assert.equal(m.geometry, bot.uniform[i].geometry);
    });
    system.clear();
  }
});

async function arenaBot(role = "worker", slot = 0) {
  const { system } = await actor(role);
  system.clear();
  system.world.sightClear = () => true;
  system.library.models.carbine = {
    scene: new THREE.Mesh(
      new THREE.BoxGeometry(),
      new THREE.MeshBasicMaterial(),
    ),
  };
  const bot = system.add("bot", new THREE.Vector3(), "", role, slot);
  bot.attack = 999;
  bot.phase = 1.25;
  bot.mixer.setTime(0.48);
  const player = new THREE.Vector3(0, 0, 2.7);
  const update = (active = true, dt = 1 / 60) =>
    system.update(dt, player, { mode: "bots", active });
  return { bot, system, player, update };
}
test("bot sidesteps alternate load and land audibly with a planted support foot", async () => {
  for (const [slot, role] of [
    "worker",
    "female",
    "resident",
    "contact",
  ].entries()) {
    const { bot, system, update } = await arenaBot(role, slot);
    let steps = 0,
      lift = 0;
    system.sound.boot = (at, id, sign, speed) => {
      assert.equal(id, slot);
      assert.ok(at.y < 0.12 && at.y > 0.08 && Number.isFinite(speed));
      steps++;
    };
    for (let i = 0; i < 110; i++) {
      update(true, slot % 2 ? 1 / 45 : 1 / 60);
      const m = bot.motion;
      const support = m.feet.filter((f) => f !== m.swing?.foot);
      const planted = Math.min(
        ...support.map((f) =>
          f.bone.getWorldPosition(new THREE.Vector3()).distanceTo(f.at),
        ),
      );
      assert.ok(planted < 0.061, role + " support " + planted);
      if (m.swing)
        lift = Math.max(lift, m.swing.foot.at.y - m.swing.foot.height);
      assert.ok(m.feet[0].at.distanceTo(m.feet[1].at) < 0.61);
    }
    assert.ok(lift > 0.03 && steps >= 2);
    assert.ok(bot.clothing.tension.toArray().every(Number.isFinite));
    system.clear();
  }
});
test("the lower scarf follows the chest as the head turns, and each vest settles independently", async () => {
  const { bot, player, system, update } = await arenaBot();
  const other = system.add(
    "bot",
    new THREE.Vector3(-5, 0, -4),
    "",
    "worker",
    0,
  );
  assert.equal(other.uniform[0].geometry, bot.uniform[0].geometry);
  assert.notEqual(other.clothing.tension, bot.clothing.tension);
  assert.notEqual(other.uniform[0].material, bot.uniform[0].material);
  player.x = 1.84;
  for (let i = 0; i < 12; i++) update(false);
  bot.head.rotateY(0.38);
  settleKit(bot, 0);
  const [helmet, chest] = bot.uniform,
    k = bot.clothing;
  const hem = new THREE.Vector3(0, -0.23, -0.09);
  const moved = hem
    .clone()
    .applyMatrix4(k.collar)
    .applyMatrix4(helmet.matrixWorld);
  const expected = hem
    .clone()
    .applyMatrix4(k.rest)
    .applyMatrix4(chest.matrixWorld);
  assert.ok(expected.distanceTo(moved) < 1e-5);
  assert.ok(
    moved.distanceTo(hem.clone().applyMatrix4(helmet.matrixWorld)) > 0.005,
  );
  assert.ok(Math.abs(k.tension.x) > 0.02);
  for (let i = 0; i < 100; i++) update(false);
  // Only the slow idle weight shift remains once the turn settles.
  assert.ok(Math.abs(k.tension.x - bot.motion.shift * 0.35) < 0.018);
  assert.ok(Math.abs(k.sway.v) < 0.15);
  system.clear();
});
test("a close encounter provokes one brace and impacts settle on the correct side", async () => {
  const { bot, system, player, update } = await arenaBot();
  player.z = 1.35;
  update();
  assert.ok(bot.motion.brace.x > 0);
  const blink = bot.closedAt;
  for (let i = 0; i < 9; i++) update();
  assert.equal(blink, bot.closedAt);
  for (const [side, sign] of [
    ["l", 1],
    ["r", -1],
  ]) {
    system.hit(
      bot,
      10,
      locationOf(bot, "upperarm_" + side),
      new THREE.Vector3(0, 0, -1),
      "shoulder_" + side,
      0.86,
    );
    update(false);
    assert.ok(bot.motion.twist.x * sign > 0);
    assert.ok(bot.motion.flinch > 0.75);
    for (let i = 0; i < 90; i++) update(false);
    assert.ok(bot.motion.flinch < 0.01 && Math.abs(bot.motion.twist.x) < 0.01);
  }
  system.clear();
});

test("boots hold fixed through reversals across rigs and frame rates", async () => {
  const axis = new THREE.Vector3(),
    actual = new THREE.Vector3();
  for (const [slot, role] of [
    "worker",
    "female",
    "resident",
    "contact",
  ].entries()) {
    const { bot, player, system, update } = await arenaBot(role, slot);
    for (const hz of [30, 60, 120]) {
      const m = bot.motion;
      let transfer = 0;
      for (let i = 0; i < hz * 2; i++) {
        const t = i / hz,
          angle = t < 0.15 ? 0 : t < 0.98 ? 3.12 : t < 1.58 ? 0.24 : -2.4;
        const anchors = m.feet.map((f) => f.at.clone());
        const swinging = m.swing?.foot;
        player.set(
          bot.pos.x + 2 * Math.sin(angle),
          0,
          bot.pos.z + 2 * Math.cos(angle),
        );
        update(true, 1 / hz);
        if (m.swing?.foot && m.swing.foot !== swinging) transfer++;
        axis.set(1, 0, 0).applyQuaternion(bot.root.quaternion);
        const gap = m.feet[0].at.clone().sub(m.feet[1].at).dot(axis);
        assert.ok(gap > 0, role + " crossed stance " + gap);
        m.feet.forEach((f, j) => {
          if (f === m.swing?.foot) return;
          if (i > 0 && f !== swinging)
            assert.ok(f.at.distanceTo(anchors[j]) < 1e-6);
          const err = f.bone.getWorldPosition(actual).distanceTo(f.at);
          assert.ok(err < 0.001, role + " plant error " + err + " at " + hz);
          assert.ok(
            f.thigh.getWorldPosition(actual).distanceTo(f.at) < f.reach + 0.002,
          );
          assert.ok(
            Math.abs(
              Math.atan2(
                Math.sin(f.yaw - bot.root.rotation.y),
                Math.cos(f.yaw - bot.root.rotation.y),
              ),
            ) < 1.08,
          );
        });
      }
      assert.ok(transfer >= 3);
    }
    system.clear();
  }
});

test("gear compresses against a shelf, stays tethered and releases with the body", async () => {
  const { bot, system, update } = await arenaBot();
  const k = bot.clothing.physics;
  system.world.boxes = [];
  for (let i = 0; i < 40; i++) update(false);
  const bag = k.nodes[4],
    other = k.nodes[3];
  const free = bag.at.x;
  assert.ok(other.offset.w > 0, "the opposite leg presses against its pouch");
  const face = free + bag.radius - 0.018;
  const shelf = { x: face + 0.1, w: 0.2, z: 0, d: 1, minY: 0, maxY: 1.4 };
  system.world.boxes.push(shelf);
  for (let i = 0; i < 12; i++) update(false);
  assert.ok(bag.at.x + bag.radius < face + 0.001);
  assert.ok(bag.offset.w > 0.2);
  assert.ok(other.offset.w < bag.offset.w);
  for (const n of k.nodes) {
    assert.ok(n.at.distanceTo(n.rest) <= n.travel + 0.001);
    if (n.parent >= 0) assert.ok(n.at.distanceTo(k.nodes[n.parent].at) < 0.06);
  }
  system.world.boxes.length = 0;
  for (let i = 0; i < 40; i++) update(false);
  assert.ok(bag.at.x > free - 0.008);
  assert.equal(k.near.length, 0);
  system.clear();
});

test("distant gear uses a bounded update rate and resets after a teleport", async () => {
  const { bot, player, system, update } = await arenaBot("female", 1);
  player.z = 8;
  update(false);
  const k = bot.clothing.physics;
  update(false);
  assert.ok(k.elapsed > 0);
  update(false);
  assert.equal(k.elapsed, 0);
  bot.pos.set(3, 0, 1);
  player.copy(bot.pos);
  player.z += 2;
  update(false);
  for (const n of k.nodes) {
    assert.ok(n.at.distanceTo(n.rest) < 0.115);
    assert.ok(n.v.length() < 1.71);
  }
  system.clear();
});
