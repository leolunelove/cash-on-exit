import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
export class Library {
  constructor() {
    this.loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    this.models = {};
    this.materials = {};
    this.progress = () => {};
  }
  async load() {
    let count = 0;
    const names = [
      "resident",
      "female",
      "contact",
      "shotgun",
      "carbine",
      "marker",
      "revolver",
    ];
    await Promise.all(
      names.map(async (name) => {
        const g = await this.loader.loadAsync(
          new URL(`assets/models/${name}.glb`, document.baseURI).href,
        );
        g.scene.traverse((n) => {
          if (n.isMesh) {
            n.castShadow = true;
            n.receiveShadow = true;
            if (n.material) {
              for (const m of [].concat(n.material)) {
                m.envMapIntensity = 0.6;
                if (m.roughness !== undefined)
                  m.roughness = Math.max(0.35, m.roughness);
              }
            }
          }
        });
        this.models[name] = g;
        this.progress(++count / names.length);
      }),
    );
  }
  async surfaces() {
    const loader = new THREE.TextureLoader();
    for (const [id, name, tint] of [
      ["plaster", "whitePlasterRough01", "#b7b8aa"],
      ["wood", "wornPlanks", "#8e7e62"],
      ["concrete", "concreteFloorWorn001", "#999c92"],
      ["tile", "wornTileFloor", "#a0aa9d"],
    ]) {
      const maps = await Promise.all(
        ["baseColor.jpg", "normal.jpg", "arm.jpg"].map((file) =>
          loader.loadAsync(
            new URL(`assets/surfaces/${name}/${file}`, document.baseURI).href,
          ),
        ),
      );
      maps.forEach((t) => {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(0.5, 0.5);
        t.anisotropy = 4;
      });
      maps[0].colorSpace = THREE.SRGBColorSpace;
      this.materials[id] = new THREE.MeshStandardMaterial({
        map: maps[0],
        normalMap: maps[1],
        normalScale: new THREE.Vector2(0.5, 0.5),
        roughnessMap: maps[2],
        roughness: 0.95,
        color: tint,
      });
    }
  }
}
