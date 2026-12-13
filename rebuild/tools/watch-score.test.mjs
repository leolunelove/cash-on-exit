import test from "node:test";
import assert from "node:assert/strict";
import {
  period,
  shotAt,
  foley,
  soundtrack,
  taps,
  reply,
  dropout,
  bell,
  hinge,
} from "../src/watch-score.js";

test("the five motel takes loop cleanly and use the contact times of the rig", () => {
  assert.equal(period, 41);
  const names = [0, 8, 17, 25, 33, 41].map((t) => shotAt(t).id);
  assert.deepEqual(names, [
    "sleeve",
    "visitor",
    "broadcast",
    "queue",
    "inside",
    "sleeve",
  ]);
  const events = (time, name) =>
    shotAt(time)
      .cues.filter((e) => e[1] === name)
      .map((e) => e[0]);
  assert.deepEqual(events(8, "knock"), taps);
  assert.equal(events(8, "answer")[0], reply);
  assert.deepEqual(events(17, "relay"), [dropout]);
  assert.deepEqual(events(25, "chime"), [bell]);
  assert.deepEqual(events(33, "creak"), [hinge]);
});

test("sampled clocks emit once at different frame rates and stop cleanly", () => {
  for (const fps of [14, 20, 30, 60]) {
    const log = [],
      active = new Set();
    const score = soundtrack({
      play(name) {
        log.push(name);
        const source = { name };
        active.add(source);
        return source;
      },
      fade(source) {
        active.delete(source);
      },
    });
    const expected = [];
    for (let i = 0; i < period; i += shotAt(i).duration)
      expected.push(...shotAt(i).cues.map((c) => c[1]));
    for (let i = 0; i < period * fps * 2; i++) {
      const shot = shotAt(i / fps);
      score.follow(shot, true);
      score.follow(shot, true);
    }
    assert.deepEqual(log, [...expected, ...expected]);
    score.stop();
    assert.equal(active.size, 0);
  }
});

test("still frames, seeking and skipped cues never burst into the next shot", () => {
  const log = [];
  const score = soundtrack({ play: (n) => log.push(n), fade() {} });
  for (const t of [1, 1.66, 1.8, 2, 2.2]) score.follow(shotAt(t), false);
  score.follow(shotAt(9), true);
  score.follow(shotAt(13), true);
  score.follow(shotAt(14.09), true);
  assert.deepEqual(log, []);
  score.follow(shotAt(14.18), true);
  assert.deepEqual(log, ["answer"]);
});

test("scene cues fit inside their cuts and end at silence with stereo headroom", () => {
  for (let t = 0; t < period; t += shotAt(t).duration) {
    const { duration, cues } = shotAt(t);
    for (const [time, name] of cues) {
      const [l, r] = foley(name);
      assert.ok(time + l.length / 22050 <= duration, name);
      assert.equal(l.length, r.length);
      assert.notDeepEqual(l, r);
      for (const samples of [l, r]) {
        let peak = 0;
        for (const s of samples) peak = Math.max(Math.abs(s), peak);
        assert.ok(peak > 0.01 && peak < 0.95, name + " " + peak);
        assert.ok(samples[0] === 0 && samples.at(-1) === 0);
      }
    }
  }
});
