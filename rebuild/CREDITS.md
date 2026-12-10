# Cash on Exit — original rebuild

The runtime, state and ammunition systems, movement, bodycam shader, collision, door mechanics, AI navigation, contract flow, maps, architectural dressing, first-person arm posing, interface and synthesized audio in this directory are newly written for Cash on Exit. No Quarantine runtime modules, shaders, original building, baked light maps or creature assets are imported.

The following independently licensed assets are reused from the earlier prototype. These remain third-party art, not exclusive Cash on Exit assets. Their existing preparation/normalization is retained; the new runtime handles loading, animation and presentation independently.

## Characters — CC0 1.0

MakeHuman system assets and CharacterCreator generated output by Kasper Olesen / kblood. Generated data has separate CC0 terms from the CharacterCreator application's GPL code. No application source is bundled. Skin photographs: MakeHuman assets distributed in Humanforge's CC0 skin collection. Packaged models: resident-male, resident-female and worker-male. Previous fitting, clothing and GLB preparation are retained.

- https://github.com/kblood/CharacterCreator/tree/master/output
- https://github.com/kblood/CharacterCreator/blob/master/LICENSE-NOTES.md
- https://github.com/abdulrehman043/humanforge/blob/main/LICENSE.ASSETS.md
- https://creativecommons.org/publicdomain/zero/1.0/

## Weapons — CC BY 4.0

- **Animated pistol**, DJMaesen / bumstrum: https://sketchfab.com/3d-models/animated-pistol-bd896167e7ca44f19597d3afe6a8d83f. The separately licensed Beretta, skinned photographed arms and authored fire/reload timeline are reused, with a newly written playback controller and IK. No inherited viewmodel code is imported.
- **M4A1**, Firewarden3D / Firewarden: https://sketchfab.com/3d-models/m4a1-40d8ef818c7549a896371cbb1f64fec6
- **Remington 870 (PBR|GR)**, tris09 / tris.blend, through Cransh / ccransh's FPS Arms Remington derivative: https://sketchfab.com/3d-models/remington-870-pbrgr-26e37df4c38c4e8a9da8adeb4b66bff6 and https://sketchfab.com/3d-models/fps-arms-remington-shotgun-e68ef617fe8a48cca8610d016ffd5881
- **Paintball Marker Spyder MR 100**, olgasardykova: https://sketchfab.com/3d-models/paintball-marker-spyder-mr-100-f1d0ead2296b4f16b8d3f957c16ac8d2

License: https://creativecommons.org/licenses/by/4.0/

The carbine and shotgun derive from public copies in cktang88/3d-fps. The previous prototype extracted their guns, preserved mapped materials and normalized scale/direction. Those modified model files, including their part pivots, are reused here. The marker public copy was distributed through Objaverse with its individual CC BY license. Models are independently rescaled/reoriented at load time by this rebuild. Field Build 02 replaces the initial CC0 human arm extraction with the separately credited DJMaesen photographed first-person arm mesh. The pistol uses the artist’s original authored timeline; long guns use newly written arm IK with independent skeletons and the models’ GripL/GripR sockets. The inherited game’s handling, framing and animation-controller code is not reused.

## Surface photographs — CC0

Poly Haven: **Worn Planks** and **Worn Tile Floor**, Dimitrios Savva; **White Plaster Rough 01**, Rob Tuytel; **Concrete Floor Worn 001**, Dimitrios Savva and Rico Cilliers. The full-resolution JPEG copies prepared for the previous prototype are reused; original maps remain under CC0. The corresponding originals are listed in the parent CREDITS.md catalogue. Source map names are preserved in assets/surfaces/. Field Build 02 also includes the already credited Worn Plaster Wall, Damaged Plaster, Factory Brick, Rusty Painted Metal, Weathered Peeling Timber and Concrete Floor Damaged 01 surfaces, and ambientCG leaking001/003/006 decals from the prior texture set, under their existing CC0 terms.

## Font

Barlow Condensed Bold, Barlow Project Authors, copyright 2017. SIL Open Font License 1.1, copied to assets/fonts/OFL.txt. https://github.com/jpt/barlow

## Runtime library

Three.js 0.186.1 and official addons, MIT, Three.js authors. Its license is included as THREE-LICENSE.txt in production builds. Vite is development tooling; no Vite runtime is shipped.

Meshoptimizer decoder (Arseny Kapoulkine), MIT, distributed through Three.js addons. Its copyright and license notice remain in the bundled decoder.

## Field Build 02 furniture and lights — CC0

The following Poly Haven source models are packed with Meshoptimizer gltfpack 1.3.0 (-cc -kn -km), retaining the authored UVs and PBR JPEG maps. They remain third-party CC0 art. Source URLs, authors, resolutions, source checksums and packaged SHA-256 hashes are recorded in assets/props/SOURCES.json. No source building or preassembled room is imported; layouts and architecture are authored for Cash on Exit.

| Model | Artist | Source |
| --- | --- | --- |
| Metal Office Desk | Ulan Cabanilla | https://polyhaven.com/a/metal_office_desk |
| Sofa 02 | Kirill Sannikov | https://polyhaven.com/a/sofa_02 |
| Worn Metal Rack | Luca B | https://polyhaven.com/a/worn_metal_rack |
| Classic Laptop | Arrangemonk | https://polyhaven.com/a/classic_laptop |
| Wooden Table 02 | Serhii Khromov | https://polyhaven.com/a/wooden_table_02 |
| Industrial Pipe Lamp | Mateusz Sadek | https://polyhaven.com/a/industrial_pipe_lamp |
| Trashbag | Benny Weimer | https://polyhaven.com/a/trashbag |
| Modern Ceiling Lamp 01 | James Ray Cock | https://polyhaven.com/a/modern_ceiling_lamp_01 |
| School Chair 01 | Ethan Place | https://polyhaven.com/a/SchoolChair_01 |

License: https://polyhaven.com/license and https://creativecommons.org/publicdomain/zero/1.0/.
