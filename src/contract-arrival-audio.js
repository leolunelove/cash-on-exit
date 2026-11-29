// Original, quiet arrival sounds. No recordings, timers or gameplay state changes.
// Every node enters the existing body-camera bus and is owned by this layer.
export function createContractArrivalAudio(audio = {}) {
  const ctx = audio.ctx, input = audio.effectsInput;
  const silent = {reset() {}, update() {}, event: () => false, pause() {}, dispose() {}};
  if (!ctx || !input || !ctx.createGain || !ctx.createBufferSource) return silent;

  const output = ctx.createGain();
  output.gain.value = 0;
  output.connect(input);
  const noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 2), ctx.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const voices = new Set(), cooldowns = new Map();
  let phase = 'inside', hasVan = false, launched = false, disposed = false, paused = true;
  let air = null, hum = null, age = 0;
  const audible = () => !disposed && !paused && audio.running && !audio.held && !audio.muted && ctx.state !== 'suspended' && ctx.state !== 'closed' && phase !== 'inside';

  function silence() {
    output.gain.cancelScheduledValues(ctx.currentTime);
    output.gain.setValueAtTime(0, ctx.currentTime);
    for (const voice of [...voices]) {
      voice.source.onended = null;
      try { voice.source.stop(ctx.currentTime); } catch { /* It may already have ended. */ }
      for (const node of voice.nodes) node.disconnect();
      voices.delete(voice);
    }
    air = hum = null;
  }

  function voice({tone = 0, endTone = tone, type = 'sine', gain = .01, duration = .1, delay = 0, filter = 'lowpass', frequency = 1200, loop = false}) {
    if (voices.size >= 20) return null;
    const source = tone ? ctx.createOscillator() : ctx.createBufferSource();
    const t = ctx.currentTime + delay;
    if (tone) {
      source.type = type;
      source.frequency.setValueAtTime(tone, t);
      if (endTone !== tone) source.frequency.exponentialRampToValueAtTime(endTone, t + duration);
    } else {
      source.buffer = noise;
      source.loop = loop;
    }
    const colour = ctx.createBiquadFilter(), level = ctx.createGain();
    colour.type = filter;
    colour.frequency.value = frequency;
    colour.Q.value = .65;
    level.gain.setValueAtTime(loop ? gain : 0, t);
    if (!loop) {
      level.gain.linearRampToValueAtTime(gain, t + Math.min(.014, duration * .15));
      level.gain.exponentialRampToValueAtTime(.00001, t + duration);
    }
    source.connect(colour).connect(level).connect(output);
    const item = {source, level, colour, nodes: [source, colour, level]};
    voices.add(item);
    source.onended = () => {
      voices.delete(item);
      for (const node of item.nodes) node.disconnect();
    };
    source.start(t);
    if (!loop) source.stop(t + duration + .025);
    return item;
  }

  function radio(delay = 0) {
    voice({gain: .016, duration: .075, delay, filter: 'bandpass', frequency: 1500});
    voice({tone: 730, endTone: 510, gain: .004, duration: .045, delay: delay + .075, frequency: 1800});
  }

  function ignition() {
    voice({tone: 106, endTone: 37, type: 'triangle', gain: .032, duration: 1.65, frequency: 440});
    voice({tone: 213, endTone: 74, gain: .012, duration: 1.4, frequency: 620});
    voice({gain: .023, duration: 1.5, frequency: 470});
    radio(.65);
  }

  const api = {
    reset(options = {}) {
      if (disposed) return;
      silence();
      phase = options.phase ?? 'equip';
      hasVan = options.hasVan ?? true;
      launched = false;
      paused = true;
      age = 0;
      cooldowns.clear();
    },
    // Call before a paused-game early return, or call pause() when opening the menu.
    update(dt, state = {}) {
      if (disposed) return;
      phase = state.phase ?? phase;
      paused = !!state.paused;
      if (Number.isFinite(dt) && dt > 0 && !paused) age += Math.min(dt, .25);
      if (!audible()) {
        silence();
        // Muting a live arrival consumes its one-time intro; unmute never replays an engine.
        if (!paused && audio.running && !audio.held && audio.muted) launched = true;
        return;
      }
      output.gain.setTargetAtTime(1, ctx.currentTime, .045);
      if (!launched) { launched = true; if (hasVan) ignition(); }
      const inVan = state.inVan ?? (hasVan && (phase === 'equip' || phase === 'van'));
      if (!air) air = voice({gain: 0, frequency: 650, loop: true});
      if (!hum) hum = voice({tone: 118, gain: 0, frequency: 260, loop: true});
      // A sheltered cargo bay hears less street air; outside it stays below footsteps/dialogue.
      const drift = 1 + .12 * Math.sin(age * .43) + .06 * Math.sin(age * 1.13);
      air?.level.gain.setTargetAtTime((inVan ? .006 : .011) * drift, ctx.currentTime, .28);
      air?.colour.frequency.setTargetAtTime(inVan ? 480 : 1050, ctx.currentTime, .24);
      hum?.level.gain.setTargetAtTime(inVan ? .001 : .0017, ctx.currentTime, .3);
    },
    event(name) {
      if (!audible() || !['gear', 'van-door', 'entry-door', 'radio'].includes(name)) return false;
      const t = ctx.currentTime;
      if (t - (cooldowns.get(name) ?? -Infinity) < .35) return false;
      cooldowns.set(name, t);
      if (name === 'radio') radio();
      else if (name === 'gear') {
        voice({gain: .026, duration: .19, filter: 'bandpass', frequency: 880});
        voice({gain: .017, duration: .055, delay: .12, frequency: 2100});
      } else {
        const van = name === 'van-door';
        voice({gain: van ? .028 : .018, duration: .06, filter: 'bandpass', frequency: van ? 930 : 1400});
        voice({tone: van ? 184 : 260, endTone: van ? 102 : 190, gain: van ? .015 : .008, duration: .13, delay: .035, frequency: 1100});
      }
      return true;
    },
    pause() { paused = true; silence(); },
    dispose() {
      if (disposed) return;
      paused = disposed = true;
      silence();
      output.disconnect();
    },
  };
  return api;
}
