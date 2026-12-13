import test from "node:test";
import assert from "node:assert/strict";
import { JOBS } from "../src/state.js";
import { lettering } from "../src/lettering.js";
import { opening } from "../src/opening.js";

test("all contracts and fixed headings fit the title alphabet", () => {
  for (const title of [
    ...JOBS.map((j) => j.name),
    "Controls",
    "Workbench",
    "Paused",
    "Extracted",
    "Signal lost",
    "Unable to load",
    "Victory",
    "Defeat",
    "Contract failed",
  ]) {
    const svg = lettering(title);
    assert.ok(svg?.startsWith("<svg"), title);
    assert.equal(
      svg.match(/<path /g)?.length,
      title.replaceAll(" ", "").length,
      title,
    );
    assert.doesNotMatch(svg, /NaN|undefined/);
  }
  assert.equal(lettering("<unknown>"), null);
});

test("intro tracks viewport changes, consumes skip once, and respects reduced motion", async (t) => {
  const viewport = new EventTarget(),
    media = new EventTarget(),
    mark = new EventTarget();
  const props = new Map(),
    body = { dataset: {} };
  Object.assign(mark, {
    offsetLeft: 0,
    offsetTop: 0,
    offsetWidth: 200,
    offsetHeight: 200,
    style: { setProperty: (k, v) => props.set(k, v) },
    parentElement: { getBoundingClientRect: () => ({ left: 70, top: 100 }) },
  });
  const panel = { querySelector: () => mark };
  for (const [name, v] of Object.entries({
    innerHeight: 600,
    innerWidth: 1000,
    document: { body },
    matchMedia: () => media,
    addEventListener: viewport.addEventListener.bind(viewport),
  })) {
    const old = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, {
      value: v,
      writable: true,
      configurable: true,
    });
    t.after(() => {
      if (old) Object.defineProperty(globalThis, name, old);
      else delete globalThis[name];
    });
  }
  const done = opening(panel);
  assert.equal(props.get("--dx"), "330px");
  globalThis.innerHeight = 800;
  viewport.dispatchEvent(new Event("resize"));
  assert.equal(props.get("--dy"), "200px");
  assert.ok("intro" in body.dataset);
  const skip = () =>
    viewport.dispatchEvent(
      Object.assign(new Event("keydown", { cancelable: true }), {
        code: "Enter",
      }),
    );
  assert.equal(skip(), false);
  await done;
  assert.ok(!("intro" in body.dataset));
  assert.equal(skip(), true);
  const autoplay = opening(panel);
  mark.dispatchEvent(
    Object.assign(new Event("animationend"), { animationName: "lead" }),
  );
  assert.ok("intro" in body.dataset);
  mark.dispatchEvent(
    Object.assign(new Event("animationend"), { animationName: "dock" }),
  );
  await autoplay;
  assert.ok(!("intro" in body.dataset));
  media.matches = true;
  assert.equal(opening(panel), undefined);
  assert.ok(!("intro" in body.dataset));
});
