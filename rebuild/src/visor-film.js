import { CanvasTexture, LinearFilter } from "three";
import { smooth } from "./motion.js";

// Opaque two-channel coverage atlas. Red carries wet transfer, green
// carries mineral dust. Repaint only on an impact or at glove contact.
const W = 640,
  H = 360;
function film() {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d", { alpha: false });
  const texture = new CanvasTexture(c);
  texture.generateMipmaps = false;
  texture.minFilter = LinearFilter;
  return { ctx, texture };
}

export function coverage(kind, dist, position) {
  if (position < 0.83 || !(dist >= 0)) return 0;
  if (kind === "contact") return 0.82;
  const max = kind === "dust" ? 2.4 : 3.65;
  return dist >= max ? 0 : Math.max(0, 1 - (dist / max) ** 1.5);
}

function bead(ctx, x, y, r, dust, angle, strength) {
  const c = dust ? "0,255,0" : "255,0,0";
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(1 + 0.76 * Math.random(), 0.68 + 0.35 * Math.random());
  ctx.globalAlpha = strength;
  if (r > 2) {
    const paint = ctx.createRadialGradient(0, 0, 0.13 * r, 0, 0, r * 1.25);
    paint.addColorStop(0, "rgba(" + c + ",.88)");
    paint.addColorStop(0.53, "rgba(" + c + "," + (dust ? 0.48 : 1) + ")");
    paint.addColorStop(1, "rgba(" + c + ",0)");
    ctx.fillStyle = paint;
  } else ctx.fillStyle = "rgb(" + c + ")";
  ctx.beginPath();
  if (r > 3) {
    for (let i = 0; i < 20; i++) {
      const a = i * 0.314159;
      const span = r * (0.8 + Math.random() * 0.58);
      ctx.lineTo(span * Math.cos(a), span * Math.sin(a));
    }
    ctx.closePath();
  } else ctx.arc(0, 0, r, 0, 6.284);
  ctx.fill();
  ctx.restore();
}

export class VisorFilm {
  constructor(uniforms) {
    this.u = uniforms;
    this.front = film();
    this.old = film();
    this.reset();
  }
  reset() {
    for (const { ctx } of [this.front, this.old]) {
      ctx.fillStyle = "black";
      ctx.fillRect(0, 0, W, H);
    }
    this.u.uStains.value = this.front.texture;
    this.u.uBeforeWipe.value = this.old.texture;
    this.u.uDirty.value = 0;
    this.u.uSwipe.value = -1;
    this.residue = false;
    this.fresh = false;
    this.wiping = false;
  }
  hit(kind, strength, bearing = 0) {
    if (strength <= 0.04) return;
    const dust = kind === "dust",
      ctx = this.front.ctx;
    const side =
      Math.abs(bearing) > 0.18
        ? Math.sign(bearing)
        : Math.random() < 0.5
          ? -1
          : 1;
    const x = W * (0.5 + side * (0.135 + 0.245 * Math.random())),
      y = H * (0.12 + Math.random() * 0.73);
    const a = Math.atan2(y - H / 2, x - W / 2);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const n = Math.floor((dust ? 105 : 69) * strength);
    for (let i = 0; i <= n; i++) {
      const angle = a + 3.64 * (Math.random() - 0.5);
      const t = i === 0 ? 0 : Math.random() ** 1.58;
      const offset = t * (dust ? 170 : 134);
      const px = x + offset * Math.cos(angle),
        py = y + offset * Math.sin(angle);
      const r =
        (i === 0
          ? dust
            ? 19
            : 12
          : 0.48 + Math.random() ** 4 * (dust ? 5 : 7) * (1 - 0.81 * t)) *
        (0.55 + 0.65 * strength);
      bead(
        ctx,
        px,
        py,
        r,
        dust,
        angle,
        (dust ? 0.49 : 0.77) * (0.51 + strength * 0.46),
      );
      if (!dust && i === 0 && strength > 0.5) {
        for (let k = 1; k < 28; k++)
          bead(
            ctx,
            x + Math.sin(k * 0.13),
            y + k,
            r * (0.125 + 0.017 * Math.max(0, k - 19)),
            false,
            1.55,
            0.17,
          );
      }
    }
    ctx.restore();
    this.front.texture.needsUpdate = true;
    this.u.uDirty.value = 1;
    this.fresh = true;
  }
  start(sound) {
    this.wiping = true;
    sound.noise(0.39, 0.077, 1120);
    sound.noise(0.14, 0.04, 3100);
    [this.old, this.front] = [this.front, this.old];
    const src = this.old.ctx.canvas,
      out = this.front.ctx;
    out.fillStyle = "black";
    out.fillRect(0, 0, W, H);
    if (this.fresh) {
      // Offset real samples along the glove's arc. Alternate pressure
      // across fingers and leave a small ridge at the right of each streak.
      out.save();
      out.globalCompositeOperation = "lighter";
      for (let i = 0; i < 21; i++) {
        const dx = 2 + i * 5.3;
        out.globalAlpha = 0.098 * (1 - i / 28);
        out.drawImage(src, dx, -Math.sin(i * 0.18) * 6, W + dx * 0.27, H + 3);
      }
      // A small fraction stays under each fingertip as the glove travels.
      // Preserve fine, nearly parallel streaks between the softer drag marks.
      out.globalAlpha = 0.21;
      for (let y = 0; y < H; y += 5) {
        const pull = 45 + Math.random() * 115;
        out.drawImage(src, 0, y, W, 1, pull * 0.14, y, W + pull, 0.98);
      }
      out.globalCompositeOperation = "source-over";
      for (let y = 0; y < H; y += 2) {
        out.globalAlpha =
          0.16 + 0.37 * Math.random() + 0.15 * Math.cos(y * 0.22);
        out.fillRect(0, y, W, 2);
      }
      out.restore();
    }
    this.residue = this.fresh;
    this.fresh = false;
    this.u.uBeforeWipe.value = this.old.texture;
    this.u.uStains.value = this.front.texture;
    this.front.texture.needsUpdate = true;
    this.u.uSwipe.value = 0;
  }
  update(gesture, reduced) {
    if (!this.wiping) return;
    const t = gesture?.kind === "wipe" ? gesture.time : 1;
    const f = smooth(t, 0.15, 0.68);
    this.u.uSwipe.value = reduced ? Number(f >= 0.5) : f;
    if (f >= 1) {
      this.wiping = false;
      this.u.uSwipe.value = -1;
      this.u.uDirty.value = Number(this.fresh || this.residue);
    }
  }
}
