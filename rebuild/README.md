# CASH ON EXIT — original rebuild / 01

A new bodycam game built around a short private-contract loop. This is an independent implementation alongside the preserved Build 17 adaptation.

Walk through the office, read a contract, select equipment at the workbench, leave for the job, prepare your weapon inside the van, speak with the contact, enter the building, finish the work and hold E at the entrance to extract. Successful jobs pay into a new local save (`cash-on-exit.original.v1`).

Two original contracts: a quiet debt collection at Ash Court and infected containment at Calder Works. Workbench exercises: Paintball with visor wiping, Airsoft Gun Game, ten-release Kill House and boarded-window Zombies. Maps, code, UI and sound are new; independently licensed character and weapon art remains credited in CREDITS.md.

In the standalone download, unzip the folder and double-click **Play Cash on Exit.command**. Keep its Terminal window open while playing. The launcher uses Python 3 and a stable loopback address so browser progress survives restarts.

Controls: WASD move, Shift sprint, mouse look, right mouse aim/focus, left mouse fire, R reload, E use/talk/open, hold E extract/rebuild, B holster, F torch, Q/C lean, V wipe paint, Esc pause. When mouse capture fails, right-drag or use left/right and Page Up/Down; Home levels the camera. Kill House and Zombies allow 1/2/3 weapon selection. Shotgun reloads commit one shell at a time and can be interrupted to fire.

Dependencies resolve from the parent project's pinned Node packages. Run the bundled Node with the parent Vite CLI and this directory's vite.config.js for local preview. `node rebuild/build.mjs` produces a self-contained rebuild/dist using only the art declared in assets.mjs. The parent build integrates it under /rebuild/ while preserving the previous public build.

This first original slice targets desktop mouse and keyboard. It uses new arm extraction and posing using the CC0 human meshes with independently licensed weapon models; these are not a claim of custom-scanned arms or exclusive weapon art.
