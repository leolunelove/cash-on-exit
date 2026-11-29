// Original location cues. The director decides who makes a sound and where;
// this module only renders finite, quiet sounds through the camera microphone.
const KINDS = ['murmur', 'shuffle', 'overhead', 'infected'];
const LEVEL = {murmur: .14, shuffle: .16, overhead: .17, infected: .14};
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const validPosition = p => p && p.length >= 3 && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Number.isFinite(p[2]);
const inactive = Object.freeze({duration: 0, active: false, update() { return false; }, stop() {}});

function random(seed) {
  let n = seed >>> 0;
  return () => {
    n = (n + 0x6d2b79f5) >>> 0;
    let t = Math.imul(n ^ n >>> 15, n | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/** Deterministic mono PCM, useful for offline listening and signal checks.
 * No speech recording, words, notes or external data are used. */
export function buildTensionPCM(kind, variant = 0, sampleRate = 22050) {
  const kindIndex = KINDS.indexOf(kind);
  if (kindIndex < 0) throw new TypeError('Unknown contract tension sound');
  if (!Number.isFinite(sampleRate) || sampleRate < 8000 || sampleRate > 96000) throw new RangeError('Invalid PCM sample rate');
  sampleRate = Math.round(sampleRate);
  variant = Number.isFinite(variant) ? Math.trunc(variant) >>> 0 : 0;
  const rand = random(0x4417a13 + kindIndex * 0x45d9f3b + variant * 0x27d4eb2d);
  const between = (a, b) => a + (b - a) * rand();
  const content = kind === 'murmur' ? between(2.5, 3.7) : kind === 'shuffle' ? between(1.5, 2.1) : kind === 'overhead' ? between(3, 4) : between(2.4, 3.4);
  const samples = new Float32Array(Math.ceil((content + .18) * sampleRate));
  const count = Math.floor(content * sampleRate), nyquist = sampleRate * .45;

  function air(start, duration, gain, low = 180, high = 2800, shape = 'breath') {
    const begin = Math.floor(start * sampleRate), end = Math.min(count, begin + Math.ceil(duration * sampleRate));
    const fast = 1 - Math.exp(-2 * Math.PI * Math.min(high, nyquist) / sampleRate), slow = 1 - Math.exp(-2 * Math.PI * low / sampleRate);
    const rough = between(17, 31), offset = between(0, Math.PI * 2);
    let a = 0, b = 0;
    for (let i = begin; i < end; i++) {
      const t = (i - begin) / sampleRate, u = t / duration, n = rand() * 2 - 1;
      a += fast * (n - a); b += slow * (n - b);
      const envelope = shape === 'cough' ? smooth(t / .012) * Math.exp(-u * 6) : shape === 'cloth' ? smooth(t / .04) * smooth((duration - t) / .13) * (.73 + .27 * Math.sin(t * rough + offset) ** 2) : Math.sin(Math.PI * u) ** 1.4;
      samples[i] += (a - b) * envelope * gain;
    }
  }

  // Source-filter voice: a soft glottal pulse excites three mouth resonances.
  // Irregular short vowel-like shapes are deliberately not arranged as words.
  function voice(start, duration, gain, pitch, vowel, strain = 0) {
    const begin = Math.floor(start * sampleRate), end = Math.min(count, begin + Math.ceil(duration * sampleRate));
    const vowels = [[380, 1150, 2450], [560, 1450, 2550], [660, 1050, 2350], [430, 1750, 2650], [330, 900, 2250]];
    const form = vowels[vowel % vowels.length], bandwidth = [95 + strain * 35, 155, 230];
    const r = bandwidth.map(b => Math.exp(-Math.PI * b / sampleRate));
    const coefficients = [0, 0, 0], y1 = [0, 0, 0], y2 = [0, 0, 0];
    const inflection = between(-.08, .07), phaseOffset = between(0, 6.28);
    let phase = rand(), lastPulse = 0, breath = 0, jitter = 0;
    for (let i = begin; i < end; i++) {
      const t = (i - begin) / sampleRate, u = t / duration;
      jitter += .0025 * (rand() * 2 - 1 - jitter);
      const hz = pitch * (1 + inflection * (u - .5) + .008 * Math.sin(t * 30 + phaseOffset) + jitter * (.08 + strain * .15));
      phase += hz / sampleRate; phase -= Math.floor(phase);
      const pulse = phase < .4 ? .5 - .5 * Math.cos(Math.PI * phase / .4) : phase < .61 ? Math.cos(Math.PI * (phase - .4) / .42) : 0;
      breath += .3 * (rand() * 2 - 1 - breath);
      const source = (pulse - lastPulse) * sampleRate / hz * .13 + breath * (.12 + .24 * strain);
      lastPulse = pulse;
      if ((i - begin) % 128 === 0) for (let k = 0; k < 3; k++) coefficients[k] = 2 * r[k] * Math.cos(2 * Math.PI * Math.min(nyquist, form[k] * (1 + .035 * Math.sin(u * 3 + k))) / sampleRate);
      let sound = 0;
      for (let k = 0; k < 3; k++) {
        const y = (1 - r[k]) * source + coefficients[k] * y1[k] - r[k] * r[k] * y2[k];
        y2[k] = y1[k]; y1[k] = y;
        sound += y * (k === 0 ? 1 : k === 1 ? .6 : .24);
      }
      const envelope = smooth(t / .035) * smooth((duration - t) / .08) * (.86 + .14 * Math.sin(u * Math.PI));
      samples[i] += gain * envelope * (sound + breath * .025);
    }
  }

  function foot(start, weight) {
    const duration = between(.26, .38), begin = Math.floor(start * sampleRate), end = Math.min(count, begin + Math.ceil(duration * sampleRate));
    const note = between(68, 98), upper = between(145, 210);
    let grit = 0;
    for (let i = begin; i < end; i++) {
      const t = (i - begin) / sampleRate;
      grit += .17 * (rand() * 2 - 1 - grit);
      const heel = .5 * Math.sin(2 * Math.PI * note * t) * Math.exp(-t * 21) + .2 * Math.sin(2 * Math.PI * upper * t) * Math.exp(-t * 32);
      samples[i] += weight * smooth(t / .009) * (heel + grit * Math.exp(-t * 15) * .7) * smooth((duration - t) / .045);
    }
    air(start + .05, between(.19, .31), weight * .13, 220, 1900, 'cloth');
  }

  if (kind === 'murmur') {
    const pitch = variant % 3 === 2 ? between(171, 196) : between(112, 148);
    let at = .12;
    while (at < content - .3) {
      const duration = between(.18, .43);
      voice(at, Math.min(duration, content - at), between(.7, 1.1), pitch * between(.94, 1.06), Math.floor(rand() * 5));
      if (rand() > .55) air(Math.max(.02, at - .045), .11, .045, 850, 3400, 'cloth');
      at += duration + between(.045, .17);
    }
  } else if (kind === 'shuffle') {
    air(.07, content * .42, .32, 220, 2850, 'cloth');
    foot(.18, .20);
    air(content * .51, content * .37, .24, 320, 2100, 'cloth');
    foot(content * .66, .27);
  } else if (kind === 'overhead') {
    const steps = 3 + variant % 3, spacing = (content - .65) / steps;
    const pace = [.84, 1.14, .98];
    let at = .1 + between(0, .06);
    for (let n = 0; n < steps; n++) {
      foot(at, between(.6, .9));
      // A broad, short wooden strain under weight, without a tonal horror sting.
      air(at + .10, between(.3, .46), .07, 95, 520, 'cloth');
      at += spacing * (pace[(n + variant) % pace.length] + between(-.035, .035));
    }
  } else {
    air(.08, .67, .38, 210, 2300);
    air(.83, content - 1.02, .31, 150, 1700);
    const cough = between(1.08, 1.43);
    air(cough, .23, .65, 280, 2600, 'cough');
    voice(cough + .015, .19, .32, between(105, 135), 2, .65);
    if (variant % 2 === 0) air(cough + .28, .19, .37, 240, 2200, 'cough');
    voice(content - .67, .32, .14, between(110, 142), 4, .8);
  }

  // Remove DC, restrain peaks, and retain a silent tail long enough for the
  // renderer's early room reflection. Loudness remains below nearby footsteps.
  const hp = Math.exp(-2 * Math.PI * 35 / sampleRate);
  let prior = 0, previous = 0, peak = 0, energy = 0;
  for (let i = 0; i < count; i++) {
    const input = samples[i], value = input - prior + hp * previous;
    prior = input; previous = value;
    const t = i / sampleRate;
    samples[i] = value * smooth(t / .02) * smooth((content - t) / .045);
    peak = Math.max(peak, Math.abs(samples[i])); energy += samples[i] * samples[i];
  }
  const level = Math.min(.68 / Math.max(peak, .00001), .10 / Math.max(Math.sqrt(energy / count), .00001));
  for (let i = 0; i < count; i++) samples[i] *= level;
  return {samples, sampleRate, duration: samples.length / sampleRate};
}

export function createContractTensionAudio(audio = {}) {
  const ctx = audio?.ctx, input = audio?.effectsInput;
  const played = {murmur: 0, shuffle: 0, overhead: 0, infected: 0};
  const live = new Set(), cache = new Map();
  let paused = false, disposed = false, duck = 1;
  const supported = !!(ctx && input && ['createGain', 'createBuffer', 'createBufferSource', 'createBiquadFilter', 'createPanner', 'createDelay'].every(k => typeof ctx[k] === 'function'));
  const output = supported ? ctx.createGain() : null;
  if (output) { output.gain.value = 1; output.connect(input); }
  const audible = () => supported && !disposed && !paused && audio.running && !audio.held && !audio.muted && ctx.state !== 'suspended' && ctx.state !== 'closed';

  function finish(item, stop = true) {
    if (!live.delete(item)) return;
    item.source.onended = null;
    if (stop) try { item.source.stop(ctx.currentTime); } catch { /* A natural end may already have fired. */ }
    for (const node of item.nodes) node.disconnect();
    item.nodes.length = 0;
    item.source = item.level = item.filter = item.panner = null;
  }
  function silence() {
    if (output) { output.gain.cancelScheduledValues(ctx.currentTime); output.gain.setValueAtTime(0, ctx.currentTime); }
    for (const item of live) finish(item);
  }
  function prune() { for (const item of live) if (ctx.currentTime >= item.ends) finish(item); }
  function buffer(kind, variant) {
    const key = `${kind}:${variant}`;
    if (cache.has(key)) return cache.get(key);
    const pcm = buildTensionPCM(kind, variant), b = ctx.createBuffer(1, pcm.samples.length, pcm.sampleRate);
    b.getChannelData(0).set(pcm.samples); cache.set(key, b); return b;
  }
  function change(item, state, initial = false) {
    if (!live.has(item)) return false;
    if (!audible()) { silence(); return false; }
    const t = ctx.currentTime, p = state.position;
    if (validPosition(p) && (initial || p[0] !== item.x || p[1] !== item.y || p[2] !== item.z)) {
      item.x = clamp(p[0], -10000, 10000); item.y = clamp(p[1], -10000, 10000); item.z = clamp(p[2], -10000, 10000);
      if (item.panner.positionX) {
        if (initial) { item.panner.positionX.setValueAtTime(item.x, t); item.panner.positionY.setValueAtTime(item.y, t); item.panner.positionZ.setValueAtTime(item.z, t); }
        else { item.panner.positionX.setTargetAtTime(item.x, t, .035); item.panner.positionY.setTargetAtTime(item.y, t, .035); item.panner.positionZ.setTargetAtTime(item.z, t, .035); }
      } else item.panner.setPosition(item.x, item.y, item.z);
    }
    if (Number.isFinite(state.gain)) {
      const value = clamp(state.gain, 0, 1.5);
      if (initial || Math.abs(value - item.gain) > .0001) {
        item.gain = value;
        if (initial) item.level.gain.setValueAtTime(LEVEL[item.kind] * value, t);
        else item.level.gain.setTargetAtTime(LEVEL[item.kind] * value, t, .06);
      }
    }
    if (Number.isFinite(state.cutoff)) {
      const value = clamp(state.cutoff, 120, Math.min(9000, ctx.sampleRate * .45));
      if (initial || Math.abs(value - item.cutoff) > 1) {
        item.cutoff = value;
        if (initial) item.filter.frequency.setValueAtTime(value, t);
        else item.filter.frequency.setTargetAtTime(value, t, .07);
      }
    }
    return true;
  }

  return {
    play(options = {}) {
      const {kind, position} = options;
      if (!KINDS.includes(kind) || !validPosition(position)) return inactive;
      if (!audible()) { silence(); return inactive; }
      prune(); if (live.size >= 3) return inactive;
      const variant = played[kind] % 4, recording = buffer(kind, variant), source = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter(), level = ctx.createGain(), panner = ctx.createPanner();
      const delay = ctx.createDelay(.12), reflectionFilter = ctx.createBiquadFilter(), reflection = ctx.createGain();
      source.buffer = recording;
      filter.type = 'lowpass'; filter.Q.value = .6;
      panner.panningModel = 'HRTF'; panner.distanceModel = 'inverse'; panner.refDistance = 3.2; panner.maxDistance = 36; panner.rolloffFactor = 1.1; panner.coneInnerAngle = panner.coneOuterAngle = 360;
      delay.delayTime.value = .037 + variant * .009;
      reflectionFilter.type = 'lowpass'; reflectionFilter.frequency.value = 1600; reflectionFilter.Q.value = .5;
      reflection.gain.value = .11;
      source.connect(filter).connect(level).connect(panner).connect(output);
      // Both direct and reflected sound share the moving 3D emitter and wall
      // filter. There is deliberately no unpositioned, unoccluded reverb send.
      level.connect(delay).connect(reflectionFilter).connect(reflection).connect(panner);
      const duration = recording.duration ?? recording.length / recording.sampleRate;
      const item = {kind, source, filter, level, panner, nodes: [source, filter, level, panner, delay, reflectionFilter, reflection], ends: ctx.currentTime + duration + .025, gain: 1, cutoff: 4200, x: 0, y: 0, z: 0};
      live.add(item);
      change(item, {position, gain: Number.isFinite(options.gain) ? options.gain : 1, cutoff: Number.isFinite(options.cutoff) ? options.cutoff : 4200}, true);
      output.gain.setTargetAtTime(duck, ctx.currentTime, .035);
      source.onended = () => finish(item, false);
      source.start(ctx.currentTime); source.stop(item.ends);
      played[kind]++;
      return Object.freeze({duration, get active() { return live.has(item) && audible() && ctx.currentTime < item.ends; }, update(state = {}) { return change(item, state); }, stop() { finish(item); }});
    },
    update(dt, state = {}) {
      if (disposed) return;
      paused = !!state.paused;
      if (!audible()) { silence(); return; }
      prune();
      const next = Number.isFinite(state.duck) ? clamp(state.duck, 0, 1) : 1;
      if (next !== duck || output.gain.value === 0) { duck = next; output.gain.setTargetAtTime(duck, ctx.currentTime, .08); }
    },
    pause() { paused = true; silence(); },
    reset() {
      if (disposed) return;
      silence(); paused = false; duck = 1;
      for (const kind of KINDS) played[kind] = 0;
    },
    dispose() { if (disposed) return; silence(); disposed = true; paused = true; cache.clear(); output?.disconnect(); },
    get stats() { return Object.freeze({active: live.size, played: Object.freeze({...played})}); },
  };
}
