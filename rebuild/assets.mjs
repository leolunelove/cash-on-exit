// Only independently licensed art is shared with the previous prototype.
export const assets = {
  "models/resident.glb": "people/humans/resident-male.glb",
  "models/contact.glb": "people/humans/worker-male.glb",
  "models/female.glb": "people/humans/resident-female.glb",
  "models/shotgun.glb": "weapons/shotgun.glb",
  "models/carbine.glb": "weapons/m4a1.glb",
  "models/marker.glb": "weapons/paintball.glb",
  "fonts/display.ttf": "fonts/BarlowCondensed-Bold.ttf",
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
// Human GLBs reference external skin and clothing maps; retain their relative paths.
assets["models/textures/cloth-normal-1ddfd420c3.jpg"] =
  "people/humans/textures/cloth-normal-1ddfd420c3.jpg";
assets["models/textures/cloth-normal-e7a8ed641d.jpg"] =
  "people/humans/textures/cloth-normal-e7a8ed641d.jpg";
assets["models/textures/clothes-725d65b904.jpg"] =
  "people/humans/textures/clothes-725d65b904.jpg";
assets["models/textures/clothes-93e4da762d.jpg"] =
  "people/humans/textures/clothes-93e4da762d.jpg";
assets["models/textures/clothes-d231ef7d9b.jpg"] =
  "people/humans/textures/clothes-d231ef7d9b.jpg";
assets["models/textures/eyes-fcfe42f626.jpg"] =
  "people/humans/textures/eyes-fcfe42f626.jpg";
assets["models/textures/hair-51eb594164.png"] =
  "people/humans/textures/hair-51eb594164.png";
assets["models/textures/hair-a5ab2972ca.png"] =
  "people/humans/textures/hair-a5ab2972ca.png";
assets["models/textures/hair-bbd8d9d64c.png"] =
  "people/humans/textures/hair-bbd8d9d64c.png";
assets["models/textures/skin-457abd90bf.jpg"] =
  "people/humans/textures/skin-457abd90bf.jpg";
assets["models/textures/skin-ce10f2444c.jpg"] =
  "people/humans/textures/skin-ce10f2444c.jpg";
assets["models/textures/skin-ce5b583205.jpg"] =
  "people/humans/textures/skin-ce5b583205.jpg";
assets["models/textures/skin-normal-73ac39ccee.jpg"] =
  "people/humans/textures/skin-normal-73ac39ccee.jpg";

assets["models/weapon-provenance.json"] = "weapons/SOURCES.json";
assets["models/human-license-notes.md"] =
  "people/humans/source-license-notes.md";
assets["models/skin-license.md"] = "people/humans/skin-license.md";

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
