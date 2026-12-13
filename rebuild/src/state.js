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
import { nightJobs } from "./night-jobs.js";
export const JOBS = [
  {
    id: "debt",
    location: "flat",
    name: "Rent day",
    site: "WICK HOUSE / 3B",
    type: "COLLECTION",
    fee: 750,
    brief:
      "The tenant has missed three payments. Speak to Daniel in the sitting room and recover the cash. The client wants him alive.",
    contact: "The caretaker",
    lines: [
      "Daniel’s in the sitting room past the kitchen.",
      "Keep it calm and he’ll tell you where the money is.",
    ],
    person: "Daniel Voss",
    personAt: [-2.45, -3.37],
    find: "Speak to Daniel in the sitting room",
    answer:
      "It’s in the little window bay behind the bed. Down the hall on your right. Take it and go.",
    goal: [3.46, -11.238],
    objective: "Collect the bedroom case",
    item: "payment",
    floor: "wood",
    loose: [
      ["can", -1.58, 0.065, -2.29],
      ["bottle", 2.4, 0.13, -5.5],
    ],
  },
  {
    id: "clear",
    location: "market",
    cast: ["worker", "female", "resident", "contact"],
    name: "Cold chain",
    site: "NORTHWAY MARKET",
    type: "CONTAINMENT",
    fee: 1100,
    brief:
      "Only the dairy chillers are still running. Clear four infected from the shop, collect the incident file at the receiving dock and get out.",
    contact: "The night manager",
    lines: [
      "I locked up when they stopped answering. Four of my staff are still inside.",
      "The stockroom door is past the freezers on the right. Turn right again. Look for the loading shutter.",
    ],
    spawns: [
      [-2.3, -5.98],
      [2.48, -4.18],
      [0.14, -6.94],
      [-1.13, -8.71],
    ],
    area: "market",
    goal: [6.19, -6.033],
    objective: "Recover the file at Dock 2",
    item: "file",
    loose: [
      ["bottle", 1.92, 1.063, -0.58],
      ["can", -1.73, 0.065, -2.7],
      ["bottle", 3.64, 1.094, -3.17],
      ["can", 0.51, 0.065, -5.49],
    ],
  },
  {
    id: "recover",
    location: "wash",
    cast: ["resident", "female", "contact"],
    name: "Spin cycle",
    site: "24H / RINSE",
    type: "RECOVERY",
    fee: 850,
    brief:
      "A courier hid the night deposit behind the machines. Slip past the infected or distract them with loose cans. Bring back the deposit.",
    contact: "The attendant",
    lines: [
      "They followed the courier inside. I can still hear them behind the dryers.",
      "Left past the last dryer. Follow the red pipes to the hot return. The case is there.",
    ],
    spawns: [
      [-2.78, -4.95],
      [2.31, -6.41],
      [-0.25, -8.84],
    ],
    goal: [-5.47, -4.799],
    objective: "Get the deposit by the red pipes",
    item: "deposit",
    loose: [
      ["can", 0.44, 0.065, -1.09],
      ["bottle", -2.44, 0.13, -1.45],
      ["can", 2.32, 0.065, -4.8],
    ],
  },
  {
    id: "clear",
    location: "clinic",
    cast: ["contact", "female", "resident", "contact", "resident"],
    name: "No visitors",
    site: "ST ANNE / URGENT CARE",
    type: "CONTAINMENT",
    fee: 1350,
    brief:
      "Five patients were left behind after isolation failed. Clear the clinic, retrieve the sample case from triage and bring the case back to the van.",
    contact: "The duty nurse",
    lines: [
      "The waiting room leads to the ward on the right. They’ve been moving between the beds.",
      "Go left at the last bed. The case is in the specimen room behind triage.",
    ],
    spawns: [
      [-2.83, -2.78],
      [1.74, -4.88],
      [2.15, -8.25],
      [-1.4, -5.06],
      [-2.32, -8.52],
    ],
    area: "clinic",
    goal: [-2.16, -12.047],
    objective: "Recover the case in Specimens",
    item: "samples",
    loose: [
      ["can", 0.48, 0.065, -1.25],
      ["bottle", 1.97, 0.13, -6.42],
    ],
  },
  {
    id: "debt",
    location: "press",
    name: "Paper trail",
    site: "ROWE PRINT / UNIT 6",
    type: "REPOSSESSION",
    fee: 975,
    brief:
      "The press is printing forged invoices. Find the foreman and recover the original ledger from the filing room. Everyone walks away.",
    contact: "The auditor",
    lines: [
      "Look for Luis by the printing press on the right. He was the last one on shift.",
      "I need the original book. Don’t let him give you a copy.",
    ],
    person: "Luis Serra",
    personAt: [2.86, -4.51],
    find: "Find Luis on the print floor",
    answer:
      "The ledger’s in the archive. Go past the cutting table, left through the green door, then right behind the files. Under M to Z.",
    goal: [1.84, -10.651],
    objective: "Take the archive ledger",
    item: "ledger",
    floor: "damagedFloor",
    loose: [
      ["nut", 0.5, 0.04, -2],
      ["bottle", -1.72, 0.13, -3.83],
    ],
  },
  ...nightJobs,
];
export function readyForPickup(s) {
  if (!s.job.item || (s.job.pager && !s.hasFob)) return false;
  return s.job.id === "debt"
    ? s.step === 1
    : s.job.id === "recover" || s.kills >= s.job.spawns.length;
}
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
    this.route = null;
    this.extraction = 0;
    this.mode = "contracts";
  }
  begin(job, mode = "contracts") {
    Object.assign(this, {
      job,
      mode,
      phase: "arrival",
      step: 0,
      readTime: 0,
      hasFob: false,
      evidenceTime: 0,
      logRead: false,
      spare: false,
      recall: false,
      verifying: false,
      hp: 100,
      time: 0,
      ready: false,
      talking: 0,
      complete: false,
      dead: false,
      kills: 0,
      payout: 0,
      route: null,
      departure: 0,
      reopen: false,
      wasDrawn: false,
      extraction: 0,
    });
  }
  hit(damage) {
    if (this.phase === "settled" || this.dead) return;
    this.hp = Math.max(0, this.hp - damage);
    if (this.hp === 0) this.dead = true;
  }
  extract(dt, held, aboard, sealed) {
    if (
      this.dead ||
      !held ||
      !aboard ||
      this.mode !== "contracts" ||
      this.phase !== "inside" ||
      !this.complete
    ) {
      this.extraction = 0;
      return false;
    }
    // A stalled door cannot be bypassed by a long frame or a held key.
    this.extraction = Math.min(sealed ? 2 : 1.1, this.extraction + dt);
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
    this.overrun = 0;
    this.shot = 0;
  }
  reload() {
    if (this.plan || this.cooldown > 0) return false;
    this.plan = reloadPlan(this.weapon, this.ammo, this.reserve);
    return !!this.plan;
  }
  fire(continuous = false) {
    if (this.cooldown > 0 || this.ammo === 0 || (this.plan && !this.plan.shell))
      return false;
    this.plan = null;
    this.ammo--;
    // A held burst keeps its fractional clock. A tap starts a new one.
    // Never pay back a long stall with a pair of shots on adjacent frames.
    const carry = continuous && this.weapon.auto ? this.overrun : 0;
    this.cooldown =
      this.weapon.delay - Math.min(carry, this.weapon.delay * 0.32);
    this.overrun = 0;
    this.shot++;
    return true;
  }
  update(dt) {
    if (dt > 0) {
      this.overrun = this.cooldown > 0 ? Math.max(0, dt - this.cooldown) : 0;
      this.cooldown = this.cooldown - dt < 1e-8 ? 0 : this.cooldown - dt;
    }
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
