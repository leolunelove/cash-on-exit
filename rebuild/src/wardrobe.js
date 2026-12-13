import * as T from "three";

// Fit accessories in the neutral eye frame. Inherit head rotation, including
// the sideways cant while listening, without changing the speech rig.
const band = new T.TorusGeometry(1, 0.075, 8, 32, Math.PI);
const pad = new T.SphereGeometry(1, 24, 14);
const ring = new T.TorusGeometry(1, 0.09, 6, 20);
const cuff = new T.CylinderGeometry(0.96, 1, 1, 32);
const block = new T.BoxGeometry();
export function headwear(a, site) {
  if (
    !a.head ||
    !["motel", "studio", "storage", "diner", "pool"].includes(site)
  )
    return;
  const frame = new T.Group(),
    mats = new Map();
  frame.position
    .copy(a.bones.get("face_LEye").getWorldPosition(new T.Vector3()))
    .lerp(a.bones.get("face_REye").getWorldPosition(new T.Vector3()), 0.5);
  function part(geo, col, x, y, z, w, h, d, metal = false) {
    if (!mats.has(col)) {
      const mat = new T.MeshStandardMaterial({
        color: col,
        metalness: metal ? 0.65 : 0,
        roughness: metal ? 0.38 : 0.86,
      });
      mat.userData.actorOwned = true;
      mats.set(col, mat);
    }
    const mesh = new T.Mesh(geo, mats.get(col));
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    frame.add(mesh);
    return mesh;
  }
  const coal = "#1d1b19",
    ink = "#242936",
    edge = "#75736d";
  if (site === "studio") {
    part(band, coal, 0, -0.004, -0.069, 0.099, 0.116, 0.245);
    for (const k of [-1, 1]) {
      part(pad, coal, k * 0.079, -0.012, -0.066, 0.022, 0.057, 0.053);
      part(cuff, ink, k * 0.1, -0.012, -0.066, 0.047, 0.023, 0.047).rotation.z =
        (k * Math.PI) / 2;
      part(block, edge, k * 0.099, 0.024, -0.066, 0.008, 0.048, 0.012, true);
      part(pad, edge, k * 0.112, -0.012, -0.066, 0.003, 0.021, 0.021, true);
    }
  } else if (site === "motel") {
    for (const k of [-1, 1]) {
      part(
        pad,
        "#e6c295",
        k * 0.074,
        -0.038,
        -0.061,
        0.005,
        0.006,
        0.006,
        true,
      );
      part(
        ring,
        "#e6c295",
        k * 0.075,
        -0.051,
        -0.061,
        0.014,
        0.014,
        0.013,
        true,
      ).rotation.y = k * 0.86;
    }
  } else if (site === "storage") {
    part(pad, ink, 0, 0.066, -0.086, 0.106, 0.102, 0.122);
    part(cuff, "#363940", 0, 0.067, -0.086, 0.108, 0.051, 0.125);
    part(
      block,
      "#b88d58",
      0.047,
      0.058,
      0.024,
      0.027,
      0.022,
      0.004,
    ).rotation.y = 0.54;
  } else if (site === "diner") {
    part(cuff, "#aaa48c", 0, 0.081, -0.088, 0.1, 0.065, 0.126);
    part(cuff, "#7f3728", 0, 0.062, -0.088, 0.101, 0.007, 0.127);
    part(pad, "#bab89e", 0, 0.108, -0.088, 0.098, 0.045, 0.117);
    frame.rotation.z = -0.091;
  } else {
    part(cuff, "#818e8d", 0, 0.05, -0.077, 0.092, 0.034, 0.112);
    part(cuff, "#344d66", 0, 0.05, -0.077, 0.093, 0.007, 0.113);
  }
  a.head.attach(frame);
}

// Palette and garment cut in spawn order. Preserve the base fabric's
// weave, wear and stains when applying workwear, checks and piping.
const outfits = {
  flat: ["975c4e2"],
  press: ["8690871"],
  studio: ["7959713"],
  diner: ["b69c723"],
  market: ["7383621", "9857472", "5268733", "9676581"],
  clinic: ["72a09a3", "c5bcaa3", "658d8e3", "a19da10", "7c96953"],
  motel: ["9c57462", "74898e2", "a18a740", "544b592"],
  chapel: ["5046523", "373c4a3", "52444a0", "5f595a3"],
  storage: ["ae673c1", "4e657b2", "8c77431"],
  wash: ["6278813", "6784831", "9878782"],
  pool: ["5887981", "a18f743", "5379a93"],
};
export function outfit(a, site) {
  if (a.kind !== "infected" && a.kind !== "civilian") return;
  const garment = outfits[site]?.[a.slot];
  if (garment)
    a.outfit = {
      color: new T.Color("#" + garment.slice(0, 6)),
      cut: Number(garment[6]),
    };
}
