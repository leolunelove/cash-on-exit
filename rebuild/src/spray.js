import * as T from "three";
import { sweepObject } from "./throw-physics.js";
const zAxis = new T.Vector3(0, 0, 1);
const patterns = {
  pistol: [16, 0.57, 3.75, 0.009],
  carbine: [12, 0.34, 5.5, 0.0078],
  shotgun: [34, 0.91, 4.7, 0.011],
  marker: [21, 0.8, 3.7, 0.009],
};
export function pattern(tool, distance, secondary = false) {
  const [n, cone, speed, size] = patterns[tool] ?? patterns.pistol;
  const far = T.MathUtils.smoothstep(distance, 1.15, 9);
  return {
    count: secondary ? 3 : Math.round(n * (1 - 0.52 * far)),
    angle: cone * (1 - 0.33 * far),
    speed: speed * (1 - 0.48 * far),
    size: size * (1 - 0.38 * far),
  };
}
// A ragged central print with small satellite beads. All marks share one
// draw and are recycled oldest first. No new canvas or texture per impact.
function printShape() {
  const vertices = [];
  for (let dot = 0; dot < 8; dot++) {
    const r = dot ? 0.18 / (1 + 0.16 * dot) : 1,
      angle = dot * 2.399;
    const x = dot ? Math.cos(angle) * (1.18 + 0.12 * dot) : 0;
    const y = dot ? Math.sin(angle) * (1.13 + 0.15 * dot) : 0;
    const edge = (i) => {
      const a = (i * Math.PI) / 8,
        radius = r * (0.82 + 0.19 * Math.sin(7 * a + dot));
      return [x + Math.cos(a) * radius, y + Math.sin(a) * radius, 0];
    };
    for (let i = 0; i < 16; i++)
      vertices.push(x, y, 0, ...edge(i), ...edge(i + 1));
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  return g;
}
function batch(scene, g, count) {
  const mesh = new T.InstancedMesh(
    g,
    new T.MeshBasicMaterial({ polygonOffset: true, polygonOffsetFactor: -1 }),
    count,
  );
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.setColorAt(0, new T.Color("#68191b"));
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.raycast = () => {};
  scene.add(mesh);
  return mesh;
}
export class Spray {
  constructor(scene) {
    this.drops = batch(scene, new T.IcosahedronGeometry(1), 108);
    this.marks = batch(scene, printShape(), 128);
    this.tmp = new T.Vector3();
    this.o = new T.Object3D();
    this.reset();
  }
  reset() {
    this.active = [];
    this.stains = [];
    this.slot = 0;
    this.drops.count = this.marks.count = 0;
  }
  burst(point, direction, tool, distance, secondary = false, training = false) {
    const style = pattern(tool, distance, secondary);
    const frame = new T.Quaternion().setFromUnitVectors(zAxis, direction);
    for (let i = 0; i < style.count; i++) {
      const a = i * 2.399 + Math.random() * 0.45,
        r = style.angle * (0.26 + Math.random());
      const v = new T.Vector3(
        Math.cos(a) * r,
        Math.sin(a) * r,
        i % 4 === 0 ? -0.39 : i % 4 === 1 ? 0.22 : 0.91,
      );
      v.applyQuaternion(frame).setLength(
        style.speed * (0.48 + Math.random() * 0.86),
      );
      v.y += 0.68;
      const p = point.clone(),
        size = style.size * (0.45 + 0.96 * Math.random());
      const color = new T.Color(
        training ? "#d97626" : i % 3 ? "#671119" : "#93212a",
      );
      this.active.push({ p, v, size, color, age: 0, print: i % 2 === 0 });
    }
    if (this.active.length > 108)
      this.active.splice(0, this.active.length - 108);
  }
  stamp(point, normal, drop, parent) {
    const i = this.slot++ % 128,
      o = this.o;
    o.position.copy(point).addScaledVector(normal, 0.003);
    o.quaternion.setFromUnitVectors(zAxis, normal);
    o.rotateZ(i * 2.4);
    const width = drop.size * (1.7 + Math.random() * 1.7);
    o.scale.set(width, width * (1 + Math.random() * 0.82), 1);
    o.updateMatrix();
    this.stains[i] = parent
      ? {
          parent,
          local: parent.matrixWorld.clone().invert().multiply(o.matrix),
        }
      : null;
    this.marks.setMatrixAt(i, o.matrix);
    this.marks.setColorAt(i, drop.color.multiplyScalar(0.53));
    this.marks.count = this.stains.length;
    this.marks.instanceMatrix.needsUpdate =
      this.marks.instanceColor.needsUpdate = true;
  }
  update(dt, world) {
    const o = this.o,
      m = this.drops;
    let n = 0;
    for (const d of this.active) {
      d.age += dt;
      if (d.age > 1.12) continue;
      let touched = false;
      for (let remain = Math.min(0.16, dt); remain > 1e-8; ) {
        const h = Math.min(remain, 1 / 60);
        remain -= h;
        const end = this.tmp.copy(d.p).addScaledVector(d.v, h);
        end.y -= 4.905 * h * h;
        d.v.y -= 9.81 * h;
        const hit = sweepObject(world, d.p, end, 0.002);
        if (hit) {
          touched = true;
          d.p.lerp(end, hit.time).addScaledVector(hit.normal, -0.002);
          if (d.print) this.stamp(d.p, hit.normal, d, hit.parent);
          break;
        }
        d.p.copy(end);
      }
      if (touched) continue;
      o.position.copy(d.p);
      const length = d.v.length();
      o.quaternion.setFromUnitVectors(zAxis, this.tmp.copy(d.v).normalize());
      o.scale.set(d.size, d.size, d.size * (1 + Math.min(2.3, length * 0.41)));
      o.updateMatrix();
      m.setMatrixAt(n, o.matrix);
      m.setColorAt(n, d.color);
      this.active[n++] = d;
    }
    this.active.length = m.count = n;
    if (n) m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
    for (let i = 0; i < this.stains.length; i++) {
      const stain = this.stains[i];
      if (!stain) continue;
      stain.parent.updateWorldMatrix(true, false);
      o.matrix.multiplyMatrices(stain.parent.matrixWorld, stain.local);
      this.marks.setMatrixAt(i, o.matrix);
      this.marks.instanceMatrix.needsUpdate = true;
    }
  }
}
