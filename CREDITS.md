# Cash on Exit — original rebuild

The runtime, state and ammunition systems, movement, bodycam shader, collision, door mechanics, AI navigation, contract flow, maps, architectural dressing, first-person arm posing, interface and synthesized audio are newly written for Cash on Exit. No Quarantine runtime modules, shaders, original building, baked light maps or creature assets are imported.

The following independently licensed assets are reused from the earlier prototype. These remain third-party art, not exclusive Cash on Exit assets. Their existing preparation/normalization is retained; the new runtime handles loading, animation and presentation independently.

## Characters and source motion — MIT

**Microsoft Rocketbox Avatar Library**, Microsoft / Rocketbox / Havok and the contributors credited in its upstream repository. Field Build 04 replaces the previous MakeHuman-derived people with Male_Adult_02 (resident), Male_Adult_08 (caretaker), Male_Adult_04 (worker) and Female_Adult_01. Original 2K head photographs, clothing maps, normal and specular maps, skeletal art and selected facial blendshapes are retained through a new FBX-to-GLB conversion. These are licensed third-party characters, not custom scans or exclusive game assets.

- Source: https://github.com/microsoft/Microsoft-Rocketbox
- Pinned revision: `0943055db6ec570bcef9f2c8b41c9e5467c808f9`
- License: https://github.com/microsoft/Microsoft-Rocketbox/blob/master/LICENSE.md
- Upstream MIT copyright and permission notice: `assets/people/LICENSE-Microsoft.md`
- Source file URLs, Git blob IDs, SHA-256 checksums and modifications: `assets/people/SOURCES.json`

Eleven compatible source motions are retargeted to a shared canonical skeleton: neutral and female idle/walk, breathing/listening, talking, nervous idle, cough, slow walk, bruised walk and unsteady walk. Horizontal root motion is removed; the new runtime drives collision-safe movement and matches playback to travel speed. Body proportions remain those of each character. The game's facial performance, gaze, personal space, weapon-threat response, attack wind-up, hit reactions and grounded collapse logic are newly authored. The collapse is a procedural animation, not a physics ragdoll. Infected faces and fabric maps are modified versions of the same human art, with localized bruising, dried marks, desaturation and soiling.

## Weapons — CC BY 4.0

- **Animated pistol**, DJMaesen / bumstrum: https://sketchfab.com/3d-models/animated-pistol-bd896167e7ca44f19597d3afe6a8d83f. The separately licensed Beretta, skinned photographed arms and authored fire/reload timeline are reused, with a newly written playback controller and IK. No inherited viewmodel code is imported.
- **M4A1**, Firewarden3D / Firewarden: https://sketchfab.com/3d-models/m4a1-40d8ef818c7549a896371cbb1f64fec6
- **Remington 870 (PBR|GR)**, tris09 / tris.blend, through Cransh / ccransh's FPS Arms Remington derivative: https://sketchfab.com/3d-models/remington-870-pbrgr-26e37df4c38c4e8a9da8adeb4b66bff6 and https://sketchfab.com/3d-models/fps-arms-remington-shotgun-e68ef617fe8a48cca8610d016ffd5881
- **Paintball Marker Spyder MR 100**, olgasardykova: https://sketchfab.com/3d-models/paintball-marker-spyder-mr-100-f1d0ead2296b4f16b8d3f957c16ac8d2

License: https://creativecommons.org/licenses/by/4.0/

The carbine and shotgun derive from public copies in cktang88/3d-fps. The previous prototype extracted their guns, preserved mapped materials and normalized scale/direction. Those modified model files, including their part pivots, are reused here. The marker public copy was distributed through Objaverse with its individual CC BY license. Models are independently rescaled/reoriented at load time by this rebuild. Field Build 02 replaces the initial CC0 human arm extraction with the separately credited DJMaesen photographed first-person arm mesh. The pistol uses the artist’s original authored timeline; long guns use newly written arm IK with independent skeletons and the models’ GripL/GripR sockets. The inherited game’s handling, framing and animation-controller code is not reused.

## Surface photographs — CC0

Poly Haven: **Worn Planks** and **Worn Tile Floor**, Dimitrios Savva; **White Plaster Rough 01**, Rob Tuytel; **Concrete Floor Worn 001**, Dimitrios Savva and Rico Cilliers. The full-resolution JPEG copies prepared for the previous prototype are reused; original maps remain under CC0. The original catalogue is preserved in the source archive. Source map names are preserved in assets/surfaces/. Field Build 02 also includes the already credited Worn Plaster Wall, Damaged Plaster, Factory Brick, Rusty Painted Metal, Weathered Peeling Timber and Concrete Floor Damaged 01 surfaces, and ambientCG leaking001/003/006 decals from the prior texture set, under their existing CC0 terms.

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


## Field Build 05 sound design

The wordless character syllables and infected sound palette are original procedural PCM synthesis in `src/sound-design.js`. They use no recorded voices, speech synthesis services or samples from Animal Crossing, Undertale or another game. Text, facial shapes and sound share the `Utterance` timeline.


## Field Build 07 throwable distractions

Bottle, tin, steel fitting and shard geometry and fictional label artwork are original code-authored assets in `distraction-art.js`. The metal normal map is the existing credited Poly Haven surface. Pick-up, hold, throw and placement are new procedural animation over the separately licensed, credited DJMaesen photographed operator rig. Glass, hollow-metal and fitting impacts use original procedural PCM in `sound-design.js`; no new third-party sound recordings are included.

## Field Build 08

Original title composition generated with OpenAI image generation for Cash on Exit. Custom vector lettering, grain mask and interface code. The production packer uses Sharp to convert the credited source textures to WebP, with reduced dimensions on large images. Geometry, rigging, motion and attribution are retained. Checksums in the source manifests refer to the inputs before web compression. The source texture catalogue is preserved in public/CREDITS.md for attribution.

## Field Build 09

Updated procedural animation and retargeting use the credited DJMaesen glove poses and the existing equipment models. The handling sounds, room reflections and sensor effects are generated in code.

## Field Build 10

Hit volumes, gesture response, the constrained body simulation, door dynamics, debris, synthesized ambience and local bot matches are original game code. All character and equipment artwork retains the licenses above.

## Field Build 11

Northway Market, the fictional packaging designs, the infection material effects and the procedural balance and bracing animations were created for Cash on Exit. The store uses the shared architectural materials and props credited above. The infection effects use the existing licensed human rigs and textures.

## Field Build 12

The Wick House, Rinse, St Anne, Rowe Print, Dispatch, Pump Room and Relay 9 layouts, fixtures, signs, dressing and material effects were built for Cash on Exit with the existing credited props and photographed materials. Relay 9 is an original signal station.

## Field Build 13

The glove poses adapt the credited operator rig. The stereo shot sounds, light and smoke effects are procedural and original to Cash on Exit.

## Field Build 14

The floor wear masks, packaging artwork, washer drums and fabric shapes were created for Cash on Exit. Surface shading uses the existing credited material library.

## Field Build 15

New in-engine artwork includes original coastal prints, screen static, ward dividers, appliance and paper details, storefront and cargo fittings, basket and trolley geometry. These use the existing credited surface library and original procedural materials. The additional spatial ambience and equipment sounds are synthesised locally. No new external artwork, recordings or model downloads were introduced.

## Field Build 16

The five street approaches, lettering, van details, spectacles, rain and exterior lighting were built for Cash on Exit using the existing credited material library. The portrait shading, garment masks and performance layers adapt the credited character rigs. The extended sleeves, finger poses and hand contact adaptations use DJMaesen’s credited operator model. No new third-party models, textures or audio files were added.

## Field Build 17

The nine fictional adult portraits in `public/people/portraits.webp` were generated for this project using OpenAI’s built-in image generation tool. The portrait textures are fitted to skin in the neutral pose. The character geometry is derived from the four MIT-licensed Rocketbox bases credited above. The new runtime reshapes the head, hair and torso, adds curved surface detail, transfers skeletal weights and facial expressions, and fits workwear to each contact. These characters retain the underlying rigs and are not new photogrammetry scans.

The moving van, door glazing, return sequence, case animation and sound cues were created for this game.

## Field Build 18

The barrier faces use new cuts of the credited weathered timber, with procedural rust and nail marks. The van fittings, glass treatment, room details, lamp projection and floor reflections were built in code. Movement and impact cues use the existing audio library.

## Field Build 19

The six new addresses, menu camera sequence, visor, headlight, fabric response and impact effects use original code and the credited character, prop, audio and material libraries. The menu renders in real time.

## Field Build 20

OpenAI image generation supplied original fictional adult portraits and location photographs on the night-shift and coast texture sheets. In-game characters use the existing credited rigs, fitted meshes, hand-placed facial landmarks, cloth shaders and accessories. The wings, entrances, objects and local incidents were built for Cash on Exit using the existing material and sound libraries.
