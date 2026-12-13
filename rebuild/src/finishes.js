import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

// Generate one mask in floor coordinates at load. Dark scuffs and pale spills
// affect both reflectance and roughness without a second transparent floor.
export function wornFloor(w, material, site, width, depth, centerZ) {
  const m = w.own(material.clone());
  // Three does not copy shader extensions when cloning a material.
  const customize = material.onBeforeCompile.bind(material);
  const key = material.customProgramCacheKey();
  const sheet = document.createElement("canvas");
  sheet.width = sheet.height = 1024;
  const ctx = sheet.getContext("2d");
  let seed = site.charCodeAt(0) * 237 + site.length;
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  ctx.setTransform(
    1024 / width,
    0,
    0,
    1024 / depth,
    512,
    512 - (centerZ * 1024) / depth,
  );
  // Interrupted tyre lines, grit and rubbed heel marks.
  for (let i = 0; i < 95; i++) {
    const x = (random() - 0.5) * width,
      z = centerZ + (random() - 0.5) * depth;
    ctx.save();
    ctx.translate(x, z);
    ctx.rotate(random() * 6);
    ctx.fillStyle = "#341e0f";
    for (let j = 0; j < 29; j++) {
      ctx.globalAlpha = random() * 0.34;
      ctx.fillRect(
        (random() - 0.5) * 0.46,
        (random() - 0.5) * 0.55,
        0.004 + random() * 0.023,
        0.008 + random() ** 4 * 0.13,
      );
    }
    ctx.restore();
  }
  for (let i = 0; i < 4; i++) {
    let x = (random() - 0.5) * 3.8,
      z = centerZ + depth * 0.49;
    const dir = (random() - 0.5) * 0.52;
    for (let j = 0; j < 13; j++) {
      const foot = j % 2 ? 1 : -1;
      x += dir * 0.48;
      z -= 0.47 + random() * 0.19;
      ctx.save();
      ctx.translate(x + foot * 0.126, z);
      ctx.rotate(dir + foot * (0.035 + random() * 0.26));
      ctx.fillStyle = "#25160d";
      for (let tread = -6; tread <= 5; tread++) {
        if (tread === 1 || tread === 2) continue;
        const span = tread >= 3 ? 0.043 : 0.054 - 0.001 * (tread + 3) ** 2;
        for (const half of [-1, 1]) {
          ctx.globalAlpha = 0.045 + random() * 0.28;
          ctx.fillRect(
            0.005 * half,
            tread * 0.024,
            span * half,
            0.012 + random() * 0.009,
          );
        }
      }
      ctx.restore();
    }
  }
  function spill(x, z, rx, rz, ink) {
    ctx.save();
    ctx.translate(x, z);
    ctx.scale(rx, rz);
    ctx.fillStyle = ink;
    ctx.globalAlpha = 0.83;
    ctx.beginPath();
    for (let i = 0; i < 90; i++) {
      const a = (i * Math.PI) / 45;
      const r =
        0.86 +
        Math.sin(a * 5) * 0.081 +
        Math.sin(3 * a + 0.8) * 0.14 +
        0.1 * random();
      ctx.lineTo(Math.sin(a) * r, Math.cos(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    for (let i = 0; i < 37; i++) {
      const a = random() * 6.28,
        r = 0.91 + random() ** 3 * 0.73;
      ctx.beginPath();
      ctx.arc(
        Math.sin(a) * r,
        Math.cos(a) * r,
        0.017 + random() ** 4 * 0.07,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    ctx.restore();
  }
  if (site === "market") {
    spill(-1.907, -2.19, 0.29, 0.435, "#fff9e0");
    spill(-1.764, -2.52, 0.18, 0.23, "#fff9e0");
    spill(-2.08, -2.62, 0.061, 0.088, "#fff9e0");
  } else if (site === "wash") {
    spill(-3.126, -2.12, 0.57, 0.69, "#517672");
    spill(-2.695, -2.504, 0.46, 0.185, "#517672");
    spill(3.284, -4.1, 0.324, 0.628, "#517672");
  } else if (site === "press") spill(1.47, -1.86, 0.29, 0.34, "#140c12");
  else if (site === "clinic") spill(2.79, -5.41, 0.29, 0.41, "#371513");
  const map = w.own(new T.CanvasTexture(sheet));
  map.anisotropy = 4;
  m.customProgramCacheKey = () =>
    "worn-floor-" + key + "-" + width + "-" + depth;
  m.onBeforeCompile = (shader, renderer) => {
    customize(shader, renderer);
    shader.uniforms.traceMap = { value: map };
    shader.fragmentShader =
      "uniform sampler2D traceMap;\n" +
      shader.fragmentShader.replace(
        "#include <roughnessmap_fragment>",
        `
      #include <roughnessmap_fragment>
      vec4 wear=texture2D(traceMap,vMapUv*vec2(${(2 / width).toFixed(6)},${(2 / depth).toFixed(6)}));
      float wet=smoothstep(.46,.78,wear.a);
      diffuseColor.rgb=mix(diffuseColor.rgb,wear.rgb*wear.rgb*.73,wear.a*.87);
      roughnessFactor=mix(roughnessFactor,.17,wet);
      `,
      );
  };
  return m;
}

// A padded silhouette with a pinched seam and compressed edges. Reuse the
// same three meshes across the ward and vary the folds with the transform.
export function linen(w, x, y, z, width, height, depth, color, angle = 0) {
  w.linens ??= new Map();
  const key = [width, height, depth, color].join("/");
  const cached = w.linens.get(key);
  if (cached) {
    const copy = cached.clone();
    copy.position.set(x, y, z);
    copy.rotation.y = angle;
    w.root.add(copy);
    return copy;
  }
  const geom = w.own(
    new RoundedBoxGeometry(
      width,
      height,
      depth,
      2,
      Math.min(height * 0.43, 0.077),
    ),
  );
  const { position: p, uv } = geom.attributes;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / width,
      v = p.getZ(i) / depth;
    const lift = Math.max(0, 1 - 4 * u * u) * Math.max(0, 1 - 4 * v * v);
    const fold =
      Math.sin(23 * u + Math.sin(v * 9) + x) + 0.45 * Math.sin(v * 17 - u * 7);
    p.setY(i, p.getY(i) + height * (lift * 0.21 + fold * 0.054));
    uv.setXY(i, u * width * 3 + 0.5, v * depth * 3 + p.getY(i) * 3);
  }
  // Preserve the smooth corner normals supplied by RoundedBoxGeometry.
  geom.computeBoundingSphere();
  const fabric = w.own(
    new T.MeshStandardMaterial({
      color,
      roughness: 0.96,
      normalMap: w.library.materials.plaster.normalMap ?? null,
      normalScale: new T.Vector2(0.29, 0.29),
      roughnessMap: w.library.materials.plaster.roughnessMap ?? null,
    }),
  );
  const mesh = new T.Mesh(geom, fabric);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.position.set(x, y, z);
  mesh.rotation.y = angle;
  w.linens.set(key, mesh);
  w.root.add(mesh);
  return mesh;
}

// One draw for all twenty curved portholes. The glass picks up local lights
// and the cabinet across the aisle is suggested by highlights on the drum.
export function washerGlass(w, centers) {
  const profile = [
    [0, 0.042],
    [0.085, 0.041],
    [0.18, 0.031],
    [0.225, 0.016],
    [0.246, 0],
  ];
  const geo = w.own(
    new T.LatheGeometry(
      profile.map(([r, y]) => new T.Vector2(r, y)),
      32,
    ),
  );
  const pos = geo.attributes.position,
    uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++)
    uv.setXY(i, 0.5 + pos.getX(i) * 2, 0.5 + pos.getZ(i) * 2);
  const c = document.createElement("canvas");
  c.width = c.height = 384;
  const ctx = c.getContext("2d");
  const glass = ctx.createRadialGradient(151, 161, 6, 192, 192, 199);
  for (const [r, color] of [
    [0, "#272f2d"],
    [0.64, "#192021"],
    [0.75, "#44514d"],
    [0.87, "#222825"],
    [0.95, "#aab5b0"],
    [1, "#212320"],
  ])
    glass.addColorStop(r, color);
  ctx.fillStyle = glass;
  ctx.fillRect(0, 0, 384, 384);
  ctx.translate(192, 192);
  for (let i = 0; i < 100; i++) {
    ctx.rotate(Math.PI / 50);
    ctx.fillStyle = "#111613";
    for (const y of [136, 142, 148]) ctx.fillRect(0, y, 4, 3);
  }
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.arc(0, 0, 154 + i * 3, 2.72, 4.22 + i * 0.04);
    ctx.strokeStyle = "rgba(222,231,217,.38)";
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  const map = w.own(new T.CanvasTexture(c));
  map.colorSpace = T.SRGBColorSpace;
  const mat = w.own(
    new T.MeshStandardMaterial({
      map,
      roughness: 0.19,
      metalness: 0.32,
      envMapIntensity: 1.2,
      side: T.DoubleSide,
    }),
  );
  const windows = w.own(new T.InstancedMesh(geo, mat, centers.length));
  const temp = new T.Object3D();
  centers.forEach(([x, y, z, side], i) => {
    temp.position.set(x, y, z);
    temp.rotation.z = (-side * Math.PI) / 2;
    temp.updateMatrix();
    windows.setMatrixAt(i, temp.matrix);
  });
  windows.receiveShadow = true;
  w.root.add(windows);
}
