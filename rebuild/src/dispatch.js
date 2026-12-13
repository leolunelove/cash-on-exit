// The desk deals one address at a time. Hold a complete offer (including its
// inhabitants and lighting) so opening the brief or retrying never rerolls it.
const utility = {
  flat: [
    "Borrowed current",
    "3B",
    "the window bay behind the bed",
    "Someone ran a line through the bedroom window. The meter’s hot enough to smell from the stairs.",
    false,
  ],
  market: [
    "Spoilage",
    "DOCK 2",
    "the loading shutter at Dock 2",
    "The stockroom flooded. The lights are still on and there’s a buzz coming off the loading shutter.",
    false,
  ],
  wash: [
    "Dry run",
    "WASH",
    "the red pipes behind the dryers",
    "The pump’s been running dry since Tuesday. You can hear it from the flats above.",
    false,
  ],
  clinic: [
    "Reserve supply",
    "TRIAGE",
    "Specimens behind triage",
    "The freezer alarm stopped at four. We have until morning to save what’s left.",
    true,
  ],
  press: [
    "Overrun",
    "PRESS",
    "the archive past the green door",
    "We fired the whole shift on Friday. The press is still feeding paper into a locked room.",
    false,
  ],
  motel: [
    "Exit lights",
    "FLOOR 1",
    "the linen room through 104",
    "The stair lights went out with the lift. Someone’s been trying every handle in the dark.",
    true,
  ],
  diner: [
    "Cold store",
    "WALK IN",
    "the cold store through the green door",
    "The thermometer’s been climbing for hours. The kitchen’s empty except for the flies.",
    true,
  ],
  storage: [
    "Blind spot",
    "BAY 39",
    "bay 39 past the orange shutters",
    "The cameras went down one at a time. The last image was a hand over the lens in bay 39.",
    true,
  ],
  chapel: [
    "After hours",
    "PREP",
    "the prep room left of the flowers",
    "The refrigeration failed during the viewing. We’ve had to close both sets of doors.",
    true,
  ],
  studio: [
    "Off air",
    "STUDIO B",
    "the last booth past the red door",
    "We unplugged the desk. That voice is still going out on the emergency feed.",
    false,
  ],
  pool: [
    "Dead water",
    "PLANT",
    "the plant passage past the showers",
    "The pit is dry. The motor started up on its own and the whole floor is shaking.",
    false,
  ],
};
const statements = {
  flat: [
    "Notice served",
    "They’ve put my name on a lease I never saw. I was in hospital when they say I signed it.",
  ],
  press: [
    "Clocking out",
    "Check the punch cards. Six names went in after midnight. Only mine came back out.",
  ],
  diner: [
    "Last orders",
    "I served him coffee at two. I remember because the police had already called to tell me he was dead.",
  ],
  studio: [
    "Open channel",
    "I left the tape running when I locked up. At three sixteen somebody sat down and took a breath.",
  ],
};
const readings = {
  market: ["Recall", "the freezer aisle", "Dock 2"],
  clinic: ["Intake", "the waiting room", "Specimens"],
  motel: ["Bad air", "the corridor", "the linen room behind 104"],
  chapel: ["Exposure", "the centre aisle", "the prep room"],
};
const sweeps = {
  wash: [
    "Last load",
    "laundrette",
    "Two machines are full of clothes. The owners are still wandering between the dryers.",
  ],
  storage: [
    "Lockout",
    "storage units",
    "The night guard counted movement in three separate aisles. The tenants are due back at dawn.",
  ],
  pool: [
    "Changing rooms",
    "baths",
    "There are fresh footprints all the way from the lockers to the empty pool.",
  ],
};
const shuffled = (items, rng) => {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

export function assignment(base, variant, rng = Math.random) {
  const site = base.location;
  const j = {
    ...base,
    lines: [...base.lines],
    variant,
    condition: Math.floor(rng() * 3),
    trace: Math.floor(rng() * 65536),
  };
  if (variant === 1) {
    const [name, panel, place, story, restore] = utility[site];
    const task = restore ? "Restore emergency power" : "Cut the power";
    Object.assign(j, {
      id: "power",
      name,
      panel,
      restore,
      type: restore ? "RESTART" : "SHUTDOWN",
      fee: base.fee + 75,
      objective: task + " · " + panel,
      brief: story + " " + task + " at " + place + " and return to the van.",
      lines: [
        story,
        "The portable relay is in " +
          place +
          ". " +
          task +
          ". Leave the unit there.",
      ],
      person: null,
      item: null,
    });
  } else if (variant === 2) {
    j.item = null;
    if (statements[site]) {
      const [name, answer] = statements[site];
      Object.assign(j, {
        id: "statement",
        name,
        answer,
        type: "WITNESS",
        fee: base.fee - 175,
        brief:
          "Get " +
          base.person +
          " on the bodycam. Record a statement and leave without taking anything.",
        lines: [
          base.find + ".",
          "Keep your camera running. We only need their account.",
        ],
      });
    } else if (readings[site]) {
      const [name, usual, last] = readings[site];
      const alternate = rng() > 0.5;
      const first = alternate
        ? {
            market: "the right aisle",
            clinic: "the ward",
            motel: "the first room on the left",
            chapel: "the right aisle",
          }[site]
        : usual;
      j.monitorSlot = alternate ? 1 : 0;
      Object.assign(j, {
        id: "survey",
        name,
        type: "EXPOSURE",
        fee: base.fee + 125,
        brief:
          "Two air monitors stopped transmitting. Read both in place, first in " +
          first +
          ", then in " +
          last +
          ". Infected are still inside.",
        lines: [
          "The filters turned black in a day. We left two monitors running.",
          "Start in " +
            first +
            ". The second is in " +
            last +
            ". Hold still while each reading copies.",
        ],
        checkpoints: [
          { at: base.spawns[j.monitorSlot], label: "Read monitor in " + first },
          { at: base.goal, label: "Read monitor in " + last },
        ],
      });
    } else {
      const [name, area, story] = sweeps[site];
      Object.assign(j, {
        id: "sweep",
        name,
        area,
        type: "CLEARANCE",
        fee: base.fee + 250,
        brief:
          story +
          " Clear the " +
          area +
          " of infected and get back to the van.",
        lines: [story, "Clear the whole place. Leave everything where it is."],
      });
    }
  }
  if (base.spawns) {
    // Rotate people between verified floor positions, keeping their faces
    // and clothing paired with their original rig. Reserve a monitor's spot.
    const positions = base.spawns
      .map((_, i) => i)
      .filter((i) => i !== j.monitorSlot);
    const slots = shuffled(
      base.spawns.map((_, i) => i),
      rng,
    );
    j.spawns = positions.map((i) => base.spawns[i]);
    j.slots = slots.slice(0, j.spawns.length);
    j.cast = j.slots.map((i) => base.cast[i]);
    const angles =
      base.headings ??
      {
        market: [-1.77, 1.8, 0.04, 2.9],
        clinic: [-2.8, 1.4, 2.85, -0.19, -1.8],
        wash: [-1.73, 0.32, 2.4],
      }[site];
    j.headings = positions.map(
      (i) => (angles?.[i] ?? Math.PI) + rng() * 2.4 - 1.2,
    );
    j.timing = j.spawns.map(() => 0.4 + 2.1 * rng());
  }
  if (site === "flat") {
    // One uninterrupted approach, with the authored 3B rooms at the far end.
    j.block = 14.4;
    j.goal = [base.goal[0], base.goal[1] - j.block];
    if (j.person) j.personAt = [base.personAt[0], base.personAt[1] - j.block];
    j.loose = [
      ...base.loose.map(([k, x, y, z]) => [k, x, y, z - j.block]),
      ["bottle", 0.89, 0.13, -2.81],
      ["can", -0.74, 0.065, -7.13],
    ];
    j.keyRoom = j.trace % 2 ? "3A" : "Laundry";
    j.lines = [
      "Check the porter’s book for the spare. Buzz 3B if you must, but it rings every bell on the floor.",
      ...j.lines,
    ];
    j.brief = "Cross the infected block and get into 3B. " + j.brief;
    j.fee += 525;
  }
  if (j.id === "statement") {
    j.proof = {
      flat: "Signed lease",
      diner: "Till receipt",
      studio: "Backup tape",
      press: "Punch cards",
    }[site];
    j.proofRoom = {
      flat: "bedroom",
      diner: "cold store",
      studio: "last booth",
      press: "archive",
    }[site];
    j.brief =
      "Get " +
      j.person +
      " on record. Check their story against the evidence in the " +
      j.proofRoom +
      ". Bring back the footage.";
    j.lines[1] =
      "Get their account, then film the evidence. Leave the original here.";
    j.fee += 200;
  }
  if (j.id === "power") {
    const options = {
      flat: [
        [-3, -10.95, "3A"],
        [2.49, -9.29, "laundry"],
      ],
      diner: [
        [-1.17, -5.46, "counter"],
        [-3.1, -6.1, "kitchen"],
      ],
      press: [
        [2.86, -4.51, "press"],
        [-2.64, -5.42, "cutter"],
      ],
      studio: [
        [2.97, -4.66, "desk"],
        [-1.56, -8.89, "booth hall"],
      ],
    };
    j.feeds = base.spawns?.slice(0, 2) ?? options[site];
    j.feed = (j.trace >> 2) % 2;
    j.feedRoom =
      j.feeds[j.feed][2] ??
      (j.feeds[j.feed][0] < -0.9
        ? "left side"
        : j.feeds[j.feed][0] > 0.9
          ? "right side"
          : "centre aisle");
    j.lines.push(
      "The relay will show a return circuit. Match the tag on the way back. The wrong one trips the alarm.",
    );
    j.brief = j.brief.replace(
      " and return to the van.",
      " and confirm the matching circuit on your way out.",
    );
    j.fee += 175;
  }
  if (j.id === "recover") {
    j.pagerSlot = j.trace % 2;
    j.pager = base.spawns[j.pagerSlot];
    j.pagerHint = {
      wash: ["left bank of dryers", "right bank of dryers"],
      storage: ["left aisle", "right aisle"],
      pool: ["blue lockers", "right changing room"],
    }[site][j.pagerSlot];
    j.lines.unshift(
      "The release fob is by the " +
        j.pagerHint +
        ". Listen for the chirp. The recall button can draw them away.",
    );
    j.brief = "Track the chirping fob to release the case. " + j.brief;
    j.fee += 250;
  }
  return j;
}

const key = "cash-on-exit.dispatch.v1";
export class Dispatch {
  constructor(jobs, rng = Math.random, storage) {
    this.jobs = jobs;
    this.rng = rng;
    this.storage = storage;
    this.history = {};
    this.bag = [];
    try {
      const saved = JSON.parse(
        (storage ?? globalThis.localStorage).getItem(key),
      );
      if (
        saved &&
        typeof saved.last === "string" &&
        typeof saved.seen === "object" &&
        saved.seen
      ) {
        this.history = saved;
        if (Array.isArray(saved.remaining))
          this.bag = jobs.filter(
            (j) =>
              saved.remaining.includes(j.location) && j.location !== saved.last,
          );
      }
    } catch {}
  }
  next() {
    const h = this.history;
    if (!this.bag.length) this.bag = [...this.jobs];
    const choice = shuffled(this.bag, this.rng);
    const base = choice.find((j) => j.location !== h.last) ?? choice[0];
    this.bag.splice(this.bag.indexOf(base), 1);
    const previous = h.seen?.[base.location];
    const variants = shuffled(
      [0, 1, 2].filter((i) => i !== previous),
      this.rng,
    );
    let job;
    for (const v of variants) {
      job = assignment(base, v, this.rng);
      if (job.id !== h.rule) break;
    }
    this.history = {
      last: job.location,
      rule: job.id,
      seen: { ...h.seen, [job.location]: job.variant },
      remaining: this.bag.map((j) => j.location),
    };
    try {
      (this.storage ?? globalThis.localStorage).setItem(
        key,
        JSON.stringify(this.history),
      );
    } catch {}
    return job;
  }
}

// Sampling is continuous. Movement, losing the prompt or letting go
// discards the partial read, never the data from an earlier instrument.
export function sample(s, holding, dt) {
  s.readTime =
    holding && !s.dead && !s.complete && s.phase === "inside"
      ? (s.readTime ?? 0) + dt
      : 0;
  if (s.readTime < 1.6) return false;
  s.readTime = 0;
  s.step++;
  return true;
}
