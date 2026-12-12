import { defineConfig } from "vite";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assets } from "./assets.mjs";
const root = path.dirname(fileURLToPath(import.meta.url)),
  publicRoot = path.resolve(root, "../public");
export default defineConfig({
  root,
  base: "./",
  publicDir: false,
  server: { host: "127.0.0.1", port: 5520, strictPort: true },
  plugins: [
    {
      name: "licensed-local-art",
      configureServer(server) {
        server.middlewares.use("/assets/", (req, res, next) => {
          const key = decodeURIComponent((req.url ?? "").split("?")[0]).replace(
            /^\//,
            "",
          );
          const source = assets[key];
          if (!source) return next();
          res.setHeader(
            "Content-Type",
            key.endsWith(".jpg")
              ? "image/jpeg"
              : key.endsWith(".ttf")
                ? "font/ttf"
                : "application/octet-stream",
          );
          fs.createReadStream(path.join(publicRoot, source))
            .on("error", () => {
              res.statusCode = 404;
              res.end();
            })
            .pipe(res);
        });
      },
    },
  ],
  build: {
    outDir: "../dist",
    license: { fileName: "THIRD-PARTY-NOTICES.md" },
    emptyOutDir: true,
    chunkSizeWarningLimit: 1000,
  },
});
