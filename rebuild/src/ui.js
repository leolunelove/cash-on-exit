import { JOBS, WEAPONS } from "./state.js";
export const money = (n) => Math.round(n).toLocaleString("en-GB") + " CR";
const escape = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export class UI {
  constructor(callback) {
    this.panel = document.querySelector("#panel");
    this.action = callback;
    this.page = null;
    this.modal = true;
    this.toastTime = 0;
    this.last = "";
    this.panel.addEventListener("click", (e) => {
      const action = e.target.closest("[data-action]")?.dataset.action;
      if (action) this.action(action);
    });
    document.addEventListener("keydown", (e) => {
      if (e.code !== "Tab" || !this.modal || !this.page) return;
      const controls = [
        ...this.panel.querySelectorAll("button:not(:disabled),a[href],input"),
      ].filter((n) => n.getClientRects().length);
      if (!controls.length) return;
      const first = controls[0],
        last = controls.at(-1);
      if (
        !this.panel.contains(document.activeElement) ||
        (e.shiftKey
          ? document.activeElement === first
          : document.activeElement === last)
      ) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    });
  }
  get open() {
    return !!this.page;
  }
  get paused() {
    return this.open && this.modal;
  }
  close() {
    this.page = null;
    this.panel.hidden = true;
    delete this.panel.dataset.page;
    delete document.body.dataset.menu;
    document.querySelector("#rec-state").textContent = "REC";
  }
  show(page, game) {
    this.page = page;
    this.panel.dataset.page = page;
    this.modal = !["brief", "kit", "dialogue"].includes(page);
    document.body.dataset.menu = this.modal ? page : "station";
    this.panel.hidden = false;
    this.panel.setAttribute("role", "dialog");
    this.panel.setAttribute("aria-modal", String(this.modal));
    this.panel.setAttribute("aria-labelledby", "panel-title");
    document.querySelector("#rec-state").textContent = this.modal
      ? "HOLD"
      : "REC";
    const { profile, session, offer } = game;
    let content = "",
      title = "",
      eyebrow = "",
      foot = "";
    const button = (label, action, primary = false, sub = "") =>
      `<button data-action="${action}" class="${primary ? "primary" : ""}">${label}${sub ? `<small>${sub}</small>` : ""}</button>`;
    if (page === "start") {
      eyebrow = "PRIVATE CONTRACT SERVICES";
      content = `<h1 id="panel-title">CASH<br>ON EXIT.</h1><p class="description">Finish the job. Leave alive. Get paid.</p><div class="actions">${button("Enter safehouse", "enter", true, "Read the brief. Prepare your kit. Head out.")}${button("Controls", "controls")}</div>`;
      foot = "FIELD BUILD / 07<br>Private contracts. Payment on extraction.";
    }
    if (page === "brief") {
      title = offer.name;
      eyebrow = offer.site;
      content = `<span class="contract-type">${offer.type}</span><p class="description">${offer.brief}</p><dl><dt>On extraction</dt><dd>${money(offer.fee)}</dd><dt>Expected time</dt><dd>2–4 minutes</dd></dl><div class="actions">${button(game.accepted?.id === offer.id ? "Contract accepted" : "Accept contract", "accept", true)}${button("Next contract", "next-contract")}${button("Close file", "close")}</div>`;
      foot =
        "Equipment stays yours. Payment is released only after extraction.";
    }
    if (page === "kit") {
      title = "Personal kit";
      eyebrow = "WORKBENCH / " + money(profile.cash);
      content =
        Object.values(WEAPONS)
          .filter((w) => w.id !== "marker")
          .map((w) => {
            const owned = profile.owned.includes(w.id),
              selected = profile.weapon === w.id,
              can = owned || profile.cash >= w.price;
            return `<div class="equipment"><div>${w.name}<small>${w.capacity} rounds · ${w.reserve} reserve</small></div><button data-action="equip:${w.id}" ${!can || selected ? "disabled" : ""}>${selected ? "Equipped" : owned ? "Equip" : money(w.price)}</button></div>`;
          })
          .join("") +
        `<p class="subtle">OFF DUTY / ISSUED TRAINING EQUIPMENT</p><div class="actions pair">${button("Paintball", "train:paintball")}${button("Airsoft Gun Game", "train:airsoft")}${button("Kill House", "train:killhouse")}${button("Classic Zombies", "train:zombies")}</div><div class="actions">${button("Close workbench", "close")}</div>`;
      foot =
        "Practice uses issued equipment and does not spend your contract balance.";
    }
    if (page === "pause") {
      title = "Recording held";
      eyebrow = "FIELD UNIT 04 / PAUSED";
      content = `<p class="description">${session.mode === "contracts" ? (session.phase === "safehouse" ? "Off duty. Your equipment is saved." : session.job.site) : game.trainingName}</p><div class="actions">${button("Resume", "resume", true)}${button("Controls", "controls")}${button("Return to safehouse", "home")}${button("Main menu", "title")}</div>`;
      foot = "An unfinished job does not pay.";
    }
    if (page === "controls") {
      title = "Know your kit";
      eyebrow = "OPERATOR CONTROLS";
      content = `<dl><dt>Move / sprint</dt><dd>WASD / Shift</dd><dt>Quiet walk</dt><dd>Hold Ctrl while moving</dd><dt>Look / aim</dt><dd>Mouse / right mouse</dd><dt>Fire / reload</dt><dd>Left mouse / R</dd><dt>Use / talk / pick up</dt><dd>E</dd><dt>Throw / set down object</dt><dd>Left mouse or G / X</dd><dt>Draw / holster</dt><dd>B</dd><dt>Extract / rebuild</dt><dd>Hold E</dd><dt>Lean</dt><dd>Q / C</dd><dt>Torch / wipe visor</dt><dd>F / V</dd><dt>Pause / mute</dt><dd>Esc / M</dd></dl><p class="subtle">If mouse capture is unavailable: hold right mouse to look, use left/right to turn, Page Up/Down to look vertically and Home to level your view.<br><br>Infected investigate gunshots, doors and footsteps. Ctrl slows and quietens your steps. Break sight and move quietly to leave them searching the last noise. Closed doors muffle sound and delay pursuit. Pick up bottles and loose objects with E, throw with left mouse or G, or set one down with X. Glass breaks; metal can be recovered.<br><br>Shotguns load one shell at a time. Fire interrupts the reload and keeps every shell already loaded.</p><div class="actions">${button("Back", "back", true)}</div>`;
    }
    if (page === "dialogue") {
      eyebrow = "ON SITE / LOCAL TRANSCRIPT";
      title = game.speaker;
      content = `<p class="description transcript"><span class="transcript-space" aria-hidden="true">${escape(game.line)}</span><span data-dialogue-copy></span></p><div class="conversation-controls"><span data-dialogue-state>LISTENING</span><button data-action="talk-next">Read line <kbd>E</kbd></button></div>`;
      foot = "Walk away to end the conversation.";
    }
    if (page === "settled") {
      title = "Contract settled";
      eyebrow = session.job.name;
      const mins = Math.floor(session.time / 60),
        secs = String(Math.floor(session.time % 60)).padStart(2, "0");
      content = `<div class="payment">${money(session.payout)}</div><dl><dt>Time on site</dt><dd>${mins}:${secs}</dd><dt>Available balance</dt><dd>${money(profile.cash)}</dd></dl><div class="actions">${button("Return to safehouse", "home", true)}</div>`;
      foot = "The account is settled. Your next contract is waiting.";
    }
    if (page === "failed") {
      title = session.mode === "contracts" ? "Contract failed" : "Signal lost";
      eyebrow =
        session.mode === "contracts" ? session.job.site : game.trainingName;
      content = `<p class="description">${escape(game.failure ?? "Your vital signs have stopped. No payment is released.")}</p><dl><dt>Confirmed eliminations</dt><dd>${session.kills}</dd></dl><div class="actions">${button("Return to safehouse", "home", true)}${button("Try again", "retry")}</div>`;
    }
    if (page === "drill-end") {
      title = "Exercise complete";
      eyebrow = game.trainingName;
      content = `<p class="description">Assessment recorded. Equipment is cleared and your contract balance is unchanged.</p><dl><dt>Confirmed eliminations</dt><dd>${session.kills}</dd><dt>Time</dt><dd>${Math.floor(session.time)} seconds</dd></dl><div class="actions">${button("Return to safehouse", "home", true)}${button("Repeat exercise", "retry")}</div>`;
    }
    this.panel.innerHTML = `<section class="sheet" tabindex="-1"><header><div><span class="eyebrow">${escape(eyebrow)}</span>${title ? `<h2 id="panel-title">${escape(title)}</h2>` : ""}</div>${["brief", "kit"].includes(page) ? '<button class="close" data-action="close" aria-label="Close panel">×</button>' : ""}</header>${content}${foot ? `<p class="subtle">${foot}</p>` : ""}</section>`;
    this.panel.querySelector(".sheet").focus({ preventScroll: true });
    this.panel.scrollTop = 0;
  }
  dialogue(line, threatened, final) {
    if (this.page !== "dialogue") return;
    const copy = this.panel.querySelector("[data-dialogue-copy]");
    const visible = line.text.slice(0, line.cursor);
    if (copy.textContent !== visible) copy.textContent = visible;
    this.panel.dataset.speaking = String(!threatened && !line.finished);
    const state = this.panel.querySelector("[data-dialogue-state]");
    const status = threatened
      ? "LOWER YOUR WEAPON"
      : line.finished
        ? "AWAITING RESPONSE"
        : "LOCAL TRANSCRIPT";
    if (state.textContent !== status) state.textContent = status;
    const button = this.panel.querySelector('[data-action="talk-next"]');
    const label = threatened
      ? "Holster weapon"
      : !line.finished
        ? "Read line"
        : final
          ? "Understood"
          : "Continue";
    if (button.dataset.label !== label) {
      button.dataset.label = label;
      button.innerHTML = `${label} <kbd>${threatened ? "B" : "E"}</kbd>`;
    }
    button.disabled = threatened;
  }
  toast(text, duration = 3) {
    document.querySelector("#toast").textContent = text;
    document.querySelector("#toast").classList.add("show");
    this.toastTime = duration;
  }
  update(dt, game) {
    this.toastTime -= dt;
    if (this.toastTime <= 0)
      document.querySelector("#toast").classList.remove("show");
    const s = game.session,
      mag = game.weapon.mag;
    document.querySelector("#heading").textContent =
      "HDG " +
      String(
        Math.round(((((-game.heading() * 180) / Math.PI) % 360) + 360) % 360),
      ).padStart(3, "0") +
      "°";
    const objective = game.objective();
    const o = document.querySelector("#objective");
    o.innerHTML = `<small>${escape(objective.label)}</small>${escape(objective.text)}${objective.hint ? `<em>${escape(objective.hint)}</em>` : ""}`;
    const p = document.querySelector("#prompt"),
      offer = game.interaction;
    p.hidden = !offer || this.open;
    p.innerHTML = offer
      ? `<kbd>${offer.hold ? "HOLD E" : "E"}</kbd>${escape(offer.label)}`
      : "";
    document.querySelector("#location").textContent =
      s.phase === "safehouse"
        ? "OFF DUTY / THE OFFICE"
        : s.mode === "contracts"
          ? s.job.site
          : game.trainingName;
    document.querySelector("#timecode").textContent = new Date(s.time * 1000)
      .toISOString()
      .slice(11, 19);
    document.querySelector("#vitals").innerHTML =
      s.phase === "safehouse"
        ? `<span>AVAILABLE</span><br><b>${money(game.profile.cash)}</b>`
        : `VITAL SIGNS<br><b>${s.hp}%</b>${s.mode === "contracts" ? "" : `<br>${s.mode === "zombies" ? "POINTS " + game.points : "CONFIRMED " + s.kills}`}`;
    document.querySelector("#ammo").innerHTML = game.distractions?.held
      ? `${game.distractions.held.kind === "bottle" ? "GLASS BOTTLE" : game.distractions.held.kind === "can" ? "EMPTY TIN" : "STEEL FITTING"}<strong>DISTRACTION</strong><small>LMB / G THROW · X SET DOWN</small>`
      : game.weapon.drawn
        ? `${escape(mag.weapon.name.toUpperCase())}<strong>${mag.ammo} <span>/ ${mag.reserve}</span></strong>${mag.plan ? `<small>${mag.plan.shell ? `${mag.plan.inserted} / ${mag.plan.count} SHELLS · FIRE TO INTERRUPT` : "RELOADING"}</small>` : "<small>R RELOAD · B HOLSTER</small>"}`
        : "<span>WEAPON STOWED</span>";
  }
}
