import * as T from "three";

// The original short hair cards form horizontal bands in profile.
// Grow small overlapping locks directly from the fitted crown instead.
// Keep the original skinned draw and follow its head bone.
export function cropHair(mesh, face, scale, offset, step, profile, combed) {
  const geo = new T.BufferGeometry();
  const rest = face.attributes.neutral,
    ids = face.index.array;
  const head = mesh.skeleton.bones.findIndex((b) => b.name === "head");
  const position = [],
    normal = [],
    colors = [],
    bones = [],
    weights = [],
    triangles = [];
  let seed = 137 + profile;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const a = new T.Vector3(),
    b = a.clone(),
    c = a.clone(),
    root = a.clone(),
    axis = a.clone(),
    along = a.clone(),
    across = a.clone(),
    p = a.clone(),
    n = a.clone();
  function vertex(x, y, z, shade) {
    p.copy(root)
      .addScaledVector(along, x)
      .addScaledVector(across, y)
      .addScaledVector(axis, z);
    p.sub(offset).divideScalar(step);
    position.push(p.x, p.y, p.z);
    n.copy(axis)
      .addScaledVector(along, 75 * x)
      .addScaledVector(across, 90 * y)
      .normalize();
    normal.push(n.x, n.y, n.z);
    colors.push(
      shade,
      shade * (combed ? 0.64 : 0.83),
      shade * (combed ? 0.47 : 0.72),
    );
    bones.push(head, 0, 0, 0);
    weights.push(255, 0, 0, 0);
  }
  const read = (i, out) =>
    out.fromBufferAttribute(rest, i).multiplyScalar(1 / scale);
  for (let i = 0; i < ids.length; i += 3) {
    read(ids[i], a);
    if (a.y < -0.04) continue;
    read(ids[i + 1], b).sub(a);
    read(ids[i + 2], c).sub(a);
    const area = axis.crossVectors(b, c).length() * 0.5;
    const count = Math.floor(area * (combed ? 12900 : 10100) + random());
    for (let k = 0; k < count; k++) {
      const u = Math.sqrt(random()),
        v = random();
      root
        .copy(a)
        .addScaledVector(b, u * (1 - v))
        .addScaledVector(c, u * v);
      const { x, y, z } = root;
      if (
        y <
        (combed ? 0.068 + (0.012 * Math.sin(profile) * x) / 0.08 : 0.064) -
          (combed ? 0.037 : 0.05) *
            T.MathUtils.smoothstep(Math.abs(x), 0.05, 0.086) -
          0.043 * T.MathUtils.smoothstep(-z, 0.04, 0.14) +
          random() * 0.009
      )
        continue;
      axis.set(x, y - 0.046, z + 0.081).normalize();
      const phi = combed
        ? -1.7 + 1.65 * random() + x * 7
        : random() * Math.PI * 2;
      along.set(Math.cos(phi), 0.3, Math.sin(phi));
      across.crossVectors(axis, along).normalize();
      along.crossVectors(across, axis).normalize();
      const start = position.length / 3;
      const h = combed ? 0.0025 + random() * 0.0045 : 0.004 + 0.009 * random(),
        width = combed ? 0.0011 + 0.002 * random() : 0.0028 + random() * 0.003;
      const color =
        (0.009 + 0.024 * random()) *
        (combed ? 0.78 + 0.38 * Math.sin(profile) : 1);
      vertex(-0.009, 0, -0.003, color * 0.28);
      vertex(-0.003, -width, h * 0.64, color * 0.62);
      vertex(combed ? 0.005 : 0.002, 0.001, h, color);
      vertex(0.003, width, h * 0.48, color * 0.68);
      vertex(combed ? 0.013 : 0.01, -0.002, -0.002, color * 0.33);
      triangles.push(
        start,
        start + 1,
        start + 2,
        start,
        start + 2,
        start + 3,
        start + 2,
        start + 1,
        start + 4,
        start + 3,
        start + 2,
        start + 4,
      );
    }
  }
  geo.setIndex(triangles);
  geo.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  geo.setAttribute("normal", new T.Float32BufferAttribute(normal, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.setAttribute("skinWeight", new T.Uint8BufferAttribute(weights, 4, true));
  geo.setAttribute("skinIndex", new T.Uint16BufferAttribute(bones, 4));
  return geo;
}
