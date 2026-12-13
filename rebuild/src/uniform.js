import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

// Three rigid garment pieces per body, shared across rounds and respawns.
// Assemble them in bind pose and parent them to the animated bones.
let kit;
const shades = ["#656652", "#6b684e", "#50584b", "#766951"].map(
  (s) => new T.Color(s),
);
function fabric(shade) {
  const cloth = new T.MeshStandardMaterial({
    color: new T.Color(
      shade.r / shades[0].r,
      shade.g / shades[0].g,
      shade.b / shades[0].b,
    ),
    vertexColors: true,
    roughness: 0.86,
  });
  cloth.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "varying vec3 kitPosition;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nkitPosition=position;",
      );
    shader.fragmentShader =
      "varying vec3 kitPosition;\n" +
      shader.fragmentShader.replace(
        "#include <map_fragment>",
        `
 #include <map_fragment>
 vec2 fabricUV=kitPosition.xy+vec2(.31,.6)*kitPosition.z;
 float nap=fract(sin(dot(floor(fabricUV*714.),vec2(31.7,77.8)))*1243.);
 float mottling=sin(fabricUV.y*87.+3.*cos(fabricUV.x*83.))+cos(fabricUV.x*75.+sin(fabricUV.y*33.));
 float fleck=smoothstep(.92,1.2,mottling);
 diffuseColor.rgb*=.83+.25*fleck+.17*mottling+.36*(nap-.5)*(1.-smoothstep(.0012,.005,length(fwidth(fabricUV))));
 `,
      );
  };
  return cloth;
}
const materials = shades.map(fabric);
function build() {
  const web = "#454841",
    dark = "#222521",
    edge = "#777663",
    shell = shades[0];
  const parts = [];
  function part(g, color, x, y, z, rx = 0, ry = 0, rz = 0) {
    g.rotateX(rx);
    g.rotateY(ry);
    g.rotateZ(rz);
    g.translate(x, y, z);
    const c = new T.Color(color);
    const p = g.attributes.position;
    const colors = new T.Float32BufferAttribute(
      new Float32Array(p.count * 3),
      3,
    );
    for (let i = 0; i < p.count; i++) {
      const f =
        0.86 +
        0.12 * Math.sin(p.getY(i) * 35 + p.getX(i) * 21) +
        0.1 * Math.cos(p.getZ(i) * 67);
      colors.setXYZ(i, c.r * f, c.g * f, c.b * f);
    }
    g.setAttribute("color", colors);
    g.deleteAttribute("uv");
    parts.push(g);
  }
  const b = (col, x, y, z, w, h, d, rz = 0, round = 0) =>
    part(
      round
        ? new RoundedBoxGeometry(w, h, d, 1, round)
        : new T.BoxGeometry(w, h, d).toNonIndexed(),
      col,
      x,
      y,
      z,
      0,
      0,
      rz,
    );
  const finish = () => {
    const g = mergeGeometries(parts);
    for (const p of parts) p.dispose();
    parts.length = 0;
    return g;
  };
  const dome = (c, y, r, scale) =>
    part(
      new T.SphereGeometry(1, 20, 9, 0, Math.PI * 2, 0, 1.61)
        .scale(r, scale, r * 1.21)
        .toNonIndexed(),
      c,
      0,
      y,
      -0.074,
    );
  dome(dark, 0.039, 0.119, 0.115);
  dome(shell, 0.046, 0.122, 0.116);
  b(dark, 0, 0.043, 0.047, 0.186, 0.016, 0.051, 0, 0.007);
  b(web, 0, 0.079, 0.068, 0.053, 0.062, 0.018, 0, 0.007);
  b(dark, 0, 0.079, 0.078, 0.029, 0.032, 0.009);
  // Low profile fabric neck gaiter and ear protection.
  part(
    new T.SphereGeometry(1, 16, 10).scale(0.086, 0.08, 0.099).toNonIndexed(),
    dark,
    0,
    -0.077,
    -0.042,
  );
  // Cloth wraps the bridge and the neck. The ridge clears all four noses.
  b(dark, 0, -0.046, 0.046, 0.123, 0.056, 0.046, 0, 0.02);
  b(web, 0, -0.021, 0.055, 0.07, 0.014, 0.029, 0, 0.006);
  for (let i = 0; i < 4; i++)
    b(
      i % 2 ? web : dark,
      0,
      -0.041 - 0.012 * i,
      0.069 - i * 0.002,
      0.089,
      0.005,
      0.005,
      i * 0.02,
    );
  for (const s of [-1, 1]) {
    b(dark, 0.039 * s, 0.002, 0.041, 0.075, 0.044, 0.024, s * 0.08, 0.01);
    b("#36413f", 0.039 * s, 0.002, 0.054, 0.065, 0.032, 0.01, s * 0.08, 0.006);
    b("#686a58", 0.036 * s, 0.011, 0.06, 0.046, 0.002, 0.002, s * 0.08);
    b(dark, 0.086 * s, 0.006, -0.034, 0.018, 0.025, 0.15);
    b(web, 0.072 * s, 0.072, 0.025, 0.049, 0.028, 0.02, s * 0.17, 0.006);
  }
  b(dark, 0, 0.007, 0.05, 0.027, 0.014, 0.013);
  b(web, 0, 0.035, 0.059, 0.134, 0.006, 0.01);
  for (let i = 0; i < 3; i++) {
    part(
      new T.CylinderGeometry(0.12 + i * 0.005, 0.13 + i * 0.009, 0.069, 14)
        .scale(1, 1, 0.926)
        .toNonIndexed(),
      i === 1 ? web : dark,
      0,
      -0.135 - i * 0.04,
      -0.068,
      0.09,
      0,
      i % 2 ? 0.06 : -0.06,
    );
  }
  for (const s of [-1, 1]) {
    b(web, 0.104 * s, -0.004, -0.081, 0.044, 0.104, 0.081, 0, 0.02);
    b(dark, 0.116 * s, 0.013, -0.083, 0.026, 0.068, 0.051, 0, 0.009);
    b(dark, 0.072 * s, -0.054, -0.01, 0.022, 0.141, 0.027, -0.365 * s);
    b(shell, 0.103 * s, 0.037, -0.068, 0.028, 0.034, 0.164);
    b(dark, 0.118 * s, 0.039, -0.068, 0.006, 0.012, 0.109);
  }
  const helmet = finish();
  b(web, 0, -0.043, 0.024, 0.369, 0.345, 0.286, 0, 0.054);
  b(shell, 0, -0.058, 0.163, 0.315, 0.299, 0.085, 0, 0.032);
  b(shell, 0, -0.049, -0.139, 0.312, 0.297, 0.095, 0, 0.039);
  for (const s of [-1, 1]) {
    b(shell, s * 0.119, 0.115, 0.013, 0.076, 0.089, 0.308, s * 0.13, 0.018);
    b(dark, s * 0.121, 0.095, 0.162, 0.069, 0.071, 0.024, 0, 0.008);
    b(edge, s * 0.121, 0.092, 0.18, 0.045, 0.013, 0.009);
    b(dark, s * 0.179, -0.117, 0.042, 0.037, 0.051, 0.219);
    b(web, s * 0.167, -0.141, 0.078, 0.064, 0.122, 0.091, 0, 0.011);
  }
  for (let i = 0; i < 5; i++)
    b(web, 0, 0.022 - i * 0.044, -0.188, 0.264, 0.023, 0.018);
  b(dark, 0, 0.023, 0.209, 0.156, 0.052, 0.011);
  for (let i = 0; i < 4; i++)
    b(i % 2 ? edge : web, -0.048 + i * 0.031, 0.023, 0.218, 0.018, 0.03, 0.005);
  for (let i = 0; i < 7; i++)
    b(web, -0.129 + 0.043 * i, -0.019, 0.207, 0.032, 0.023, 0.01);
  for (let i = -1; i <= 1; i++) {
    b(shell, i * 0.096, -0.122, 0.222, 0.091, 0.138, 0.067, 0, 0.012);
    b(web, i * 0.096, -0.091, 0.251, 0.088, 0.061, 0.02, 0, 0.009);
    b(dark, i * 0.096, -0.109, 0.263, 0.018, 0.028, 0.006);
  }
  const vest = finish();
  b(dark, 0, 0.051, 0, 0.383, 0.074, 0.266, 0, 0.026);
  b(web, 0, 0.051, 0.136, 0.084, 0.047, 0.02);
  for (const s of [-1, 1]) {
    b(shell, s * 0.191, 0.022, 0.007, 0.088, 0.154, 0.151, 0, 0.017);
    b(web, s * 0.194, 0.052, 0.078, 0.083, 0.046, 0.019);
  }
  const belt = finish();
  return { helmet, vest, belt };
}
export function uniform(a, slot) {
  const index = slot % 4;
  const { helmet, vest, belt } = (kit ??= build());
  a.outfit = { color: shades[index].clone(), cut: 4 };
  a.visual.traverse((n) => {
    if (n.material?.name === "Hair") n.visible = false;
  });
  const slim = a.variant === "female";
  function attach(geo, bone, pos, scale) {
    const mesh = new T.Mesh(geo, materials[index]);
    mesh.position.copy(pos);
    mesh.scale.setScalar(scale);
    bone.attach(mesh);
    return mesh;
  }
  const position = (name) =>
    a.bones.get(name).getWorldPosition(new T.Vector3());
  const center = position("face_LEye").lerp(position("face_REye"), 0.5);
  const spine = a.bones.get("spine_03");
  const chest = position("spine_03");
  if (slim) chest.z -= 0.024;
  a.uniform = [
    attach(helmet, a.head, center, slim ? 0.93 : 1),
    attach(vest, spine, chest, slim ? 0.885 : 1),
    attach(belt, a.bones.get("pelvis"), position("pelvis"), slim ? 0.91 : 1),
  ];
}
