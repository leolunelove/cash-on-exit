# CASH ON EXIT

**Finish the job. Leave alive. Get paid.**

Playtest / Build 17 · Solo · Mouse and keyboard · WebGL 2

**[Play the original rebuild](https://leolunelove.github.io/cash-on-exit/rebuild/)** · [Preserved Build 17](https://leolunelove.github.io/cash-on-exit/) · [Source and playtest feedback](https://github.com/leolunelove/cash-on-exit)

A desktop browser with mouse and keyboard is recommended. Press Esc to pause.

A playable solo adaptation of [Quarantine by Blendi](https://patch.gg/games/blendi/quarantine), based on its MIT source. You are a licensed private-hire cleaner taking short building contracts: collect a debt, remove a named target, clear infected occupants, recover property, escort a tenant or dispose of evidence. Read the client brief, finish the work and extract to get paid.

The main game is six roughly **2–4 minute contracts** across five compact destinations: apartments, a clinic, offices, a laundrette and a motel. Start in the safehouse, read a job at the desk, prepare your equipment and leave through the street door. Each visit begins inside your parked service van. Take your selected weapon from the case inside, let the brief check finish, then open the rear doors and walk out into the site's courtyard, alley or street approach. Speak to the contact when one is present, then enter the building. The approach is playable before the paid job begins. This build is solo only; opposing trainees are bots.

## Body-camera interface

The shared interface keeps the body-camera readout visible through play, pause, controls and end reports. Muted sage and amber monospace text, corner brackets, fine scan lines and occasional signal glitches give the menus a worn camera-display treatment. Paused menus sit over held footage, with **BUFFER HOLD** replacing **LIVE RECORDING**. The system's reduced-motion preference disables the decorative interface glitch animations.

The main menu opens over the safehouse. **Contract work** enters the room; **Exercises** puts Paintball, Airsoft Gun Game, Kill House and Classic Zombies in one place. Pick an exercise, location and opposition, then start directly. The launcher remembers your exercise choices for the current browser session. Returning to the safehouse skips the title screen. **Main menu** in the safehouse pause screen brings it back. Small contextual panels, camera prompts and a compact settlement slip stay over the scene. The workbench does not pause movement: you can keep walking or right-drag the room to look around, and its panel closes when you walk away. **Esc** opens the pause menu; **Exercises** is available there too. The workbench also has quick-launch **Paintball**, **Airsoft Gun Game**, **Classic Zombies** and **Kill House** links. Classic Zombies opens the original wave-survival rules in **Blackout House**, a new compact ruined bunker.

## Playtest package and GitHub

The playable ZIP contains the browser build, local launchers and code/art notices. The source ZIP contains the Vite project, lockfile, redistributable assets, checks and a manual GitHub Pages workflow. See [GITHUB-PLAYTEST.md](GITHUB-PLAYTEST.md) for repository setup and hosting. Nothing is published by packaging; the workflow defaults to building downloadable artifacts with publishing switched off.

See [BRAND.md](BRAND.md) for the name, wordmark, colours and voice. The public title is new; existing `quarantine.*` save keys and upstream attribution remain compatible.

## Start playing

Double-click **Play Cash on Exit.command**. It serves the packaged `dist/` build locally and opens the main menu in your default browser. Keep its Terminal window open while playing; close it or press Control-C to stop. The launcher uses the Mac's Python 3 installation.

1. Choose **Contract work** to enter the safehouse. Use **WASD** to walk. Click the room to capture the mouse, or hold right mouse and drag to look.
2. Walk to the contract desk and press **E** to read the current offer. It shows one job at a time. Click **Accept job** to accept it; **Next job** cycles to another offer. Pressing **E** again closes the file without accepting it.
3. Visit the physical **workbench** or supply locker and press **E** to check your kit. Its small panel lets you choose one weapon, one armor item and one utility. Walking and right-drag looking remain active. Walk away, press **E**, or press **Esc** to close the panel. Its quick links open Paintball, Airsoft Gun Game or Kill House on the warehouse arena with Regular opposition, or Classic Zombies in Blackout House. Your owned equipment is retained.
4. With a job accepted, walk to the **street door** and press **E** to leave for its building.
5. You arrive inside the van with the weapon stowed. Move within arm's reach of the **gear case inside the cargo bay** and press **E**. The hand opens the case and takes your selected weapon. Let the brief weapon check finish; there is no separate preparation menu.
6. Walk to the van's rear doors, press **E** at the handle, and walk out once the leaves have swung clear. Outside, speak to the contact with **E** when one is present, continuing until the conversation is finished. Final Notice and Paper Trail have radio instructions instead. The weapon stays low during the approach and lowers further for conversation.
7. Move close to the building's entrance handle and press **E**. The hand operates the lever and pulls the entrance door open. Step back if its swing meets you; it resumes once you are clear. Walk through the doorway when there is enough room. **B** draws or holsters the issued weapon. **The job clock starts when you enter the building**, not during the safehouse visit, van exit, conversation or equipment preparation.
8. Complete the work and return to the starting exit. **Hold E for two seconds** to extract and receive payment.

If the 3D safehouse cannot start, a small fallback panel still provides access to the current contract, equipment and departure after acceptance.

The default service pistol is free. A new account begins with **0 CR**; finish contracts to fund upgrades. Equipment is issued fresh for each job and remains owned after success or failure. Practice modes use their own issued equipment.

## Equipment and loadout

| Weapon | Price | Magazine / reserve | Handling |
| --- | --- | --- | --- |
| **Service Pistol** | Standard issue | 15 / 45 | Original textured, animated semi-automatic pistol. |
| **Compact SMG** | 1,250 CR | 24 / 72 | MP5 platform; automatic fire and a detachable magazine. |
| **Pump Shotgun** | 1,100 CR | 6 / 24 shells | Remington 870 platform; five pellets per shot and a working pump. |
| **Service Carbine** | 2,200 CR | 30 / 60 | M4 platform; automatic fire with heavier rounds. |

Build 15 reopens all four field weapon choices. The workbench displays the selected gun at its actual scale, and the issued row shows its magazine and reserve, including utility modifiers. Previously purchased weapons are still owned and saved selections are active again; there is no migration fee or repeat purchase. New accounts retain the free Service Pistol and must earn CR for the other three platforms.

| Equipment | Price | Effect on each contract |
| --- | --- | --- |
| **Light Vest** | 800 CR | Absorbs 35 damage without a movement penalty. |
| **Plate Carrier** | 1,700 CR | Absorbs 65 damage; movement is 10% slower. |
| **Ammo Pouch** | 400 CR | Adds 50% reserve ammunition. |
| **Trauma Kit** | 650 CR | Press **H** for one treatment restoring up to 45 health. It is not consumed at full health. |
| **Quick Rig** | 850 CR | Reload animations run 30% faster. |

The listed ammunition is each weapon's normal issue before utility modifiers. Armor absorbs damage before health and depletes during a visit. Ammunition, armor and an equipped trauma kit are replenished at the next job or restart without another purchase. No Armor and No Utility are free choices. The workbench marks the currently equipped items; the gear case inside the van issues the selected weapon with the selected armor and utility effects.

Purchases, ownership and loadout selections use the same local ledger as contract payments. If an equipment change cannot be saved, it is rejected with a visible message and no credits are spent.

Build 11 moved physical equipment preparation into the van before departure. Restrained synthesized engine wind-down, radio clicks, gear handling, latch feedback and quiet exterior air accompany the playable approach; these cues stop on pause, restart or building entry. The free original pistol retains its 15-round magazine and 45-round reserve before utility modifiers.

## Shotgun reload / Build 16

Press **R** to load individual shells. Each insertion seats one shell, updates actual ammunition and spends one reserve shell in contract mode. Its hand contact and shell sound occur on that same insertion. Left click interrupts and fires as soon as at least one shell is loaded; all other seated shells stay in the tube. An empty trigger during reload lets the loading continue. Topping up fewer shells takes less time at the same insertion cadence. Quick Rig and Kill House reload support scale the whole sequence together.

## Detailed weapons and handling

Build 15 replaces the constructed weapon stand-ins with six locally bundled, credited PBR models: M4A1, MP5, Remington 870, M24, a modern revolver and a Spyder paintball marker. Their authored colour, normal, roughness and metal maps supply the worn finish. The carbine and burst-rifle stages share the M4 platform; the marksman stage adds the M24 asset's scope to that same M4 body. They retain their separate gameplay roles. The held weapons and opponents in Paintball, Airsoft Gun Game and Kill House use this same asset library. The original service pistol model, textures and native handling remain in place.

The new weapons reuse the original textured arms, retargeted to their grips and moving parts. Reloads use longer, platform-specific stages: magazine removal and seating, charging, individual shotgun shells and pump travel, a revolver cylinder and speedloader, or the paintball hopper lid and refill pod. The marker lid, M24 bolt and magazine are separated from their actual source geometry, retaining its surface maps. Hands follow the active part during the operation. The same selected field gun appears on the bench, in the van case and during the contract.

## Weapon framing

Build 14 adjusts the original pistol and training weapons to the rendered body-camera lens and the window's proportions, keeping the hip-held weapon readable as the view changes size. Aimed weapons align their front and rear sights with the centre of the picture. Paintball keeps its slight focus and offset marker position.

Lens-aware framing, recoil, wall tuck, holstering, paint splatter and visor wiping remain in use alongside the new weapon handling. Damage, magazine capacities, equipment prices and progression remain unchanged.

## Five contract destinations

Each location has a genuinely outdoor, open-sky approach leading into a small, separate furnished floor with low ceilings, tight passages, room doors and limited sightlines. These are original environments with furnished rooms, photographic surface detail, normal maps, material roughness, practical lighting, window light and contact shading. The layouts keep the low ceilings and short sightlines of the original game.

The apartments now contain upholstered furniture, rumpled bedding, books, laundry, kitchen items and personal belongings. The clinic has equipped treatment spaces, paperwork and supplies; the offices have populated workstations, meeting materials and traces of a late shift. Warm practical lamps, cooler windows, dimmer overhead fixtures and furniture shadows give each room its own light. Small clutter does not obstruct movement, while large furniture still provides physical cover.

The laundrette has washer rows, stacked dryers, folding tables and laundry carts, with a small office and boiler, repair and staff rooms behind the shop. The motel has a night desk, a narrow guest corridor, four furnished rooms with compact wash recesses, luggage, bedside objects and a linen store. Both have their own floor plans, furnishings and lighting.

| Building | Approach and interior | Contracts |
| --- | --- | --- |
| **Morrow Court** | Open-air courtyard leading to apartment rooms around a narrow passage: living room, bedroom, kitchen, bathroom, study and utility spaces. | Past Due |
| **Northline Clinic** | Outdoor service alley leading to reception, consulting rooms, dispensary, treatment and service rooms around a compact corridor. | Vacant Possession; Lost Property |
| **Bell & Finch** | Street entrance leading to ground-level reception, meeting room, records, accounts and private offices. The playable area is one office floor. | Final Notice |
| **Whitewash Laundry** | Service court opening into a closed laundrette, with washing/folding aisles and cramped office, storage, boiler and repair rooms. | Paper Trail |
| **Holloway Motor Lodge** | Guest entrance leading through night reception into a low-ceilinged corridor, Rooms 01–04, linen storage and maintenance. | The Last Tenant |

## Hearing the building

Build 12 adds sparse positional sound through the approach and inside each contract. Living people can be heard murmuring or moving behind closed interior doors. Nearby live infected can breathe, cough and shuffle before they enter view. Closed doors and intervening walls muffle these cues; opening a door changes their filtering. Actor sounds follow the people and infected actually present in the job, and stop when their source is no longer active. **Past Due, Final Notice and Paper Trail do not gain infected sound sources.**

Distant footsteps also follow authored sound paths above the playable rooms. These suggest activity on inaccessible floors without adding destinations or objectives. Whitewash Laundry uses ordinary overhead footsteps; its job does not add unseen infected or invented ground-floor conversations. Quiet intervals keep these cues distinct from the van's engine wind-down, gear handling and outside air.

The sound layers use original local synthesis through the body-camera audio chain. Pause or press **M** to mute; scene changes and restarts clear the previous cues. No new voice recordings or licensed sound samples are included.

## Private contracts

| Job | Client / work | Base fee | Optional task / bonus |
| --- | --- | --- | --- |
| **Past Due** | Morrow Credit: find Owen Rusk and collect his outstanding debt. | 650 CR | Recover the pledged watch / +150 CR |
| **Final Notice** | Private retainer: read the identification packet, eliminate Jonas Vale and collect proof. | 1,100 CR | Recover the contact book / +250 CR |
| **Vacant Possession** | Harrow Property Services: clear six infected occupants and confirm the purge at the service panel. | 900 CR | Restore the service breaker / +180 CR |
| **Lost Property** | Northline Medical: retrieve the sealed medical case. | 750 CR | Recover the shipping manifest / +150 CR |
| **The Last Tenant** | Elise Mercer: find Ada in Holloway Motor Lodge's Room 04 and escort her to the entrance alive. | 850 CR | Recover the family photograph / +200 CR |
| **Paper Trail** | Bell & Finch: recover the ledger from Whitewash Laundry's staff office and destroy its boiler-room document cache. | 950 CR | Recover the client's burner phone / +200 CR |

Each arrival starts in the van with your weapon stowed. Collect your selected weapon from the case inside the cargo bay, finish the brief check, physically exit the vehicle and complete any site conversation before entering; weapons cannot fire during the approach. Your selected weapon, armor and utility are issued for the visit. With the free service pistol and no utility, the weapon has **15 loaded rounds and 45 reserve rounds**. Face nearby doors, people or objects and press **E** when the interaction prompt appears. Interior doors cost nothing to open, but their handles must be reached and their physical opening animation completed. Objectives must be completed in order, while the optional task can be completed during the job. A small upper-left prompt gives the current action.

**Past Due, Final Notice and Paper Trail have no infected spawns.** Final Notice still has Jonas Vale as an armed, hostile human target. **Vacant Possession, Lost Property and The Last Tenant** contain human infected; their encounters are finite, including any scripted arrivals after an interaction. Contracts do not use Survival's endless waves.

Keep required civilians alive: Owen Rusk must survive debt collection, Ada must survive her escort, and the caretaker is not a target. In Final Notice, verify the identification packet before killing Vale. Breaching these conditions fails the job. Rusk and Ada respond through short conversations with head, eye and hand movement; press **E** to acknowledge their line before the next objective begins.

People turn toward you during conversation and react when threatened with a drawn weapon. Civilians can back away within the available floor space, with walls, doors and other people constraining their movement. Holster with **B** to let them settle. Ada can become frightened if you point the weapon at her at close range; covering her route does not automatically stop the escort.

Ada follows after you establish contact and acknowledge her response. Stay within **10 metres**; if you leave her behind, she stops and waits for you to return. Clear her route, open the doors and bring her all the way to the starting exit.

When all required objectives are complete, return to **the starting exit where you entered the building**. Face the extraction marker and **hold E for two seconds**. Releasing E, leaving the extraction area, taking damage or pausing interrupts the hold. Optional items pay only after successful extraction. Finishing within the brief's three- or four-minute par time, measured from building entry, adds **15% of the base fee**; going over that time does not fail the job. Failed or abandoned jobs pay nothing.

The compact settlement slip shows the total payment and time on site, with **Return to safehouse** and **Retry contract** actions. The total includes any earned optional and prompt-extraction bonuses. Earned **CR** is recorded in a local contractor ledger. Spend the available balance at the safehouse equipment stations. Completed jobs can be replayed; each successful new run earns its own payment. Choosing another offer at the desk does not change its rules or reward.

## Training between jobs

Use **Paintball**, **Airsoft Gun Game** or **Kill House** at the physical workbench for a quick launch on the warehouse arena with Regular opposition. **Classic Zombies** opens Blackout House with the original wave-survival rules and pistol progression. For all exercises and configuration, press **Esc**, choose **Training**, then select the exercise, arena and opposition level. Training is separate from the contract departure loop and uses its own issued kit; it does not spend contract funds or replace your saved equipment.

| Exercise | Objective | Equipment and rules |
| --- | --- | --- |
| **Paintball / Contact Drill** | Be first to twelve confirmed eliminations against five trainees. | Fixed issued paintball marker. Right mouse provides slight focus and keeps the marker low. Paint splashes onto cover, clothing and protective glass. Press **V** to wipe your visor with a gloved-hand pass and brief smearing. Visor paint remains until wiped or redeployed. |
| **Gun Game / Airsoft** | Complete the eight-platform rotation before the other trainees. | Service pistol, SMG, carbine, pump shotgun, burst rifle, marksman rifle, bolt-action rifle and qualification revolver. One elimination advances the weapon. Redeployment retains progress. Right mouse aligns sights or uses the fitted optic. |
| **Kill House / Live Containment** | Contain ten escalating releases of human infected, including heavy variants. | All eight live weapons available with **1–8**. No redeployment. Between releases, magazines refill and health recovers by 20, capped at 100. Choose one additional support during the eight-second rearm window. |

**Recruit** gives more reaction time and slower, less damaging infected. **Regular** is the standard opposition level. **Veteran** makes trainees react and aim more effectively, and infected move faster and hit harder. Training weapons retain the same damage and magazine capacities across difficulty levels.

Build 09 replaces the constructed NPC figures with skinned male and female characters, textured faces, hair and fitted civilian clothes. Walking, conversation, hits and death animate the character skeleton; faces can blink, look and move during speech. Contract encounters and Kill House use distressed variants of these same human characters for infected occupants. The earlier creature appearance is not used for these modes. Paintball and Airsoft trainees also use the dressed human rigs, with their protective goggles and paintball face guards.

### Kill House rearm support

Choose once per eight-second window using a key or the on-screen buttons:

| Key | Support | Effect |
| --- | --- | --- |
| **J** | Medical recovery | Restore 30 extra health, up to 100. |
| **K** | Fresh armor | Absorb 40 damage during the next release. |
| **L** | Reload drill | Reload 30% faster during the next release. |

Armor and reload support expire at the next completed release. Automatic ammunition resupply and the normal health recovery happen even if no support is selected. Changing weapons preserves each magazine's remaining rounds.

### Four enclosed training arenas

Every training mode can use every arena. Low roofs, service fixtures, worn materials and short sightlines keep the spaces claustrophobic. These four practice arenas are separate from the five contract destinations.

- **Kill House:** a compressed warehouse with offset partitions and a central observation structure, inspired by the arrangement described in [Activision's Killhouse guide](https://blog.activision.com/call-of-duty/2019-10/Call-of-Duty-Mobile-Map-Snapshot-Killhouse).
- **Freight:** a container maze with short crossing lanes, drawing on the container arrangements of [Shipment](https://www.callofduty.com/guides/multiplayer-maps/call-of-duty-guides-modern-warfare-iii-multiplayer-map-guide-shipment).
- **Test Block:** opposing room shells around blocked vehicles, drawing on the houses and central lane described in the [Nuketown overview](https://www.callofduty.com/au/en/blog/2024/10/call-of-duty-black-ops-6-pre-season-maps-modes-announcement).
- **Service Wing:** an original utility layout with plant rooms, machinery cover, interrupted corridors and short loops beneath an opaque low ceiling.

These are original condensed interpretations. No Call of Duty assets or exact map geometry are included. Added floor markings, observation windows, electrical panels, cable trays, safety placards and equipment labels belong to this Cash on Exit adaptation.

### Assignments and saved records

The nine ordered assignments progress from four paintball eliminations to securing all ten Kill House releases. Open **Esc → Training** and use the **Current assessment** link to launch the next assignment with its required exercise attached. An assignment is assessed when the exercise ends. Meeting a partial elimination or wave target does not immediately stop the exercise; finish the round or containment attempt to file it. Leaving or restarting an unfinished exercise does not award its report.

Training XP comes from filed exercises, eliminations, cleared releases, qualifications and assignment bonuses. Commendations recognise achievements such as a first qualification, five-elimination streak, accurate fire and qualification without redeployment. Practice reports include accuracy, best streak, eliminations and redeployments. Training progression does not gate access to contracts.

The contractor ledger—including CR, purchased equipment and selected loadout—and training career are saved separately in this browser on this device. Clearing site data or changing browser, host or port starts a separate record. No account or upload is required. Contract CR is separate from training XP; Classic Zombies and original Survival contribute to neither record.

## Controls

| Action | Input |
| --- | --- |
| Move / sprint | W A S D / Shift |
| Look | Mouse |
| Fire / reload | Left click / R |
| Aim, contract weapon or Airsoft / live weapon | Hold right click |
| Paintball focus | Hold right click |
| Contract: open van doors / talk / acknowledge dialogue / collect gear / enter / interact | E |
| Contract: draw / holster issued weapon | B |
| Contract: extract at the starting exit | Hold E for two seconds after objectives |
| Contract: use equipped Trauma Kit | H |
| Classic Zombies / Survival: buy doors, supplies or upgrades; restore power | E |
| Classic Zombies: rebuild a damaged window from inside | Hold E near the barrier |
| Classic Zombies / Survival: restart after death | X |
| Safehouse: read / open or close a station / leave through the door | E |
| Safehouse: accept the displayed contract | Click Accept job |
| Safehouse: close a station / pause in the room | Esc |
| Lean / torch | Z · C / F |
| Wipe visor, Paintball | V |
| Hop, training arenas | Space |
| Kill House weapon selection | 1–8 |
| Kill House rearm support | J / K / L during rearm |
| Training standings / report | Hold Tab |
| Pause | Esc or P; Tab also pauses contracts, Classic Zombies and original Survival |
| Mute | M |

Mouse sensitivity is available in the contract and training **Controls** panels. If mouse capture is unavailable, hold right mouse and drag to look; left and right arrow keys also turn. Contract pause offers Resume, Controls and Return to safehouse; the settlement slip also offers retry. Safehouse movement uses WASD without sprinting. Station panels release mouse capture for their buttons while keeping movement and right-drag looking active; walking away closes them.

## Classic Zombies — Blackout House

Choose **Classic Zombies** at the safehouse workbench or in **Esc → Training**. Blackout House is an original **14 × 13 metre** ruined shelter inspired by the compact, boarded-window survival feel of Nacht der Untoten. Low concrete ceilings, a divided main hold, workshop and generator room keep the sightlines short. Eight window apertures look into mist through individual timber planks; sandbags, rubble, exposed conduit and a sealed stair alcove dress the three-room loop. The playable floor stays flat and the upper stairs are inaccessible.

This mode uses the original zombie AI, textured first-person pistol, endless waves, score and purchases. Build 13 renders its enemies as infected versions of the same dressed human characters used in contracts, with textured faces, civilian clothes and articulated movement. Heavy enemies keep their original combat role and health while using human bodies. Start with **500 points**. Open the workshop for **500**, or the generator entrance for **750**; a further **750-point** connecting door creates another route between the wings. Earn points from hits and kills, restock at two ammo tins, and buy **Long Magazine / 1,000**, **Fast Reload / 1,500** and **Heavy Rounds / 2,500** from their physical crates. A standard 45-round reserve refill costs **250 points**, with partial refills priced to the amount needed. Restore the generator switch to bring the service lamps online.

Enemies now approach outside an accessible room's windows, pull away the three planks one at a time, then climb over the sill before joining the chase. The approaching human is visible through the gaps and can be shot before entering. Hits interrupt its window action; death prevents that entry. Locked rooms retain their paid-door progression.

From inside, move close to a damaged window, face it and **hold E** to rebuild. The hands raise a replacement plank while the weapon lowers. Moving away, turning away, releasing E, firing, reloading or pausing interrupts the action. Each completed plank earns **10 points**, up to **60 repair points per wave**. You can continue rebuilding after reaching that reward limit. Planks retain their own collision while intact; torn boards fall with their attached nails, and restarting restores every barrier. These are survival points, not contractor CR.

Damage heals when you avoid further attacks. Use **E** for nearby purchases and power, **Z / C** to lean, **F** for the torch, **Esc / Tab / P** to pause, and **X** to restart after death. The pause and end menus return to the safehouse. Points, upgrades and power reset with the run; they do not spend or award contractor CR or training XP.

### Original building route

The retained **Original Survival** route below runs the same endless-wave rules in the original building, using the same human infected appearances. Its original door layout, supplies and power remain available, with the stairs closed. This route remains separate from the new Blackout House destination.

## Local routes

While the launcher is running:

- Safehouse: http://127.0.0.1:5512/
- Preferred offer at the safehouse desk: http://127.0.0.1:5512/?safehouse&job=paper-trail
- Past Due: http://127.0.0.1:5512/?contract=past-due&game&night&zombies
- Final Notice: http://127.0.0.1:5512/?contract=final-notice&game&night&zombies
- Vacant Possession: http://127.0.0.1:5512/?contract=vacant-possession&game&night&zombies
- Lost Property: http://127.0.0.1:5512/?contract=lost-property&game&night&zombies
- The Last Tenant: http://127.0.0.1:5512/?contract=last-tenant&game&night&zombies
- Paper Trail: http://127.0.0.1:5512/?contract=paper-trail&game&night&zombies
- Paintball: http://127.0.0.1:5512/?mode=paintball
- Airsoft Gun Game: http://127.0.0.1:5512/?mode=airsoft
- Kill House: http://127.0.0.1:5512/?mode=killhouse
- Service Wing example: http://127.0.0.1:5512/?mode=paintball&map=service&difficulty=regular
- Classic Zombies / Blackout House: http://127.0.0.1:5512/?classic&game&night&zombies
- Original Survival: http://127.0.0.1:5512/?game&night&zombies

Contract routes follow `contractURL()` in `src/contract-rules.js`; the job determines its building. Direct contract routes start inside the site's parked van with the selected weapon and saved armor/utility choices. The safehouse normally launches them through its street door. `?hub` is an alias for the same first-person safehouse. Training is available from the workbench quick-launch links, **Esc → Training**, or its direct routes above. Open routes through the local server, not by opening an HTML file directly.

## Source build and checks

The packaged download includes the ready-to-play `dist/` build and launcher. In the source project, use Node 20.19+ or Node 22.12+ with `npm install` and `npm run build`. `npm run serve` serves the production build on port 5512. You can also run `python3 -m http.server 5512 --bind 127.0.0.1 --directory dist` from this folder.

Run the gameplay, progression and safehouse checks together:

```sh
node --test tools/paintball-check.mjs tools/career-check.mjs \
  tools/contract-check.mjs tools/contract-runtime-check.mjs \
  tools/equipment-check.mjs tools/field-kit-check.mjs \
  tools/contract-map-check.mjs tools/contract-weapon-check.mjs \
  tools/arrival-scene-check.mjs tools/contract-arrival-audio-check.mjs \
  tools/contract-acoustics-check.mjs tools/contract-tension-audio-check.mjs \
  tools/contract-soundscape-check.mjs \
  tools/classic-world-check.mjs tools/classic-runtime-check.mjs \
  tools/classic-menu-check.mjs tools/classic-infected-check.mjs \
  tools/classic-barriers-check.mjs tools/classic-barrier-audio-check.mjs \
  tools/zombie-window-check.mjs \
  tools/contract-menu-check.mjs \
  tools/door-interaction-check.mjs tools/contract-interaction-check.mjs \
  tools/contract-assets-check.mjs tools/contract-infected-check.mjs \
  tools/human-characters-check.mjs tools/skinned-paint-check.mjs \
  tools/npc-reactions-check.mjs tools/weapon-surface-check.mjs \
  tools/safehouse-check.mjs tools/bodycam-ui-check.mjs \
  tools/weapon-framing-check.mjs tools/weapon-library-check.mjs \
  tools/weapon-handling-check.mjs tools/weapon-hands-check.mjs
```

- `paintball-check.mjs`: training goals, weapon progression, respawn immunity, magazine handling, projectile collision, four-arena navigation, bot matches, difficulty, accuracy, streaks, containment and rearm support.
- `career-check.mjs`: nine ordered assignments, launch requirements, one-time bonuses and commendations, duplicate reports, ranks and safe storage.
- `contract-check.mjs`: six job routes, ordered objectives, extraction, payment, failure, statistics and invoice persistence.
- `contract-runtime-check.mjs`: equipment preparation inside the van, physical exit, site contact and entry gates, clock and weapon state, conversation acknowledgment, job-specific enemy counts, real actor hit tests, job completion, escort behavior, service power, extraction, settlement and equipment effects.
- `equipment-check.mjs`: catalogue values, existing-save migration, ownership, affordability, purchase/equip transactions and spending-aware settlement.
- `field-kit-check.mjs`: issued ammunition, armor absorption, trauma treatment, movement/reload modifiers and weapon damage behavior.
- `contract-map-check.mjs`: all 40 landmarks across five distinct plans, actual laundrette/motel equipment, sequential door and physical handle access, extraction and breaker clearances, decorative collision handling, geometry budgets, room-local lights, floor shadows and dressing metadata.
- `contract-weapon-check.mjs`: held weapon geometry, recoil/reload movement, muzzle placement and material/light integration.
- `arrival-scene-check.mjs`: physical van exits, cargo-bay equipment placement, outdoor approach routes, open sky, contact positions, gated entrances and collision against the real building and navigation geometry.
- `contract-arrival-audio-check.mjs`: optional audio support, body-camera routing, autoplay/hold, pause/restart/indoor cleanup, mute behavior, bounded cue timing and repeated-use resource cleanup.
- `contract-acoustics-check.mjs`: spatial traces, actual wall/door obstruction, open-door filtering and upstairs sound positions.
- `contract-tension-audio-check.mjs`: procedural cue synthesis, positional playback, filters, body-camera routing, pause/mute and resource cleanup.
- `contract-soundscape-check.mjs`: actor-bound cue selection, human-only job behavior, upper-floor timing, door transitions and scene lifecycle.
- `classic-world-check.mjs`: actual bunker geometry, paid-room isolation, door-handle access, loop routes, supply/power access, crate animation, flat floor, sealed stairs, individual plank pivots/nails, grounded exterior approaches, clear window landings and bounded rendering cost.
- `classic-runtime-check.mjs`: the original controller with the real bunker, door economy, ammo purchases, upgrade nodes, power lighting and restart.
- `classic-menu-check.mjs`: immediate Classic Zombies start, pause/controls, death/retry and safehouse return.
- `classic-infected-check.mjs`: shipped human skins, actual body/head hits, native health/gait/window-flinch preservation, reaching and vault poses, lintel and hand-contact clearance, chase/death transitions, preallocated hidden skins, reuse across restarts and cleanup.
- `classic-barriers-check.mjs`: window entry stages, plank collision, repair timing/interruption, capped point rewards, wave ownership and reset.
- `classic-barrier-audio-check.mjs`: synthesized board strain, breaks, landing, repair and vault feedback, playback limits and lifecycle cleanup.
- `zombie-window-check.mjs`: native pooled actor allocation, window poses, nonfatal interruption, fatal-hit handling, release and reset.
- `contract-menu-check.mjs`: immediate arrival start, pause/settings, holster preservation, pointer-capture fallback, settlement and retry.
- `door-interaction-check.mjs`: near-face handle targets, isolated lever motion, latch timing, paired van leaves, physical swinging doors, navigation clearance, legacy doors/shutters and reset behavior.
- `contract-interaction-check.mjs`: hand contact and commit timing, case pickup and door actions, target tracking, pose restoration and interaction cancellation.
- `contract-assets-check.mjs`: shipped skinned character geometry, adult proportions, head/body hits, independent skeletons, conversation and damage/death state, shared-resource cleanup, hinged equipment cases, pooled Kill House infected reuse and protective trainee equipment/weapon swaps.
- `contract-infected-check.mjs`: human render replacements with authoritative AI, body/head hit geometry, civilian separation, queued spawns and safe pooled reset.
- `human-characters-check.mjs`: actual bundled character assets, skeletal animation, facial controls, hit-zone classification and independent actor instances. Node character checks parse the shipped GLBs with image bindings removed in memory; texture decoding and final appearance are reviewed in the browser.
- `skinned-paint-check.mjs`: paint projection onto the actual animated human surface, attachment to the struck bone, cleanup on redeployment and unchanged static-cover projection.
- `npc-reactions-check.mjs`: civilian threat response, gaze, collision-constrained retreat, escort behavior, settling and reset.
- `weapon-surface-check.mjs`: retained constructed-geometry fallback surfaces, aligned muzzles and material/light behavior.
- `weapon-library-check.mjs`: six shipped PBR assets, actual geometry/UVs/image bindings, metre scale, independent moving parts and safe shared-resource ownership.
- `weapon-handling-check.mjs`: staged reload and fire mechanics, part/hand targets, cue timing, pause, interruption and reset.
- `weapon-hands-check.mjs`: original arm asset retargeting, hand contacts, independent skeletons and cleanup.
- `bodycam-ui-check.mjs`: persistent decorative camera frame, live/held state across all menus, movable safehouse panels, visibility changes, idempotent mounting and observer cleanup.
- `weapon-framing-check.mjs`: lens-aware hip placement across aspect ratios, original asset sight alignment, training sight lines, Paintball focus, recoil/reload/wall handling and resize safety.
- `safehouse-check.mjs`: first-person startup, one-job desk acceptance and door departure, live equipment panels, all four exercise quick launches, shared mouse settings, walk-away closure, transactions, restored weapon ownership, actual selected bench models and mat fit, shared-geometry disposal, stale balances, storage failure and room fallback.
- `pistol-prop-check.mjs`: original pistol asset scale, materials, display pose and shared-resource ownership.
- `training-menu-check.mjs`: contextual Back actions and assessment-preserving arena routes.
- `training-audio-check.mjs`: pause, mute and reset cancellation of active and scheduled audio.
- `lens-check.mjs`: zero and tiny viewport safety, restoration, camera aspect, normal bloom passes and quality changes.

For the retained original building's geometry audit, run `node tools/contract-scene-check.mjs` separately. That audit targets the legacy building rather than the five contract destinations.

The current checks are listed above so gameplay rules, physical interactions, navigation and persistence can be exercised together. Browser review also checks the physical safehouse-to-site flow, outdoor arrival, conversations, equipment pickup and door entry. Development QA helpers can assist navigation and state setup; those checks do not amount to a complete manual playthrough of every job or verification of sound on every device. Automated audio checks do not establish perceived loudness, intelligibility or the quality of the mix; those require listening review.

Development-only training controls are available with `?mode=paintball&qa`, `?mode=airsoft&qa` or `?mode=killhouse&qa` on the Vite development server. QA runs do not save training progress. Contract QA uses a contract route with `&qa` on the development server and does not save its ledger. Original Survival diagnostics use `?game&night&zombies&step&qa&q=2`. Developer controls are excluded from the production UI.

## Credits and licences

Original game/code: Blendi, MIT; original building and generated creature sculpts: CC0. Original first-person arms and pistol: DJMaesen, CC BY 4.0. Surface materials: included CC0 assets from Poly Haven and ambientCG. Build 09 human meshes, rigs, clothing, hair, facial morphs and animation data derive from MakeHuman system assets and Kasper Olesen's CharacterCreator generated output, released as CC0; the additional skin textures are CC0 MakeHuman assets distributed through Humanforge. Their fitting, role variations and game integration were prepared for this demo. The safehouse, five contract interiors and outdoor approaches, service van, Blackout House bunker, contract props and gear, training arenas, signage, hand interactions and paint effects are procedural additions. Blackout House uses original geometry; no Call of Duty assets or exact map layout are included. Build 15 weapon models are credited CC BY 4.0 assets from Firewarden3D, Rotuma, tris09/Cransh, Naudaff3D, Comrade1280 and olgasardykova. Their scale, pivots, gun-only extraction and selected moving-part separation were prepared for this demo; the original pistol attribution remains unchanged. Audio is original synthesis.

See **LICENSE**, **LICENSE-ART**, **dist/THIRD-PARTY-NOTICES.md** and **CREDITS.md** for licence notices and credits. The character files in `public/people/humans/` have their own **CREDITS.md**, source licence declarations and **asset-provenance.json** with source and packaged file hashes; the build copies these alongside the models. The weapon directory includes **SOURCES.json** and **CREDITS.md** with original model pages, licenses, derivative changes and packaged hashes. Character and weapon models and textures are local assets. The source project also retains upstream credits under `public/`. No Megascans, Mixamo motion capture or Sonniss recordings are bundled. **MISSING_ASSETS.md**, when present in the source checkout, documents the upstream game; this adaptation runs without those files.

## Interface / Build 17

Shared camera panels now have bounded scrolling, readable type, keyboard focus containment and separate HUD regions at narrow widths. Contract navigation shows the next room, direction and distance. When mouse capture is unavailable, use Left/Right to turn, Page Up/Down to look vertically and Home to level the view.

## Original implementation

The new `rebuild/` game is written independently of the Quarantine runtime. It has its own camera, maps, collisions, interactions, actors, audio, UI, contract state and ammunition system. Independently licensed models and textures remain credited. See [rebuild/README.md](rebuild/README.md) and [rebuild/CREDITS.md](rebuild/CREDITS.md). The prior adaptation and its saves remain available for comparison.
