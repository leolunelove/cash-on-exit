import { build } from "vite";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assets } from "./assets.mjs";
import { packArt } from "./pack-art.mjs";
import { copyNotices } from "../tools/release-files.mjs";
const root = fileURLToPath(new URL("../", import.meta.url));
const dist = path.join(root, "dist");
await build({ configFile: path.join(root, "rebuild/vite.config.js") });
await packArt(root, assets, dist);
await copyNotices();
await fs.copyFile(
  path.join(root, "node_modules/three/LICENSE"),
  path.join(dist, "THREE-LICENSE.txt"),
);
await fs.mkdir(path.join(dist, "rebuild"), { recursive: true });
await fs.writeFile(
  path.join(dist, "rebuild/index.html"),
  `<!doctype html><meta charset="utf-8"><title>Cash on Exit</title><script>location.replace('../'+location.search+location.hash)</script><a href="../">Play Cash on Exit</a>`,
);
