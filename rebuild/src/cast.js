import * as T from "three";
import { smooth } from "./motion.js";

// Pixel landmarks on the 1254px face atlas, then measurements for the new
// silhouettes. X increases towards the wearer's left, Y upwards, in metres.
const profiles = [
  // centre X, pupils Y, half pupil span, base of nose Y, lips Y, jaw width,
  // cheek breadth, bridge depth (mm), torso breadth, torso depth
  [212, 152, 72, 244, 310, 1.13, 1.04, -4, 1.14, 1.17],
  [631, 158, 66, 259, 313, 0.91, 0.98, 5, 0.95, 1.04],
  [1050, 158, 65, 240, 299, 1.16, 1.06, 2, 1.09, 1.13],
  [217, 572, 67, 661, 721, 0.95, 0.97, 1, 1.05, 1.06],
  [634, 554, 66, 648, 710, 1.02, 1.09, 7, 1.16, 1.29],
  [1055, 556, 68, 638, 698, 1.2, 1.12, -2, 1.14, 1.23],
  [219, 995, 71, 1077, 1148, 1.08, 0.99, -4, 1.07, 1.05],
  [629, 999, 68, 1092, 1153, 0.88, 0.94, -2, 0.95, 0.92],
  [1055, 985, 70, 1078, 1137, 1.17, 1.12, 3, 1.17, 1.22],
];
const names = [
  "caretaker",
  "manager",
  "attendant",
  "nurse",
  "auditor",
  "tenant",
  "foreman",
  "orderly",
  "porter",
];
const sites = {
  flat: 0,
  market: 1,
  wash: 2,
  clinic: 3,
  press: 4,
  motel: 7,
  diner: 6,
  storage: 5,
  chapel: 8,
  studio: 3,
  pool: 0,
};
export function casting(kind, site, variant, id) {
  if (kind === "contact" && sites[site] !== undefined) return sites[site];
  if (variant === "female") return 7;
  if (variant === "worker") return 6;
  if (variant === "contact") return 8;
  return kind === "infected" && id % 2 === 0 ? 8 : 5;
}
const cache = new WeakMap();
const distant = new WeakMap();

// Every original vertex is the prefix of its fitted high-detail mesh.
// Reuse the same fitted silhouette and UVs, but skip curved edge samples
// and use the compact base speech shapes at hallway distances.
export function selectCharacterDetail(a, distanceSq) {
  if (!a.lods?.length) return;
  const far = distanceSq > (a.far ? 8.4 : 11.56);
  if (far === a.far) return;
  a.far = far;
  for (const { mesh, near, source } of a.lods) {
    if (!distant.has(near)) {
      const low = new T.BufferGeometry();
      low.userData.unit = near.userData.unit;
      low.name = near.name + ".far";
      low.setIndex(source.index);
      const count = source.attributes.position.count;
      for (const [name, attr] of Object.entries(near.attributes)) {
        // Match the vertex count to the unrefined speech targets, including
        // when the CPU walks every vertex for skinned bounds.
        const data = attr.array.subarray(0, count * attr.itemSize);
        low.setAttribute(
          name,
          source.attributes[name] && name !== "position"
            ? source.attributes[name]
            : new T.BufferAttribute(data, attr.itemSize, attr.normalized),
        );
      }
      low.morphTargetsRelative = true;
      low.morphAttributes = source.morphAttributes;
      distant.set(near, low);
    }
    mesh.geometry = far ? distant.get(near) : near;
  }
}

const v = () => new T.Vector3();
const sq = (n) => n * n;
function shape(point, profile, index, part) {
  const [, , , , , jaw, cheek, nose, width, depth] = profile;
  const { x, y, z } = point;
  const front = smooth(z, -0.039, 0.011);
  const jawLine = smooth(-y, 0.013, 0.083) * (1 - smooth(-y, 0.096, 0.139));
  const cheekbone = Math.exp(-sq((y + 0.025) / 0.036));
  const face = front * (1 - smooth(-y, 0.087, 0.138));
  const bridge = Math.exp(-sq(x / 0.016) - sq((y + 0.028) / 0.027));
  const chin = Math.exp(-sq(x / 0.026) - sq((y + 0.091) / 0.021));
  const cheekPad = Math.exp(
    -sq((Math.abs(x) - 0.041) / 0.024) - sq((y + 0.034) / 0.022),
  );
  const socket = Math.exp(-sq((Math.abs(x) - 0.031) / 0.021) - sq(y / 0.012));
  point.x +=
    x * face * ((jaw - 1) * jawLine + (cheek - 1) * cheekbone + 0.08 * bridge);
  point.z +=
    face *
    (nose * 0.001 * bridge +
      (jaw - 1) * 0.032 * chin +
      (cheek - 1) * 0.042 * cheekPad -
      (index === 4 ? 0.0035 : 0.001) * socket);
  if (index === 0 || index === 4) {
    // Lower the caretaker's crown and move the auditor's hairline back.
    const top = smooth(y, 0.014, 0.124);
    point.y -= top * (index === 0 ? 0.036 : 0.013);
    point.z -= top * front * (index === 4 ? 0.029 : 0.009);
    if (index === 0) point.x *= 1 - 0.11 * top;
  }
  if (part !== "Fabric") return;
  const chest =
    smooth(-y, 0.114, 0.294) *
    (1 - smooth(-y, 0.73, 1.04)) *
    (1 - smooth(Math.abs(x), 0.195, 0.31));
  const gut = Math.exp(-sq((y + 0.55) / 0.154));
  point.x += x * (width - 1) * chest;
  point.z += ((z + 0.077) * (depth - 1) + gut * (depth - 1) * 0.063) * chest;
  // Small gathered folds where the garment hangs over the waist.
  point.z +=
    chest *
    gut *
    0.004 *
    Math.sin(y * 116 + x * 22 + index) *
    smooth(z, -0.032, 0.025);
}

// Retriangulate the neutral surface with curved edge samples. The weights,
// texture seams and every relative speech target follow the same edge map.
function rebuild(mesh, origin, index, variant, detail) {
  const src = mesh.geometry,
    part = mesh.material.name,
    face = part === "Face";
  const sizes = src.attributes,
    xyz = sizes.position,
    n = xyz.count;
  const profile = profiles[index];
  const geo = new T.BufferGeometry(),
    edges = [],
    pairs = new Map(),
    indices = [];
  const edge = (a, b) => {
    const key = Math.min(a, b) * n + Math.max(a, b);
    let mid = pairs.get(key);
    if (mid === undefined) {
      mid = n + edges.length / 2;
      edges.push(a, b);
      pairs.set(key, mid);
    }
    return mid;
  };
  if (detail) {
    const triangles = src.index.array;
    for (let i = 0; i < triangles.length; i += 3) {
      const a = triangles[i],
        b = triangles[i + 1],
        c = triangles[i + 2],
        ab = edge(a, b),
        bc = edge(b, c),
        ca = edge(c, a);
      indices.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
    }
    geo.setIndex(indices);
  } else geo.setIndex(src.index);
  const count = n + edges.length / 2;
  function interpolate(attr) {
    if (!detail) return attr;
    const size = attr.itemSize,
      out = new T.BufferAttribute(
        new attr.array.constructor(count * size),
        size,
        attr.normalized,
      );
    // gltfpack pads the signed normals to four bytes. Never copy padding
    // into a packed XYZ stream, including the lip and eyelid deltas.
    const stride = attr.data?.stride ?? size,
      offset = attr.offset ?? 0;
    out.name = attr.name;
    for (let i = 0, k = 0; i < n; i++)
      for (let j = 0; j < size; j++)
        out.array[k++] = attr.array[i * stride + offset + j];
    for (let i = 0, k = n * size; i < edges.length; i += 2) {
      const a = edges[i] * stride + offset,
        b = edges[i + 1] * stride + offset;
      for (let j = 0; j < size; j++) {
        const sample = (attr.array[a + j] + attr.array[b + j]) * 0.5;
        out.array[k++] =
          attr.array instanceof Float32Array ? sample : Math.round(sample);
      }
    }
    return out;
  }
  for (const key of ["uv", "normal"])
    geo.setAttribute(key, interpolate(sizes[key]));
  // Averages across steep creases (ears, lips, collar) must be unit vectors.
  if (detail) {
    const normal = geo.attributes.normal,
      t = v();
    for (let i = n; i < count; i++) {
      t.fromBufferAttribute(normal, i);
      if (t.lengthSq() < 0.0001)
        t.fromBufferAttribute(sizes.normal, edges[2 * (i - n)]);
      t.normalize();
      normal.setXYZ(i, t.x, t.y, t.z);
    }
  }
  geo.morphTargetsRelative = true;
  for (const [slot, targets] of Object.entries(src.morphAttributes))
    geo.morphAttributes[slot] = targets.map(interpolate);
  const skin = sizes.skinIndex,
    weight = sizes.skinWeight;
  if (detail) {
    const ids = new T.Uint16BufferAttribute(new Uint16Array(count * 4), 4);
    const weights = new T.Float32BufferAttribute(
      new Float32Array(count * 4),
      4,
    );
    for (let i = 0; i < n; i++)
      for (let j = 0; j < 4; j++) {
        ids.setComponent(i, j, skin.getComponent(i, j));
        weights.setComponent(i, j, weight.getComponent(i, j));
      }
    const sums = new Map();
    for (let j = n; j < count; j++) {
      sums.clear();
      for (let k = 0; k < 2; k++) {
        const vertex = edges[2 * (j - n) + k];
        for (let h = 0; h < 4; h++) {
          const bone = skin.getComponent(vertex, h),
            amount = weight.getComponent(vertex, h);
          if (amount) sums.set(bone, (sums.get(bone) ?? 0) + amount);
        }
      }
      const list = [...sums].sort((a, b) => b[1] - a[1]).slice(0, 4);
      const total = list.reduce((sum, p) => sum + p[1], 0);
      list.forEach(([bone, value], k) => {
        ids.setComponent(j, k, bone);
        weights.setComponent(j, k, value / total);
      });
    }
    geo.setAttribute("skinIndex", ids);
    geo.setAttribute("skinWeight", weights);
  } else {
    geo.setAttribute("skinIndex", skin);
    geo.setAttribute("skinWeight", weight);
  }
  const pos = new T.Float32BufferAttribute(new Float32Array(count * 3), 3);
  const cloth =
    part === "Fabric" && detail
      ? new T.Float32BufferAttribute(new Float32Array(count * 3), 3)
      : null;
  const fabric =
    part === "Fabric"
      ? new T.Float32BufferAttribute(new Float32Array(count * 4), 4)
      : null;
  const pinned =
    fabric &&
    mesh.skeleton.bones.map((b) =>
      /hand|lowerarm|neck|head|foot|ball|thumb|index|pinky|ring|middle/.test(
        b.name,
      ),
    );
  const portrait = face
    ? new T.Float32BufferAttribute(new Float32Array(count * 3), 3)
    : null;
  const base = v(),
    p = v(),
    q = v(),
    normal = v(),
    other = v(),
    tangent = v();
  // All four packed armatures have the same upright bind axes and a uniform
  // quantization step. Measure the step on the actual fitted skeleton.
  const toWorld = (i) =>
    mesh.getVertexPosition(i, v()).applyMatrix4(mesh.matrixWorld);
  const first = toWorld(0),
    step =
      first.distanceTo(toWorld(1)) /
      p.fromBufferAttribute(xyz, 0).distanceTo(q.fromBufferAttribute(xyz, 1));
  const offset = first
    .sub(origin)
    .addScaledVector(p.fromBufferAttribute(xyz, 0), -step);
  const [cx, ey, span, nose, mouth] = profile;
  const [eyeWidth, lipY, noseY, lipDepth] = {
    female: [0.029, 0.0615, 0.039, 0.023],
    resident: [0.032, 0.0685, 0.044, 0.034],
    worker: [0.032, 0.068, 0.044, 0.042],
    contact: [0.032, 0.0665, 0.044, 0.036],
  }[variant];
  for (let i = 0; i < count; i++) {
    if (i < n) base.fromBufferAttribute(xyz, i);
    else {
      const a = edges[2 * (i - n)],
        b = edges[2 * (i - n) + 1];
      p.fromBufferAttribute(xyz, a);
      q.fromBufferAttribute(xyz, b);
      normal.fromBufferAttribute(sizes.normal, a);
      other.fromBufferAttribute(sizes.normal, b);
      tangent.subVectors(q, p);
      base.lerpVectors(p, q, 0.5);
      if (normal.dot(other) > 0.35) {
        base.addScaledVector(normal, -0.105 * tangent.dot(normal));
        base.addScaledVector(other, 0.105 * tangent.dot(other));
      }
    }
    p.copy(base).multiplyScalar(step).add(offset);
    const { x, y, z } = p;
    if (face) {
      // Preserve the geometry of the eye globes and the mouth cavity. The
      // atlas is fitted to skin in bind space, never projected by the camera.
      const dy = -y;
      const row =
        dy < 0
          ? ey + (dy * span) / eyeWidth
          : dy < noseY
            ? ey + ((nose - ey) * dy) / noseY
            : nose + ((mouth - nose) * (dy - noseY)) / (lipY - noseY);
      const col = cx + (x * span) / eyeWidth;
      const margin = Math.min(
        col % 418,
        418 - (col % 418),
        row % 418,
        418 - (row % 418),
      );
      const mouthInside =
        (1 - smooth(Math.abs(x), 0.021, 0.031)) *
        (1 - smooth(Math.abs(dy - lipY), 0.006, 0.016)) *
        (1 - smooth(z, lipDepth - 0.002, lipDepth + 0.002));
      const orbit =
        (1 - smooth(Math.abs(Math.abs(x) - eyeWidth), 0.011, 0.02)) *
        (1 - smooth(Math.abs(y), 0.004, 0.011));
      const front =
        smooth(z, -0.032, 0.009) *
        (1 - smooth(Math.abs(x), 0.052, 0.073)) *
        (1 - smooth(dy, 0.09, 0.114)) *
        (1 - smooth(y, 0.039, 0.063));
      const tile =
        Math.floor(row / 418) === Math.floor(index / 3) &&
        Math.floor(col / 418) === index % 3;
      const mask = tile
        ? smooth(margin, 4, 28) * front * (1 - mouthInside) * (1 - 0.97 * orbit)
        : 0;
      portrait.setXYZ(i, col / 1254, row / 1254, mask);
    }
    cloth?.setXYZ(i, x, -y, z);
    if (fabric) {
      let bare = 0;
      const { skinIndex, skinWeight } = geo.attributes;
      for (let k = 0; k < 4; k++)
        if (pinned[skinIndex.getComponent(i, k)])
          bare += skinWeight.getComponent(i, k);
      fabric.setXYZW(
        i,
        x,
        -y,
        z,
        (1 - smooth(bare, 0.03, 0.58)) *
          smooth(-y, 0.095, 0.21) *
          (1 - smooth(-y, 1.29, 1.46)),
      );
    }
    shape(p, profile, index, part);
    p.sub(offset).divideScalar(step);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  geo.setAttribute("position", pos);
  if (face) geo.setAttribute("portraitUV", portrait);
  if (fabric) {
    geo.setAttribute("drape", fabric);
    geo.userData.unit = 1 / step;
  }
  if (cloth) geo.setAttribute("cut", cloth);
  geo.name = names[index] + "." + part;
  return geo;
}

export function fitCharacter(a, site, atlas) {
  const eye = a.bones.get("face_LEye");
  if (!eye) return;
  const origin = eye
    .getWorldPosition(v())
    .lerp(a.bones.get("face_REye").getWorldPosition(v()), 0.5);
  const index = casting(a.kind, site, a.variant, a.id);
  a.identity = names[index];
  a.portraits = atlas;
  a.visual.traverse((mesh) => {
    if (!mesh.isSkinnedMesh) return;
    const part = mesh.material.name;
    const detail =
      (part === "Face" && a.kind !== "bot") ||
      (part === "Fabric" && (a.kind === "contact" || a.kind === "civilian"));
    const source = mesh.geometry;
    if (!cache.has(source)) cache.set(source, new Map());
    const models = cache.get(source),
      key = index + ":" + detail;
    if (!models.has(key))
      models.set(key, rebuild(mesh, origin, index, a.variant, detail));
    mesh.geometry = models.get(key);
    if (detail) (a.lods ??= []).push({ mesh, near: mesh.geometry, source });
    mesh.boundingBox = null;
    mesh.boundingSphere = null;
    if (part === "Hair" && (index === 0 || index === 4))
      mesh.material.color.setScalar(1.35);
  });
}
