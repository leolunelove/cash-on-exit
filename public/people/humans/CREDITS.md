# Quarantine human assets

These four civilian characters are fitted derivatives of CC0 MakeHuman data. They are game-resolution models with detailed texture maps, a shared 53-bone skeleton, twelve motion clips and seven facial morphs. They are not scans of named people.

## Geometry, rig, face targets, garments, hair and animation

Source: MakeHuman community system assets, processed into generated asset files by Kasper Olesen's CharacterCreator project:

- https://github.com/kblood/CharacterCreator/tree/master/output
- https://github.com/kblood/CharacterCreator/blob/master/LICENSE-NOTES.md
- https://github.com/makehumancommunity/makehuman/blob/master/LICENSE.md

CharacterCreator's asset declaration, verified 28 November 2026, releases the generated body/hair/garment GLBs, morph data, textures and baked animation clips used here as **CC0-1.0**. Its application and build code is GPL; no application code from that project is bundled or copied into Quarantine. Quarantine's fitting/export script was authored for this game from its own earlier Siltwake export work.

Source files used: `base_body_anim.glb`, `clothing_jacket.glb`, `clothing_jeans.glb`, `clothing_boots.glb`, `clothing_shirt.glb`, `clothing_hoodie.glb`, `clothing_tshirt.glb`, `hair_short02.glb`, `hair_short04.glb`, `hair_ponytail01.glb`.

The underlying system assets include MakeHuman's `game_engine` rig; high-poly eyes, lightblue eye texture, eyebrow001, eyelashes01, teeth_base and tongue01; short02, short04 and ponytail01 hair; male_casualsuit04 shirt/jeans, male_casualsuit03 shirt, male_casualsuit05 jacket and shoes03 footwear. The hoodie combines the CC0 male_casualsuit02 sweater with CharacterCreator's own generated hood. The source licensing notes accompany this directory as `source-license-notes.md`.

## Skin textures

MakeHuman skin textures supplied through Humanforge's CC0 asset collection:

- https://github.com/abdulrehman043/humanforge/tree/main/assets/human/skins
- https://github.com/abdulrehman043/humanforge/blob/main/LICENSE.ASSETS.md

Used source textures: `middleage_caucasian_male_2k.webp`, `middleage_african_male_2k.webp`, `middleage_caucasian_female_2k.webp`, `young_asian_male_2k.webp`. The asset license is included as `skin-license.md`.

## Quarantine fitting

Four adult civilian variants have separately baked body/face shapes and garment fitting; neutral skin colour factors; clothing colour grades and trim masks; compacted geometry; external shared texture atlases; a restrained speech deformation; normalized adult height and ground position. These derivative asset data are also released as **CC0-1.0**. CharacterCreator's twelve CC0 clips are retained under their original names; `fall` is a falling motion, not an authored death performance. In-game gaze, speech timing, reactions and weapon handling are controlled separately by Quarantine.

The geometry uses four independent skinned material slots: Skin, Eyes, Hair and Clothes. Hair uses alpha masking, eyes have their own surface material, and all texture paths are local. Source and packaged SHA-256 hashes are recorded in `asset-provenance.json`.
