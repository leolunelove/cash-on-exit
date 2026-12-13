import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
const imageFile = (file) =>
  import.meta.env.PROD ? file.replace(/\.(jpg|png)$/, ".webp") : file;
export class Library {
  constructor() {
    this.loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    this.models = {};
    this.materials = {};
    this.progress = () => {};
    this.loaded = 0;
    this.props = {};
    this.decals = {};
  }
  ready() {
    // 1 operator, 7 models, 3 portrait atlases, 6 variants, motion info, 10 materials, 9 props, 3 decals.
    this.progress(++this.loaded / 40);
  }
  async load() {
    const names = [
      "resident",
      "female",
      "contact",
      "worker",
      "motion",
      "shotgun",
      "carbine",
    ];
    this.operator = await this.loader.loadAsync(
      new URL("assets/operator/scene.gltf", document.baseURI).href,
    );
    this.ready();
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
                const face = m.name === "Face";
                m.envMapIntensity = face ? 0.35 : 0.65;
                if (face) m.normalScale?.set(0.65, 0.65);
                if (m.name === "Hair") {
                  m.alphaTest = 0.42;
                  m.transparent = false;
                  m.depthWrite = true;
                  m.side = THREE.DoubleSide;
                }
                if (m.roughness !== undefined)
                  m.roughness = Math.max(0.12, m.roughness);
              }
            }
          }
        });
        this.models[name] = g;
        this.ready();
      }),
    );
    this.infected = {};
    const textureLoader = new THREE.TextureLoader();
    [this.portraits, this.shift, this.coast] = await Promise.all(
      ["portraits", "night-shift", "coast"].map(async (file) => {
        const texture = await textureLoader.loadAsync(
          new URL(`assets/people/${file}.webp`, document.baseURI).href,
        );
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.flipY = false;
        texture.anisotropy = 4;
        this.ready();
        return texture;
      }),
    );
    await Promise.all(
      ["resident", "worker", "female"].map(async (role) => {
        this.infected[role] = {};
        for (const part of ["head", "body"]) {
          const map = await textureLoader.loadAsync(
            new URL(
              imageFile(`assets/people/${role}-${part}-infected.jpg`),
              document.baseURI,
            ).href,
          );
          map.colorSpace = THREE.SRGBColorSpace;
          map.flipY = false;
          // Meshoptimizer quantizes UVs and restores them with a texture transform.
          // Replacement maps must retain that transform as well as the UV channel.
          let original;
          this.models[role].scene.traverse((n) => {
            if (n.isMesh)
              for (const m of [].concat(n.material))
                if (m.name === (part === "head" ? "Face" : "Fabric"))
                  original = m.map;
          });
          if (original) {
            map.offset.copy(original.offset);
            map.repeat.copy(original.repeat);
            map.center.copy(original.center);
            map.rotation = original.rotation;
            map.channel = original.channel;
            map.matrix.copy(original.matrix);
            map.matrixAutoUpdate = original.matrixAutoUpdate;
          }
          map.anisotropy = 8;
          this.infected[role][part] = map;
          this.ready();
        }
      }),
    );
    this.motionInfo = await fetch(
      new URL("assets/people/motion-info.json", document.baseURI),
    ).then((r) => r.json());
    this.ready();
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
              new URL(
                imageFile(`assets/surfaces/${name}/${file}`),
                document.baseURI,
              ).href,
            ),
          ),
        );
        this.ready();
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
        this.ready();
      }),
    );
    await Promise.all(
      ["leaking001", "leaking003", "leaking006"].map(async (name) => {
        const texture = await loader.loadAsync(
          new URL(imageFile(`assets/decals/${name}.png`), document.baseURI)
            .href,
        );
        texture.colorSpace = THREE.SRGBColorSpace;
        this.decals[name] = texture;
        this.ready();
      }),
    );
  }
}
