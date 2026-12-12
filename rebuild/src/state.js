import { reloadPlan, advanceReload } from "./math.js";
export const WEAPONS = {
  pistol: {
    id: "pistol",
    name: "Service pistol",
    capacity: 15,
    reserve: 45,
    damage: 40,
    delay: 0.26,
    reload: 1.8,
    price: 0,
    length: 0.217,
  },
  shotgun: {
    id: "shotgun",
    name: "Pump shotgun",
    capacity: 6,
    reserve: 24,
    damage: 26,
    pellets: 6,
    spread: 0.055,
    delay: 0.85,
    reload: 3.2,
    shell: true,
    price: 1100,
    length: 1.0,
  },
  carbine: {
    id: "carbine",
    name: "Service carbine",
    capacity: 30,
    reserve: 90,
    damage: 36,
    delay: 0.13,
    reload: 2.25,
    auto: true,
    price: 1800,
    length: 0.78,
  },
  marker: {
    id: "marker",
    name: "Paintball marker",
    capacity: 20,
    reserve: 120,
    damage: 25,
    delay: 0.2,
    reload: 1.9,
    price: 0,
    length: 0.75,
  },
};
export const JOBS = [
  {
    id: "debt",
    name: "A quiet collection",
    site: "ASH COURT / FLAT 04",
    fee: 700,
    type: "COLLECTION",
    brief:
      "Daniel Voss has your client’s payment. Find him in the front room, collect the case from the back utility room, and leave. Keep him alive.",
    contact: "The caretaker",
    lines: [
      "Voss is in the front room on the left. He knows you are coming.",
      "No trouble, please. Get the payment and come back out the same way.",
    ],
  },
  {
    id: "clear",
    name: "After the last shift",
    site: "CALDER WORKS / ANNEX B",
    fee: 950,
    type: "CONTAINMENT",
    brief:
      "The night shift never checked out. Four infected people remain inside the annex. Clear the rooms, secure the incident file and extract.",
    contact: "Site security",
    lines: [
      "Four people are still in there. They are infected. They are not responding.",
      "The incident file is in the rear office. Bring it back once the building is clear.",
    ],
  },
  {
    id: "clear",
    location: "market",
    name: "Cold chain",
    site: "NORTHWAY MARKET",
    type: "CONTAINMENT",
    fee: 1100,
    brief:
      "Only the dairy chillers are still running. Clear four infected from the shop, collect the incident file in the stockroom and get out.",
    contact: "The night manager",
    lines: [
      "I locked up when they stopped answering. Four of my staff are still inside.",
      "The stockroom door is past the freezers on the right. The file is in there.",
    ],
    spawns: [
      [-2.3, 0, -5.98],
      [2.48, 0, -4.18],
      [0.14, 0, -6.94],
      [-1.13, 0, -8.71],
    ],
  },
];
export function loadProfile(storage) {
  try {
    const p = JSON.parse(
      (storage ?? globalThis.localStorage).getItem("cash-on-exit.original.v1"),
    );
    if (p && Number.isFinite(p.cash) && p.cash >= 0)
      return {
        cash: p.cash,
        owned: [
          "pistol",
          ...new Set(
            (Array.isArray(p.owned) ? p.owned : []).filter(
              (id) =>
                Object.hasOwn(WEAPONS, id) &&
                id !== "pistol" &&
                id !== "marker",
            ),
          ),
        ],
        weapon:
          Object.hasOwn(WEAPONS, p.weapon) &&
          p.weapon !== "marker" &&
          Array.isArray(p.owned) &&
          p.owned.includes(p.weapon)
            ? p.weapon
            : "pistol",
        jobs: Math.max(0, Math.floor(Number(p.jobs) || 0)),
      };
  } catch {}
  return { cash: 0, owned: ["pistol"], weapon: "pistol", jobs: 0 };
}
export function saveProfile(p, storage) {
  try {
    (storage ?? globalThis.localStorage).setItem(
      "cash-on-exit.original.v1",
      JSON.stringify(p),
    );
    return true;
  } catch {
    return false;
  }
}
export class Session {
  constructor() {
    this.phase = "safehouse";
    this.job = JOBS[0];
    this.step = 0;
    this.hp = 100;
    this.time = 0;
    this.ready = false;
    this.talking = 0;
    this.complete = false;
    this.dead = false;
    this.kills = 0;
    this.payout = 0;
    this.extraction = 0;
    this.mode = "contracts";
  }
  begin(job, mode = "contracts") {
    Object.assign(this, {
      job,
      mode,
      phase: "arrival",
      step: 0,
      hp: 100,
      time: 0,
      ready: false,
      talking: 0,
      complete: false,
      dead: false,
      kills: 0,
      payout: 0,
      extraction: 0,
    });
  }
  hit(damage) {
    if (this.phase === "settled" || this.dead) return;
    this.hp = Math.max(0, this.hp - damage);
    if (this.hp === 0) this.dead = true;
  }
  extract(dt, held, near) {
    if (
      this.dead ||
      !held ||
      !near ||
      this.phase !== "inside" ||
      !this.complete
    ) {
      this.extraction = 0;
      return false;
    }
    this.extraction += dt;
    if (this.extraction >= 2) {
      this.phase = "settled";
      this.payout =
        this.job.fee + Math.max(0, Math.round(100 - this.time * 0.35));
      return true;
    }
    return false;
  }
}
export class Magazine {
  constructor(id = "pistol") {
    this.equip(id);
  }
  equip(id) {
    this.weapon = WEAPONS[id];
    this.ammo = this.weapon.capacity;
    this.reserve = this.weapon.reserve;
    this.plan = null;
    this.cooldown = 0;
    this.shot = 0;
  }
  reload() {
    if (this.plan || this.cooldown > 0) return false;
    this.plan = reloadPlan(this.weapon, this.ammo, this.reserve);
    return !!this.plan;
  }
  fire() {
    if (this.cooldown > 0 || this.ammo === 0 || (this.plan && !this.plan.shell))
      return false;
    this.plan = null;
    this.ammo--;
    this.cooldown = this.weapon.delay;
    this.shot++;
    return true;
  }
  update(dt) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.plan) {
      const n = advanceReload(this.plan, dt);
      this.ammo += n;
      this.reserve -= n;
      if (this.plan.elapsed >= this.plan.duration) this.plan = null;
      return n;
    }
    return 0;
  }
}
