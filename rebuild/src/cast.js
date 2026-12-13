import * as T from "three";
import { cropHair } from "./hair.js";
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

  motel: 9,
  diner: 10,
  storage: 11,
  chapel: 12,
  studio: 13,
  pool: 14,
};
// Pixel landmarks measured on the two additional sheets. In the last five
// columns the coordinates are jaw, cheek, bridge, torso width and depth.
profiles.push(
  [117, 74, 47, 133, 177, 0.94, 1.08, 2, 1.11, 1.16],
  [345, 68, 43, 126, 160, 1.19, 1.17, -2, 1.2, 1.29],
  [573, 72, 43, 130, 174, 0.89, 0.96, 6, 0.9, 0.89],
  [805, 72, 45, 130, 177, 1.16, 1.03, 5, 1.01, 1.14],
  [1030, 80, 48, 140, 180, 0.92, 0.96, 1, 0.96, 1],
  [115, 294, 44, 348, 391, 1.19, 1.07, 4, 1.14, 1.15],
  [346, 294, 43, 352, 392, 0.88, 0.94, 7, 0.92, 0.93],
  [574, 299, 41, 351, 384, 1.14, 1.14, -1, 1.14, 1.22],
  [804, 305, 41, 357, 398, 1.06, 1.1, 2, 1.17, 1.15],
  [1032, 302, 41, 355, 391, 0.95, 0.96, 4, 0.99, 0.97],
);
names.push(
  "Jean",
  "Kit",
  "Oren",
  "Lowe",
  "Liv",
  "Sol",
  "Daniel",
  "Luis",
  "Ana",
  "Sam",
);
const sick = [
  [116, 539, 43, 591, 633],
  [346, 526, 43, 580, 622],
  [573, 529, 45, 589, 628],
  [804, 529, 43, 582, 622],
  [1032, 529, 43, 583, 627],
  [115, 768, 42, 821, 862],
  [344, 764, 44, 820, 854],
  [574, 762, 43, 815, 852],
  [805, 760, 42, 814, 851],
  [1031, 763, 42, 818, 857],
  [115, 998, 43, 1054, 1090],
  [347, 983, 40, 1042, 1083],
  [573, 984, 43, 1036, 1071],
  [803, 982, 41, 1039, 1077],
  [1030, 985, 43, 1038, 1078],
  [118, 1222, 42, 1277, 1317],
  [346, 1218, 43, 1277, 1311],
  [574, 1211, 42, 1270, 1309],
  [802, 1215, 43, 1274, 1314],
  [1031, 1221, 41, 1276, 1315],
  [160, 122, 70, 219, 275],
  [474, 126, 72, 220, 278],
  [785, 109, 69, 212, 273],
  [1107, 107, 70, 206, 276],
];
for (const [i, row] of sick.entries()) {
  const breadth = 0.9 + 0.061 * ((i * 5) % 6);
  profiles.push([
    ...row,
    0.91 + 0.054 * (i % 6),
    0.95 + 0.04 * ((i * 3) % 5),
    (i % 11) - 4,
    breadth,
    breadth + 0.07 * Math.sin(i),
  ]);
  names.push("patient-" + (i + 1));
}
const tenants = { flat: 15, press: 16, diner: 17, studio: 18 };
const patients = {
  flat: [5, 8],
  market: [20, 19, 21, 22],
  wash: [23, 24, 25],
  clinic: [26, 29, 27, 41, 28],
  motel: [39, 30, 31, 32],
  storage: [42, 33, 34],
  chapel: [35, 40, 36, 37],
  pool: [38, 6, 7],
};
export function casting(kind, site, variant, id, slot = 0) {
  if (kind === "contact" && sites[site] !== undefined) return sites[site];
  if (kind === "civilian" && tenants[site] !== undefined) return tenants[site];
  if (kind === "infected" && patients[site]?.[slot] !== undefined)
    return patients[site][slot];
  if (variant === "female") return 7;
  if (variant === "worker") return 6;
  if (variant === "contact") return 8;
  return kind === "infected" && id % 2 === 0 ? 8 : 5;
}
const cache = new WeakMap();
const distant = new WeakMap();
// Keep a few recent fittings per source mesh. Active actors can share a
// fitting across the title, field and waves. Never retire a live one.
export function releaseCharacter(a) {
  for (const { models, entry } of a.fittings ?? []) {
    entry.refs--;
    if (models.size <= 4) continue;
    for (const [key, candidate] of models) {
      if (candidate.refs) continue;
      models.delete(key);
      distant.get(candidate.geo)?.dispose();
      candidate.geo.dispose();
      if (models.size <= 4) break;
    }
  }
  a.fittings = null;
}

// Every original vertex is the prefix of its fitted high-detail mesh.
// Reuse the same fitted silhouette and UVs, but skip curved edge samples
// and use the compact base speech shapes at hallway distances.
export function selectCharacterDetail(a, distanceSq) {
  if (!a.lods?.length && !a.crop) return;
  const far = distanceSq > (a.far ? 8.4 : 11.56);
  if (far === a.far) return;
  a.far = far;
  if (a.crop) {
    const mesh = a.crop,
      near = (a.crown ??= mesh.geometry);
    if (far && !distant.has(near)) {
      // One triangle per pair of locks. Keep the same head weights and silhouette.
      const low = new T.BufferGeometry();
      for (const [name, attr] of Object.entries(near.attributes))
        low.setAttribute(name, attr);
      const ids = [];
      for (let i = 0; i < near.attributes.position.count; i += 10)
        ids.push(i, i + 2, i + 3);
      low.setIndex(ids);
      distant.set(near, low);
    }
    mesh.geometry = far ? distant.get(near) : near;
  }
  for (const { mesh, near, source } of a.lods ?? []) {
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
  if (index >= 9) {
    const crown = smooth(y, 0.019, 0.106);
    point.y += crown * (0.009 * Math.sin(index * 3.72) - 0.01);
    point.z -= crown * front * (0.009 + 0.009 * Math.cos(index * 2.16));
    point.x += front * chin * 0.0038 * Math.sin(index);
    point.y += front * cheekPad * 0.002 * Math.sin(index * 3.11);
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

// Millimetre relief, evaluated once in the fitted bind pose. The slope
// rotates the original smooth normals without welding eyelids or UV seams.
function sculpt(p, n, index, width, lip, sick) {
  const x = Math.abs(p.x),
    y = p.y;
  if (x > 0.078 || y < -0.115 || y > 0.047 || p.z < -0.018) return;
  const front = smooth(p.z, -0.018, 0.016) * smooth(n.z, 0.03, 0.66);
  const side = Math.sign(p.x);
  let h = 0,
    gx = 0,
    gy = 0;
  function mound(cx, cy, w, d, depth) {
    const u = (x - cx) / w,
      v = (y - cy) / d;
    const r = u * u + v * v;
    if (r > 7) return;
    const z = depth * Math.exp(-r) * front;
    h += z;
    gx -= (2 * z * u) / w;
    gy -= (2 * z * v) / d;
  }
  const age = 0.5 + 0.5 * Math.sin(index * 2.71);
  const arch = 0.015 + 0.0025 * Math.sin(index + side);
  mound(width, arch, 0.023, 0.008, 0.0017 + age * 0.0014);
  mound(width, -0.012, 0.016, 0.005, -0.00065 - age * 0.0007);
  mound(0.044, -0.026, 0.017, 0.012, 0.0016 + 0.0014 * age);
  mound(0.046, -0.051, 0.017, 0.017, sick ? -0.0052 : -0.0018 * age);
  mound(0.014, -0.039, 0.006, 0.006, 0.0012);
  mound(
    0.021 + 0.38 * (-y - 0.043),
    -0.054,
    0.004,
    0.015,
    -0.00085 - age * 0.00058,
  );
  mound(0.006, -lip + 0.004, 0.009, 0.003, 0.00095);
  mound(0.004, -lip - 0.016, 0.019, 0.004, -0.0013);
  p.z += h;
  n.x -= gx * side * n.z;
  n.y -= gy * n.z;
  n.normalize();
}

// Retriangulate the neutral surface with curved edge samples. The weights,
// texture seams and every relative speech target follow the same edge map.
function rebuild(mesh, origin, index, variant, detail, scale, sick, scalp) {
  const src = mesh.geometry,
    part = mesh.material.name,
    face = part === "Face";
  const sizes = src.attributes,
    xyz = sizes.position,
    n = xyz.count;
  const profile = profiles[index];
  const shift = index >= 9 && index < 39,
    coast = index >= 39;
  const tileSize = shift ? 229 : coast ? 313.5 : 418;
  const width = shift ? 1145 : 1254,
    height = shift ? 1374 : 1254;
  const [center, eyes] = profile;
  const column = Math.floor(center / tileSize),
    line = Math.floor(eyes / tileSize);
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
  const rest =
    face || fabric
      ? new T.Float32BufferAttribute(new Float32Array(count * 4), 4)
      : null;
  const eyeBones = mesh.skeleton.bones.map((b) =>
    b.name === "face_LEye" ? 1 : b.name === "face_REye" ? -1 : 0,
  );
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
  if (
    part === "Hair" &&
    scalp &&
    (variant === "worker" || variant === "contact")
  )
    return cropHair(
      mesh,
      scalp,
      scale,
      offset,
      step,
      index,
      variant === "contact",
    );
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
    const globe = face ? eyeBones[geo.attributes.skinIndex.getX(i)] : 0;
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
        col % tileSize,
        tileSize - (col % tileSize),
        row % tileSize,
        tileSize - (row % tileSize),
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
        Math.floor(row / tileSize) === line &&
        Math.floor(col / tileSize) === column;
      const mask = tile
        ? smooth(margin, 3, tileSize * 0.067) *
          front *
          (1 - mouthInside) *
          (1 - 0.97 * orbit)
        : 0;
      if (globe) {
        // The iris coordinates move with the actual eyeball. Neither a
        // blink nor a change of expression should smear a painted pupil.
        portrait.setXYZ(
          i,
          (x - globe * (variant === "female" ? 0.029 : 0.0315)) / 0.0061,
          y / 0.0061,
          0,
        );
      } else portrait.setXYZ(i, col / width, row / height, mask);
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
    if (!globe) shape(p, profile, index, part);
    if (face && !globe && detail) {
      normal.fromBufferAttribute(geo.attributes.normal, i);
      sculpt(p, normal, index, eyeWidth, lipY, sick);
      geo.attributes.normal.setXYZ(i, normal.x, normal.y, normal.z);
    }
    if (variant === "worker" && (face || part === "Hair")) {
      const crown = smooth(y, 0.038, 0.151);
      const frizz =
        0.0025 * Math.sin(347 * x + 241 * z) * Math.sin(385 * y - 156 * x);
      p.y -= (0.021 + frizz) * crown;
      p.x *= 1 - 0.114 * crown;
      p.z -= 0.013 * crown;
    }
    // Reuse the neutral position already in registers. Avoid a second
    // full CPU skinning pass over the finished mesh at spawn.
    rest?.setXYZW(i, p.x * scale, p.y * scale, p.z * scale, globe);
    p.sub(offset).divideScalar(step);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  geo.setAttribute("position", pos);
  if (rest) geo.setAttribute("neutral", rest);
  if (face) geo.setAttribute("portraitUV", portrait);
  if (fabric) {
    geo.setAttribute("drape", fabric);
    geo.userData.unit = 1 / step;
  }
  if (cloth) geo.setAttribute("cut", cloth);
  geo.name = names[index] + "." + part;
  return geo;
}

export function fitCharacter(a, site, atlas, library) {
  const eye = a.bones.get("face_LEye");
  if (!eye) return;
  const origin = eye
    .getWorldPosition(v())
    .lerp(a.bones.get("face_REye").getWorldPosition(v()), 0.5);
  const index = casting(a.kind, site, a.variant, a.id, a.slot);
  a.identity = names[index];
  a.portraits =
    index >= 39 ? library?.coast : index >= 9 ? library?.shift : atlas;
  a.faceIndex = index;
  const scale =
    0.072 / (origin.y - a.bones.get("face_MBottomLip").getWorldPosition(v()).y);
  const sick = a.kind === "infected";
  // Fit the scalp before its hair, regardless of glTF node order.
  const parts = [];
  let scalp;
  a.visual.traverse((mesh) => {
    if (mesh.isSkinnedMesh) parts.push(mesh);
  });
  parts.sort(
    (a, b) =>
      Number(a.material.name === "Hair") - Number(b.material.name === "Hair"),
  );
  parts.forEach((mesh) => {
    if (!mesh.isSkinnedMesh) return;
    const part = mesh.material.name;
    const detail =
      (part === "Face" && a.kind !== "bot") ||
      (part === "Fabric" && (a.kind === "contact" || a.kind === "civilian"));
    const source = mesh.geometry;
    if (!cache.has(source)) cache.set(source, new Map());
    const models = cache.get(source),
      key = index + ":" + detail + (part === "Face" && sick ? ":sick" : "");
    const entry = models.get(key) ?? {
      geo: rebuild(mesh, origin, index, a.variant, detail, scale, sick, scalp),
      refs: 0,
    };
    models.delete(key);
    models.set(key, entry);
    entry.refs++;
    (a.fittings ??= []).push({ models, entry });
    mesh.geometry = entry.geo;
    if (part === "Face") scalp = entry.geo;
    if (
      part === "Hair" &&
      entry.geo.hasAttribute("color") &&
      (a.variant === "worker" || a.variant === "contact")
    ) {
      a.crop = mesh;
      const mat = mesh.material;
      mat.map = null;
      mat.color.setScalar(1);
      mat.alphaTest = 0;
      mat.vertexColors = true;
      mat.roughness = 0.94;
      mat.envMapIntensity = 0.21;
      mat.specularIntensity = 0.26;
      return;
    }
    if (part === "Hair") {
      mesh.material.roughness = 0.87;
      mesh.material.alphaTest = 0.29;
      mesh.material.envMapIntensity = 0.34;
    }
    if (detail) (a.lods ??= []).push({ mesh, near: mesh.geometry, source });
    mesh.boundingBox = null;
    mesh.boundingSphere = null;
    if (part === "Hair" && index >= 9) {
      const tone =
        [0.45, 0.22, 1.23, 1.89, 0.14, 0.26, 0.32, 0.54, 0.17, 0.33][
          index - 9
        ] ?? 0.25 + 0.55 * (1 + Math.sin(index * 2.28));
      mesh.material.color.setRGB(tone * 1.04, tone, tone * 0.92);
    }
    if (part === "Hair" && (index === 0 || index === 4))
      mesh.material.color.setScalar(1.35);
  });
}
