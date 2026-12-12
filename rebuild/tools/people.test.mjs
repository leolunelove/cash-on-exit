import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { Actors } from "../src/actors.js";
import { World } from "../src/world.js";
import { collapsePose } from "../src/character-performance.js";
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
  for (const role of ["worker", "resident", "contact", "female"]) {
    const { a, system } = await actor(role, "infected");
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
    assert.ok(body.asleep);
    for (const n of body.points) assert.ok(n.pos.y >= 0 && n.pos.z >= -0.801);
    const b = bounds(a.root);
    assert.ok(Number.isFinite(b.max.y) && b.min.y > -0.09);
  }
});
