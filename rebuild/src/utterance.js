// Original, wordless speech. The text, sound and face share one game-time clock.
const vowels = { a: 2, e: 3, i: 3, o: 4, u: 4, f: 1, v: 1, p: 0, b: 0, m: 0 };
export function identitySeed(identity) {
  let n = 2166136261;
  for (const c of String(identity))
    n = Math.imul(n ^ c.charCodeAt(0), 16777619);
  return n >>> 0;
}
export function characterTone(identity) {
  const seed = identitySeed(identity);
  return {
    seed,
    pitch: 96 + (seed % 69),
    formant: 0.86 + ((seed >>> 8) % 29) / 100,
    grain: 0.07 + ((seed >>> 16) % 9) / 100,
  };
}
export class Utterance {
  constructor(text, identity = "resident") {
    this.text = String(text);
    this.tone = characterTone(identity);
    this.events = [];
    this.time = 0;
    this.index = 0;
    this.cursor = 0;
    this.finished = false;
    let at = 0.22,
      cursor = 0,
      count = 0;
    for (const token of this.text.match(
      /[\p{L}\p{N}'’]+|\s+|[^\p{L}\p{N}\s]/gu,
    ) ?? []) {
      if (/^[\p{L}\p{N}]/u.test(token)) {
        for (let i = 0; i < token.length; ) {
          const chunk = token.slice(i, i + 2 + ((count + this.tone.seed) % 2));
          i += chunk.length;
          cursor += chunk.length;
          const phoneme =
            vowels[chunk.toLowerCase().match(/[aeioufvpmb]/)?.[0]] ?? count % 5;
          const duration = 0.065 + ((count * 7 + this.tone.seed) % 5) * 0.008;
          this.events.push({
            at,
            duration,
            cursor,
            phoneme,
            sound: true,
            index: count,
            pitch:
              this.tone.pitch *
              (1 + Math.sin(count * 1.73 + this.tone.seed) * 0.075),
          });
          at +=
            duration + 0.014 + 0.009 * Math.sin(count * 1.51 + this.tone.seed);
          count++;
        }
      } else {
        cursor += token.length;
        this.events.push({ at, cursor, sound: false });
        at += /[.!?…]/.test(token) ? 0.41 : /[,;:—]/.test(token) ? 0.24 : 0.048;
        if (
          count > 3 &&
          /\s/.test(token) &&
          (this.tone.seed + count) % 11 === 0
        )
          at += 0.21;
      }
    }
    this.duration = at + 0.18;
    this.pose = { open: 0, phoneme: 0, accent: 0 };
  }
  advance(dt, emit = () => {}) {
    if (this.finished) return;
    this.time += Math.max(0, dt);
    let latest = null;
    while (
      this.index < this.events.length &&
      this.events[this.index].at <= this.time
    ) {
      const e = this.events[this.index++];
      this.cursor = e.cursor;
      if (e.sound) this.spoken = latest = e;
    }
    // Never burst out a queue of old syllables after a slow/background frame.
    if (latest && this.time - latest.at < latest.duration)
      emit(latest, this.tone);
    const e = this.spoken;
    const phase = e ? (this.time - e.at) / e.duration : 2;
    this.pose = {
      open: phase >= 0 && phase < 1 ? Math.sin(Math.PI * phase) : 0,
      phoneme: e?.phoneme ?? 0,
      accent: e ? Math.exp(-Math.max(0, this.time - e.at) * 8) : 0,
    };
    if (this.time >= this.duration) this.finish();
  }
  finish() {
    this.finished = true;
    this.cursor = this.text.length;
    this.index = this.events.length;
    this.pose = { open: 0, phoneme: 0, accent: 0 };
  }
}
