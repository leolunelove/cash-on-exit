import test from "node:test";
import assert from "node:assert/strict";
import { panelPCM, PanelSound } from "../src/panel-sound.js";

function peak(channel, from = 0, to = Infinity) {
  let max = 0;
  for (const sample of channel.subarray(
    Math.round(from * 22050),
    Math.round(to * 22050),
  ))
    max = Math.max(max, Math.abs(sample));
  return max;
}

test("the opening follows the arrow, exposure, hold and docking in the 2.32 second title", () => {
  const [l, r] = panelPCM("opening");
  for (const channel of [l, r]) {
    assert.equal(peak(channel, 0, 0.08), 0);
    for (const time of [0.082, 0.39, 0.454, 0.63, 1.934])
      assert.ok(peak(channel, time, time + 0.035) > 0.045, time);
    assert.ok(peak(channel, 1, 1.3) < peak(channel, 0.39, 0.5) * 0.25);
    assert.equal(peak(channel, 2.32), 0);
  }
});

test("stereo menu buffers have headroom, silent seams and distinct switch takes", () => {
  for (const name of [
    "room",
    "opening",
    "move",
    "confirm",
    "back",
    "enter",
    "live",
  ]) {
    const [l, r] = panelPCM(name);
    assert.notDeepEqual(l, r);
    for (const channel of [l, r]) {
      const high = peak(channel);
      assert.ok(high > 0.01 && high < 1, name);
      assert.ok(channel[0] === 0 && channel.at(-1) === 0, name);
    }
  }
  assert.notDeepEqual(panelPCM("move", 0), panelPCM("move", 1));
});

test("no queued autoplay burst, duplicate rooms or stacked hover sounds", (t) => {
  const page = { hidden: false };
  const original = globalThis.document;
  globalThis.document = page;
  t.after(() => {
    if (original) globalThis.document = original;
    else delete globalThis.document;
  });
  const sources = [];
  const ctx = {
    state: "suspended",
    currentTime: 0,
    createGain() {
      return { connect() {}, gain: { setTargetAtTime() {} } };
    },
    createBufferSource() {
      const source = {
        connect: (node) => node,
        start() {
          sources.push(source);
        },
        stop(at) {
          this.end = at;
        },
      };
      return source;
    },
  };
  const sound = { ctx, muted: false, stereo: (buffer) => buffer };
  const panel = new PanelSound(sound);
  panel.play("opening");
  panel.ambience(true);
  assert.equal(sources.length, 0);
  ctx.state = "running";
  panel.ambience(true);
  panel.ambience(true);
  assert.equal(sources.length, 1);
  assert.equal(sources[0].loop, true);
  const title = panel.play("opening");
  panel.fade(title, 0.055);
  assert.equal(title.end, 0.055);
  panel.play("move");
  ctx.currentTime = 0.023;
  panel.play("move");
  assert.equal(sources.length, 3);
  ctx.currentTime = 0.08;
  panel.play("move");
  assert.equal(sources.length, 4);
  panel.ambience(false);
  assert.ok(sources[0].end > ctx.currentTime);
  sound.muted = true;
  panel.play("live");
  panel.silence();
  assert.equal(panel.active.size, 0);
  sound.muted = false;
  page.hidden = true;
  panel.ambience(true);
  assert.equal(sources.length, 4);
});
