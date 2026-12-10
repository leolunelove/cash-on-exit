import * as THREE from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { Hands } from "./hands.js";
import { angleDelta, clamp, route } from "./math.js";
export class Actors {
  constructor(scene, library, world, sound) {
    this.scene = scene;
    this.library = library;
    this.world = world;
    this.sound = sound;
    this.list = [];
    this.ray = new THREE.Raycaster();
    this.nextId = 1;
  }
  clear() {
    this.list.forEach((a) => this.scene.remove(a.root));
    this.list = [];
  }
  add(kind, pos, name = "", variant = "resident") {
    const source = this.library.models[variant],
      root = clone(source.scene),
      box = new THREE.Box3().setFromObject(root),
      height = box.max.y - box.min.y;
    root.scale.multiplyScalar(1.77 / height);
    root.position.copy(pos);
    root.position.y -= box.min.y * (1.77 / height);
    this.scene.add(root);
    const mixer = new THREE.AnimationMixer(root),
      clips = Object.fromEntries(
        source.animations.map((c) => [c.name, mixer.clipAction(c)]),
      );
    clips.idle?.play();
    const actor = {
      id: this.nextId++,
      kind,
      name,
      root,
      pos: root.position,
      hp: kind === "infected" ? 100 : 120,
      dead: false,
      mixer,
      clips,
      action: "idle",
      head: null,
      neck: null,
      stagger: 0,
      attack: 1.3,
      phase: Math.random() * 10,
      bones: new Map(),
      faces: [],
      path: [],
      repath: 0,
      speed: kind === "infected" ? 0.85 : 1.35,
    };
    root.traverse((n) => {
      if (n.isBone) actor.bones.set(n.name, n);
      if (n.morphTargetDictionary) actor.faces.push(n);
      if (n.isBone && n.name === "head") actor.head = n;
      if (n.isBone && n.name === "neck_01") actor.neck = n;
      if (n.isMesh && kind === "infected") {
        n.material = [].concat(n.material).map((m) => {
          const copy = m.clone();
          copy.color.multiply(
            new THREE.Color(m.name === "Skin" ? "#aaa398" : "#b6b6ab"),
          );
          copy.roughness = m.name === "Skin" ? 0.58 : 0.9;
          if (m.name === "Skin") {
            copy.envMapIntensity = 0.3;
            copy.normalScale?.set(0.6, 0.6);
          }
          return copy;
        });
        if (n.material.length === 1) n.material = n.material[0];
      }
    });
    if (kind === "bot") {
      const gun =
          this.library.models[this.practiceWeapon ?? "marker"].scene.clone(
            true,
          ),
        bounds = new THREE.Box3().setFromObject(gun),
        size = bounds.getSize(new THREE.Vector3()),
        center = bounds.getCenter(new THREE.Vector3()),
        scale = 0.64 / Math.max(size.x, size.y, size.z),
        grip = new THREE.Group();
      gun.scale.multiplyScalar(scale);
      gun.position.addScaledVector(center, -scale);
      grip.add(gun);
      grip.rotation.y = Math.PI;
      grip.position.set(0.08, 1.22, 0.36);
      root.add(grip);
      actor.gear = grip;
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(0.29, 0.085, 0.055),
        new THREE.MeshStandardMaterial({ color: "#1e3029", roughness: 0.65 }),
      );
      frame.position.set(0, 1.62, 0.1);
      root.add(frame);
      const lens = new THREE.Mesh(
        new THREE.BoxGeometry(0.25, 0.055, 0.015),
        new THREE.MeshStandardMaterial({
          color: "#7f9885",
          roughness: 0.12,
          metalness: 0.4,
          transparent: true,
          opacity: 0.65,
        }),
      );
      lens.position.set(0, 1.62, 0.137);
      root.add(lens);
      const mask = new THREE.Mesh(
        new THREE.SphereGeometry(0.095, 12, 8),
        new THREE.MeshStandardMaterial({ color: "#263b30", roughness: 0.95 }),
      );
      mask.scale.set(1, 0.7, 0.46);
      mask.position.set(0, 1.5, 0.12);
      root.add(mask);
    }
    this.list.push(actor);
    return actor;
  }
  action(a, name) {
    if (a.action === name || !a.clips[name]) return;
    a.clips[a.action]?.fadeOut(0.18);
    a.clips[name].reset().fadeIn(0.18).play();
    a.action = name;
    if (name === "fall") {
      a.clips[name].setLoop(THREE.LoopOnce);
      a.clips[name].clampWhenFinished = true;
    }
  }
  hit(a, damage, point, direction) {
    if (a.dead) return false;
    a.hp -= damage;
    a.stagger = 0.4;
    a.root.position.addScaledVector(direction, 0.04);
    if (a.hp <= 0) {
      a.dead = true;
      this.action(a, "fall");
    }
    return true;
  }
  lineOfSight(a, target) {
    const origin = a.pos.clone().add(new THREE.Vector3(0, 1.3, 0)),
      delta = target.clone().sub(origin),
      distance = delta.length();
    this.ray.set(origin, delta.normalize());
    const hit = this.ray.intersectObjects(this.world.root.children, true)[0];
    return !hit || hit.distance > distance - 0.35;
  }
  pathTo(a, goal) {
    const cell = 0.4,
      toGrid = (p) => ({
        x: Math.round(p.x / cell),
        z: Math.round(p.z / cell),
      }),
      grid = (x, z) =>
        Math.abs(x * cell) < 5.4 &&
        z * cell > -9.7 &&
        z * cell < 9 &&
        !this.world.blocked(x * cell, z * cell, 0.23);
    const points = route(grid, toGrid(a.pos), toGrid(goal));
    return points
      .slice(1)
      .map((p) => new THREE.Vector3(p.x * cell, 0, p.z * cell));
  }
  update(
    dt,
    player,
    {
      paused = false,
      active = true,
      drawn = false,
      mode = "contracts",
      onAttack = () => {},
    } = {},
  ) {
    if (paused) return;
    for (const a of this.list) {
      a.mixer.update(dt);
      a.phase += dt;
      for (const face of a.faces) {
        const morph = face.morphTargetDictionary;
        for (const key of ["blink_left", "blink_right"])
          if (morph[key] !== undefined)
            face.morphTargetInfluences[morph[key]] =
              a.phase % 4.8 < 0.12 ? 1 : 0;
        if (morph.speech !== undefined)
          face.morphTargetInfluences[morph.speech] = a.speaking
            ? 0.22 + Math.sin(a.phase * 11) * 0.12
            : 0;
      }
      if (a.dead) continue;
      a.stagger = Math.max(0, a.stagger - dt);
      a.attack -= dt;
      const delta = player.clone().sub(a.pos),
        distance = Math.hypot(delta.x, delta.z),
        hostile = a.kind === "infected" || a.kind === "bot";
      let moved = false;
      if (hostile && active) {
        if (distance < 1.15 && a.kind === "infected") {
          if (a.attack <= 0) {
            a.attack = 1.5;
            onAttack(a, 15);
            this.sound.infected();
          }
        } else if (
          a.kind === "bot" &&
          distance < 7 &&
          a.attack <= 0 &&
          this.lineOfSight(a, player.clone().add(new THREE.Vector3(0, 1.2, 0)))
        ) {
          a.attack = 0.9 + Math.random() * 0.7;
          onAttack(a, mode === "paintball" ? 14 : 11);
          this.sound.noise(0.12, 0.13, 1800);
        } else if (!a.stagger) {
          a.repath -= dt;
          if (a.repath <= 0) {
            a.repath = 0.9 + Math.random() * 0.4;
            a.path = this.pathTo(a, player);
          }
          const goal = a.path[0] ?? player,
            v = goal.clone().sub(a.pos).setY(0);
          if (v.length() < 0.23) a.path.shift();
          if (v.length() > 0.1) {
            v.normalize();
            const before = a.pos.clone();
            this.world.move(
              a.pos,
              v.x * a.speed * dt,
              v.z * a.speed * dt,
              0.22,
            );
            moved = before.distanceTo(a.pos) > 0.002;
          }
          if (!moved) {
            const door = this.world.doors.find(
              (d) => !d.open && Math.hypot(d.x - a.pos.x, d.z - a.pos.z) < 1.5,
            );
            if (door) this.world.toggle(door, a.pos);
          }
        }
      } else if (drawn && distance < 2.3 && a.kind !== "contact") {
        const away = delta
            .clone()
            .setY(0)
            .normalize()
            .multiplyScalar(-0.48 * dt),
          before = a.pos.clone();
        this.world.move(a.pos, away.x, away.z, 0.22);
        moved = before.distanceTo(a.pos) > 0.001;
      }
      const yaw = Math.atan2(delta.x, delta.z);
      a.root.rotation.y +=
        angleDelta(a.root.rotation.y, yaw) * Math.min(1, dt * 5);
      this.action(a, moved ? "walk" : "idle");
      if (a.head && distance < 5) {
        a.head.rotation.y +=
          clamp(angleDelta(a.root.rotation.y, yaw), -0.5, 0.5) * 0.4;
        a.head.rotation.x += Math.sin(a.phase * 0.8) * 0.025;
      }
      if (a.kind === "bot" && a.bones) {
        a.root.updateMatrixWorld(true);
        const rig = { root: a.root, bones: a.bones, aim: Hands.prototype.aim };
        Hands.prototype.solve.call(
          rig,
          "r",
          a.root.localToWorld(new THREE.Vector3(-0.12, 1.13, 0.34)),
        );
        Hands.prototype.solve.call(
          rig,
          "l",
          a.root.localToWorld(new THREE.Vector3(0.12, 1.17, 0.56)),
        );
      }
      if (a.kind === "infected") {
        a.root.rotation.z =
          Math.sin(a.phase * 2.3) * 0.035 + (a.stagger ? 0.13 : 0);
        a.root.position.y = Math.sin(a.phase * 2.3) * 0.009;
      }
    }
  }
  rayHit(origin, direction) {
    let best = null;
    for (const a of this.list) {
      if (a.dead) continue;
      for (const [height, radius, multiplier] of [
        [1.55, 0.22, 1.65],
        [1.05, 0.37, 1],
      ]) {
        const center = a.pos.clone().add(new THREE.Vector3(0, height, 0)),
          to = center.sub(origin),
          t = to.dot(direction);
        if (t < 0 || t > 40) continue;
        const off = to.lengthSq() - t * t;
        if (off < radius * radius && (!best || t < best.distance))
          best = {
            actor: a,
            distance: t,
            multiplier,
            point: origin.clone().addScaledVector(direction, t),
          };
      }
    }
    return best;
  }
}
