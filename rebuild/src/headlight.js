import { SpotLight, Vector3, MathUtils } from "three";
import { beamPower, lampPattern } from "./practicals.js";
import { smooth, envelope } from "./motion.js";

// Keep one light, projector and shadow slot for the lifetime of the camera.
// Switching the lamp only changes uniforms, never the scene's shader layout.
export class Headlight {
  constructor(camera) {
    this.camera = camera;
    this.sample = new Vector3();
    const lamp = (this.lamp = new SpotLight(
      "#f2f6ef",
      0,
      20,
      0.485,
      0.72,
      1.77,
    ));
    lamp.map = lampPattern();
    lamp.position.set(-0.054, 0.187, -0.034);
    lamp.target.position.set(0, -0.08, -5);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(512, 512);
    lamp.shadow.camera.near = 0.12;
    lamp.shadow.normalBias = 0.007;
    lamp.shadow.bias = -0.00065;
    lamp.shadow.autoUpdate = false;
    lamp.shadow.needsUpdate = true;
    camera.add(lamp, lamp.target);
    this.reset(false);
  }
  reset(on) {
    this.on = on;
    this.age = 1;
    this.gain = on ? 1 : 0;
    this.start = this.gain;
    this.power = 6;
    this.glint = 0;
    this.lamp.intensity = this.gain * this.power;
    this.lamp.shadow.autoUpdate = on;
  }
  switch() {
    this.start = this.gain;
    this.on = !this.on;
    this.age = 0;
  }
  update(dt, player, people) {
    const l = this.lamp,
      reduce = player.reduced;
    this.age = Math.min(1, this.age + dt);
    const t = this.age;
    const rise = smooth(t, 0, reduce ? 0.17 : this.on ? 0.06 : 0.071);
    this.gain = MathUtils.lerp(this.start, Number(this.on), rise);
    this.glint = this.on && !reduce ? envelope(t, 0, 0.049, 0.055, 0.236) : 0;
    l.shadow.autoUpdate = this.gain > 0;
    if (!this.gain) {
      l.intensity = 0;
      return;
    }
    const goal = beamPower(this.camera, people, this.sample);
    this.power = MathUtils.damp(
      this.power,
      goal,
      goal < this.power ? 21 : 5,
      dt,
    );
    l.intensity = this.power * this.gain * (2.26 + 0.36 * this.glint);
    // A hat brim above the lens. Eye movements lead chest sway and the
    // switch nudges the reflector down before it settles.
    const lead = reduce ? 0 : 1;
    l.target.position.set(
      -0.013 +
        lead *
          (MathUtils.clamp(player.shutterYaw * 10, -0.37, 0.37) -
            0.22 * this.glint),
      -0.21 +
        lead *
          (MathUtils.clamp(player.shutterPitch * 9, -0.32, 0.32) +
            player.chest * 5 -
            0.36 * this.glint),
      -5,
    );
  }
}
