# Cash on Exit

[Play Cash on Exit](https://leolunelove.github.io/cash-on-exit/) · Field Build 09 · Desktop mouse and keyboard · WebGL 2

Take a private contract, meet the contact and get out alive. Payment clears when you extract.

- **Enter safehouse** to read an offer at the desk. Choose **Accept & depart** to go straight to the van, or **Accept & stay** to visit the workbench before leaving through the street door. Open your case, step outside and speak to your contact.
- **Training** goes straight to Paintball, Airsoft Gun Game, Kill House or Classic Zombies. The same exercises are available at the workbench.
- **Controls** lists bindings. Navigate menus with the mouse or ↑ / ↓ and Enter. Esc goes back or pauses. M toggles sound.

Move with WASD. Hold Shift to run or Ctrl to walk quietly. Use E to interact, pick up a distraction while looking down or advance a conversation. Hold E to extract or repair a barrier. Throw with G or left click. X sets the object down. Glass breaks and metal can be recovered. The infected investigate impacts, doors, steps and shots.

Field Build 09 adds two-handed case pickups, moving door grips and distinct motion and audio for each loadout. The bodycam follows your stride and reacts to turns. The system reduced-motion preference softens camera movement.

Saves stay in this browser under `cash-on-exit.original.v1`. The previous /rebuild/ URL forwards to the same game at the root. The older prototype is archived in Git history.

## Local play

The web archive includes a macOS launcher that uses Python 3. Alternatively run `node serve.mjs` from the unpacked web archive and visit http://127.0.0.1:5512/.

## Development

Use Node 24. Run `npm ci`, then `npm run dev`. The active source is in `rebuild/src`. Dev mode uses original art from `public`. Production uses the explicit manifest in `rebuild/assets.mjs` and repacks textures at build time. No hosted art or font services are required.

Run `npm run release` for tests, the self-contained `dist` folder, asset verification and both ZIP archives in `release`. Use `npm run serve` to preview the production files. GitHub Actions can publish a verified release from main via the Playtest workflow.

[Credits and licenses](CREDITS.md)
