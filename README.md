# Cash on Exit

[Play Cash on Exit](https://leolunelove.github.io/cash-on-exit/) · Field Build 29 · Desktop mouse and keyboard · WebGL 2

Take a private contract, meet the contact and get out alive. Payment clears when you extract.

**Dispatch** — The desk shuffles eleven addresses. Each can offer three jobs, including witness statements, site clearance, power calls or paired air readings. Get close and hold **E** while stationary to copy each reading. A retry keeps the same conditions.

**Getting out** — Finish the assignment and look for the van’s red lamps. Open the rear doors if needed, climb all the way in and stop moving. Hold **E** for two seconds to signal the driver. Release E or move to cancel. Clear the doorway and any infected inside the van before trying again. Once both doors lock and the hold completes, payment clears and the driver pulls away.

**Field Build 29** — In Bot Match or Classic Zombies, press **2** for the shotgun or **3** for the carbine. Both remember an early **R** during shot recovery. You can interrupt a shotgun reload and keep every shell already seated. The carbine has a shorter kick and a steadier rhythm during bursts. Press **1** to return to the pistol.

**Contract tips** — At Wick House check the porter’s register for the spare or buzz 3B and risk waking the block. On recovery jobs, detach the chirping fob. Press **T** to ring the abandoned pager once from a distance. Witnesses now need corroboration. Centre the evidence in your headlight beam and hold **E** to record it. Power calls need the matching circuit confirmed on the way out.

**Visor** — Close impacts leave blood and dirt on the lowered shield. **H** sweeps it with your glove. A second pass clears the residual smear. **V** raises or lowers the visor.

**Title sequence** — Watch the infected track movement with their eyes, then meet a contact outside to see the fitted faces and clothing up close. Leave the menu running for 41 seconds to see all five motel shots. Listen for the reply from inside Room 102. If your browser blocks autoplay, click or press a key to start recording. Click again or press **Enter**, **Space** or **Esc** to skip the title. **M** toggles all audio. The camera stays covered until the first gameplay frame is ready.

All eleven contracts now have their own floor plan, cast and local incident. Listen for the filing drawer at Rowe Print or follow the wet shoe prints past the showers at Marsh. The visor comes down when equipped and briefed, on entering training or when danger takes you by surprise. Use **V** to lift or lower it and **F** to switch the headlight. The seal and glint are visual effects. They don't change incoming damage.

Data saver keeps the static menu where supported. Reduced motion skips the opening, holds one shot and skips the visor pull and the headlight reach.

Watch your footing. Sprinting into loose tins or swinging a door into them can give away your position. The lamp softens at close range, wet floors pick up working light fixtures and rooms carry more traces of the people who left. In Classic Zombies, face a damaged window and hold **E** until the plank seats. Let go early and it falls. The first six repairs per wave earn 10 points each.

There are eleven contacts. Marlon waits under the balconies at Wick House, Evan outside Northway Market, Idris in the rain at Rinse, Nina by the ambulance bay at St Anne and Arthur at Rowe Print. Hands follow the latch, lid and recovered case. You can interrupt the automatic glance back at the doors by moving the mouse. Reduced motion skips that turn and the moving departure shot.

Listen for the chillers cutting out at Northway and watch for movement behind the ward curtains. The infected may turn to listen before they move. During quiet contract exploration, press **Tab** to recall the task and status display. The game lowers internal resolution in sustained slow scenes and restores it once frame times recover. HUD text stays at display resolution.

Each site has its own ambient sounds, with occasional power dips and interference in the camera feed. The game follows the system reduced motion preference to suppress the new flash and camera impact.

- **Contracts** starts in the safehouse. Read an offer at the desk. Choose **Accept & depart** to go straight to the van, or **Accept & stay** to visit the workbench before leaving through the street door. Open your case, step outside and speak to your contact.
- **Classic Zombies** is endless survival. Listen for boards breaking, repair windows for points and survive the next wave.
- **Bot Match** is a local free-for-all against four soldiers in unmarked fatigues. The first player to ten wins. Press 1, 2 or 3 to switch equipment in either arena mode.
- **Controls** lists bindings. Navigate menus with the mouse or ↑ / ↓ and Enter. Esc goes back or pauses. M toggles sound.

Move with WASD. Hold Shift to run or Ctrl to walk quietly. Use E to interact, pick up a distraction while looking down or advance a conversation. Hold E to extract or repair a barrier. Throw with G or left click. X sets the object down. Glass breaks and metal can be recovered. The infected investigate impacts, doors, steps and shots.

Use **Next contract** at the safehouse desk to cycle through the eleven addresses. These are their original jobs. Dispatch may offer a different assignment.

| Contract | Location | Objective |
| --- | --- | --- |
| Rent day | Wick House | Meet Daniel and collect the case from the bay window in his bedroom. |
| Cold chain | Northway Market | Clear four infected and recover the file at Dock 2. |
| Spin cycle | Rinse laundrette | Retrieve the deposit beside the hot return in the service passage. You can avoid every infected. |
| No visitors | St Anne urgent care | Clear five infected and collect the samples from Specimens. |
| Paper trail | Rowe Print | Speak to Luis and take the ledger from the archive. |
| Late checkout | Sundown motel | Clear the first floor and recover the register from room 104. |
| Short change | Bluebird night grill | Ask Ana about the missing deposit, then search the cold store. |
| Lot 39 | Keel self storage | Recover the deeds from the open bay at the back. |
| Private viewing | Lowe & Sons chapel | Clear the funeral home and collect the personal effects in the preparation room. |
| Dead air | Room Tone studio | Speak to Sam and take the reels from the tape room beyond the baffles. |
| Deep end | Marsh municipal baths | Cross the changing room and retrieve the inspection kit in the service lane behind the showers. |

Bot matches rotate between **Dispatch** and **Pump Room**. Classic Zombies takes place in **Relay 9**, a ruined concrete signal station with four repairable breaches. The stairs lead to a raised gallery with its own breach.

Infected now stumble, brace against reachable surfaces and lose their grip when struck again. The animation hands off to the simulated fall from the current pose. Material sounds and room ambience are synthesized locally. The system reduced-motion preference softens camera movement.

Saves stay in this browser under `cash-on-exit.original.v1`. The previous /rebuild/ URL forwards to the same game at the root. The older prototype is archived in Git history.

## Local play

The web archive includes a macOS launcher that uses Python 3. Alternatively run `node serve.mjs` from the unpacked web archive and visit http://127.0.0.1:5512/.

## Development

Use Node 24. Run `npm ci`, then `npm run dev`. The active source is in `rebuild/src`. Dev mode uses original art from `public`. Production uses the explicit manifest in `rebuild/assets.mjs` and repacks textures at build time. No hosted art or font services are required.

Run `npm run release` for tests, the self-contained `dist` folder, asset verification and both ZIP archives in `release`. Use `npm run serve` to preview the production files. GitHub Actions can publish a verified release from main via the Playtest workflow.

[Credits and licenses](CREDITS.md)
