// Adapt only after sustained pressure. A doorway load, tab switch or one
// slow shader compile shouldn't resize all of the render targets.
export class FrameBudget {
  constructor() {
    this.level = 0;
    this.reset();
  }
  reset() {
    this.seconds = this.frames = this.late = this.fast = 0;
    this.cool = 0;
  }
  sample(dt) {
    if (dt <= 0) return false;
    // A stalled tab contributes one bounded sample. Sustained very slow
    // rendering must still be able to lower the cost of the next frame.
    dt = Math.min(dt, 0.08);
    this.seconds += dt;
    this.frames++;
    if (dt > 0.023) this.late++;
    if (dt < 0.018) this.fast++;
    if (this.seconds < 2) return false;
    const previous = this.level;
    if (this.late > this.frames * 0.3 && this.seconds / this.frames > 0.022) {
      this.level = Math.min(3, this.level + 1);
      this.cool = 0;
    } else if (this.fast > this.frames * 0.92) {
      if (++this.cool >= 5 && this.level > 0) {
        this.level--;
        this.cool = 0;
      }
    } else this.cool = 0;
    this.seconds = this.frames = this.late = this.fast = 0;
    return previous !== this.level;
  }
  ratio(w, h, dpr) {
    const pixels = Math.max(1, w * h);
    const native = Math.min(dpr, 1.5, Math.sqrt(3686400 / pixels));
    // Preserve fine detail on laptop displays and a native HTML overlay.
    const floor = Math.min(
      native,
      Math.max(native * 0.64, Math.sqrt(710000 / pixels)),
    );
    return native + (floor - native) * (this.level / 3);
  }
}
