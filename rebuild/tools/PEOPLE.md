# Character art preparation

The game ships licensed Microsoft Rocketbox art and a shared retargeted motion bank, credited in ../CREDITS.md. Source files and converted-file checksums are listed in public/people/field-04/SOURCES.json.

Use a separate working directory for the original FBX and TGA files. These large working sources are not required to run or build the game. The runtime and the packaged source include the prepared GLBs and maps.

1. Run `python3 rebuild/tools/fetch-people.py /path/to/workdir` to fetch the pinned source tree and verify every file against its official Git blob SHA.
2. Run `python3 rebuild/tools/prepare-people-textures.py /path/to/workdir` with Pillow and NumPy available. It prepares colour, tangent normal, roughness and localized infected maps in workdir/prepared.
3. Run Blender 4.5 in background with `--python rebuild/tools/convert-people.py -- /path/to/workdir /path/to/raw-output` to convert the characters and retarget the source motion. Bone translations and scale are excluded from the shared bank except for hip bob, so each character retains its authored proportions.
4. Pack each GLB with the project's pinned gltfpack: `node node_modules/gltfpack/cli.js -i raw.glb -o prepared.glb -cc -kn -km -ke -ac`. Copy the six role-head/body-infected JPEGs from workdir/prepared to public/people/field-04, along with the source MIT license and motion-info.json. Preserve the asset mapping in rebuild/assets.mjs and update SOURCES.json when replacing art.

For close-up and motion review, run the rebuild dev server and open `/tools/people-preview.html`. This source-only inspection utility is excluded from the production build. It exercises the same models, facial performance, retargeted clips, hit response and collapse used in the game. The automated people.test.mjs suite checks their geometry, pose integrity and core behaviour.
