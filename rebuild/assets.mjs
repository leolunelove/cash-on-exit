// Only independently licensed art is shared with the previous prototype.
export const assets = {
  "models/resident.glb": "people/field-04/resident.glb",
  "models/contact.glb": "people/field-04/contact.glb",
  "models/female.glb": "people/field-04/female.glb",
  "models/worker.glb": "people/field-04/worker.glb",
  "models/motion.glb": "people/field-04/motion.glb",
  "models/shotgun.glb": "weapons/shotgun.glb",
  "models/carbine.glb": "weapons/m4a1.glb",
  "fonts/OFL.txt": "fonts/OFL-BarlowCondensed.txt",
};
for (const name of [
  "whitePlasterRough01",
  "wornPlanks",
  "concreteFloorWorn001",
  "wornTileFloor",
  "wornPlasterWall",
  "damagedPlaster",
  "factoryBrick",
  "rustyPaintedMetal",
  "weatheredPeelingTimber",
  "concreteFloorDamaged01",
])
  for (const map of ["baseColor.jpg", "normal.jpg", "arm.jpg"])
    assets[`surfaces/${name}/${map}`] = `tex/${name}/${map}`;
// Photographic civilian faces, clothing and compatible licensed motion.
for (const role of ["resident", "worker", "female"])
  for (const part of ["head", "body"])
    assets[`people/${role}-${part}-infected.jpg`] =
      `people/field-04/${role}-${part}-infected.jpg`;
for (const file of ["LICENSE-Microsoft.md", "SOURCES.json", "motion-info.json"])
  assets[`people/${file}`] = `people/field-04/${file}`;
assets["models/weapon-provenance.json"] = "weapons/SOURCES.json";

// Photographic furniture and practical lights, CC0 Poly Haven.
for (const name of [
  "desk",
  "sofa",
  "rack",
  "laptop",
  "table",
  "lamp",
  "trash",
  "pendant",
  "chair",
])
  assets[`props/${name}.glb`] = `original-art/${name}.glb`;
assets["props/SOURCES.json"] = "original-art/SOURCES.json";
for (const name of ["leaking001", "leaking003", "leaking006"])
  assets[`decals/${name}.png`] = `tex/${name}.png`;

// The separately licensed DJMaesen pistol and photographed first-person rig.
for (const file of [
  "scene.gltf",
  "scene.bin",
  "textures/arms_baseColor.jpg",
  "textures/arms_normal.jpg",
  "textures/arms_metallicRoughness.jpg",
  "textures/beretta_baseColor.jpg",
  "textures/beretta_normal.jpg",
  "textures/beretta_metallicRoughness.jpg",
])
  assets[`operator/${file}`] = `rig/pistol/${file}`;

assets["people/portraits.webp"] = "people/portraits.webp";

for (const sheet of ["night-shift", "coast"])
  assets[`people/${sheet}.webp`] = `people/${sheet}.webp`;
