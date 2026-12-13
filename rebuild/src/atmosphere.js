import * as T from "three";
import { smooth } from "./motion.js";

// Each interruption belongs to a real fixture. Keep the source in place
// when the player moves and let the rest of the building stay lit.
export class RoomTone {
  constructor(random = Math.random) {
    this.random = random;
    this.reset();
  }
  reset() {
    this.indoor = false;
    this.returnAge = 0;
    this.clock = 0;
    this.next = 1.85;
    this.turn = 0;
    this.effort = 0;
    this.zone = null;
    this.grace = 0;
    this.rustle = 0;
    this.kind = null;
    this.lamp = null;
    this.age = 10;
    this.signal = 0;
    this.shade = 0;
  }
  update(dt, session, player, world, sound, quiet, actors, torch = false) {
    this.signal = 0;
    if (
      session.mode === "bots" ||
      session.phase === "safehouse" ||
      session.dead
    )
      return;
    const bunker = session.mode === "zombies";
    const indoor = bunker || player.pos.z < -0.18;
    const zone = indoor ? "inside" : player.pos.z > 5.72 ? "van" : "yard";
    if (zone !== this.zone) {
      if (this.zone === "van" && zone === "yard") this.next = 0.25;
      this.zone = zone;
      sound.space?.(zone, session.job?.location, bunker);
    }
    const location = bunker ? "relay" : session.job.location;
    let pursuit = false,
      near = Infinity;
    for (const a of actors?.list ?? []) {
      if (!a.awareness || a.dead) continue;
      const d = a.pos.distanceTo(player.pos);
      near = Math.min(near, d);
      if ((a.awareness.state === "chase" && d < 7) || a.swing) pursuit = true;
    }
    const loud = actors?.hearing.events.some((e) => e.weight >= 1.3);
    this.grace = pursuit || loud ? 4.8 : Math.max(0, this.grace - dt);
    this.rustle -= dt;
    if (Math.abs(player.turn) > 3.26 && this.rustle <= 0 && quiet) {
      sound.gear?.("fabric");
      this.rustle = 1.45 + this.random() * 2;
    }
    if (indoor !== this.indoor) {
      this.indoor = indoor;
      this.turn = 0;
      this.next = indoor ? 1.15 + this.random() * 2.2 : 3.3;
      this.kind = null;
      this.age = 10;
      this.clock = 0;
      this.lamp = null;
      sound.stopCharacters?.("room");
    }
    if (player.speed > 2.35) this.effort = Math.min(2, this.effort + dt);
    else {
      if (this.effort > 1.15 && quiet) {
        sound.unease(null, false, "mic");
        this.effort = 0;
      }
      this.effort = Math.max(0, this.effort - dt * 0.64);
    }
    this.clock += dt;
    // A single sound at the front of the building after collection.
    // It stays in that room and obeys exactly the same occlusion as footsteps.
    if (session.complete) {
      this.returnAge += dt;
      if (
        this.returnAge >= 1.2 &&
        this.returnAge - dt < 1.2 &&
        indoor &&
        !pursuit &&
        quiet
      ) {
        const origin = new T.Vector3(0, 1.34, -0.82);
        sound.unease(origin, !world.sightClear(player.pos, origin), "settling");
      }
    }
    if (zone !== "van") {
      const still = player.speed < 0.18;
      this.next -= dt * (still ? 1 : player.speed > 2.3 ? 0.48 : 0.86);
    }
    this.age += dt;
    if (
      this.next <= 0 &&
      quiet &&
      this.grace <= 0 &&
      !session.complete &&
      zone !== "van"
    ) {
      const eligible = world.lights.filter(
        (l) => l.tube && !l.broken && (bunker || l.position.z < 0),
      );
      eligible.sort(
        (a, b) =>
          a.position.distanceToSquared(player.pos) -
          b.position.distanceToSquared(player.pos),
      );
      const index = eligible.length > 1 && eligible[0] === this.lamp ? 1 : 0;
      this.lamp = indoor ? eligible[index] : null;
      const door = world.doors?.find(
        (d) =>
          !d.open &&
          d.id !== "van" &&
          Math.hypot(player.pos.x - d.x, player.pos.z - d.z) < 2.25,
      );
      const roll = this.random();
      const kind = !indoor
        ? "approach"
        : this.turn === 0
          ? location
          : door && roll > 0.33
            ? "settling"
            : roll < 0.42
              ? "overhead"
              : roll < 0.7 || this.kind === location
                ? "settling"
                : location;
      let origin = this.lamp?.position.clone() ?? new T.Vector3(0, 2.2, -0.7);
      if (kind === "approach" && world.street) {
        const point = {
          flat: [-1.8, 4.61, 1.36],
          market: [-2.01, 1.15, -0.84],
          wash: [2.74, 1.29, -0.47],
          press: [-2.66, 3.6, 3.04],
          clinic: [0.46, 1.83, -1.27],
        }[location];
        if (point) origin.set(...point);
      }
      if (kind === location && world.machine)
        origin = world.machine.origin.clone();
      if (kind === "overhead")
        origin = new T.Vector3(
          player.pos.x + this.random() * 2 - 1,
          player.pos.y + 3.2,
          player.pos.z - 1.2,
        );
      if (kind === "settling" && door)
        origin = new T.Vector3(
          door.x + 0.17,
          1.28,
          door.z + Math.sign(door.z - player.pos.z) * 0.6,
        );
      const blocked = !world.sightClear(player.pos, origin);
      sound.unease(origin, blocked, kind);
      this.age = 0;
      this.kind = kind;
      this.turn++;
      const darkness =
        !torch && this.lamp && this.lamp.position.distanceTo(player.pos) > 3.5;
      this.next =
        (indoor ? 7.4 : 12) +
        this.random() ** 2 * 18 +
        (near < 3 ? 4 : 0) +
        (darkness ? 2 : 0);
    }
    // Let the motor that produced the sound control the local light.
    // Other noises, such as a settling door, leave the circuit alone.
    const powered =
      this.lamp &&
      !this.lamp.broken &&
      this.kind === location &&
      !player.reduced;
    // One prolonged sag followed by a hesitant return. No rapid strobes.
    const drop = powered
      ? smooth(this.age, 0.84, 1.04) * (1 - smooth(this.age, 1.54, 2.23))
      : 0;
    this.signal = drop * (1 - smooth(this.age, 1, 1.24));
    // Approach is continuous across the open door, even during a quiet peek.
    const shade = bunker
      ? 0.94
      : 0.18 + 0.55 * smooth(-player.pos.z, -0.66, 0.52);
    this.shade += (shade - this.shade) * (1 - Math.exp(-dt * 6.3));
    if (world.glassClock && !player.reduced) world.glassClock.value += dt;
    if (world.rain) {
      world.rain.visible = !player.reduced && player.pos.z > -0.6;
      world.rain.material.uniforms.time.value += dt;
    }
    const fixture = world.streetLamp;
    if (fixture && !fixture.broken) {
      // A load comes on behind the shutters, then the ballast recovers.
      // No rapid flashes or abrupt transitions.
      const sag =
        this.kind === "approach" && !player.reduced
          ? smooth(this.age, 0.85, 1.18) * (1 - smooth(this.age, 1.66, 2.74))
          : 0;
      const loss =
        {
          flat: 0.19,
          wash: 0.32,
          market: 0.55,
          clinic: 0.41,
          press: 0.24,
          motel: 0.54,
          storage: 0.24,
          studio: 0.45,
          diner: 0.22,
          pool: 0.52,
          chapel: 0.14,
        }[location] ?? 0;
      const gain = 1 - sag * loss;
      fixture.intensity = fixture.powerLevel * gain;
      fixture.tube.material.emissiveIntensity = 2 * gain * gain;
      this.signal = Math.max(this.signal, sag * loss * 0.35);
    }
    const equipment = this.kind === location ? this.age : 99;
    if (indoor && dt > 0)
      world.incident?.update(dt, player.pos, sound, player.reduced);
    world.machine?.update(
      this.clock,
      world.mains === false ? 0 : 1 - 0.58 * drop,
      player.reduced,
      equipment,
      dt,
    );
    if (
      indoor &&
      world.machine &&
      (location === "market" || location === "wash")
    )
      sound.motor?.(
        location,
        world.machine.origin,
        world.mains === false ? 1.5 : equipment,
      );
    for (const [i, lamp] of world.lights.entries()) {
      if (!lamp.tube || lamp.broken || (!bunker && lamp.position.z > 0))
        continue;
      const drift = player.reduced
        ? 0
        : 0.033 * Math.sin(this.clock * 0.81 + 4.2 * i);
      const gain =
        (bunker ? 0.84 : 0.73) *
        (lamp.supply ?? 1) *
        (player.reduced
          ? 1
          : 1 -
            0.32 *
              smooth(
                this.returnAge,
                1.2 + 0.18 * (i % 4),
                2.1 + 0.18 * (i % 4),
              )) *
        (1 + drift) *
        (lamp === this.lamp ? 1 - 0.76 * drop : 1);
      lamp.intensity = lamp.powerLevel * gain;
      lamp.tube.material.emissiveIntensity = 2 * gain;
    }
  }
}

// Dust catches the camera light. Wrap in a world-aligned volume so
// particles have parallax and do not rotate with the sensor.
export function dustField() {
  const positions = new Float32Array(3 * 430);
  for (let i = 0; i < positions.length; i++) positions[i] = Math.random();
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.BufferAttribute(positions, 3));
  const mat = new T.ShaderMaterial({
    uniforms: { clock: { value: 0 }, beam: { value: 0 } },
    vertexShader: `
      uniform float clock, beam;
      varying float glow;
      void main(){
        float phase=position.x*127.;
        vec3 drift=vec3(.13*sin(phase+clock*.67),-.057*clock+.045*sin(phase+clock),.07*cos(phase+.27*clock));
        vec3 size=vec3(8.,4.,8.);
        vec3 p=mod(position*size+drift-cameraPosition+size*.5,size)-size*.5;
        vec3 eye=mat3(viewMatrix)*p;
        float d=length(eye);
        float cone=1.-smoothstep(.08,.49,length(eye.xy)/max(.1,-eye.z));
        glow=(.013+.22*beam*cone)*smoothstep(.25,.9,d)*(1.-smoothstep(1.3,3.9,d));
        glow*=.55+.45*sin(phase*1.76+clock*.8);
        gl_Position=projectionMatrix*vec4(eye,1.);
        gl_PointSize=clamp((2.1+position.y*2.)/max(.27,d),1.,7.);
      }`,
    fragmentShader: `
      varying float glow;
      void main(){
        float falloff=1.-smoothstep(.04,.5,length(gl_PointCoord-.5));
        gl_FragColor=vec4(vec3(.92,1.,.94)*glow*falloff,1.);
      }`,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  const field = new T.Points(geo, mat);
  field.frustumCulled = false;
  field.visible = false;
  return field;
}
