import { cycle, longGunPose, pumpTravel } from "./shot-response.js";
import { wrapGlove, seatOffset } from "./contact.js";
import * as THREE from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { angleDelta, damp, clamp } from "./math.js";
import { Magazine } from "./state.js";
import { Discharge } from "./discharge.js";
import { OperatorRig } from "./operator-rig.js";
import { screenToCamera } from "./optics.js";
import { firstPersonSurface } from "./weapon-surface.js";
import { Handling, gestures, reloadPose, envelope, smooth } from "./motion.js";
const v = (x, y, z) => new THREE.Vector3(x, y, z);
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
    camera.add(this.hands);
    this.motion = new Handling();

    this.lower = 1.5;
    this.drawn = false;
    this.reach = null;
    this.switching = 0;

    this.muzzle = new THREE.PointLight("#ffb86d", 0, 3);
    this.lightOffset = v(0, 0.01, -0.8);
    // Hiding the viewmodel for a pickup must not change the light count.
    camera.add(this.muzzle);
    this.discharge = new Discharge(camera);
    this.makeHands();
    this.equip("pistol");
  }
  makeHands() {
    this.palms = [new THREE.Object3D(), new THREE.Object3D()];
    this.palms.forEach((p) => this.hands.add(p));
    this.photoHands = new OperatorRig(this.hands, this.library.operator, true);
    this.pistolRig = new OperatorRig(this.root, this.library.operator);
  }

  // Reuse the equipped art inside the van. Only the skinned clone needs its own skeleton.
  stow(kit) {
    const pistol = this.id === "pistol";
    if (pistol) this.pistolRig.timeline(0.4);
    const prop = pistol
      ? clone(this.pistolRig.holder)
      : this.gun.children[0].clone(true);
    const carrier = new THREE.Group();
    carrier.add(prop);
    prop.traverse((n) => {
      if (n.isMesh && /arm/i.test(n.material.name)) n.visible = false;
    });
    carrier.updateMatrixWorld(true);
    const bounds = new THREE.Box3();
    carrier.traverseVisible((n) => {
      if (n.isMesh) bounds.expandByObject(n, true);
    });
    const centre = bounds.getCenter(v());
    prop.position.sub(centre);
    kit.group.scale.x = pistol ? 1 : 2;
    const cradle = new THREE.Group();
    kit.group.add(cradle);
    cradle.scale.x = 1 / kit.group.scale.x;
    cradle.add(carrier);
    carrier.rotation.set(0, -Math.PI / 2, Math.PI / 2, "YXZ");
    carrier.position.set(0, 0.115, 0);
    carrier.visible = false;
    this.caseProp = carrier;
  }
  clearCase() {
    if (!this.caseProp) return;
    const skeletons = new Set();
    this.caseProp.traverse((n) => {
      if (n.skeleton) skeletons.add(n.skeleton);
    });
    for (const skeleton of skeletons) skeleton.dispose();
    this.caseProp.removeFromParent();
    this.caseProp = null;
  }
  holster() {
    if (this.drawn) this.sound.gear?.("fabric");
    this.drawn = false;
    this.reloadQueued = false;
    this.mag.plan = null;
  }
  swap(id) {
    if (this.reach || this.id === id || this.swapTo) return;
    this.swapTo = id;
    this.swapTime = 0;
    this.reloadQueued = false;
    this.mag.plan = null;
    this.sound.gear?.("fabric");
  }
  equip(id, refill = true) {
    if (!refill && this.id === id) return;
    if (!refill && this.id)
      this.loadouts.set(this.id, {
        ammo: this.mag.ammo,
        reserve: this.mag.reserve,
      });
    this.clearCase();
    if (refill) this.loadouts.clear();
    this.reloadQueued = false;
    this.mag.equip(id);
    const saved = !refill && this.loadouts.get(id);
    if (saved) {
      this.mag.ammo = saved.ammo;
      this.mag.reserve = saved.reserve;
    }
    this.id = id;
    this.swapTo = null;
    this.reach = null;
    this.motion.reset(id);
    this.lower = 1;
    this.muzzle.intensity = 0;
    this.discharge.card.visible = false;
    this.lightOffset.set(0, 0.049, -0.132);
    this.recover = 0;
    this.reloadBlend = 0;
    this.magGrip = null;
    this.ejectSocket = null;
    if (this.shellProp) {
      this.shellProp.removeFromParent();
      this.shellProp.children.forEach((m) => {
        m.geometry.dispose();
        m.material.dispose();
      });
      this.shellProp = null;
    }

    this.gun.traverse((node) => {
      if (node.isMesh) for (const m of [].concat(node.material)) m.dispose();
    });
    this.gun.clear();
    this.pistolRig.root.visible = id === "pistol";
    this.gun.visible = id !== "pistol";
    if (id === "pistol") {
      this.grips = null;
      this.parts = {};
      this.shotAge = 10;
      this.switching = 0.3;

      return;
    }
    const model = this.library.models[id].scene.clone(true);
    model.traverse((node) => {
      if (!node.isMesh) return;
      const materials = []
        .concat(node.material)
        .map((material) => firstPersonSurface(material.clone()));
      node.material = materials.length === 1 ? materials[0] : materials;
    });
    const box = new THREE.Box3().setFromObject(model),
      size = box.getSize(new THREE.Vector3());
    // Independently normalize imported art by measured major axis and its authoring sockets.

    const correction = new THREE.Group();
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
    this.root.updateMatrixWorld(true);
    this.grips = [
      model.getObjectByName("GripL"),
      model.getObjectByName("GripR"),
    ];
    if (this.grips[1]) {
      const grip = correction.worldToLocal(
        this.grips[1].getWorldPosition(new THREE.Vector3()),
      );
      model.position.sub(grip);
    }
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
    this.gun.position.set(0, -0.025, -0.28);
    const socket = model.getObjectByName("MuzzleSocket");
    if (socket) {
      this.lightOffset.copy(
        this.root.worldToLocal(socket.getWorldPosition(v())),
      );
      this.lightOffset.z -= 0.031;
    }
    this.ejectSocket = model.getObjectByName("EjectionPort");
    this.magGrip = model.getObjectByName("MagazineGripSocket");
    if (id === "shotgun") {
      // A tiny painted prop that stays in the support hand until each cue.
      const shell = new THREE.Group();
      const barrel = new THREE.CylinderGeometry(0.009, 0.009, 0.059, 12);
      const rim = new THREE.CylinderGeometry(0.01, 0.01, 0.012, 12);
      const cap = new THREE.Mesh(
        rim,
        new THREE.MeshStandardMaterial({
          color: 0xb59754,
          roughness: 0.42,
          metalness: 0.7,
        }),
      );
      cap.position.y = -0.028;
      shell.add(
        new THREE.Mesh(
          barrel,
          new THREE.MeshStandardMaterial({ color: 0xab2618, roughness: 0.47 }),
        ),
        cap,
      );
      this.hands.add(shell);
      this.shellProp = shell;
    }
    this.switching = 0.3;
  }
  fire(held = false) {
    if (
      !this.drawn ||
      this.switching > 0 ||
      this.reach ||
      this.swapTo ||
      this.lower > 0.42
    )
      return false;
    const interrupt = this.mag.plan?.shell;
    if (!this.mag.fire(held)) {
      if (this.mag.ammo === 0 && !this.mag.plan)
        this.sound.tone(260, 0.025, 0.07, "square");
      return false;
    }
    this.reloadQueued = false;
    this.shotAge = 0;
    this.motion.impulse();
    if (interrupt && this.lastSupport) this.recover = 0.145;

    this.discharge.start(this.muzzle.getWorldPosition(v()), this.id);
    this.sound.shot(this.id, this.space);
    return true;
  }
  reload() {
    if (!this.drawn || this.reach || this.swapTo || this.switching > 0)
      return false;
    // Keep an early reload press through the end of the current animation.
    // No inventory changes until the actual reload starts.
    if (
      this.mag.cooldown > 0 &&
      (this.id === "carbine" || this.id === "shotgun") &&
      this.mag.reserve > 0 &&
      this.mag.ammo < this.mag.weapon.capacity
    ) {
      this.reloadQueued = true;
      return true;
    }
    const ok = this.mag.reload();
    if (ok) {
      this.pistolEmptyReload = this.mag.ammo === 0;
      this.sound.gear?.("fabric");
    }
    return ok;
  }
  interact(kind = "door", target = null, onContact = null) {
    if (this.reach || this.swapTo || !gestures[kind]) return false;
    this.reloadQueued = false;
    this.mag.plan = null;
    this.reach = {
      kind,
      bias: Math.sin((this.gestureIndex = (this.gestureIndex ?? 0) + 1) * 2.39),
      time: 0,
      target,
      onContact,
      committed: false,
      ...gestures[kind],
    };
    this.sound.gear?.("fabric");
    return true;
  }
  advanceGesture(dt, poseCamera) {
    const a = this.reach;
    if (!a) return;
    a.time += dt;
    poseCamera?.(a);
    if (!a.committed && a.time >= a.contact) {
      a.committed = true;
      a.onContact?.(a);
    }
    if (a.kind === "case" && a.committed && this.drawn && a.time >= 0.86)
      this.clearCase();
    if (a.time >= a.end) {
      if (a.parcel) a.parcel.visible = false;
      this.reach = null;
    }
  }
  update(dt, opts = {}) {
    const {
      aim = false,
      speed = 0,
      lean = 0,
      phase = "inside",
      stride,
      wall = 0,
    } = opts;
    const prior = this.shotAge;

    this.shotAge += dt;

    this.switching = Math.max(0, this.switching - dt);
    if (this.swapTo) {
      this.swapTime += dt;
      if (this.swapTime >= 0.165) {
        const next = this.swapTo;
        this.equip(next, false);
        this.drawn = true;
        this.sound.gear?.("catch");
      }
    }
    if (!opts.gestureAdvanced) this.advanceGesture(dt);
    const prev = this.mag.plan,
      oldTime = prev?.elapsed;
    const inserted = this.mag.update(dt);
    if (this.reloadQueued && this.mag.cooldown === 0) {
      this.reloadQueued = false;
      this.reload();
    }
    if (prev) {
      if (prev.shell) {
        for (let i = 0; i < inserted; i++) this.sound.shell();
        if (
          prev.inserted < prev.count &&
          oldTime < prev.next - 0.24 &&
          prev.elapsed >= prev.next - 0.24
        )
          this.sound.gear?.("fabric");
      } else {
        const cues =
          this.id === "pistol"
            ? [0.13, 0.34, 0.51, 0.82]
            : [0.23, 0.4, 0.68, 0.82];
        cues.forEach((t, i) => {
          if (oldTime < prev.duration * t && prev.elapsed >= prev.duration * t)
            this.sound.gear?.(
              ["release", "fabric", "catch", "settle"][i],
              this.id,
            );
        });
      }
    }
    const clink = this.id === "shotgun" ? cycle.eject : 0.035;
    const eject = prior < clink && this.shotAge >= clink;
    const suppressed = opts.reduced || this.id === "marker" || !this.drawn;
    const first = prior === 0 && this.shotAge < 0.09;

    this.muzzle.intensity = suppressed
      ? 0
      : (this.id === "shotgun" ? 5.8 : 3.4) *
        (first ? 1 : 1 - smooth(this.shotAge, 0.01, 0.061));
    const reload = this.mag.plan,
      pistol = this.id === "pistol",
      marker = this.id === "marker";
    const a = this.reach ?? (!reload && !this.swapTo ? opts.visor : null),
      pose = reloadPose(reload);
    const reach = a ? envelope(a.time, 0, a.contact * 0.71, a.hold, a.end) : 0;
    const lower = this.swapTo
      ? smooth(this.swapTime, 0, 0.165)
      : this.drawn
        ? 0
        : 1;
    this.lower = this.swapTo
      ? lower
      : damp(this.lower, lower, this.drawn ? 10 : 14, dt);
    const comingUp =
      this.drawn && !this.swapTo
        ? envelope(0.32 - this.switching, 0.05, 0.21, 0.215, 0.32)
        : 0;
    const ready = this.drawn && !reload && !a && !this.swapTo;
    this.motion.stride += speed * dt * 4.55;
    const m = this.motion;
    const { lag, lift, push, breath, pulse, sway, bob, follow, roll } =
      m.update(dt, {
        ...opts,
        phase: stride ?? m.stride,
        aim: aim && ready,
        run: speed > 2.35 && ready,
        wall: ready ? wall : 0,
      });
    const f = m.focus * (marker ? 0.13 : 1),
      kick = m.profile;
    const neutral =
      phase === "inside" || phase === "training" || phase === "entry" ? 0 : 1;
    const relaxed = (this.relaxed = THREE.MathUtils.damp(
      this.relaxed ?? neutral,
      neutral,
      7,
      dt,
    ));
    const base = screenToCamera(
      marker ? 0.34 : pistol ? 0.205 : 0.28,
      marker ? -0.51 : pistol ? -0.45 : -0.47,
      pistol ? 0.345 : 0.36,
      this.camera.aspect,
      this.camera.userData.bodycamFocus ?? 0,
    );
    const dip = this.lower + 0.96 * reach;
    this.recover = Math.max(0, this.recover - dt);
    if (reload) this.reloadBlend = pose.tilt;
    else if (this.recover > 0) this.reloadBlend *= Math.exp(-dt * 22);
    else this.reloadBlend = 0;
    const tilt = pistol ? 0 : this.reloadBlend;
    const yAim = pistol ? -0.077 : this.id === "shotgun" ? -0.038 : -0.103;
    const raised = m.clearance * (1 - tilt);
    this.root.position.set(
      base.x * (1 - f) +
        roll * 0.008 +
        lag +
        sway +
        dip * 0.09 +
        0.043 * m.run +
        0.024 * tilt +
        0.044 * raised,
      base.y * (1 - f) +
        yAim * f +
        bob +
        breath +
        lift -
        0.32 * dip -
        0.033 * m.run -
        0.041 * relaxed * (1 - f) +
        0.004 * comingUp +
        0.028 * tilt -
        0.025 * raised,
      (pistol ? -0.345 - 0.065 * f : this.id === "shotgun" ? -0.024 : -0.034) -
        0.022 * f -
        0.046 * tilt +
        kick.push * (pulse + 0.45 * follow) +
        push +
        0.052 * raised +
        0.035 * m.run +
        0.042 * dip,
    );
    this.root.rotation.set(
      kick.rise * (pulse + 0.34 * follow) +
        breath +
        lift * 0.82 -
        0.65 * dip -
        0.34 * m.run -
        0.14 * relaxed * (1 - f) +
        0.105 * tilt -
        0.72 * raised +
        0.017 * comingUp,
      lag * 1.8 +
        roll * 0.022 +
        (pistol ? 0.035 : 0.078) * (1 - f) +
        sway * 0.5 +
        0.34 * m.run +
        0.185 * tilt +
        0.21 * raised,
      kick.bank * pulse +
        roll * 0.038 -
        lean * 0.08 -
        0.038 * m.cant -
        sway * 1.2 -
        0.072 * (1 - f) -
        0.31 * dip -
        0.48 * m.run +
        (this.id === "shotgun" ? -0.99 : -0.54) * tilt -
        0.29 * raised,
      "YXZ",
    );
    if (!pistol && !marker)
      longGunPose(this.root, this.id, this.shotAge, m, pose, opts.reduced);
    this.camera.updateWorldMatrix(true, false);
    // Cross all animation markers in order even if a frame spans two.
    if (
      this.id === "shotgun" &&
      prior < cycle.pull &&
      this.shotAge >= cycle.pull
    )
      this.sound.gear?.("slideBack");
    if (eject)
      this.onEject?.(
        this.id,
        this.ejectSocket
          ? this.ejectSocket.getWorldPosition(v())
          : this.root.localToWorld(v(0.016, 0.04, -0.015)),
      );
    if (
      this.id === "shotgun" &&
      prior < cycle.return &&
      this.shotAge >= cycle.return
    )
      this.sound.gear?.("slideForward");
    this.muzzle.position
      .copy(this.lightOffset)
      .applyQuaternion(this.root.quaternion)
      .add(this.root.position);
    if (!this.root.visible) this.muzzle.intensity = 0;
    if (first) this.muzzle.getWorldPosition(this.discharge.origin);
    this.discharge.update(this.camera, this.shotAge, first, suppressed);
    const shown = this.root.visible && this.lower < 0.92;
    this.gun.visible = shown && !pistol;
    this.pistolRig.root.visible = shown && pistol;
    this.hands.visible = this.root.visible && (!!a || (!pistol && shown));
    if (this.shellProp) this.shellProp.visible = false;
    if (!shown && !a) return;
    if (pistol && shown)
      this.pistolRig.updatePistol(
        reload,
        this.shotAge,
        this.mag.ammo === 0,
        this.pistolEmptyReload,
      );
    if (!this.hands.visible) return;
    if (pistol && shown && a && reach < 0.32) {
      this.hands.visible = false;
      return;
    }
    const [left, right] = this.palms;
    const pump = pumpTravel(this.shotAge);
    for (const [name, e] of Object.entries(this.parts)) {
      e.part.position.copy(e.position);
      e.part.rotation.copy(e.rotation);
      if (name === "Pump")
        e.part.position.z += pump / e.part.parent.getWorldScale(v()).z;
      if (name === "Magazine") {
        e.part.position.y -=
          (pose.withdraw * 0.29) / e.part.parent.getWorldScale(v()).y;
        e.part.position.x -=
          (pose.withdraw * 0.06) / e.part.parent.getWorldScale(v()).x;
        e.part.rotation.z += pose.withdraw * 0.21;
      }
    }
    this.root.updateMatrixWorld(true);
    this.hands.updateMatrixWorld(true);
    const at = (node) => this.hands.worldToLocal(node.getWorldPosition(v()));
    const local = (x, y, z) =>
      this.hands.worldToLocal(this.gun.localToWorld(v(x, y, z)));
    left.position.set(-0.21, -0.41, -0.32);
    right.position.set(0.22, -0.41, -0.32);
    left.rotation.set(0, 0, 0);
    right.rotation.set(0, 0, 0);
    let grip = clamp(0.73 + 0.23 * pulse + 0.16 * follow, 0.62, 1);
    if (!pistol && this.grips?.[1]) {
      const shotgun = this.id === "shotgun";
      right.position
        .copy(at(this.grips[1]))
        .add(
          (shotgun
            ? v(0.015, -0.024, 0.014)
            : v(0.009, -0.034, 0.027)
          ).applyQuaternion(this.root.quaternion),
        );
      right.rotation.set(shotgun ? -0.77 : 0.06, 0, 0);
      right.quaternion.premultiply(this.root.quaternion);
      left.position
        .copy(at(this.grips[0]))
        .add(
          (marker
            ? v(-0.019, -0.006, 0.045)
            : shotgun
              ? v(-0.026, -0.048, 0.032 + pump)
              : v(-0.032, -0.018, 0.024)
          ).applyQuaternion(this.root.quaternion),
        );
      left.rotation.set(-0.14, -0.92, -0.42, "YXZ");
      if (marker) left.rotation.set(0.09, -0.04, -0.7);
      left.quaternion.premultiply(this.root.quaternion);
      if (pose.palm || this.recover > 0) {
        const t = this.recover ? smooth(this.recover / 0.145) : pose.palm;
        const target = shotgun
          ? local(-0.052, -0.064, -0.147).lerp(
              v(-0.222, -0.299, -0.258),
              1 - pose.lift,
            )
          : marker
            ? local(
                -0.028 - 0.09 * pose.withdraw,
                0.128 - 0.19 * pose.withdraw,
                -0.14,
              )
            : this.magGrip
              ? at(this.magGrip).add(
                  v(-0.023, -0.03, 0.036).applyQuaternion(this.root.quaternion),
                )
              : local(-0.04, -0.105, -0.125);
        if (shotgun && !this.recover) {
          const arc = Math.sin(Math.PI * pose.lift);
          target.x -= 0.041 * arc;
          target.z += 0.018 * arc;
        }
        if (!shotgun && !marker) {
          const arc = Math.sin(Math.PI * t);
          target.x -= arc * 0.13;
          target.y -= arc * 0.135;
        }
        if (this.recover > 0) target.copy(this.lastSupport);
        left.position.lerp(target, t);
        left.quaternion.slerp(
          this.recover
            ? this.lastSupportRotation
            : new THREE.Quaternion().setFromEuler(
                new THREE.Euler(
                  -0.38 + 0.17 * pose.lift,
                  -0.25,
                  shotgun ? 0.52 - 0.17 * pose.lift : -0.8,
                ),
              ),
          t,
        );
        grip = this.recover
          ? THREE.MathUtils.lerp(grip, this.lastGrip, t)
          : pose.grip;
        if (
          shotgun &&
          reload &&
          reload.inserted < reload.count &&
          reload.next - reload.elapsed < 0.33
        ) {
          this.shellProp.visible = true;
          this.shellProp.position
            .copy(left.position)
            .add(v(0.034, 0.035, -0.026).applyQuaternion(left.quaternion));
          // Close the last gap under the hand before the inventory cue.
          const seat = smooth(0.09 - (reload.next - reload.elapsed), 0, 0.09);
          this.shellProp.position.addScaledVector(
            v(0.017, -0.023, -0.021).applyQuaternion(this.root.quaternion),
            seat,
          );
          this.shellProp.quaternion.copy(left.quaternion);
          this.shellProp.rotateX(-0.99);
          this.shellProp.rotateZ(0.53 * (1 - pose.lift));
        }
      }
      this.lastSupport ??= v();
      this.lastSupportRotation ??= new THREE.Quaternion();
      if (!this.recover) {
        this.lastSupport.copy(left.position);
        this.lastSupportRotation.copy(left.quaternion);
        this.lastGrip = grip;
        this.lastRelease = pose.palm;
      }
    }
    if (a) {
      const t = a.time,
        wipe = a.kind === "wipe";
      const engage =
        a.kind === "case"
          ? envelope(t, 0.05, a.contact, 0.526, 0.776)
          : envelope(t, 0.05, a.contact, a.hold, a.end);
      const destination =
        a.board?.position ??
        (typeof a.target === "function" ? a.target() : a.target);
      const goal = destination
        ? this.hands.worldToLocal(destination.clone())
        : v(-0.06, -0.1, -0.51);
      // The fingers follow the moving edge only while they have purchase.
      // Preserve the release in camera space, even if the hinge swings past us.
      const kit = a.kind === "case";
      const free = kit ? 0.49 : a.kind === "door" ? a.contact + 0.042 : a.hold;
      if (t <= free || !a.release) a.release = goal.clone();
      else goal.copy(a.release);
      goal.clampLength(0, 0.648);
      goal.x = clamp(goal.x, -0.47, 0.43);

      const returning = t > a.hold;
      const arc = Math.sin(engage * Math.PI);
      const door = a.kind === "door",
        take = a.kind === "collect";
      // The palm tracks the lever through contact. Fingers lead the reach,
      // then the elbow falls away on a separate path as the wrist releases.
      const angle = envelope(t, 0.032, a.contact * 0.89, a.hold, a.end - 0.046);
      const turn = door
        ? envelope(
            t,
            a.contact - 0.081,
            a.contact + 0.021,
            a.hold,
            a.hold + 0.13,
          )
        : 0;
      const slide = smooth(t, 0.15, 0.68);
      const start = left.position
        .clone()
        .lerp(v(-0.19, -0.395, -0.27), pistol ? 1 : reach);
      left.position
        .copy(start)
        .lerp(goal, engage)
        .add(
          v(
            (-0.053 + 0.013 * a.bias) * arc,
            (returning ? -0.037 : take ? 0.067 : 0.034) * arc,
            (returning ? 0.059 : 0.028) * arc,
          ),
        );
      left.rotation.set(
        (take ? -0.56 : -0.28) * angle + 0.09 * turn,
        (-0.28 + goal.x * 0.41) * angle,
        (-0.44 + 0.05 * a.bias) * angle - 0.24 * turn,
      );
      if (take && a.parcel) {
        // Keep the same mesh under the closed glove until it drops out of view.
        const lift = smooth(t, a.contact, a.hold + 0.09),
          stow = smooth(t, a.hold + 0.04, a.end);
        left.position
          .copy(goal)
          .lerp(v(-0.13, -0.09, -0.45), lift)
          .lerp(v(-0.19, -0.68, -0.21), stow);
        left.rotation.set(-0.59 - 0.22 * lift, -0.26, -0.43 + 0.21 * stow);
      }
      if (!wipe && !["headlight", "visor"].includes(a.kind)) {
        if (door || take) {
          left.rotation.z *= 0.31;
          left.rotation.x -= 0.12 * angle;
        }
        left.position.addScaledVector(
          seatOffset(a.kind, left.quaternion),
          a.parcel ? -1 : -engage,
        );
      }
      if (wipe) {
        const sweep = envelope(t, 0.01, 0.18, 0.64, 0.88);
        left.position
          .copy(start)
          .lerp(
            v(
              -0.3 + 0.57 * slide,
              -0.057 + 0.042 * Math.sin(slide * Math.PI),
              -0.175 - 0.034 * arc,
            ),
            sweep,
          );
        left.rotation.set(
          1.19 * sweep,
          (-0.56 + 0.69 * slide) * sweep,
          (-0.87 + 0.55 * slide) * sweep,
        );
      }
      grip = wipe
        ? 0.05
        : 0.12 +
          (door ? 0.78 : take ? 0.74 : 0.68) *
            envelope(
              t,
              a.contact - 0.09,
              a.contact + 0.035,
              free,
              free + 0.103,
            );
      if (a.parcel) grip = 0.91;
      if (a.kind === "headlight") grip = this.photoHands.temple(left, t);
      if (a.kind === "visor") {
        const amount = envelope(t, 0, 0.15, 0.383, 0.606);
        const pulled =
          a.from + (Number(a.down) - a.from) * smooth(t, 0.142, 0.362);
        left.position.set(
          -0.25 + 0.132 * amount,
          -0.44 + amount * (0.566 - 0.216 * pulled),
          -0.259 + amount * 0.084,
        );
        left.rotation.set(1.18 - 0.58 * pulled, -0.36, -0.44 - 0.303 * pulled);
        grip = 0.19 + 0.56 * envelope(t, 0.107, 0.182, 0.342, 0.459);
      }
      right.position.lerp(v(0.24, -0.41, -0.23), reach);
      if (a.kind === "case" && this.caseProp && this.drawn) {
        const grab = smooth(t, 0.425, 0.672),
          pull = smooth(t, 0.705, 0.86);
        const carrier = this.caseProp;
        carrier.visible = t > a.contact + 0.046;
        carrier.position.set(0, 0.115 + 0.108 * pull, -0.15 * pull);
        carrier.rotation.x = 0.32 * pull;
        // Carry the same prop all the way out of the frame. The grip
        // offset remains in the prop's own coordinates under either wrist.
        const offset = v(0.02, 0.012, -0.033);
        const contact = this.hands.worldToLocal(
          carrier.localToWorld(offset.clone()),
        );
        const curl = Math.sin(grab * Math.PI);
        right.position
          .lerp(contact.clampLength(0, 0.646), grab)
          .add(v(0.049 * curl, 0.097 * curl, 0))
          .lerp(v(0.19, -0.43, -0.3), pull);
        if (pull > 0) {
          const gripWorld = this.hands.localToWorld(right.position.clone());
          const localGrip = carrier.parent.worldToLocal(gripWorld);
          carrier.position.copy(
            localGrip.sub(offset.applyQuaternion(carrier.quaternion)),
          );
        }
        right.rotation.set(
          -0.48 * grab + 0.21 * pull,
          -0.39 * grab,
          0.76 * grab - 0.4 * pull,
        );
      }
    }
    this.photoHands.pose(this.palms);
    this.photoHands.fingerGrip("l", grip);
    if (a?.parcel) {
      const object = a.parcel;
      const lift = smooth(a.time, a.contact, a.hold + 0.09);
      object.rotation.y = angleDelta(0, this.camera.rotation.y) * lift;
      object.rotation.z = 0.084 * Math.sin(lift * Math.PI);
      const anchor = this.photoHands.limbs[0].anchor
        .getWorldPosition(v())
        .add(
          seatOffset(
            "collect",
            left.getWorldQuaternion(new THREE.Quaternion()),
          ),
        );
      object.position
        .copy(anchor)
        .sub(v(0, 0.177, 0).applyQuaternion(object.quaternion));
    }
    const press = envelope(this.shotAge, -0.014, 0.015, 0.047, 0.12);
    if (!pistol && !marker) {
      const release = this.recover
        ? this.lastRelease * smooth(this.recover / 0.145)
        : pose.palm;
      this.photoHands.seatGloves(
        this.id,
        this.gun,
        1 - smooth(release, 0, 0.46),
        press,
        1 - reach,
      );
    } else if (!a) this.photoHands.trigger(press);
    if (a) {
      const release =
        a.kind === "case"
          ? 0.49
          : a.kind === "door"
            ? a.contact + 0.042
            : a.hold;
      wrapGlove(
        this.photoHands,
        a.kind,
        left.quaternion,
        a.parcel
          ? 1
          : envelope(
              a.time,
              0.04,
              a.contact,
              release,
              Math.min(a.end, release + 0.162),
            ),
      );
    }
    if (a?.kind === "case")
      this.photoHands.fingerGrip("r", smooth(a.time, 0.563, 0.697));
  }
}
