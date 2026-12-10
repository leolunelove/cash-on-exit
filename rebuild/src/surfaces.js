import * as THREE from "three";

// Box UVs are measured in metres. Changing a room's dimensions never stretches
// its photographed plaster, brick courses or floorboards across the whole face.
export function architecturalBox(w, h, d) {
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const uv = geometry.attributes.uv;
  const faces = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h],
  ];
  for (let face = 0; face < 6; face++) {
    for (let vertex = 0; vertex < 4; vertex++) {
      const i = face * 4 + vertex;
      uv.setXY(i, uv.getX(i) * faces[face][0], uv.getY(i) * faces[face][1]);
    }
  }
  return geometry;
}
