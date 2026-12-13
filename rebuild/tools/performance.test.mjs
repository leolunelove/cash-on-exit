import test from "node:test";
import assert from "node:assert/strict";
import { FrameBudget } from "../src/performance.js";

function frames(budget, fps, n) {
  let changes = 0;
  for (let i = 0; i < n; i++) if (budget.sample(1 / fps)) changes++;
  return changes;
}
test("brief stalls and hidden-tab gaps cannot lower resolution", () => {
  const b = new FrameBudget();
  frames(b, 60, 95);
  b.sample(1.5);
  frames(b, 25, 17);
  frames(b, 60, 240);
  assert.equal(b.level, 0);
});
test("quality changes in steps and only returns after sustained headroom", () => {
  const b = new FrameBudget();
  assert.equal(frames(b, 30, 50), 0);
  assert.equal(frames(b, 30, 15), 1);
  assert.equal(frames(b, 60, 530), 0);
  assert.equal(frames(b, 60, 100), 1);
  assert.equal(b.level, 0);
  assert.equal(frames(b, 25, 450), 3);
  const low = b.ratio(1920, 1080, 1);
  assert.ok(low >= 0.64 && low < 0.8);
  assert.equal(b.ratio(800, 480, 1), 1);
  b.reset();
  assert.equal(b.level, 3);
  assert.equal(frames(b, 60, 2000), 3);
  assert.ok(b.ratio(3840, 2160, 2) <= 2 / 3);
});

test("alternating missed refreshes and persistent overload reduce work", () => {
  const b = new FrameBudget();
  for (let i = 0; i < 96; i++) b.sample(i % 2 ? 1 / 60 : 1 / 30);
  assert.equal(b.level, 1);
  frames(b, 5, 30);
  assert.equal(b.level, 2);
});
