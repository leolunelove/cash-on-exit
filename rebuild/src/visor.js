import { smooth } from "./motion.js";

export function danger(people, player) {
  return people.some(
    (a) =>
      !a.dead &&
      a.kind === "infected" &&
      (a.swing ||
        (a.awareness?.visible &&
          a.pos.distanceToSquared(player) < 10.24 &&
          Math.abs(a.pos.y - player.y) < 1.35)),
  );
}
export class Visor {
  constructor() {
    this.reset();
  }
  reset() {
    this.down = false;
    this.position = 0;
    this.gesture = null;
    this.threat = false;
    this.ready = false;
  }
  set(down, sound, reduced, urgent = false) {
    if (this.down === down) return;
    this.down = down;
    if (reduced) {
      this.gesture = null;
      this.position = Number(down);
      sound.gear("visor");
      return;
    }
    // Dedicated clock so surprise protection never consumes a movement,
    // pickup or combat input and cannot cancel a pending interaction.
    this.gesture = {
      kind: "visor",
      time: 0,
      contact: 0.161,
      hold: 0.383,
      end: 0.606,
      bias: 0,
      rate: urgent ? 1.63 : 1,
      from: this.position,
      down,
      clicked: false,
    };
    sound.gear("fabric");
  }
  update(dt, sound) {
    const g = this.gesture;
    if (!g || dt <= 0) return;
    g.time += dt * g.rate;
    this.position =
      g.from + (Number(g.down) - g.from) * smooth(g.time, 0.142, 0.362);
    if (!g.clicked && g.time >= 0.362) {
      g.clicked = true;
      sound.gear("visor");
    }
    if (g.time >= g.end) this.gesture = null;
  }
}
