import test from 'node:test';
import assert from 'node:assert/strict';
import {createContractArrivalAudio} from '../src/contract-arrival-audio.js';

class Param {
  constructor(value = 0) { this.value = value; this.events = []; }
  record(method, value, time, extra) {
    assert.ok(Number.isFinite(value) && Number.isFinite(time) && time >= 0);
    if (extra !== undefined) assert.ok(Number.isFinite(extra) && extra > 0);
    this.events.push({method, value, time, extra}); this.value = value;
  }
  setValueAtTime(...args) { this.record('set', ...args); }
  linearRampToValueAtTime(...args) { this.record('linear', ...args); }
  exponentialRampToValueAtTime(...args) { assert.ok(args[0] > 0); this.record('exponential', ...args); }
  setTargetAtTime(...args) { this.record('target', ...args); }
  cancelScheduledValues(time) { assert.ok(Number.isFinite(time)); this.events = this.events.filter(e => e.time < time); }
}
class Node {
  constructor(ctx, kind) { this.ctx = ctx; this.kind = kind; this.connections = new Set(); this.gain = new Param(); this.frequency = new Param(); this.Q = new Param(); ctx.nodes.push(this); }
  connect(node) { this.connections.add(node); return node; }
  disconnect() { this.connections.clear(); }
  start(time = 0) { assert.equal(this.started, undefined); assert.ok(time >= this.ctx.currentTime); this.started = time; }
  stop(time = 0) { assert.ok(Number.isFinite(time)); this.stopped = time; }
}
function fixture() {
  const ctx = {currentTime: 0, sampleRate: 8000, state: 'running', nodes: [], buffers: [],
    createGain() { return new Node(this, 'gain'); },
    createBiquadFilter() { return new Node(this, 'filter'); },
    createOscillator() { return new Node(this, 'tone'); },
    createBufferSource() { return new Node(this, 'noise'); },
    createBuffer(channels, length, rate) { const data = new Float32Array(length), b = {getChannelData: () => data, length, sampleRate: rate}; this.buffers.push(b); return b; },
    advance(dt) { this.currentTime += dt; for (const n of this.nodes) if (n.onended && n.stopped <= this.currentTime) { const fn = n.onended; n.onended = null; fn(); } },
  };
  const input = new Node(ctx, 'existing-bodycam-bus');
  const audio = {ctx, effectsInput: input, running: false, held: false, muted: false};
  const layer = createContractArrivalAudio(audio);
  const sources = () => ctx.nodes.filter(n => n.started !== undefined);
  const connectedSources = () => sources().filter(n => n.connections.size);
  const start = () => { audio.running = true; layer.reset({phase: 'equip', hasVan: true}); layer.update(.016, {phase: 'equip', paused: false, inVan: true}); };
  return {ctx, input, audio, layer, sources, connectedSources, start};
}

test('arrival sounds are optional and cannot bypass the existing bodycam output', () => {
  for (const audio of [{}, {ctx: {}}, {effectsInput: {}}]) {
    const layer = createContractArrivalAudio(audio);
    layer.reset(); layer.update(.016, {phase: 'equip'}); assert.equal(layer.event('gear'), false); layer.pause(); layer.dispose();
  }
  const f = fixture(); f.start();
  assert.equal(f.ctx.nodes.filter(n => n.connections.has(f.input)).length, 1);
  assert.equal(f.ctx.buffers.length, 1);
  for (const x of f.ctx.buffers[0].getChannelData()) assert.ok(Number.isFinite(x) && Math.abs(x) <= 1);
  f.layer.dispose();
});

test('autoplay hold starts no nodes, and pausing cancels voices without replaying ignition on resume', () => {
  const f = fixture(); f.layer.reset({phase: 'equip', hasVan: true});
  f.layer.update(.016, {paused: false}); assert.equal(f.sources().length, 0);
  f.audio.running = true; f.layer.update(.016, {paused: true}); assert.equal(f.sources().length, 0);
  f.layer.update(.016, {paused: false});
  const ignition = f.sources().filter(n => n.frequency.events.some(e => e.method === 'exponential'));
  assert.ok(ignition.length >= 2);
  for (const source of ignition) { const [from, to] = source.frequency.events; assert.ok(to.value < from.value); assert.ok(to.time <= 2); }
  f.layer.update(.016, {paused: true}); assert.equal(f.connectedSources().length, 0);
  f.ctx.advance(.4); f.layer.update(.016, {paused: false});
  assert.equal(f.sources().filter(n => n.frequency.events.some(e => e.method === 'exponential')).length, ignition.length);
  assert.equal(f.connectedSources().length, 2, 'only the quiet atmosphere resumes');
  f.layer.dispose();
});

test('restart cancels scheduled handling and the old engine before issuing a fresh arrival', () => {
  const f = fixture(); f.start(); assert.equal(f.layer.event('gear'), true);
  const previous = f.sources(); assert.ok(previous.some(n => n.started > f.ctx.currentTime));
  f.layer.reset({phase: 'equip', hasVan: true});
  for (const node of previous) { assert.equal(node.connections.size, 0); assert.equal(node.stopped, f.ctx.currentTime); assert.equal(node.onended, null); }
  f.layer.update(.016, {paused: false}); assert.ok(f.sources().length > previous.length);
  f.layer.dispose(); f.layer.dispose();
  assert.ok(f.ctx.nodes.every(n => n.connections.size === 0));
  const count = f.sources().length; f.layer.update(1); f.layer.reset(); assert.equal(f.layer.event('radio'), false); assert.equal(f.sources().length, count);
});

test('entering the building removes the outdoor bed and prevents later arrival events', () => {
  const f = fixture(); f.start(); f.ctx.advance(3); assert.equal(f.connectedSources().length, 2);
  f.layer.update(.1, {phase: 'contact', inVan: false});
  const exterior = f.connectedSources().find(n => n.kind === 'noise').connections.values().next().value;
  assert.ok(exterior.frequency.value > 900, 'outside air is less muffled than the cargo bay');
  f.layer.update(.1, {phase: 'inside'}); assert.equal(f.connectedSources().length, 0);
  assert.equal(f.layer.event('entry-door'), false); f.layer.dispose();
});

test('held or muted audio has no lingering sources or deferred radio/engine on unmute', () => {
  const f = fixture(); f.start(); f.audio.held = true; f.layer.update(.016); assert.equal(f.connectedSources().length, 0);
  assert.equal(f.layer.event('van-door'), false);
  f.audio.held = false; f.audio.muted = true; f.layer.reset({phase: 'equip', hasVan: true}); f.layer.update(.016);
  assert.equal(f.connectedSources().length, 0); const count = f.sources().length;
  f.audio.muted = false; f.layer.update(.016); assert.equal(f.sources().length, count + 2, 'only ambience restarts'); f.layer.pause(); assert.equal(f.connectedSources().length, 0); f.layer.dispose();
});

test('interaction cues reject repeats, remain brief, and clean up their temporary nodes', () => {
  const f = fixture(); f.audio.running = true; f.layer.reset({phase: 'enter', hasVan: false}); f.layer.update(.016);
  const baseline = f.connectedSources().length;
  for (const name of ['gear', 'van-door', 'entry-door', 'radio']) { assert.equal(f.layer.event(name), true); assert.equal(f.layer.event(name), false); }
  assert.equal(f.layer.event('unknown'), false);
  for (const n of f.sources().filter(n => n.stopped !== undefined)) { assert.ok(n.stopped < .3); assert.ok(n.started < .2); }
  for (const n of f.ctx.nodes) for (const event of n.gain.events) assert.ok(event.value <= 1);
  f.ctx.advance(.4); assert.equal(f.connectedSources().length, baseline);
  assert.equal(f.layer.event('entry-door'), true); f.layer.dispose();
});

test('invalid frame times do not reach audio scheduling and long idle updates do not accumulate nodes', () => {
  const f = fixture(); f.start(); f.ctx.advance(3);
  const count = f.sources().length;
  for (const dt of [NaN, Infinity, -1, 0, 100000]) f.layer.update(dt, {phase: 'contact', inVan: false});
  for (let i = 0; i < 1000; i++) f.layer.update(.016, {phase: 'contact'});
  assert.equal(f.sources().length, count); assert.equal(f.connectedSources().length, 2); f.layer.dispose();
});
