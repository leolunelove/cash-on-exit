import {
  bootPCM,
  syllablePCM,
  infectedPCM,
  spatialMix,
  impactPCM,
  reportPCM,
  handlingPCM,
  contactPCM,
  locationPCM,
} from "./sound-design.js";
import { PanelSound } from "./panel-sound.js";
export class Sound {
  constructor() {
    this.ctx = null;
    this.panel = new PanelSound(this);
    this.muted = false;
    this.reports = new Map();
    this.shotTakes = new Map();
    this.characterSources = new Set();
    this.characterCache = new Map();
    this.listener = null;
    this.characterPaused = false;
  }
  start() {
    if (typeof AudioContext === "undefined") return;
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
      } catch {
        // A device or context limit must not block the title or controls.
        return;
      }
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.35;
      this.master.connect(this.ctx.destination);
      this.characterBus = this.ctx.createGain();
      this.characterBus.connect(this.master);
    }
    if (this.ctx.state !== "running") this.ctx.resume().catch(() => {});
  }
  handlingBuffer(cue) {
    const key = "handling:" + cue;
    if (!this.reports.has(key)) {
      const pcm = handlingPCM(cue);
      const buffer = this.ctx.createBuffer(1, pcm.length, 22050);
      buffer.copyToChannel(pcm, 0);
      this.reports.set(key, buffer);
    }
    return this.reports.get(key);
  }
  handling(cue) {
    if (!this.ctx || this.muted || this.characterPaused) return;
    const source = this.ctx.createBufferSource();
    source.buffer = this.handlingBuffer(cue);
    source.playbackRate.value = 0.985 + Math.random() * 0.03;
    source.connect(this.characterBus);
    source.start();
  }
  prepareRoom(site) {
    if (this.ctx)
      for (const cue of [
        "slideBack",
        "slideForward",
        "insert",
        "release",
        "catch",
        "settle",
      ])
        this.handlingBuffer(cue);
    if (!this.ctx || typeof Worker === "undefined") return;
    this.generator?.terminate();
    let generator;
    try {
      generator = new Worker(new URL("./audio-worker.js", import.meta.url), {
        type: "module",
      });
    } catch {
      return;
    } // On-demand synthesis remains available.
    this.generator = generator;
    const tasks = [];
    const sites =
      site === "bots" ? [] : site === "relay" ? [site] : ["approach", site];
    if (sites.length) sites.push("overhead", "settling", "mic");
    for (let take = 0; take < 4; take++) {
      for (const space of site === "relay"
        ? ["hall"]
        : site === "bots"
          ? ["room"]
          : ["room", "street"]) {
        for (const kind of ["pistol", "carbine", "shotgun"]) {
          tasks.push({
            key: kind + ":" + space + ":" + take,
            kind,
            space,
            take,
          });
        }
      }
      if (take < 2)
        for (const name of sites)
          tasks.push({ site: name, key: name + ":" + take });
    }
    const waiting = tasks.filter((t) => !this.reports.has(t.key));
    let pending = waiting.length;
    const finish = () => {
      generator.terminate();
      if (this.generator === generator) this.generator = null;
    };
    if (!pending) return finish();
    generator.onerror = finish;
    generator.onmessage = ({ data: { key, channels } }) => {
      if (!this.reports.has(key))
        this.reports.set(
          key,
          channels.length === 1 ? channels[0] : this.stereo(channels),
        );
      if (--pending === 0) finish();
    };
    for (const task of waiting) generator.postMessage(task);
  }
  stereo([left, right]) {
    const buffer = this.ctx.createBuffer(2, left.length, 22050);
    buffer.copyToChannel(left, 0);
    buffer.copyToChannel(right, 1);
    return buffer;
  }
  mute() {
    this.muted = !this.muted;
    if (this.muted) this.panel.silence();
    if (this.master)
      this.master.gain.setTargetAtTime(
        this.muted ? 0 : 0.35,
        this.ctx.currentTime,
        0.006,
      );
  }
  // A filtered microphone floor changes with the enclosure. Give the
  // street a long tail through the doorway, with almost no air in the van.
  space(zone, location, bunker) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    if (!this.air) {
      const n = ctx.sampleRate * 3,
        buffer = ctx.createBuffer(1, n, ctx.sampleRate);
      const samples = buffer.getChannelData(0);
      for (let i = 0; i < n; i++) samples[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource(),
        filter = ctx.createBiquadFilter(),
        gain = ctx.createGain();
      src.loop = true;
      src.buffer = buffer;
      filter.type = "lowpass";
      gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(this.characterBus);
      src.start();
      this.air = { filter, gain };
    }
    const [hz, level] =
      zone === "yard"
        ? ({
            flat: [466, 0.099],
            market: [653, 0.109],
            wash: [1210, 0.103],
            clinic: [371, 0.088],
            press: [284, 0.127],
          }[location] ?? [832, 0.116])
        : zone === "van"
          ? [142, 0.07]
          : bunker
            ? [226, 0.074]
            : ({
                wash: [334, 0.084],
                flat: [187, 0.041],
                market: [376, 0.069],
                clinic: [280, 0.047],
                press: [160, 0.065],
              }[location] ?? [170, 0.035]);
    this.air.filter.frequency.setTargetAtTime(hz, ctx.currentTime, 0.28);
    this.air.gain.gain.setTargetAtTime(level, ctx.currentTime, 0.26);
  }
  // Keep one low continuous source at the working appliance. The
  // synthesised interruption and the actual loss of hum share a clock.
  motor(site, origin, age) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    if (!this.plant) {
      const source = ctx.createOscillator(),
        gain = ctx.createGain(),
        pan = ctx.createStereoPanner();
      source.type = "triangle";
      source.frequency.value = site === "market" ? 51 : 71;
      gain.gain.value = 0;
      source.connect(gain).connect(pan).connect(this.characterBus);
      source.start();
      this.plant = { source, gain, pan };
    }
    const { pan, gain } = this.plant;
    const mix = spatialMix(origin, this.listener?.position, this.listener?.yaw);
    const off = age > 0.88 && age < 2.02;
    gain.gain.setTargetAtTime(
      off ? 0 : 0.058 * mix.volume,
      ctx.currentTime,
      off ? 0.024 : 0.17,
    );
    pan.pan.setTargetAtTime(mix.pan, ctx.currentTime, 0.072);
  }
  listen(position, yaw, paused = false, world) {
    this.listener = { position, yaw };
    this.characterPaused = paused;
    if (this.characterBus)
      this.characterBus.gain.setTargetAtTime(
        paused ? 0 : 1,
        this.ctx.currentTime,
        0.015,
      );
    for (const e of this.characterSources) {
      if (world && e.origin && this.ctx.currentTime >= (e.checkAt ?? 0)) {
        e.blocked = !world.sightClear(position, e.origin);
        e.checkAt = this.ctx.currentTime + 0.085;
      }
      const mix = spatialMix(e.origin, position, yaw, e.blocked);
      e.filter.frequency.setTargetAtTime(
        mix.cutoff,
        this.ctx.currentTime,
        0.067,
      );
      e.gain.gain.setTargetAtTime(
        e.volume * mix.volume,
        this.ctx.currentTime,
        0.04,
      );
      e.pan.pan.setTargetAtTime(mix.pan, this.ctx.currentTime, 0.04);
    }
  }
  stopCharacters(group) {
    if ((!group || group === "room") && this.plant) {
      this.plant.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
      this.plant.source.stop(this.ctx.currentTime + 0.11);
      this.plant = null;
    }
    if (!group && this.air)
      this.air.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.045);
    for (const entry of [...this.characterSources])
      if (!group || entry.group === group) {
        entry.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.006);
        entry.source.stop(this.ctx.currentTime + 0.035);
        this.characterSources.delete(entry);
      }
  }
  character(
    pcm,
    { origin, blocked = false, volume = 0.3, group = "infected" } = {},
  ) {
    if (
      !this.ctx ||
      this.muted ||
      this.characterPaused ||
      this.characterSources.size >= 12
    )
      return;
    const mix = spatialMix(
      origin,
      this.listener?.position,
      this.listener?.yaw,
      blocked,
    );
    if (mix.volume < 0.035) return;
    const buffer = this.ctx.createBuffer(1, pcm.length, 22050);
    buffer.copyToChannel(pcm, 0);
    const source = this.ctx.createBufferSource(),
      filter = this.ctx.createBiquadFilter(),
      gain = this.ctx.createGain(),
      pan = this.ctx.createStereoPanner();
    source.buffer = buffer;
    filter.type = "lowpass";
    filter.frequency.value = mix.cutoff;
    gain.gain.value = volume * mix.volume;
    pan.pan.value = mix.pan;
    source
      .connect(filter)
      .connect(gain)
      .connect(pan)
      .connect(this.characterBus);
    const entry = { source, filter, gain, pan, group, origin, blocked, volume };
    this.characterSources.add(entry);
    source.onended = () => {
      this.characterSources.delete(entry);
      source.disconnect();
      filter.disconnect();
      gain.disconnect();
      pan.disconnect();
    };
    source.start();
  }
  syllable(cue, tone, origin, fear = 0) {
    this.character(
      syllablePCM({ ...cue, pitch: cue.pitch * (1 + fear * 0.07) }, tone),
      {
        origin,
        group: "dialogue",
        volume: 0.4,
      },
    );
  }
  distraction(kind, speed, origin, material = "concrete", blocked = false) {
    if (!this.ctx || this.muted || this.characterPaused) return;
    const seed = Math.abs(
      Math.round(origin.x * 37 + origin.z * 83 + speed * 13),
    );
    this.character(impactPCM(kind, speed, material, seed), {
      origin: origin.clone(),
      blocked,
      volume: kind === "bottle" ? 0.8 : 0.68,
      group: "objects",
    });
  }
  boot(at, slot, sign, speed) {
    if (!this.ctx || this.muted || this.characterPaused) return;
    const take = slot * 2 + Number(sign > 0),
      key = "boot" + take;
    if (!this.reports.has(key)) this.reports.set(key, bootPCM(take));
    this.character(this.reports.get(key), {
      origin: at,
      group: "boots",
      volume: 0.17 + 0.08 * Math.min(speed, 1.7),
    });
  }
  creature(kind, actor, blocked = false) {
    if (!this.ctx || this.muted || this.characterPaused) return;
    const seed =
      (actor?.id ?? 1) * 37 + (Math.floor((actor?.phase ?? 0) / 3) % 13);
    const key = kind + ":" + seed;
    if (!this.characterCache.has(key)) {
      if (this.characterCache.size > 64)
        this.characterCache.delete(this.characterCache.keys().next().value);
      this.characterCache.set(key, infectedPCM(kind, seed));
    }
    this.character(this.characterCache.get(key), {
      origin: actor?.pos,
      blocked,
      volume:
        {
          breath: 0.28,
          call: 0.42,
          step: 0.28,
          attack: 0.54,
          hurt: 0.45,
          death: 0.4,
        }[kind] ?? 0.3,
    });
  }
  tone(
    frequency,
    duration = 0.1,
    volume = 0.1,
    type = "sine",
    end = frequency,
  ) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime,
      o = this.ctx.createOscillator(),
      g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(frequency, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(10, end), t + duration);
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + duration);
  }
  noise(duration = 0.15, volume = 0.25, cutoff = 1400) {
    if (!this.ctx || this.muted) return;
    const n = Math.ceil(this.ctx.sampleRate * duration),
      b = this.ctx.createBuffer(1, n, this.ctx.sampleRate),
      v = b.getChannelData(0);
    for (let i = 0; i < n; i++)
      v[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
    const s = this.ctx.createBufferSource(),
      g = this.ctx.createGain(),
      f = this.ctx.createBiquadFilter();
    s.buffer = b;
    f.type = "lowpass";
    f.frequency.value = cutoff;
    g.gain.value = volume;
    s.connect(f);
    f.connect(g);
    g.connect(this.master);
    s.start();
  }
  surface(kind, origin) {
    if (!this.ctx || this.muted || this.characterPaused) return;
    const seed = 31 + Math.floor(Math.random() * 4),
      key = kind + seed;
    if (!this.reports.has(key)) this.reports.set(key, contactPCM(kind, seed));
    this.character(this.reports.get(key), {
      origin,
      group: "impact",
      volume:
        kind === "case"
          ? 0.17
          : kind === "bot"
            ? 0.84
            : kind === "body"
              ? 0.59
              : 0.47,
    });
  }
  unease(origin, blocked, site) {
    if (!this.ctx || this.muted || this.characterPaused) return;
    const key = site + ":" + Math.floor(Math.random() * 2);
    if (!this.reports.has(key))
      this.reports.set(
        key,
        locationPCM(site, 1000 + Math.floor(Math.random() * 65535)),
      );
    this.character(this.reports.get(key), {
      origin,
      blocked,
      volume: site === "mic" ? 0.105 : blocked ? 0.47 : 0.255,
      group: site === "mic" ? "operator" : "room",
    });
  }
  shot(kind, space = "room") {
    if (!this.ctx || this.muted) return;
    const take = this.shotTakes.get(kind) ?? 0;
    this.shotTakes.set(kind, (take + 1) % 4);
    const key = kind + ":" + space + ":" + take;
    if (!this.reports.has(key)) {
      this.reports.set(
        key,
        this.stereo(
          [0, 1].map((side) => reportPCM(kind, 22050, take, side, space)),
        ),
      );
    }
    const source = this.ctx.createBufferSource();
    source.buffer = this.reports.get(key);
    source.playbackRate.value = 0.982 + Math.random() * 0.036;
    source.connect(this.master);
    source.start();
  }
  gear(kind, id) {
    if (
      kind === "slideBack" ||
      kind === "slideForward" ||
      (id === "carbine" && kind !== "fabric")
    )
      return this.handling(kind);
    const pitch = 0.93 + Math.random() * 0.14;
    if (kind === "fabric") return this.noise(0.16, 0.057, 1370 * pitch);
    const [duration, level, hz, ring] = {
      visor: [0.078, 0.205, 2290, 321],
      lampOn: [0.039, 0.15, 4830, 845],
      lampOff: [0.048, 0.14, 3120, 602],
      release: [0.049, 0.19, 4350, 735],
      catch: [0.083, 0.28, 3400, 387],
      settle: [0.115, 0.11, 1150, 143],
    }[kind];
    this.noise(duration, level, hz * pitch);
    this.tone(
      ring * pitch,
      duration * 0.83,
      level * 0.47,
      "triangle",
      ring * 0.34,
    );
  }
  step(material = "floor", run = false, quiet = false) {
    const pitch = 0.93 + Math.random() * 0.14;
    const [scuff, hz, length] = {
      outside: [820, 87, 0.084],
      wood: [430, 129, 0.125],
      van: [1130, 166, 0.112],
      tile: [1340, 109, 0.063],
    }[material] ?? [594, 97, 0.076];
    const gain = quiet ? 0.022 : run ? 0.15 : 0.082;
    this.noise(length, gain, scuff * pitch);
    this.tone(hz * pitch, length, gain * 0.78, "sine", 45);
    if (material === "van" || material === "wood")
      this.tone(2.36 * hz, length * 1.22, gain * 0.24, "triangle", hz * 1.97);
  }
  latch() {
    this.noise(0.13, 0.2, 1700);
    this.tone(180, 0.05, 0.08, "triangle", 110);
  }
  shell() {
    this.handling("insert");
  }
  door() {
    this.noise(0.65, 0.11, 350);
    this.tone(110, 0.3, 0.025, "triangle", 75);
  }
  hit() {
    this.noise(0.12, 0.17, 450);
    this.tone(85, 0.15, 0.1, "sine", 30);
  }
}
