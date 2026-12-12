import sharp from "sharp";
import fs from "node:fs/promises";
import path from "node:path";

export const webPath = (key) => key.replace(/\.(jpg|png)$/, ".webp");
const word = (n) => {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32LE(n);
  return bytes;
};
const pad = (bytes, fill = 0) =>
  Buffer.concat([bytes, Buffer.alloc(-bytes.length & 3, fill)]);
const encode = (bytes, size, quality) =>
  sharp(bytes)
    .resize({
      width: size,
      height: size,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality, effort: 4, smartSubsample: true })
    .toBuffer();

// Replace only image ranges. Keep the authored geometry, animations and
// meshopt streams byte-for-byte, including the separate fallback buffer.
export async function packModel(bytes, key) {
  const end = 20 + bytes.readUInt32LE(12);
  const doc = JSON.parse(bytes.subarray(20, end));
  if (!doc.images?.length || doc.extensionsUsed?.includes("EXT_texture_webp"))
    return bytes;
  const bin = bytes.subarray(end + 8);
  const views = doc.images.map((i) => doc.bufferViews[i.bufferView]);
  const pieces = [];
  let cursor = 0,
    offset = 0;
  const changes = [];
  for (const v of [...views].sort((a, b) => a.byteOffset - b.byteOffset)) {
    const start = v.byteOffset ?? 0,
      finish = start + v.byteLength;
    if (v.buffer !== 0 || start < cursor || finish > bin.length)
      throw Error("Unexpected image range in " + key);
    const prop = key.startsWith("props/");
    const image = await encode(
      bin.subarray(start, finish),
      prop ? 1024 : 1536,
      prop ? 81 : 88,
    );
    const gap = bin.subarray(cursor, start);
    pieces.push(gap);
    offset += gap.length;
    v.byteOffset = offset;
    v.byteLength = image.length;
    const packed = pad(image);
    pieces.push(packed);
    offset += packed.length;
    cursor = Math.min(bin.length, (finish + 3) & ~3);
    // Some exports pack consecutive PNGs without padding.
    const next = views.find(
      (o) => o !== v && o.byteOffset >= finish && o.byteOffset < cursor,
    );
    if (next) cursor = next.byteOffset;
    changes.push([cursor, offset - cursor]);
  }
  pieces.push(bin.subarray(cursor));
  const packed = pad(Buffer.concat(pieces));
  doc.buffers[0].byteLength = packed.length;
  function shift(view) {
    if (view?.buffer !== 0) return;
    const start = view.byteOffset ?? 0;
    view.byteOffset =
      start + (changes.findLast(([at]) => at <= start)?.[1] ?? 0);
    if (view.byteOffset + view.byteLength > packed.length)
      throw Error("Bad offset in " + key);
  }
  for (const v of doc.bufferViews) {
    if (!views.includes(v)) shift(v);
    shift(v.extensions?.EXT_meshopt_compression);
  }
  for (const image of doc.images) image.mimeType = "image/webp";
  for (const t of doc.textures) {
    t.extensions ??= {};
    t.extensions.EXT_texture_webp = { source: t.source };
    delete t.source;
  }
  (doc.extensionsUsed ??= []).push("EXT_texture_webp");
  (doc.extensionsRequired ??= []).push("EXT_texture_webp");
  const json = pad(Buffer.from(JSON.stringify(doc)), 32);
  return Buffer.concat([
    bytes.subarray(0, 8),
    word(28 + json.length + packed.length),
    word(json.length),
    Buffer.from("JSON"),
    json,
    word(packed.length),
    Buffer.from("BIN\0"),
    packed,
  ]);
}
export async function packArt(root, assets, out) {
  const queue = Object.entries(assets);
  async function worker() {
    while (queue.length) {
      const [key, file] = queue.shift();
      const target = path.join(out, "assets", webPath(key));
      await fs.mkdir(path.dirname(target), { recursive: true });
      let data = await fs.readFile(path.join(root, "public", file));
      if (key.endsWith(".glb")) data = await packModel(data, key);
      if (key.endsWith(".gltf")) {
        const json = JSON.parse(data);
        for (const img of json.images) img.uri = webPath(img.uri);
        data = JSON.stringify(json);
      }
      if (webPath(key) !== key) {
        const detail = key.startsWith("operator/") || key.startsWith("people/");
        const base = key.endsWith("baseColor.jpg");
        data = await encode(
          data,
          detail ? 1536 : base ? 1280 : 1024,
          detail ? 89 : base ? 84 : 81,
        );
      }
      await fs.writeFile(target, data);
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
}
