# Build 17 playtest — 29 November 2026

Live target: https://leolunelove.github.io/cash-on-exit/

## Manual contract run

Played Past Due on the deployed Build 17 using ordinary UI, mouse clicks and keyboard controls. No development QA commands, objective advancement or teleporting were used.

- Entered Contract Work, walked to the desk and accepted Past Due.
- Walked back to the street door and departed for Morrow Court.
- Took the Service Pistol from its case inside the van, opened the rear doors and walked outside.
- Completed both caretaker briefing lines, opened the building entrance and entered through the doorway.
- Opened the living-room door, found Owen Rusk and acknowledged his payment instructions.
- Opened the utility-room door and collected the payment case.
- Returned along the corridor and held E at the entrance to extract.
- Result: Contract settled, 748 CR, 1:40 on site.
- Returned to the safehouse and walked to the workbench. Available balance: 748 CR.
- Launched Kill House from the physical workbench.

Door clearance correctly stopped an opening entrance leaf when the player stood in its swing. Stepping back allowed it to finish opening.

## Shotgun

Tested the Pump Shotgun with native mouse input in local and live Kill House. With four shells remaining, R began a two-shell top-up. The first insertion changed the visible tube count to five, with one of two shells loaded. Left mouse interrupted the reload and fired, leaving four shells. This verifies that a seated shell is retained and the interrupting click fires. A full top-up and pause/resume were also exercised locally. Automated shell-reload checks cover empty-tube interruption, partial completion, reserve accounting, weapon changes and shared animation timing.

## Interface checks and fixes

- Shared panel frame, bounded internal scrolling, larger text and controls across safehouse, contracts and training.
- Main menu and workstation checked at 1280×720, 570×745 and 360×740. The 570×745 main menu fits without internal overflow.
- Contract and training pause/controls checked at 570×745; contract HUD checked at 1280×720 and 570×745.
- Checked Tab focus wrapping in contract controls, including automatic scrolling to focused controls.
- Hidden live objectives and telemetry beneath held menus; physical workstations remain non-modal.
- Restored the next-room direction/distance hint; added Page Up/Down and Home fallback look controls.
- Separated camera timestamp, footer, fallback instructions, interaction prompt and telemetry. Added dark backing for objectives against bright room lighting.
- Corrected entry-specific CSS overriding shared contract spacing and centered the interaction prompt.

Validation: 368 automated checks passed; production build and release-reference verification passed. Browser playtesting covers the complete Past Due loop and the shotgun checks above. It does not claim completion of every contract or all ten Kill House releases.
