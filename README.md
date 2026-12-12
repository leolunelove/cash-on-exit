# Cash on Exit

[Play Cash on Exit](https://leolunelove.github.io/cash-on-exit/) · Field Build 11 · Desktop mouse and keyboard · WebGL 2

Take a private contract, meet the contact and get out alive. Payment clears when you extract.

- **Contracts** starts in the safehouse. Read an offer at the desk. Choose **Accept & depart** to go straight to the van, or **Accept & stay** to visit the workbench before leaving through the street door. Open your case, step outside and speak to your contact.
- **Classic Zombies** is endless survival. Listen for boards breaking, repair windows for points and survive the next wave.
- **Bot Match** is a local free-for-all against four computer opponents. The first player to ten wins. Press 1, 2 or 3 to switch equipment in either arena mode.
- **Controls** lists bindings. Navigate menus with the mouse or ↑ / ↓ and Enter. Esc goes back or pauses. M toggles sound.

Move with WASD. Hold Shift to run or Ctrl to walk quietly. Use E to interact, pick up a distraction while looking down or advance a conversation. Hold E to extract or repair a barrier. Throw with G or left click. X sets the object down. Glass breaks and metal can be recovered. The infected investigate impacts, doors, steps and shots.

Field Build 11 adds **Cold chain**. Use **Next contract** at the desk until Northway Market appears. Follow the lit dairy case or cut through the dark aisles. Press F for the flashlight. The stockroom is past the freezers on the right.

Infected now stumble, brace against reachable surfaces and lose their grip when struck again. The animation hands off to the simulated fall from the current pose. Material sounds and room ambience are synthesized locally. The system reduced-motion preference softens camera movement.

Saves stay in this browser under `cash-on-exit.original.v1`. The previous /rebuild/ URL forwards to the same game at the root. The older prototype is archived in Git history.

## Local play

The web archive includes a macOS launcher that uses Python 3. Alternatively run `node serve.mjs` from the unpacked web archive and visit http://127.0.0.1:5512/.

## Development

Use Node 24. Run `npm ci`, then `npm run dev`. The active source is in `rebuild/src`. Dev mode uses original art from `public`. Production uses the explicit manifest in `rebuild/assets.mjs` and repacks textures at build time. No hosted art or font services are required.

Run `npm run release` for tests, the self-contained `dist` folder, asset verification and both ZIP archives in `release`. Use `npm run serve` to preview the production files. GitHub Actions can publish a verified release from main via the Playtest workflow.

[Credits and licenses](CREDITS.md)
