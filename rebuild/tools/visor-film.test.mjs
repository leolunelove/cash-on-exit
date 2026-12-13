import test from "node:test";
import assert from "node:assert/strict";
import { coverage, VisorFilm } from "../src/visor-film.js";

test("a raised visor stays clean and dust has a shorter reach than blood", () => {
  for (const kind of ["contact", "blood", "dust"])
    assert.equal(coverage(kind, 0, 0.2), 0);
  assert.equal(coverage("dust", 2.5, 1), 0);
  assert.ok(coverage("blood", 2.5, 1) > 0);
  assert.equal(coverage("blood", 4, 1), 0);
  assert.ok(coverage("blood", 0.5, 1) > coverage("blood", 2, 1));
});

test("the glove leaves transfer once, preserves new splashes and clears on reset", (t) => {
  let transfers = 0;
  const noop = () => {};
  const ctx = {
    save: noop,
    restore: noop,
    fillRect: noop,
    translate: noop,
    rotate: noop,
    scale: noop,
    beginPath: noop,
    arc: noop,
    lineTo: noop,
    closePath: noop,
    fill: noop,
    createRadialGradient: () => ({ addColorStop: noop }),
    drawImage() {
      transfers++;
    },
  };
  globalThis.document = {
    createElement: () => ({ getContext: () => ({ ...ctx, canvas: {} }) }),
  };
  t.after(() => {
    delete globalThis.document;
  });
  const u = { uStains: {}, uBeforeWipe: {}, uDirty: {}, uSwipe: {} };
  const film = new VisorFilm(u),
    sound = { noise: noop };
  film.hit("blood", 0.7);
  const before = u.uStains.value;
  film.start(sound);
  assert.equal(u.uBeforeWipe.value, before);
  film.update({ kind: "wipe", time: 0.36 }, false);
  assert.ok(u.uSwipe.value > 0 && u.uSwipe.value < 1);
  film.update(null, false);
  assert.equal(u.uDirty.value, 1);
  assert.ok(transfers > 0);
  transfers = 0;
  film.start(sound);
  film.update(null, true);
  assert.equal(transfers, 0);
  assert.equal(u.uDirty.value, 0);
  film.hit("dust", 0.6);
  film.start(sound);
  film.hit("blood", 0.6);
  film.update(null, false);
  assert.equal(film.fresh, true);
  film.reset();
  assert.equal(u.uDirty.value, 0);
  assert.equal(film.fresh, false);
});
