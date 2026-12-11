# CASH ON EXIT — Field Build / 06

A new bodycam game built around a short private-contract loop. This is an independent implementation alongside the preserved Build 17 adaptation.

Walk through the office, read a contract, select equipment at the workbench, leave for the job, prepare your weapon inside the van, speak with the contact, enter the building, finish the work and hold E at the entrance to extract. Successful jobs pay into a new local save (`cash-on-exit.original.v1`).

Two original contracts: a quiet debt collection at Ash Court and infected containment at Calder Works. Workbench exercises: Paintball with visor wiping, Airsoft Gun Game, ten-release Kill House and boarded-window Zombies. Maps, code, UI and sound are new; independently licensed character and weapon art remains credited in CREDITS.md.

In the standalone download, unzip the folder and double-click **Play Cash on Exit.command**. Keep its Terminal window open while playing. The launcher uses Python 3 and a stable loopback address so browser progress survives restarts.

Controls: WASD move, Shift sprint, hold Ctrl for quiet walking, mouse look, right mouse aim/focus, left mouse fire, R reload, E use/talk/open, hold E extract/rebuild, B holster, F torch, Q/C lean, V wipe paint, Esc pause. When mouse capture fails, right-drag or use left/right and Page Up/Down; Home levels the camera. Kill House and Zombies allow 1/2/3 weapon selection. Shotgun reloads commit one shell at a time and can be interrupted to fire.

Dependencies resolve from the parent project's pinned Node packages. Run the bundled Node with the parent Vite CLI and this directory's vite.config.js for local preview. `node rebuild/build.mjs` produces a self-contained rebuild/dist using only the art declared in assets.mjs. The parent build integrates it under /rebuild/ while preserving the previous public build.

This first original slice targets desktop mouse and keyboard. The photographed first-person rig and weapon models are independently licensed art with new playback and posing code; they are not custom scans or exclusive assets.

Field Build 02 improves the visual foundation with detailed CC0 furniture, correctly scaled full-resolution surface maps, contact occlusion, improved practical lighting and a less destructive sensor effect. It restores DJMaesen’s separately licensed animated pistol and photographed arms with a new controller, and retargets those arms to long-gun grip sockets. Characters remain the existing CC0 human models; this is a realism pass, not a claim that they are bespoke photogrammetric people. Full credits and provenance are included.


Field Build 03 restores the earlier bodycam direction with a new equidistant wide lens, asynchronous exposure metering, restrained highlight bloom, desaturated sensor colour, shadow noise and a short motion shutter. Weapon placement is computed in the final lens image so the wider source camera does not lower the gun off screen. First-person material shading prevents the mounted torch from bleaching the nearby gun and gloves. The safehouse and contract side windows now have physical wall openings, glass, recessed reveals, exterior depth and directional daylight. The recorder HUD is quieter and pause retains the camera feed. Existing saves, contracts and training access remain compatible.


Field Build 04 replaces the three former human models with four detailed Microsoft Rocketbox civilians and human infected variants. Skin, clothing and normal maps, a shared retargeted motion bank and twenty facial blendshapes support conversations, independent blinks, gaze and varied walking. Infected use injured and unsteady walks with attack anticipation, directional flinches and a grounded procedural collapse. Civilians respond to a drawn weapon with nervous posture and backward steps. Body spacing prevents overlapping crowds. Character art and motion remain credited third-party MIT assets; this pass does not claim bespoke scans or physics ragdolls.


Field Build 05 gives conversations original wordless, formant-shaped syllables with stable character tones, punctuation pauses and a shared text/audio/facial clock. Acknowledge once to reveal a line and again to continue. A drawn weapon interrupts speech until holstered; walking away cancels it. The lower transcript leaves faces visible. Listening glances, small nods and accent-driven movement accompany the existing gestures. Infected now breathe, choke, drag their feet and make broken calls from their own positions, with distance, stereo direction and door obstruction. Attack, injury and death sounds accompany the action; brief gait hesitations and asymmetric neck movements retain human proportions and collision. No recorded or intelligible generated voices are used. M mutes the game.


Field Build 06 replaces infected omniscient pursuit with sight, hearing, last-known positions and search. Gunshots carry furthest; sprinting, normal walking, quiet steps, doors and barrier repairs each have a different reach. Walls and rotating door leaves reduce hearing range and block sight. Hold Ctrl to move slowly with quieter steps, break sight, and leave them searching a noise location while you reposition. Hearing is independent of M mute. Once the contact briefing is complete, infected can react before you cross the entrance and you can fire from the approach. They can route through doors, pause at a shut leaf and open it without passing through walls. Kill House and Zombies use a fixed entrance release buzzer rather than a live player coordinate. Containment no longer displays an infected direction/range hint.
