import test from "node:test";
import assert from "node:assert/strict";
import { Utterance, characterTone } from "../src/utterance.js";
import { syllablePCM, infectedPCM, spatialMix } from "../src/sound-design.js";
import { facialPerformance } from "../src/character-performance.js";

test("one dialogue clock reveals text and opens the matching mouth shape only during syllables", () => {
  const u = new Utterance("Wait. Stay by the door.", "The caretaker:contact");
  const spoken = [];
  let last = 0,
    quiet = false,
    moving = false;
  for (let t = 0; t < u.duration + 0.1; t += 0.01) {
    u.advance(0.01, (e) => spoken.push(e.index));
    assert.ok(u.cursor >= last && u.cursor <= u.text.length);
    last = u.cursor;
    if (u.pose.open > 0.1) moving = true;
    if (u.time > 0.3 && !u.finished && u.pose.open === 0) quiet = true;
    assert.ok(
      Number.isFinite(u.pose.open) && u.pose.open >= 0 && u.pose.open <= 1,
    );
  }
  assert.equal(new Set(spoken).size, spoken.length);
  assert.equal(spoken.length, u.events.filter((e) => e.sound).length);
  assert.ok(
    quiet && moving,
    "speech needs both mouth movement and punctuation rests",
  );
  assert.equal(u.finished, true);
  assert.equal(u.cursor, u.text.length);
  assert.equal(u.pose.open, 0);
});
test("acknowledging a line reveals it immediately without queuing more sounds", () => {
  const u = new Utterance("No trouble, please. Get the payment.", "Caretaker");
  u.advance(0.3);
  u.finish();
  let emitted = 0;
  u.advance(10, () => emitted++);
  assert.equal(emitted, 0);
  assert.equal(u.cursor, u.text.length);
  assert.equal(u.pose.open, 0);
});
test("slow frames do not replay a burst of old syllables", () => {
  const u = new Utterance(
    "Four people are still in there. They are not responding.",
    "Security",
  );
  let emitted = 0;
  u.advance(1.7, () => emitted++);
  assert.ok(emitted <= 1);
  const cursor = u.cursor;
  u.advance(0);
  assert.equal(u.cursor, cursor);
});
test("character tones are stable and distinct, and punctuation adds an audible rest", () => {
  assert.deepEqual(characterTone("Voss"), characterTone("Voss"));
  assert.notDeepEqual(characterTone("Voss"), characterTone("Caretaker"));
  const u = new Utterance("Wait. Stay.", "Security");
  const a = u.events.find((e) => e.cursor === 4);
  const b = u.events.find((e) => e.sound && e.cursor > 6);
  assert.ok(b.at - a.at > 0.34);
});
test("wordless speech and every infected sound have bounded finite samples and soft endpoints", () => {
  const u = new Utterance("No trouble, please.", "Caretaker");
  const clips = [
    ...u.events.filter((e) => e.sound).map((e) => syllablePCM(e, u.tone)),
    ...["breath", "call", "attack", "hurt", "death", "step"].map((k) =>
      infectedPCM(k, 41),
    ),
  ];
  for (const pcm of clips) {
    let power = 0,
      peak = 0;
    for (const v of pcm) {
      assert.ok(Number.isFinite(v));
      power += v * v;
      peak = Math.max(peak, Math.abs(v));
    }
    assert.ok(peak < 0.9 && peak > 0.05);
    assert.ok(Math.sqrt(power / pcm.length) > 0.01);
    assert.ok(Math.abs(pcm[0]) < 0.001 && Math.abs(pcm.at(-1)) < 0.005);
  }
});
test("spatial sound follows listener orientation and closed doors muffle level and brightness", () => {
  const at = { x: 3, z: -3 },
    listener = { x: 0, z: 0 };
  const right = spatialMix(at, listener, 0, false);
  const left = spatialMix(at, listener, Math.PI, false);
  const blocked = spatialMix(at, listener, 0, true);
  assert.ok(right.pan > 0 && left.pan < 0);
  assert.ok(blocked.volume < right.volume * 0.4);
  assert.ok(blocked.cutoff < right.cutoff / 3);
  assert.ok(spatialMix({ x: 15, z: 0 }, listener).volume < right.volume);
});
test("facial articulation uses the actual shared cue and settles in pauses", () => {
  const face = {
    morphTargetDictionary: { jaw_open: 0, viseme_a: 1, viseme_o: 2 },
    morphTargetInfluences: [0, 0, 0],
  };
  const a = {
    faces: [face],
    speaking: true,
    kind: "civilian",
    phase: 1,
    id: 1,
    speech: { open: 1, phoneme: 2 },
    stagger: 0,
  };
  facialPerformance(a, 0.2);
  assert.ok(face.morphTargetInfluences[0] > 0.2);
  assert.ok(face.morphTargetInfluences[1] > 0.25);
  assert.equal(face.morphTargetInfluences[2], 0);
  a.speech.open = 0;
  facialPerformance(a, 0.3);
  assert.ok(face.morphTargetInfluences[0] < 0.002);
  assert.ok(face.morphTargetInfluences[1] < 0.002);
});
