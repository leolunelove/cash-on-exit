import test from 'node:test';
import assert from 'node:assert/strict';
import { screenToCamera, cameraToScreen, sourceFov, exposureTarget, adaptExposure } from '../src/optics.js';
import * as THREE from 'three';
import { World } from '../src/world.js';

test('ready weapon anchors and aiming rays survive the bodycam lens across aspect ratios', () => {
  for (const aspect of [9 / 16, 1, 4 / 3, 16 / 9, 21 / 9]) {
    for (const focus of [0, .5, 1]) for (const [x, y] of [[0, 0], [.19, -.36], [-.4, .25]]) {
      const p = screenToCamera(x, y, .36, aspect, focus);
      const screen = cameraToScreen(p.x, p.y, p.z, aspect, focus);
      assert.ok(Math.abs(screen.x - x) < 1e-8);
      assert.ok(Math.abs(screen.y - y) < 1e-8);
      // The source render covers the sampled ray, including portrait framing.
      const tan = Math.tan(sourceFov(aspect) * Math.PI / 360);
      assert.ok(Math.abs(p.x / -p.z) < tan * aspect);
      assert.ok(Math.abs(p.y / -p.z) < tan);
    }
  }
});
test('exposure protects highlights, retains dark rooms and closes faster than it opens', () => {
  assert.equal(exposureTarget(-14, .0001), 2.8);
  assert.equal(exposureTarget(2, 100), .35);
  const closing = 1 - adaptExposure(1, .5, .1);
  const opening = adaptExposure(1, 2, .1) - 1;
  assert.ok(closing > opening);
  for (const dt of [.001, .016, .16, 4]) {
    assert.ok(adaptExposure(1, 2, dt) <= 2);
    assert.ok(adaptExposure(1, .35, dt) >= .35);
  }
});
test('real window aperture admits light while its sill and neighbouring wall remain solid', () => {
  const world = new World(new THREE.Scene(), { materials: { plaster: new THREE.MeshStandardMaterial() } });
  world.windowWall(-3.5, -4.5, 4.5, [-2.3], 2.1, 1.74, 1.25);
  world.root.updateMatrixWorld(true);
  const cast = (y, z) => new THREE.Raycaster(new THREE.Vector3(0, y, z), new THREE.Vector3(-1, 0, 0), 0, 5).intersectObject(world.root, true);
  assert.equal(cast(1.74, -2.3).length, 0);
  assert.ok(cast(.5, -2.3).length > 0);
  assert.ok(cast(2.6, -2.3).length > 0);
  assert.ok(cast(1.74, 0).length > 0);
});
