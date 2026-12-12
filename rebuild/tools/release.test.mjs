import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { assets } from "../assets.mjs";
import { packModel } from "../pack-art.mjs";
import { World } from "../src/world.js";
import { Library } from "../src/library.js";
import * as THREE from "three";

function glb(bytes) {
  const end = 20 + bytes.readUInt32LE(12);
  assert.equal(bytes.length, bytes.readUInt32LE(8));
  return {
    doc: JSON.parse(bytes.subarray(20, end)),
    data: bytes.subarray(end + 8),
  };
}
function stream(model, i) {
  const v = model.doc.bufferViews[i],
    s = v.extensions?.EXT_meshopt_compression ?? v;
  assert.equal(s.buffer, 0);
  const start = s.byteOffset ?? 0;
  assert.ok(start + s.byteLength <= model.data.length);
  return model.data.subarray(start, start + s.byteLength);
}
for (const key of [
  "models/resident.glb",
  "models/marker.glb",
  "props/desk.glb",
]) {
  test("repacked " + key + " preserves every non-image stream", async () => {
    const raw = await readFile(
      new URL("../../public/" + assets[key], import.meta.url),
    );
    const output = await packModel(raw, key);
    assert.ok(output.length < raw.length * 0.7);
    const from = glb(raw),
      to = glb(output);
    const images = new Set(to.doc.images.map((i) => i.bufferView));
    for (const [i] of from.doc.bufferViews.entries()) {
      if (images.has(i))
        assert.equal(stream(to, i).toString("ascii", 8, 12), "WEBP");
      else assert.deepEqual(stream(to, i), stream(from, i));
    }
    assert.deepEqual(to.doc.nodes, from.doc.nodes);
    assert.deepEqual(to.doc.animations, from.doc.animations);
  });
}
test("progress keeps loaded props and decals intact until entry", () => {
  const library = new Library();
  const prop = {},
    decal = {};
  library.props.desk = prop;
  library.decals.leaking001 = decal;
  let value = 0;
  library.progress = (p) => {
    assert.ok(p > value);
    value = p;
  };
  for (let i = 0; i < 38; i++) library.ready();
  assert.equal(value, 1);
  assert.equal(library.props.desk, prop);
  assert.equal(library.decals.leaking001, decal);
});
test("a swinging door keeps its route while physics still blocks the opening", () => {
  const world = new World(new THREE.Scene(), {});
  const door = world.doorway(0, 0, "z", 1.12);
  world.toggle(door, new THREE.Vector3(0.5, 0, -2));
  assert.ok(world.blocked(0.5, 0));
  assert.ok(!world.navigationBlocked(0.5, 0));
  door.blocked = true;
  assert.ok(world.navigationBlocked(0.5, 0));
});
test("room resets release transient geometry without disposing shared surfaces", () => {
  const world = new World(new THREE.Scene(), {});
  let released = 0;
  const material = world.mat("#dddddd");
  material.addEventListener("dispose", () =>
    assert.fail("released a shared surface"),
  );
  world
    .cable(
      [
        [0, 0, 0],
        [1, 0, 1],
        [2, 0, 0],
      ],
      0.01,
      "#dddddd",
    )
    .geometry.addEventListener("dispose", () => released++);
  world.clear();
  world.clear();
  assert.equal(released, 1);
});
