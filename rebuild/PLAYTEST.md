# Field Build 07 — throwable distractions / 11 December 2026

Adds authored glass bottles, tins and steel fittings to the safehouse, job sites and exercises. E picks up one physical object, left mouse or G throws, and X carefully sets it down. The photographed operator rig bends/reaches, closes the fingers, holds the object, draws back, releases and follows through. Prior weapon state returns after completion. Reload cancellation retains ammunition already loaded.

Thrown bodies use sub-stepped swept collisions against solid boxes, rotated door leaves, ground and ceilings. Release is also swept from the eye to the hand so it cannot originate beyond an adjacent wall. Glass shatters on a hard impact; metal bounces, settles and is recoverable. Impact hearing events use copied landing/bounce positions and separate glass/tin/metal ranges. Original spatial impact synthesis combines short transients and damped inharmonic resonances; wood contacts are softer. X placement makes only a nearby quiet sound. Objects do not inflict combat damage.

Native browser review: floor bottle pickup and hand grip, keyboard throw, tin pickup from a table, X placement, recovery, mouse throw, walking to the landed tin and picking it up again, reset while holding, and a Kill House tin throw followed by quiet movement without firing. Production review covered bottle pickup, placement, recovery and throw with no captured console errors or warnings. The mouth/voice, contract and other mode changes from earlier builds remain covered by regression checks. No full manual extraction or full-wave run is claimed.

Validation: 368 retained checks and 55 rebuild checks. New checks exercise high-speed thin-wall impacts, actual rotated door collision, metal bounces/settling, distinct finite impact samples, hearing the landing point, photographed-rig limb lengths and independent state, single pickup/release commit, near-wall release, pause/reset, placement and recovery. One full interaction test follows a real released bottle through impact and verifies that the resulting hearing target is the remote landing point rather than the thrower.

---

# Field Build 06 — hearing and searching / 11 December 2026

Infected acquire targets through an unobstructed vision cone or discrete sound events. Quiet steps, walking, sprinting, doors, firearm reports and barrier repair have separate hearing ranges. Sound origins are copied when emitted; unseen player movement does not move the target. Losing sight leads to investigation and a bounded search. Structural walls and physically rotated door leaves muffle hearing and block vision. Route planning can include a closed doorway while movement still obeys its collision; infected wait at the leaf before opening. Heard targets get enough travel time for narrow corridors and doors.

Hold Ctrl for quiet walking. Speed and step events use actual travelled distance, so pushing into a wall does not generate phantom footsteps. Sound events remain active when audio is muted. Pre-briefing arrival remains safe; after the briefing, hearing and firearm use are active on the entrance approach. Training uses a fixed release-buzzer location. The exact infected direction/range hint was removed from containment.

Native browser checks: safehouse/workbench access, Kill House release, concealment behind the left cover through 17 seconds, production Ctrl+W input, loud carbine fire followed by an infected approach around cover, pause and resume. Production was left at four contacts, 14/90 carbine ammunition and 100 percent player health; this pass does not claim a confirmed elimination, complete extraction or every-mode run. No captured production console errors or warnings.

Validation: 368 retained checks plus 47 rebuild checks. New tests exercise concealed idle behavior, sound origin snapshots, different step ranges, wall/door occlusion, sight loss, timed search, lures, stimulus priority, event expiry, quiet movement, blocked movement, actual animated infected investigating gunfire, and door waiting/opening with real collision. Deployment and archive checks are recorded beside the Field 06 downloadable package.

---

# Field Build 05 — uncanny conversations / 11 December 2026

Original procedural wordless speech replaces silent dialogue: stable character timbres, text-paced syllables, punctuation rests and mouth shapes share game time. Conversations use a compact lower transcript. Speech stops when threatened, when walking away or leaving the dialogue. Paused or hidden gameplay gates character audio. Infected use spatial breathing, broken calls, shuffling, attack, hurt and death sounds; closed geometry reduces level and high frequencies. Their movement adds brief hesitations and asymmetric neck/torso tics without moving the collider artificially.

Native browser checks covered accepting the containment contract, van weapon pickup and exit, approaching security, partial text reveal and facial/hand gestures, drawing the pistol to interrupt the line, holstering to resume, E-to-reveal/continue, and walking away to cancel. The production build was exercised from workbench to Kill House: four contacts became three after a carbine elimination with the player at 100 percent health. No captured console errors or warnings in either session. This pass does not claim a complete contract extraction or all-mode run.

Validation: 368 retained checks and 37 independent rebuild checks, including text/audio/face timing, punctuation rests, reveal cancellation, slow-frame sound queue behavior, procedural sample bounds, spatial obstruction, facial settling, and infected sound origin and collision-safe hesitation. The live deployment record beside the ZIP records file hash verification.

---

# Field Build 04 — people and infected / 11 December 2026

Replaces the NPC and infected art with four separately licensed human characters, source facial shapes and retargeted body motion. New asset checks exercise fresh compressed-model bounds, face/fabric material separation, facial controls, gait/conversation pose integrity on every body, attack anticipation and obstruction, collision-safe hit response and settled collapse height. A source-only character review page supports close-up, gait, expression, hit and collapse inspection; it is excluded from the production build.

Native browser review covered the on-site security conversation, weapon-threat retreat and holstering, the entrance/corridor, and production Kill House. A carbine burst registered two eliminations at 24/90 ammunition with the player at 100 percent health; settled bodies and the remaining human infected were visually checked. Close-up review covered civilian and infected materials, conversation gestures, walking, and the female face conversion.

The final deployment report beside the packaged build records the native browser checks and limitations for this pass. Earlier playtest records below are historical.

# Field Build 03 — bodycam presentation / 11 December 2026

Restores the earlier wide-lens footage direction in the independent runtime. New checks cover screen-space weapon framing across five aspect ratios, source-view coverage, bounded exposure recovery and physical window aperture geometry. Runtime changes do not import previous game modules. The standard suite also covers reload accounting, contracts, collision and assets.

Native browser review: safehouse and material detail; contract acceptance; van pickup and rear-door exit; workbench access and Kill House. Final production rendering and deployment checks are recorded in the sibling Field 03 deployment report. This pass does not claim custom photogrammetric people or a complete manual replay of every mode.

# Field Build 02 / realism pass — 10 December 2026

New asset and rendering pass: nine credited CC0 PBR furniture/light/clutter models; full-resolution photographic surfaces with metre-based UVs; correctly assigned AO/roughness/metal maps; contact occlusion; practical lights and directional shadows; less grain/chromatic smearing; original authored architecture, upper-storey courtyard dressing, glazing, radiators, conduit, outlets and localized damp decals. The service van has paired, collision-tested rear doors.

DJMaesen’s separately licensed pistol, photographed arms and source animation timeline return under a newly written controller. The default pistol has a 15-round magazine. Long guns use the photographed arm mesh with a new two-bone IK solver, source grip sockets and independent skeletons. This is art reuse, not an exclusive new scan. No inherited game runtime is imported.

Manual checks this pass: packaged main menu, safehouse desk and workbench, contract acceptance, van case/pistol pickup, both cargo doors opening, exit, both caretaker lines, entrance opening, corridor traversal and front-room access. The updated pistol, shotgun and carbine rendered correctly in Kill House; firing confirmed an infected elimination. The production shotgun was checked at 4/24, reloaded to 5/23 with one of two shells seated, then interrupted by firing to 4/23. Narrow and desktop layouts and pause overlays were inspected. Long-gun grip placement is covered by real-rig regression checks under a rotated parent. Full completion of every mode is not claimed.

Current validation: 368 retained checks and 19 rebuild checks, including source isolation, packaged glTF buffers/textures, physical UV scale, paired cargo-door clearance, source-arm grip contact and existing ammunition/extraction/save checks.

Remaining visual limits: the CC0 human faces and procedural NPC motion still need stronger art and animation work. The long-gun reload/interaction posing remains a polish area. This is an improved playable realism pass, not finished AAA photorealism.

---

## Previous Build 01 implementation and browser evidence

The following is the historical test record for the first rebuild, before the Field Build 02 art changes.

### Original rebuild / 01 — 10 December 2026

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
