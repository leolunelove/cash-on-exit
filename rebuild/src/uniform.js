import { gearState, simulateGear, tailLength } from "./gear-physics.js";
import { Spring } from "./motion.js";
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

// Three garment sections per body, shared across rounds and respawns.
// Assemble them in bind pose and parent them to the animated bones.
let kit;
const shades = ["#656652", "#6b684e", "#50584b", "#766951"].map(
  (s) => new T.Color(s),
);
function fabric(shade, state) {
  const cloth = new T.MeshStandardMaterial({
    color: new T.Color(
      shade.r / shades[0].r,
      shade.g / shades[0].g,
      shade.b / shades[0].b,
    ),
    vertexColors: true,
    roughness: 0.86,
  });
  cloth.userData.actorOwned = true;
  cloth.onBeforeCompile = (shader) => {
    shader.uniforms.contactOffset = { value: state.physics.offsets };
    shader.uniforms.tension = { value: state.tension };
    shader.uniforms.collar = { value: state.collar };
    shader.vertexShader =
      "attribute float panel; uniform vec4 contactOffset[13]; uniform vec4 tension; uniform mat4 collar; varying vec3 kitPosition; varying float surfaceType;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `
      #include <begin_vertex>
      kitPosition=position;surfaceType=panel;
      // The chin follows the head, but the bottom of the scarf follows the coat.
      if(panel==1.){
        float anchor=1.-smoothstep(-.21,-.076,position.y);
        transformed=mix(position,(collar*vec4(position,1.)).xyz,anchor);
        transformed.z+=.0024*tension.z*smoothstep(-.15,-.06,position.y);
      }else if(panel>=3.){
        float lift=smoothstep(.03,.17,position.y);
        if(panel==6.){
          // A connected ribbon. Interpolate the pinned top and three
          // independently solved segments, including the edge stitching.
          int base=position.x<0.?5:8;
          float row=clamp((.042-position.y)/${tailLength},0.,3.);
          vec3 d0=contactOffset[base].xyz;
          vec3 d1=contactOffset[base+1].xyz;
          vec3 d2=contactOffset[base+2].xyz;
          vec3 pin=contactOffset[position.x<0.?3:4].xyz*.63;
          transformed+=row<1.?mix(pin,d0,row):row<2.?mix(d0,d1,row-1.):mix(d1,d2,row-2.);
        }else if(panel==7.){
          vec4 shift=contactOffset[position.x<0.?3:4];
          float freeEdge=smoothstep(.14,.222,abs(position.x));
          transformed+=shift.xyz*(.24+.76*freeEdge);
          transformed.y+=.005*shift.w*sin(151.*position.z)*freeEdge;
          transformed.x+=sign(position.x)*freeEdge*(.0028*sin(111.*position.y+3.*sin(87.*position.z))-.009*shift.w);
        }else if(panel!=5.){
          if(panel!=4.)transformed.z+=tension.z*.005*smoothstep(.025,.18,position.z);
          transformed.y+=lift*(.003*tension.z+.009*tension.w*sign(position.x));
          if(panel==4.){
            int bag=position.x<-.048?0:position.x<.048?1:2;
            vec4 shift=contactOffset[bag];
            float loose=smoothstep(.184,.239,position.z);
            transformed+=shift.xyz*loose;
            transformed.z+=.003*shift.w*sin(155.*position.y+position.x*32.)*loose;
          }else{
            vec4 pad=contactOffset[position.x<0.?11:12];
            transformed+=pad.xyz*lift*smoothstep(.014,.1,abs(position.x));
          }
        }
      }
      `,
      );
    shader.fragmentShader =
      "varying vec3 kitPosition; varying float surfaceType;\n" +
      shader.fragmentShader
        .replace(
          "#include <map_fragment>",
          `
      #include <map_fragment>
      vec2 fabricUV=kitPosition.xy+vec2(.41,.63)*kitPosition.z;
      float rangeFade=1.-smoothstep(.001,.006,length(fwidth(fabricUV)));
      vec2 cell=floor(fabricUV*680.);
      float nap=fract(52.982*fract(dot(cell,vec2(.06711,.00584))));
      float weave=sin(kitPosition.y*1760.+fabricUV.x*106.)*sin(fabricUV.x*1314.);
      float patchNoise=sin(fabricUV.y*114.+1.8*cos(fabricUV.x*73.))+cos(fabricUV.x*75.+sin(fabricUV.y*33.));
      float fleck=smoothstep(.81,.89,patchNoise);
      float cloth=surfaceType==2.?0.:1.;
      float dye=surfaceType==0.||surfaceType==3.?1.:.18;
      diffuseColor.rgb*=1.+cloth*((.36*fleck+.17*patchNoise-.18)*dye+(.43*(nap-.5)+.14*weave)*rangeFade);
      if(surfaceType==7.||surfaceType==4.){
        float seam=kitPosition.y*182.+.63*sin(fabricUV.x*95.);
        diffuseColor.rgb*=.84+.12*sin(seam)+.15*nap;
      }
      if(surfaceType==1.){
        float fold=kitPosition.y*233.+sin(kitPosition.x*32.+kitPosition.y*41.)+7.*kitPosition.z;
        diffuseColor.rgb*=.89+.21*sin(fold)+.11*sin(fold*2.34);
      }
    `,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `
       #include <roughnessmap_fragment>
       if(surfaceType==2.)roughnessFactor=.44;
    `,
        );
  };
  return cloth;
}

// The three meshes share buffers across the whole cast. Only the relative
// socket transform and the spring values belong to an individual actor.
export function settleKit(a, dt, world) {
  const k = a.clothing;
  if (!k) return;
  const [head, chest] = a.uniform;
  head.updateWorldMatrix(true, false);
  chest.updateWorldMatrix(true, false);
  k.collar
    .copy(head.matrixWorld)
    .invert()
    .multiply(chest.matrixWorld)
    .multiply(k.rest);
  simulateGear(a, dt, world);
  const m = a.motion;
  const sway = a.dead
    ? 0
    : m.side * 0.45 - m.turn * 0.19 + m.shift * 0.35 + m.twist.x;
  const jolt = a.dead
    ? 0
    : m.stride * 0.41 - m.settle.v * 0.71 + m.shock.x * 0.87;
  k.tension.set(
    k.sway.step(dt, sway),
    k.drop.step(dt, jolt),
    a.dead ? 0 : m.breath,
    a.dead ? 0 : m.shift * 0.58 + m.twist.x,
  );
}

function build() {
  const web = "#454841",
    dark = "#222521",
    edge = "#777663",
    shell = shades[0];
  const parts = [];
  let panel = 0;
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
    g.setAttribute(
      "panel",
      new T.BufferAttribute(new Uint8Array(p.count).fill(panel), 1),
    );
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
  // Close-set rings give the cloth a rolled hem and a few compression folds.
  // Each row is [height, half-width, front, back] relative to the eyes.
  function wrap(color, rows, wrinkle = 0) {
    const n = 32,
      pts = [],
      ids = [];
    for (const [j, [height, r, front, back]] of rows.entries()) {
      for (let i = 0; i < n; i++) {
        const t = (i * 2 * Math.PI) / n,
          c = Math.cos(t),
          s = Math.sin(t);
        const crease =
          wrinkle *
          (0.0024 * Math.sin(t * 7 + height * 30) +
            0.002 * Math.cos(t * 4 - height * 83));
        const y =
          height +
          wrinkle *
            0.019 *
            Math.pow(Math.max(0, c), 19) *
            T.MathUtils.smoothstep(height, -0.071, -0.022) +
          wrinkle *
            (0.009 * Math.sin(2 * t + height * 12) +
              0.004 * Math.cos(3 * t - height * 18));
        const z = (front + back) * 0.5 + ((front - back) * 0.5 + crease) * c;
        pts.push(s * (r + crease), y, z);
        if (j) {
          const p = j * n + i,
            q = j * n + ((i + 1) % n);
          ids.push(p - n, q - n, p, q - n, q, p);
        }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pts, 3));
    g.setIndex(ids);
    g.computeVertexNormals();
    part(g.toNonIndexed(), color, 0, 0, 0);
  }
  const band = "#34382f",
    seam = "#747360",
    charcoal = "#1a1d1a";
  wrap(dark, [
    [0.025, 0.12, 0.073, -0.221],
    [0.032, 0.126, 0.08, -0.227],
    [0.043, 0.125, 0.079, -0.226],
  ]);
  wrap(web, [
    [0.038, 0.125, 0.081, -0.228],
    [0.061, 0.124, 0.079, -0.224],
  ]);
  wrap(seam, [
    [0.043, 0.126, 0.082, -0.229],
    [0.045, 0.126, 0.082, -0.229],
  ]);
  for (const side of [-1, 1]) {
    b(dark, side * 0.053, 0.057, 0.062, 0.019, 0.024, 0.021, 0, 0.004);
    b(band, side * 0.053, 0.058, 0.074, 0.014, 0.011, 0.004);
  }
  b(band, 0, 0.069, -0.219, 0.104, 0.048, 0.017, 0, 0.007);
  b(charcoal, 0, 0.069, -0.23, 0.084, 0.034, 0.01);
  for (let j = -3; j <= 3; j++)
    b(web, j * 0.011, 0.069, -0.237, 0.005, 0.023, 0.004);
  panel = 1;
  wrap(
    "#393c30",
    [
      [-0.254, 0.14, 0.071, -0.215],
      [-0.235, 0.144, 0.078, -0.223],
      [-0.222, 0.134, 0.062, -0.213],
      [-0.203, 0.118, 0.045, -0.202],
      [-0.195, 0.116, 0.053, -0.195],
      [-0.184, 0.102, 0.039, -0.188],
      [-0.165, 0.103, 0.033, -0.174],
      [-0.159, 0.096, 0.024, -0.177],
      [-0.144, 0.089, 0.012, -0.183],
      [-0.129, 0.084, 0.017, -0.187],
      [-0.117, 0.077, 0.029, -0.19],
      [-0.103, 0.077, 0.049, -0.193],
      [-0.074, 0.085, 0.058, -0.195],
      [-0.061, 0.088, 0.061, -0.196],
      [-0.04, 0.088, 0.068, -0.199],
      [-0.024, 0.085, 0.054, -0.202],
    ],
    0.74,
  );
  wrap(
    charcoal,
    [
      [-0.036, 0.089, 0.069, -0.206],
      [-0.028, 0.089, 0.064, -0.206],
      [-0.023, 0.086, 0.054, -0.204],
    ],
    0.39,
  );
  // Goggles are pushed up onto the helmet, leaving the eyes exposed.
  panel = 0;
  for (const s of [-1, 1]) {
    const yaw = s * 0.28;
    part(
      new RoundedBoxGeometry(0.105, 0.068, 0.04, 1, 0.017),
      charcoal,
      s * 0.05,
      0.09,
      0.067,
      0,
      yaw,
      s * 0.067,
    );
    panel = 2;
    part(
      new RoundedBoxGeometry(0.091, 0.053, 0.022, 1, 0.01),
      "#32423e",
      s * 0.055,
      0.09,
      0.084,
      0,
      yaw,
      s * 0.067,
    );
    panel = 0;
    part(
      new T.BoxGeometry(0.064, 0.003, 0.002).toNonIndexed(),
      seam,
      s * 0.057,
      0.106,
      0.096,
      0,
      yaw,
      s * 0.067,
    );
    // Folded retention tab and a stitched border along the band.
    b(charcoal, 0.127 * s, 0.072, -0.078, 0.006, 0.046, 0.074, 0, 0.002);
    b(band, 0.131 * s, 0.072, -0.078, 0.005, 0.039, 0.068);
    b(seam, 0.134 * s, 0.085, -0.078, 0.002, 0.002, 0.052);
    b(dark, 0.118 * s, 0.081, -0.058, 0.014, 0.039, 0.18);
    b(web, 0.119 * s, 0.081, 0.001, 0.017, 0.047, 0.029, 0, 0.004);
    part(
      new T.BoxGeometry(0.014, 0.164, 0.028).toNonIndexed(),
      dark,
      s * 0.079,
      -0.031,
      -0.018,
      0.29,
      0,
      -s * 0.075,
    );
  }
  b(dark, 0, 0.089, 0.086, 0.034, 0.021, 0.021, 0, 0.006);
  for (const s of [-1, 1]) {
    b(web, 0.104 * s, -0.004, -0.081, 0.044, 0.104, 0.081, 0, 0.02);
    b(dark, 0.116 * s, 0.013, -0.083, 0.026, 0.068, 0.051, 0, 0.009);
    b(dark, 0.072 * s, -0.054, -0.01, 0.022, 0.141, 0.027, -0.365 * s);
    b(shell, 0.103 * s, 0.037, -0.068, 0.028, 0.034, 0.164);
    b(dark, 0.118 * s, 0.039, -0.068, 0.006, 0.012, 0.109);
  }
  const helmet = finish();
  panel = 3;
  b(web, 0, -0.043, 0.024, 0.369, 0.345, 0.286, 0, 0.054);
  b(shell, 0, -0.058, 0.163, 0.315, 0.299, 0.085, 0, 0.032);
  b(shell, 0, -0.049, -0.139, 0.312, 0.297, 0.095, 0, 0.039);
  for (const s of [-1, 1]) {
    b(shell, s * 0.119, 0.12, 0.013, 0.084, 0.113, 0.308, s * 0.13, 0.018);
    b(dark, s * 0.121, 0.095, 0.162, 0.069, 0.071, 0.024, 0, 0.008);
    b(edge, s * 0.121, 0.092, 0.18, 0.045, 0.013, 0.009);
    b(dark, s * 0.179, -0.117, 0.042, 0.037, 0.051, 0.219);
    b(web, s * 0.167, -0.141, 0.078, 0.064, 0.122, 0.091, 0, 0.011);
  }
  // Shoulder webbing and a folded drag handle above the back panel.
  for (const side of [-1, 1]) {
    b(band, side * 0.123, 0.114, 0.163, 0.062, 0.01, 0.021, 0, 0.004);
    b(
      band,
      side * 0.112,
      0.035,
      0.206,
      0.046,
      0.161,
      0.013,
      -side * 0.079,
      0.005,
    );
    b(seam, side * 0.112, 0.061, 0.215, 0.032, 0.006, 0.006);
    b(
      band,
      side * 0.108,
      0.045,
      -0.183,
      0.048,
      0.152,
      0.017,
      side * 0.049,
      0.004,
    );
    for (const z of [0.22, -0.196]) {
      b(charcoal, side * 0.111, 0.024, z, 0.055, 0.036, 0.012, 0, 0.005);
      b(
        web,
        side * 0.111,
        0.024,
        z + Math.sign(z) * 0.006,
        0.042,
        0.025,
        0.008,
        0,
        0.003,
      );
    }
  }
  b(dark, 0, 0.08, -0.186, 0.172, 0.039, 0.016, 0, 0.008);
  b(web, 0, 0.084, -0.197, 0.144, 0.022, 0.019, 0, 0.006);
  for (let i = 0; i < 5; i++) {
    const yy = 0.013 - i * 0.04;
    b(band, 0, yy, -0.19, 0.262, 0.025, 0.014, 0, 0.004);
    for (let j = -3; j <= 3; j++)
      b(web, j * 0.036, yy, -0.198, 0.03, 0.022, 0.006);
  }
  b(dark, 0, 0.023, 0.209, 0.156, 0.052, 0.011);
  for (let i = 0; i < 4; i++)
    b(i % 2 ? edge : web, -0.048 + i * 0.031, 0.023, 0.218, 0.018, 0.03, 0.005);
  for (let i = 0; i < 7; i++)
    b(web, -0.129 + 0.043 * i, -0.019, 0.207, 0.032, 0.023, 0.01);
  panel = 4;
  for (let i = -1; i <= 1; i++) {
    b(shell, i * 0.096, -0.122, 0.222, 0.091, 0.138, 0.067, 0, 0.012);
    b(web, i * 0.096, -0.091, 0.251, 0.088, 0.061, 0.02, 0, 0.009);
    b(dark, i * 0.096, -0.109, 0.263, 0.018, 0.028, 0.006);
    b(band, i * 0.096, -0.164, 0.255, 0.082, 0.018, 0.008, 0, 0.003);
    b(seam, i * 0.096, -0.118, 0.26, 0.075, 0.002, 0.004);
    b(charcoal, i * 0.096, -0.135, 0.262, 0.021, 0.037, 0.006, i * 0.13, 0.003);
    b(web, i * 0.096, -0.138, 0.266, 0.012, 0.022, 0.004);
  }
  const vest = finish();
  panel = 5;
  b(dark, 0, 0.051, 0, 0.383, 0.074, 0.266, 0, 0.026);
  b(web, 0, 0.051, 0.136, 0.084, 0.047, 0.02);
  for (const s of [-1, 1]) {
    panel = 7;
    // Gathered side pockets wrap into the belt. Leave the upper seam
    // attached while the lower corners yield to the animated leg.
    b(band, s * 0.175, 0.012, 0.006, 0.095, 0.148, 0.14, 0, 0.029);
    b(dark, s * 0.205, 0.029, 0.005, 0.04, 0.057, 0.143, 0, 0.013);
    b(shell, s * 0.201, 0.049, 0.006, 0.059, 0.069, 0.153, 0, 0.016);
    b(web, s * 0.221, 0.016, 0.005, 0.018, 0.011, 0.138, 0, 0.004);
    for (const z of [-0.038, 0.045]) {
      b(charcoal, s * 0.223, 0.001, z, 0.012, 0.092, 0.019);
      b(web, s * 0.232, 0.022, z, 0.009, 0.034, 0.027, 0, 0.004);
      b(dark, s * 0.237, 0.023, z, 0.007, 0.016, 0.017);
      b(edge, s * 0.228, -0.031, z, 0.003, 0.003, 0.016);
    }
    b(dark, s * 0.174, 0.018, -0.062, 0.071, 0.034, 0.014);
    b(web, s * 0.184, 0.051, 0.08, 0.083, 0.049, 0.021, 0, 0.007);
  }
  // A folded woven tail at each hip, batched into the existing belt mesh.
  panel = 6;
  for (const side of [-1, 1]) {
    const pts = [],
      ids = [],
      cols = [-0.017, -0.014, -0.012, 0.012, 0.014, 0.017];
    for (let row = 0; row <= 12; row++) {
      for (let col = 0; col < cols.length; col++) {
        const u = cols[col],
          f = row / 12;
        pts.push(
          0.181 * side + u,
          0.042 - 3 * tailLength * f,
          0.092 + 0.002 * Math.sin(f * 8) + 0.003 * (1 - (u / 0.017) ** 2),
        );
        if (row && col) {
          const j = row * cols.length + col,
            k = j - cols.length;
          ids.push(k - 1, j - 1, j, k - 1, j, k);
        }
      }
    }
    const ribbon = new T.BufferGeometry();
    ribbon.setAttribute("position", new T.Float32BufferAttribute(pts, 3));
    ribbon.setIndex(ids);
    ribbon.computeVertexNormals();
    // Give the webbing a back face for a turn past the camera.
    const inner = ids.slice().reverse();
    ribbon.setIndex(ids.concat(inner));
    const face = ribbon.toNonIndexed();
    const normals = face.attributes.normal;
    for (let i = ids.length; i < normals.count; i++)
      normals.setXYZ(i, -normals.getX(i), -normals.getY(i), -normals.getZ(i));
    part(face, charcoal, 0, 0, 0);
    for (let i = 0; i < face.attributes.position.count; i++) {
      const u = Math.abs(face.attributes.position.getX(i) - side * 0.181);
      if (u > 0.013 && u < 0.016)
        face.attributes.color.setXYZ(i, 0.17, 0.154, 0.107);
    }
    ribbon.dispose();
    panel = 7;
    b(charcoal, side * 0.181, 0.045, 0.094, 0.046, 0.029, 0.012, 0, 0.004);
    b(web, side * 0.181, 0.046, 0.102, 0.036, 0.014, 0.005);
    panel = 6;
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
  const state = (a.clothing = {
    physics: gearState(),
    tension: new T.Vector4(),
    collar: new T.Matrix4(),
    sway: new Spring(14, 8),
    drop: new Spring(18, 11),
  });
  const material = fabric(shades[index], state);
  function attach(geo, bone, pos, scale) {
    const mesh = new T.Mesh(geo, material);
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
  const [head, chestMesh] = a.uniform;
  a.root.updateMatrixWorld(true);
  state.rest = chestMesh.matrixWorld
    .clone()
    .invert()
    .multiply(head.matrixWorld);
}
