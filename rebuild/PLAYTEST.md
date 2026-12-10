# Original rebuild / 01 — 10 December 2026

## Implementation boundary

The browser runtime is newly written under rebuild/src. An automated dependency-boundary check permits only its own modules and the Three.js library/addons. The Quarantine runtime, scene/baked lighting, original creature assets, original pistol/arm scene and old saves are not loaded. Independently licensed models and photographs are explicitly declared by assets.mjs and credited in CREDITS.md. The arm geometry is newly extracted from the CC0 human mesh and posed with the new IK code; it is not an exclusive scan or new hand model.

## Manual browser evidence

Tested in the in-app browser with native keyboard and mouse input. No objective-skip commands, teleporting or runtime state mutation were used.

- Entered the office, walked to the desk and accepted A Quiet Collection.
- Left through the street door and arrived inside the service van.
- Collected the revolver, opened the rear door and walked out.
- Completed both caretaker briefing lines, opened the entrance and entered the building.
- Opened the front-room door, holstered and spoke with Daniel Voss.
- Opened the rear utility-room door, moved clear of its leaf and collected the case.
- Returned to the entrance and held E to extract. Settlement: 763 CR, 1:44 on site.
- Returned to the workbench; the 763 CR balance persisted through reloads and exercises.
- Kill House shotgun: four shells, R to top up, first insertion gave five and reserve fell from 24 to 23. Interrupting with fire left four and reserve stayed 23.
- Paintball: issued marker fired (20 to 19); received multiple visor impacts and exercised V wiping. Pausing and returning to the workbench retained the contract balance.
- Airsoft: entered platform 1 of 3 and fired the issued revolver (6 to 5).
- Zombies: release 1 began and two infected entered after the boarded-window delay.
- Pause and controls tested at 570×745; Tab stayed within the held menu and scrolled the focused Back control into view. No horizontal document overflow.

## Issues corrected during the pass

External GLB texture references and Meshopt decompression; excessive shadow samplers preventing the gun material from compiling; arrival/camera timing under slow frames; arena lights above the ceiling; prompt/toast overlap; primary-button hover contrast; repeated mouse-capture messages; partial reload accounting; door collision; magazine persistence when switching issued training weapons.

The full manual contract evidence covers A Quiet Collection. It does not claim manual completion of the second containment contract, all ten Kill House releases, all weapon progression stages or an entire Zombies run. Those remain further playtest targets. First-person grip/reload animation is a new prototype and remains a clear polish area.

Validation: the retained suite has 368 passing checks; the new rebuild suite has 16 passing checks, including import isolation, asset references, shell accounting, continuous extraction, save failure, wall occlusion and swept door collision.
