# Quarantine weapon sources / Build 15

The following locally bundled models replace the earlier constructed field and training weapon stand-ins. Each is licensed [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/); attribution and the license remain applicable to these modified copies.

| Packaged file | Original model and author |
| --- | --- |
| `weapons/m4a1.glb` | [M4A1](https://sketchfab.com/3d-models/m4a1-40d8ef818c7549a896371cbb1f64fec6) by **Firewarden3D / Firewarden**. |
| `weapons/mp5a5.glb` | [MP5 Submachine Gun](https://sketchfab.com/3d-models/mp5-submachine-gun-a73b61932a0e4eecb5db5c63c158aa24) by **Rotuma**. |
| `weapons/shotgun.glb` | [Remington 870 (PBR\|GR)](https://sketchfab.com/3d-models/remington-870-pbrgr-26e37df4c38c4e8a9da8adeb4b66bff6) by **tris09 / tris.blend**, through [FPS Arms remington (shotgun)](https://sketchfab.com/3d-models/fps-arms-remington-shotgun-e68ef617fe8a48cca8610d016ffd5881) by **Cransh / ccransh**. |
| `weapons/m24.glb` | [M24 Bounty Hunter Sniper Rifle](https://sketchfab.com/3d-models/m24-bounty-hunter-sniper-rifle-d40e74e2259549f5b025807163f1028c) by **Naudaff3D**. |
| `weapons/revolver.glb` | [High Caliber Revolver](https://sketchfab.com/3d-models/high-caliber-revolver-038416d7fb2649e2833d5989b47885db) by **Comrade1280**. |
| `weapons/paintball.glb` | [Paintball Marker Spyder MR 100](https://sketchfab.com/3d-models/paintball-marker-spyder-mr-100-f1d0ead2296b4f16b8d3f957c16ac8d2) by **olgasardykova**. |

The M4, MP5, 870 and M24 were obtained from the credited public derivatives in [cktang88/3d-fps](https://github.com/cktang88/3d-fps/tree/main/public/assets/models/fp). That project describes geometry simplification, posing, part separation, baked occlusion and WebP texture conversion. Quarantine extracts the guns without their source arm scene, skin or animation clips, preserves the authored surface maps, and normalizes scale, forward direction, grip origin and named sockets. The M4 platform supplies the carbine and burst-rifle stages. The marksman variant combines the same Firewarden3D M4 body with the scope, scope hardware and glass from Naudaff3D's M24 asset; both attributions apply. Contract equipment and the held/opponent weapons in Paintball, Airsoft Gun Game and Kill House use this shared asset library.

The marker and revolver files were redistributed through the [Allen Institute for AI Objaverse dataset](https://huggingface.co/datasets/allenai/objaverse). Their individual original model licenses were verified separately from the dataset license. Quarantine preserves their PBR maps and component geometry, normalizes their transforms and adds interaction sockets. The marker's actual lid triangles and the M24's actual bolt and magazine triangles were separated into moving assemblies, preserving their UVs and closed appearance. Marker solid surfaces render opaque while the supplied label decals retain their alpha blending. Revolver component pivots and cartridge geometry are retained for handling.

The original **DJMaesen animated pistol and arms** keep the CC BY 4.0 attribution in the main CREDITS.md. The pistol model and its existing native handling are preserved. The same textured arm geometry is retargeted to the new grips and actions using original Quarantine adaptation code; staged reloads, hand targets, consumable props and additional handling cues are authored for this demo. No Fab animation-library data, new motion-capture clips or external sound recordings were added for these weapons.

`weapons/SOURCES.json` records original pages, license URLs, public mirrors, normalization details, part pivots and SHA-256 hashes of the packaged models. Most supplied weapon maps are 1024px; selected M24 detail maps are 512px. These are detailed game assets rendered through the existing body-camera lighting pipeline, not a claim of photographic output in every scene.
