import * as THREE from "three";
export class DistractionArt {
  constructor(library) {
    this.materials = {
      glass: new THREE.MeshPhysicalMaterial({
        color: "#4c3517",
        roughness: 0.24,
        metalness: 0.05,
        transparent: true,
        opacity: 0.82,
        clearcoat: 0.8,
        envMapIntensity: 1.3,
      }),
      metal: new THREE.MeshStandardMaterial({
        color: "#797d76",
        roughness: 0.46,
        metalness: 0.83,
        normalMap: library.materials.metal?.normalMap ?? null,
        normalScale: new THREE.Vector2(0.13, 0.13),
      }),
      dark: new THREE.MeshStandardMaterial({
        color: "#393c37",
        roughness: 0.7,
        metalness: 0.5,
      }),
    };
    if (typeof document !== "undefined") {
      const c = document.createElement("canvas");
      c.width = 512;
      c.height = 256;
      const x = c.getContext("2d");
      x.fillStyle = "#a19b7a";
      x.fillRect(0, 0, 512, 256);
      // Worn printed stock, in metres on the model, with original fictional branding.
      for (let i = 0; i < 2600; i++) {
        const n = (i * 71) % 512,
          m = (i * 131) % 256;
        x.fillStyle = i % 3 ? "#544e3833" : "#dbd1a65a";
        x.fillRect(n, m, 1 + (i % 7), 1 + (i % 3));
      }
      x.fillStyle = "#343c32";
      x.fillRect(0, 30, 512, 7);
      x.fillRect(0, 218, 512, 5);
      x.font = "bold 40px Georgia";
      x.textAlign = "center";
      x.fillText("ASH / STANDARD", 256, 100);
      x.font = "20px monospace";
      x.fillText("RETURNABLE  ·  330 ml", 256, 148);
      x.font = "14px monospace";
      x.fillText("LOT 04 / EMPTY CONTAINER", 256, 185);
      const map = new THREE.CanvasTexture(c);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 4;
      this.materials.label = new THREE.MeshStandardMaterial({
        map,
        roughness: 0.92,
        color: "#d0c9a6",
      });
    } else this.materials.label = this.materials.dark;
    this.templates = {
      bottle: this.bottle(),
      can: this.can(),
      nut: this.nut(),
    };
  }
  mesh(g, m, parent, x = 0, y = 0, z = 0) {
    const n = new THREE.Mesh(g, this.materials[m]);
    n.position.set(x, y, z);
    n.castShadow = true;
    n.receiveShadow = true;
    parent.add(n);
    return n;
  }
  bottle() {
    const g = new THREE.Group(),
      profile = [
        [0, -0.128],
        [0.025, -0.128],
        [0.033, -0.12],
        [0.034, -0.104],
        [0.034, 0.02],
        [0.03, 0.046],
        [0.016, 0.075],
        [0.014, 0.112],
        [0.017, 0.115],
        [0.017, 0.126],
        [0.011, 0.128],
        [0.009, 0.12],
      ];
    this.mesh(
      new THREE.LatheGeometry(
        profile.map((p) => new THREE.Vector2(...p)),
        32,
      ),
      "glass",
      g,
    );
    this.mesh(
      new THREE.CylinderGeometry(0.0347, 0.0347, 0.096, 32, 1, true),
      "label",
      g,
      0,
      -0.047,
      0,
    );
    this.mesh(
      new THREE.TorusGeometry(0.014, 0.003, 8, 24),
      "glass",
      g,
      0,
      0.119,
      0,
    ).rotation.x = Math.PI / 2;
    this.mesh(
      new THREE.CylinderGeometry(0.024, 0.024, 0.003, 24),
      "dark",
      g,
      0,
      -0.125,
      0,
    );
    return g;
  }
  can() {
    const g = new THREE.Group();
    this.mesh(new THREE.CylinderGeometry(0.034, 0.032, 0.118, 32), "metal", g);
    for (const y of [-0.057, 0.057])
      this.mesh(
        new THREE.TorusGeometry(0.033, 0.0025, 6, 32),
        "metal",
        g,
        0,
        y,
        0,
      ).rotation.x = Math.PI / 2;
    for (let i = 0; i < 7; i++)
      this.mesh(
        new THREE.TorusGeometry(0.033, 0.0008, 4, 32),
        "dark",
        g,
        0,
        -0.042 + i * 0.014,
        0,
      ).rotation.x = Math.PI / 2;
    this.mesh(
      new THREE.CylinderGeometry(0.031, 0.031, 0.0015, 24),
      "dark",
      g,
      0,
      0.059,
      0,
    );
    const tab = this.mesh(
      new THREE.TorusGeometry(0.008, 0.002, 5, 12),
      "metal",
      g,
      0.008,
      0.062,
      0,
    );
    tab.rotation.x = Math.PI / 2;
    tab.scale.x = 0.6;
    return g;
  }
  nut() {
    const g = new THREE.Group(),
      shape = new THREE.Shape(),
      hole = new THREE.Path();
    for (let i = 0; i <= 6; i++) {
      const a = (i * Math.PI) / 3;
      if (i) shape.lineTo(Math.cos(a) * 0.034, Math.sin(a) * 0.034);
      else shape.moveTo(0.034, 0);
    }
    hole.absarc(0, 0, 0.016, 0, Math.PI * 2, true);
    shape.holes.push(hole);
    const n = this.mesh(
      new THREE.ExtrudeGeometry(shape, {
        depth: 0.025,
        bevelEnabled: true,
        bevelSize: 0.002,
        bevelThickness: 0.002,
        bevelSegments: 2,
        steps: 1,
        curveSegments: 24,
      }),
      "metal",
      g,
    );
    n.rotation.x = Math.PI / 2;
    n.position.y = 0.0125;
    for (let i = 0; i < 4; i++)
      this.mesh(
        new THREE.TorusGeometry(0.016, 0.001, 4, 24),
        "dark",
        g,
        0,
        -0.009 + i * 0.006,
        0,
      ).rotation.x = Math.PI / 2;
    return g;
  }
  make(kind) {
    return this.templates[kind].clone(true);
  }
}
