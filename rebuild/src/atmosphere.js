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
    this.clock = 0;
    this.next = 1.85;
    this.turn = 0;
    this.effort = 0;
    this.lamp = null;
    this.age = 10;
    this.signal = 0;
    this.shade = 0;
  }
  update(dt, session, player, world, sound, quiet) {
    this.signal = this.shade = 0;
    if (
      session.mode === "bots" ||
      session.phase === "safehouse" ||
      session.dead
    )
      return;
    const bunker = session.mode === "zombies";
    const indoor = bunker || player.pos.z < -0.18;
    if (indoor !== this.indoor) {
      this.indoor = indoor;
      this.turn = 0;
      this.next = indoor ? 1.15 : 3.3;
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
    this.next -= dt;
    this.age += dt;
    if (this.next <= 0 && quiet) {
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
      const origin = this.lamp?.position.clone() ?? new T.Vector3(0, 2.2, -0.7);
      const location = bunker ? "relay" : session.job.location;
      const kind = indoor
        ? this.turn % 3 === 1
          ? "overhead"
          : this.turn % 3 === 2
            ? "settling"
            : location
        : "approach";
      const blocked = !world.sightClear(player.pos, origin);
      sound.unease(origin, blocked, kind);
      this.age = 0;
      this.kind = kind;
      this.turn++;
      this.next = (indoor ? 7.4 : 10.5) + this.random() * 6.2;
    }
    const powered =
      this.lamp &&
      !this.lamp.broken &&
      this.kind !== "overhead" &&
      !player.reduced;
    // One prolonged sag followed by a hesitant return. No rapid strobes.
    const drop = powered
      ? smooth(this.age, 0.84, 1.04) * (1 - smooth(this.age, 1.54, 2.23))
      : 0;
    this.signal = drop * (1 - smooth(this.age, 1, 1.24));
    this.shade = indoor ? (bunker ? 0.94 : 0.73) : 0.18;
    for (const [i, lamp] of world.lights.entries()) {
      if (!lamp.tube || lamp.broken || (!bunker && lamp.position.z > 0))
        continue;
      const drift = player.reduced
        ? 0
        : 0.033 * Math.sin(this.clock * 0.81 + 4.2 * i);
      const gain =
        (bunker ? 0.84 : 0.73) *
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
