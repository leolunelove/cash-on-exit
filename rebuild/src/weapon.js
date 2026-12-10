import * as THREE from "three";
import { damp, clamp } from "./math.js";
import { Magazine } from "./state.js";
import { Hands } from "./hands.js";
const cube = new THREE.BoxGeometry(1, 1, 1),
  sphere = new THREE.SphereGeometry(1, 10, 8);
export class Weapon {
  constructor(camera, library, sound) {
    this.camera = camera;
    this.library = library;
    this.sound = sound;
    this.mag = new Magazine();
    this.loadouts = new Map();
    this.root = new THREE.Group();
    camera.add(this.root);
    this.gun = new THREE.Group();
    this.root.add(this.gun);
    this.hands = new THREE.Group();
    this.root.add(this.hands);
    this.elapsed = 0;
    this.recoil = 0;
    this.lower = 1.5;
    this.drawn = false;
    this.reach = null;
    this.switching = 0;
    this.previousPlan = null;
    this.muzzle = new THREE.PointLight("#ffb86d", 0, 3);
    this.muzzle.position.set(0, 0.01, -0.8);
    this.root.add(this.muzzle);
    this.makeHands();
    this.equip("pistol");
  }
  makeHands() {
    this.palms = [new THREE.Object3D(), new THREE.Object3D()];
    this.palms.forEach((p) => this.hands.add(p));
    this.photoHands = new Hands(this.hands, this.library.models.contact);
  }

  equip(id, refill = true) {
    if (!refill && this.id === id) return;
    if (!refill && this.id)
      this.loadouts.set(this.id, {
        ammo: this.mag.ammo,
        reserve: this.mag.reserve,
      });
    if (refill) this.loadouts.clear();
    this.mag.equip(id);
    const saved = !refill && this.loadouts.get(id);
    if (saved) {
      this.mag.ammo = saved.ammo;
      this.mag.reserve = saved.reserve;
    }
    this.id = id;
    this.gun.clear();
    const model =
      this.library.models[id === "pistol" ? "revolver" : id].scene.clone(true);
    const box = new THREE.Box3().setFromObject(model),
      size = box.getSize(new THREE.Vector3());
    // Independently normalize imported art by measured major axis and its authoring sockets.
    const meta = model.userData;
    let correction = new THREE.Group();
    correction.add(model);
    const largest = Math.max(size.x, size.y, size.z),
      scale = this.mag.weapon.length / largest;
    model.scale.multiplyScalar(scale);
    const center = box.getCenter(new THREE.Vector3());
    model.position.addScaledVector(center, -scale);
    if (size.x > size.z && size.x > size.y) correction.rotation.y = Math.PI / 2;
    else if (size.y > size.z && size.y > size.x)
      correction.rotation.x = -Math.PI / 2;
    this.gun.add(correction);
    this.parts = {};
    for (const name of ["Pump", "Cylinder", "Magazine"]) {
      const part = model.getObjectByName(name);
      if (part)
        this.parts[name] = {
          part,
          position: part.position.clone(),
          rotation: part.rotation.clone(),
        };
    }
    this.shotAge = 10;
    this.gun.position.set(0, 0.03, id === "pistol" ? -0.25 : -0.47);
    this.switching = 0.3;
    this.recoil = 0;
  }
  fire() {
    if (!this.drawn || this.switching > 0 || this.reach) return false;
    if (!this.mag.fire()) {
      if (this.mag.ammo === 0 && !this.mag.plan)
        this.sound.tone(260, 0.025, 0.07, "square");
      return false;
    }
    this.shotAge = 0;
    this.recoil = 0.09;
    this.muzzle.intensity = this.id === "marker" ? 0.8 : 5;
    this.sound.shot(this.id);
    return true;
  }
  reload() {
    if (!this.drawn || this.reach) return false;
    const ok = this.mag.reload();
    if (ok) this.sound.latch();
    return ok;
  }
  interact(kind = "door") {
    this.reach = { kind, time: 0 };
    this.sound.latch();
  }
  update(
    dt,
    { aim = false, speed = 0, moving = false, lean = 0, phase = "inside" } = {},
  ) {
    this.elapsed += dt;
    this.shotAge += dt;
    this.switching = Math.max(0, this.switching - dt);
    const inserted = this.mag.update(dt);
    if (inserted) this.sound.shell();
    this.recoil = damp(this.recoil, 0, 14, dt);
    this.muzzle.intensity = damp(this.muzzle.intensity, 0, 32, dt);
    const reload = this.mag.plan,
      p = reload ? reload.elapsed / reload.duration : 0;
    let reach = 0;
    if (this.reach) {
      this.reach.time += dt;
      reach = Math.sin(Math.min(1, this.reach.time / 0.8) * Math.PI);
      if (this.reach.time > 0.85) this.reach = null;
    }
    const desired = this.drawn
      ? phase === "inside" || phase === "training"
        ? 0
        : 0.28
      : 1.45;
    this.lower = damp(this.lower, desired, 8, dt);
    const ads =
        aim && this.drawn && !reload ? (this.id === "marker" ? 0.16 : 1) : 0,
      bob = moving
        ? Math.sin(this.elapsed * (speed > 2.5 ? 11 : 8)) * 0.011
        : Math.sin(this.elapsed * 1.6) * 0.002;
    this.root.position.set(
      damp(this.root.position.x, 0.17 * (1 - ads), 12, dt),
      -0.23 - this.lower * 0.38 + bob - this.recoil * 0.3,
      -0.27 + ads * 0.07 + this.recoil,
    );
    this.root.rotation.set(
      this.recoil * 1.6 + Math.sin(p * Math.PI) * 0.25,
      Math.sin(this.elapsed * 1.5) * 0.004,
      Math.sin(p * Math.PI) * 0.25 - lean * 0.08,
    );
    const right = this.palms[1],
      left = this.palms[0];
    right.position.set(
      this.id === "pistol" ? 0.015 : 0.095,
      this.id === "pistol" ? -0.075 : -0.06,
      this.id === "pistol" ? -0.2 : -0.34,
    );
    right.rotation.set(-0.25, 0, -0.1);
    left.position.set(-0.045, -0.02, this.id === "pistol" ? -0.25 : -0.67);
    left.rotation.set(-0.4, 0.1, 0.5);
    if (reload) {
      if (reload.shell) {
        const cycle = clamp(((reload.elapsed - 0.25) % 0.48) / 0.48, 0, 1),
          pulse = Math.sin(cycle * Math.PI);
        left.position.set(-0.09, -0.15 + pulse * 0.12, -0.24 - pulse * 0.07);
        left.rotation.z = 0.2 + pulse * 0.4;
      } else {
        const pulse = Math.sin(p * Math.PI);
        left.position.y -= pulse * 0.2;
        left.position.z += pulse * 0.15;
      }
    }
    if (reach) {
      left.position.set(-0.1, -0.03 + reach * 0.1, -0.25 - reach * 0.5);
      left.rotation.z = 0.6 - reach * 0.6;
      if (this.reach?.kind === "wipe") {
        left.position.set(
          -0.35 + Math.sin(((this.reach.time / 0.85) * Math.PI) / 2) * 0.85,
          0.13,
          -0.26,
        );
        left.rotation.z = 0.1;
      }
    }
    for (const [name, entry] of Object.entries(this.parts)) {
      entry.part.position.copy(entry.position);
      entry.part.rotation.copy(entry.rotation);
      if (name === "Pump" && this.shotAge > 0.1 && this.shotAge < 0.6)
        entry.part.position.z +=
          Math.sin(((this.shotAge - 0.1) / 0.5) * Math.PI) * 0.085;
      if (name === "Magazine" && reload)
        entry.part.position.y -= Math.sin(p * Math.PI) * 0.17;
      if (name === "Cylinder" && reload)
        entry.part.rotation.z += Math.sin(p * Math.PI) * 0.8;
    }
    this.gun.visible = this.drawn || this.lower < 1.2;
    this.hands.visible = this.drawn || !!this.reach;
    this.root.updateMatrixWorld(true);
    this.photoHands.pose(this.palms);
  }
}
