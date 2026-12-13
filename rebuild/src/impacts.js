import { Spray } from "./spray.js";
import * as T from "three";
import { sweepObject } from "./throw-physics.js";
const axis = new T.Vector3(0, 0, 1);
export function visibleHit(ray, world) {
  return ray.intersectObjects(world.root.children, true).find((hit) => {
    for (let o = hit.object; o; o = o.parent)
      if (!o.visible || o.userData.cosmetic) return false;
    return true;
  });
}
export class Impacts {
  constructor(scene) {
    this.spray = new Spray(scene);
    this.marks = [];
    this.chips = [];
    this.stamp = new T.CircleGeometry(0.018, 8);
    this.ink = new T.MeshBasicMaterial({
      color: 0x171614,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    });
    this.pieces = new T.InstancedMesh(
      new T.TetrahedronGeometry(0.012),
      new T.MeshStandardMaterial({ roughness: 0.84 }),
      80,
    );
    this.pieces.frustumCulled = false;
    this.pieces.count = 0;
    scene.add(this.pieces);
    this.proxy = new T.Object3D();
    this.casings = [];
    this.brass = new T.InstancedMesh(
      new T.CylinderGeometry(0.006, 0.006, 0.025, 7),
      new T.MeshStandardMaterial({ metalness: 0.53, roughness: 0.37 }),
      32,
    );
    this.brass.frustumCulled = false;
    this.brass.count = 0;
    this.brass.setColorAt(0, new T.Color());
    this.pieces.setColorAt(0, new T.Color());
    scene.add(this.brass);
  }
  reset() {
    this.spray.reset();
    for (const mark of this.marks) mark.removeFromParent();
    this.marks = [];
    this.chips = [];
    this.pieces.count = 0;
    this.casings = [];
    this.brass.count = 0;
  }
  strike(hit, direction, force, world, objects, sound, loud = true) {
    const { point, object } = hit;
    let door = null;
    for (let o = object; o && o !== world.root; o = o.parent) {
      if (objects.strike(o, point, direction)) return;
      door = world.doors.find((d) => d.leaf === o);
      if (door) break;
    }
    if (door) world.strikeDoor(door, point, direction, force);
    const fixture = world.lights.find((l) => l.tube === object);
    if (fixture) {
      fixture.broken = true;
      world.lightOrigin = null;
      fixture.intensity = 0;
      object.material.emissiveIntensity = 0;
    }
    const wood = door || world.windows?.some((w) => w.boards.includes(object));
    const metal = fixture || object.material?.metalness > 0.45;
    const material = metal ? "metal" : wood ? "wood" : "plaster";
    let transform = object.matrixWorld;
    if (object.isInstancedMesh && hit.instanceId !== undefined) {
      transform = new T.Matrix4();
      object.getMatrixAt(hit.instanceId, transform);
      transform.premultiply(object.matrixWorld);
    }
    const normal = hit.face.normal
      .clone()
      .applyNormalMatrix(new T.Matrix3().getNormalMatrix(transform));
    if (normal.dot(direction) > 0) normal.negate();
    const mark =
      this.marks.length < 64
        ? new T.Mesh(this.stamp, this.ink)
        : this.marks.shift();
    mark.removeFromParent();
    mark.userData.cosmetic = true;
    mark.raycast = () => {};
    mark.position.copy(point).addScaledVector(normal, 0.003);
    mark.quaternion.setFromUnitVectors(axis, normal);
    mark.scale.setScalar(0.74 + Math.random() * 0.6);
    world.root.add(mark);
    if (door) door.pivot.attach(mark);
    else if (object.userData.plank || wood) object.attach(mark);
    this.marks.push(mark);
    if (loud) sound.surface(material, point);
    for (let i = 0; i < (loud ? 8 : 3); i++) {
      const v = new T.Vector3().randomDirection();
      if (v.dot(normal) < 0) v.reflect(normal);
      v.addScaledVector(normal, 0.45).multiplyScalar(0.8 + Math.random() * 2.5);
      this.chips.push({
        p: point.clone().addScaledVector(normal, 0.018),
        v,
        life: 0.28 + Math.random() * 0.48,
        color: metal ? 0xd8ad73 : wood ? 0x906440 : 0xa59e8f,
      });
    }
    if (this.chips.length > 80) this.chips.splice(0, this.chips.length - 80);
  }
  eject(kind, p, q) {
    const shell = kind === "shotgun";
    const v = new T.Vector3(
      0.98 + Math.random() * 0.42,
      1.03 + Math.random() * 0.6,
      0.16 + Math.random() * 0.45,
    ).applyQuaternion(q);
    this.casings.push({
      shell,
      p,
      v,
      spin: Math.random() * 6,
      age: 0,
      bounces: 0,
    });
    if (this.casings.length > 32) {
      this.casings.shift();
      this.shifted = true;
    }
  }
  update(dt, world, sound) {
    this.spray.update(dt, world);
    const mesh = this.brass;
    let dirty = false;
    for (const [index, c] of this.casings.entries()) {
      if (c.age > 3 && mesh.count === this.casings.length && !this.shifted)
        continue;
      dirty = true;
      c.age += dt;
      for (let left = dt; left > 1e-8 && c.age <= 3; ) {
        const h = Math.min(left, 1 / 120);
        left -= h;
        const end = c.p.clone().addScaledVector(c.v, h);
        end.y -= 4.905 * h * h;
        c.v.y -= h * 9.81;
        const hit = sweepObject(world, c.p, end, 0.009);
        if (hit) {
          c.p.lerp(end, hit.time).addScaledVector(hit.normal, 0.001);
          c.v.reflect(hit.normal).multiplyScalar(0.36);
          if (c.bounces++ === 0) sound.surface("case", c.p.clone());
          if (hit.normal.y > 0.6 && c.bounces >= 3) c.age = 4;
        } else c.p.copy(end);
        c.spin += h * c.v.length() * 10;
      }
      const proxy = this.proxy;
      proxy.position.copy(c.p);
      proxy.rotation.set(c.age > 3 ? 0 : c.spin, c.spin * 0.21, Math.PI / 2);
      proxy.scale.setScalar(c.shell ? 1.65 : 1);
      proxy.updateMatrix();
      mesh.setMatrixAt(index, proxy.matrix);
      mesh.setColorAt(index, new T.Color(c.shell ? 0x933321 : 0xe2b868));
    }
    this.shifted = false;
    if (dirty) {
      mesh.count = this.casings.length;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    }

    if (!this.chips.length) return;
    const m = this.pieces,
      p = this.proxy;
    let count = 0;
    for (const part of this.chips) {
      if ((part.life -= dt) <= 0) continue;
      part.v.y -= dt * 9.81;
      const end = part.p.clone().addScaledVector(part.v, dt);
      const hit = sweepObject(world, part.p, end, 0.005);
      if (hit) {
        part.p.lerp(end, hit.time);
        part.v.reflect(hit.normal).multiplyScalar(0.29);
      } else part.p.copy(end);
      p.position.copy(part.p);
      p.rotation.set(part.life * 19, count, part.life * 13);
      p.scale.set(0.64, 1.6, 0.54).multiplyScalar(Math.min(1, part.life * 6));
      p.updateMatrix();
      m.setMatrixAt(count, p.matrix);
      m.setColorAt(count, new T.Color(part.color));
      this.chips[count++] = part;
    }
    this.chips.length = m.count = count;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }
}
