import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
export class Library {
  constructor() {
    this.loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    this.models = {};
    this.materials = {};
    this.progress = () => {};
    this.props = {};
    this.decals = {};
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
    ];
    this.operator = await this.loader.loadAsync(
      new URL("assets/operator/scene.gltf", document.baseURI).href,
    );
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
                m.envMapIntensity = m.name === "Skin" ? 0.35 : 0.8;
                if (m.name === "Skin") {
                  m.roughness = 0.6;
                  m.normalScale?.set(0.6, 0.6);
                }
                if (m.roughness !== undefined)
                  m.roughness = Math.max(0.12, m.roughness);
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
    await Promise.all(
      [
        ["plaster", "whitePlasterRough01", "#e0dcd2", 0.32],
        ["worn", "wornPlasterWall", "#d4cdc0", 0.45],
        ["damaged", "damagedPlaster", "#c5bbaa", 0.6],
        ["brick", "factoryBrick", "#b7a897", 0.65],
        ["wood", "wornPlanks", "#cabba6", 0.4],
        ["timber", "weatheredPeelingTimber", "#b2ab9f", 0.4],
        ["metal", "rustyPaintedMetal", "#a9aaa4", 0.35],
        ["concrete", "concreteFloorWorn001", "#b6b2a9", 0.35],
        ["damagedFloor", "concreteFloorDamaged01", "#c0b8aa", 0.55],
        ["tile", "wornTileFloor", "#c8c3b5", 0.4],
      ].map(async ([id, name, tint, normal]) => {
        const maps = await Promise.all(
          ["baseColor.jpg", "normal.jpg", "arm.jpg"].map((file) =>
            loader.loadAsync(
              new URL(`assets/surfaces/${name}/${file}`, document.baseURI).href,
            ),
          ),
        );
        maps.forEach((t) => {
          t.wrapS = t.wrapT = THREE.RepeatWrapping;
          t.repeat.set(0.5, 0.5); // Two physical metres per photographed tile.
          t.anisotropy = 8;
        });
        maps[0].colorSpace = THREE.SRGBColorSpace;
        this.materials[id] = new THREE.MeshStandardMaterial({
          map: maps[0],
          normalMap: maps[1],
          normalScale: new THREE.Vector2(normal, normal),
          aoMap: maps[2],
          aoMapIntensity: 0.75,
          roughnessMap: maps[2],
          roughness: 0.95,
          metalnessMap: id === "metal" ? maps[2] : null,
          metalness: id === "metal" ? 0.55 : 0,
          color: tint,
        });
      }),
    );
    await Promise.all(
      [
        "desk",
        "sofa",
        "rack",
        "laptop",
        "table",
        "lamp",
        "trash",
        "pendant",
        "chair",
      ].map(async (name) => {
        const gltf = await this.loader.loadAsync(
          new URL(`assets/props/${name}.glb`, document.baseURI).href,
        );
        gltf.scene.traverse((n) => {
          if (!n.isMesh) return;
          n.castShadow = n.receiveShadow = true;
          for (const material of [].concat(n.material)) {
            material.envMapIntensity = 0.8;
            for (const slot of [
              "map",
              "normalMap",
              "roughnessMap",
              "metalnessMap",
              "aoMap",
            ]) {
              if (material[slot]) material[slot].anisotropy = 8;
            }
          }
        });
        this.props[name] = gltf.scene;
      }),
    );
    await Promise.all(
      ["leaking001", "leaking003", "leaking006"].map(async (name) => {
        const texture = await loader.loadAsync(
          new URL(`assets/decals/${name}.png`, document.baseURI).href,
        );
        texture.colorSpace = THREE.SRGBColorSpace;
        this.decals[name] = texture;
      }),
    );
  }
}
