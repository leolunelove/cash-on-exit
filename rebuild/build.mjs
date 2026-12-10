import { build } from "vite";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assets } from "./assets.mjs";
const root = path.dirname(fileURLToPath(import.meta.url));
await build({ configFile: path.join(root, "vite.config.js") });
for (const [target, source] of Object.entries(assets)) {
  const to = path.join(root, "dist/assets", target);
  await fs.mkdir(path.dirname(to), { recursive: true });
  await fs.copyFile(path.join(root, "../public", source), to);
}
for (const name of [
  "CREDITS.md",
  "LICENSE",
  "README.md",
  "PLAYTEST.md",
  "Play Cash on Exit.command",
])
  await fs.copyFile(path.join(root, name), path.join(root, "dist", name));
await fs.writeFile(path.join(root, "dist/.nojekyll"), "");
console.log("Original Cash on Exit build ready: rebuild/dist");

await fs.copyFile(
  path.join(root, "../node_modules/three/LICENSE"),
  path.join(root, "dist/THREE-LICENSE.txt"),
);
if (process.argv.includes("--integrate")) {
  await fs.rm(path.join(root, "../dist/rebuild"), {
    recursive: true,
    force: true,
  });
  await fs.cp(path.join(root, "dist"), path.join(root, "../dist/rebuild"), {
    recursive: true,
  });
  console.log("Integrated original rebuild at /rebuild/");
}
