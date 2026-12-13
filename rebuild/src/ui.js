import { WEAPONS } from "./state.js";
import title from "./title.svg?raw";
import { lettering } from "./lettering.js";
export const money = (n) => Math.round(n).toLocaleString("en-GB") + " CR";
const escape = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const get = (id) => document.getElementById(id);
const clock = (seconds) => new Date(seconds * 1000).toISOString().slice(11, 19);
const setText = (id, v) => {
  const n = get(id);
  if (n.textContent !== v) n.textContent = v;
};
const modes = [
  ["Classic Zombies", "train:zombies", "Survival"],
  ["Bot Match", "train:bots", "Free for all"],
];
const keys = [
  ["Move", "W A S D"],
  ["Sprint / Quiet", "Shift / Ctrl"],
  ["Lean", "Q / C"],
  ["Use / Talk / Pick up", "E"],
  ["Leave in van / Rebuild", "Hold E"],
  ["Throw / Set down", "G / X"],
  ["Aim / Fire", "RMB / LMB"],
  ["Reload / Holster", "R / B"],
  ["Headlight / Visor / Wipe", "F / V / H"],
  ["Status / Ring pager", "Tab / T"],
  ["Arena weapons", "1 2 3"],
  ["Pause / Audio", "Esc / M"],
];
function options(items) {
  return (
    "<nav>" +
    items
      .map(
        ([label, id, detail = "", disabled = false]) =>
          `<button type="button" data-action="${id}" ${disabled ? "disabled" : ""}>${escape(label)}${detail ? `<small>${escape(detail)}</small>` : ""}</button>`,
      )
      .join("") +
    "</nav>"
  );
}
const heading = (tag, h, value = "") =>
  `<header><h2 id="panel-title" aria-label="${escape(h)}">${lettering(h) ?? escape(h)}</h2><div class="tag">${escape(tag)}<i aria-hidden="true"></i>${value ? `<b>${escape(value)}</b>` : ""}</div></header>`;
const stats = (items) =>
  "<dl>" +
  items
    .map(([key, value]) => `<dt>${escape(key)}</dt><dd>${escape(value)}</dd>`)
    .join("") +
  "</dl>";
const back = ["Back", "back"];
const logo = `<h1 id="panel-title" aria-label="Cash on Exit">${title}</h1>`;
function pageContent(page, game) {
  const { session: s, profile, offer } = game ?? {};
  const home = ["Return to safehouse", "home"];
  switch (page) {
    case "start":
      return (
        logo +
        options([
          ["Contracts", "enter"],
          ...modes.map(([label, id]) => [label, id]),
          ["Controls", "controls"],
        ])
      );
    case "loading":
      return (
        logo +
        '<div role="status" class="load"><span>Preparing kit</span><b id="percent">00%</b><div><i id="bar"></i></div></div>'
      );
    case "error":
      return (
        heading("Signal lost", "Unable to load") +
        "<p>Check your connection and WebGL support, then try again.</p>" +
        options([["Reload", "retry-load"]])
      );
    case "controls":
      return (
        heading("Mouse & keyboard", "Controls") +
        stats(keys) +
        '<p class="note">Right-drag or use ← → to look. Page Up / Down tilts the view. Home levels it.</p>' +
        options([back])
      );
    case "pause":
      return (
        heading(
          s.phase === "safehouse"
            ? "Safehouse"
            : s.mode === "contracts"
              ? s.job.site
              : game.trainingName,
          "Paused",
        ) +
        (s.mode === "contracts" && s.phase !== "safehouse"
          ? `<p class="paused-task">${escape(game.objective().text)}</p>`
          : "") +
        options([
          ["Resume", "resume"],
          ["Controls", "controls"],
          ...(s.phase === "safehouse" || s.mode !== "contracts" ? [] : [home]),
          ["Main menu", "title"],
        ])
      );
    case "brief":
      return (
        heading(offer.type, offer.name, money(offer.fee)) +
        `<div class="site">${escape(offer.site)}</div><p class="brief">${escape(offer.brief)}</p>` +
        options([
          ["Accept & depart", "deploy", WEAPONS[profile.weapon].name],
          ["Accept & stay", "accept", "Prepare kit"],
          ["Next contract", "next-contract", "New address"],
          ["Close", "close"],
        ])
      );
    case "kit":
      return (
        heading("Balance", "Workbench", money(profile.cash)) +
        options(
          Object.values(WEAPONS)
            .filter((w) => w.id !== "marker")
            .map((w) => {
              const selected = w.id === profile.weapon,
                owned = profile.owned.includes(w.id);
              return [
                w.name,
                "equip:" + w.id,
                selected
                  ? "Equipped"
                  : owned
                    ? "Equip"
                    : (profile.cash >= w.price ? "Buy  /  " : "") +
                      money(w.price),
                selected || (!owned && profile.cash < w.price),
              ];
            }),
        ) +
        '<div class="group-label">Training</div>' +
        options([...modes, ["Close", "close"]])
      );
    case "dialogue":
      return `<h2 id="panel-title">${escape(game.speaker)}</h2><p class="transcript"><span class="transcript-space" aria-hidden="true">${escape(game.line)}</span><span data-dialogue-copy></span></p><div class="conversation-controls"><span data-dialogue-state>Listening</span><button data-action="talk-next">Read line <kbd>E</kbd></button></div>`;
    case "settled":
      return (
        heading(s.job.name, "Extracted", "+ " + money(s.payout)) +
        stats([
          ["Contract fee", money(s.job.fee)],
          ["Time bonus", money(s.payout - s.job.fee)],
          ["Time on site", clock(s.time)],
          ["Balance", money(profile.cash)],
        ]) +
        options([home])
      );
    case "failed":
      return (
        heading(
          s.mode === "contracts" ? s.job.site : game.trainingName,
          s.mode === "contracts" ? "Contract failed" : "Signal lost",
        ) +
        `<p>${escape(game.failure ?? "Your vital signs have stopped.")}</p>` +
        stats([
          ["Confirmed", s.kills],
          ["Time", clock(s.time)],
        ]) +
        options([
          ["Try again", "retry"],
          s.mode === "contracts" ? home : ["Main menu", "title"],
        ])
      );
    case "drill-end":
      return (
        heading(
          game.trainingName,
          game.match.winner === "You" ? "Victory" : "Defeat",
        ) +
        stats([
          ...game.match.table,
          ["Your deaths", game.match.deaths],
          ["Time", clock(s.time)],
        ]) +
        options([
          ["Rematch", "retry"],
          ["Main menu", "title"],
        ])
      );
  }
}
export class UI {
  constructor(callback, sound) {
    this.action = callback;
    this.sound = sound;
    this.panel = get("panel");
    this.toastTime = 0;
    this.last = new Map();
    this.panel.addEventListener("click", (e) => {
      const target = e.target.closest("button:enabled");
      if (!target || this.launching) return;
      this.sound.start();
      const id = target.dataset.action;
      if (
        this.page === "start" &&
        (id === "enter" || id.startsWith("train:")) &&
        this.onLaunch
      ) {
        this.sound.panel.play("enter");
        return this.onLaunch(id);
      }
      this.sound.panel.play(
        ["back", "close", "title", "resume"].includes(id) ? "back" : "confirm",
      );
      this.action(id);
    });
    this.panel.addEventListener("pointermove", (e) => {
      const btn = e.target.closest("button:enabled");
      if (this.launching || document.body.hasAttribute("data-intro")) return;
      if (btn && btn !== this.selected && (e.movementX || e.movementY))
        this.select(btn);
    });
    document.addEventListener("keydown", (e) => this.key(e));
  }
  key(e) {
    if (e.metaKey || e.altKey || e.ctrlKey) return;
    if (e.code === "KeyM" && !e.repeat) {
      this.sound.start();
      this.sound.mute();
      this.audioState?.();
      if (this.open) this.footer();
      else this.toast(this.sound.muted ? "Audio muted" : "Audio on", 1.2);
    }
    if (!this.open || this.launching) return;
    if (e.code === "Escape" && this.page === "controls") {
      e.preventDefault();
      if (!e.repeat) this.selected?.click();
      return;
    }
    const list = this.buttons;
    if (!list.length) return;
    if (["Tab", "ArrowDown", "ArrowUp"].includes(e.code)) {
      e.preventDefault();
      const delta = e.shiftKey || e.code === "ArrowUp" ? -1 : 1;
      this.select(
        list[(list.indexOf(this.selected) + delta + list.length) % list.length],
      );
    }
    if (["Space", "Enter", "NumpadEnter"].includes(e.code)) {
      e.preventDefault();
      if (!e.repeat) this.selected?.click();
    }
  }
  select(btn, quiet = false) {
    this.selected?.classList.remove("current");
    this.selected = btn;
    if (!btn) return;
    btn.classList.add("current");
    btn.focus({ preventScroll: true });
    btn.scrollIntoView({ block: "nearest" });
    if (!quiet && this.buttons.length > 1) {
      this.sound.start();
      this.sound.panel.play("move");
    }
  }
  get open() {
    return !!this.page;
  }
  get paused() {
    return this.open && this.modal;
  }
  close() {
    this.page = null;
    this.onPage?.(null);
    this.panel.hidden = true;
    this.recall = 3.5;
    delete this.panel.dataset.page;
    delete document.body.dataset.menu;
    delete document.body.dataset.cover;
    setText("rec-state", "REC");
    setText("meta", "");
    this.last.clear();
  }
  clock(seconds) {
    setText("timecode", clock(seconds));
  }
  footer() {
    const back = {
      controls: "Back",
      brief: "Close",
      kit: "Close",
      pause: "Resume",
    }[this.page];
    const nav =
      this.page === "loading"
        ? ""
        : `<kbd>↑</kbd><kbd>↓</kbd> Select <kbd>Enter</kbd> Confirm ${back ? "<kbd>Esc</kbd> " + back : ""}`;
    get("location").hidden = false;
    get("location").innerHTML = nav;
    get("meta").innerHTML =
      `<kbd>M</kbd> ${this.sound.muted ? "Muted" : "Audio on"} ${this.page === "start" ? "<span>Field build 26</span>" : ""}`;
  }
  show(page, game) {
    const prev = this.page;
    const previousAction = this.selected?.dataset.action;
    this.page = page;
    if (page === "pause" && !prev) this.sound.panel?.play("back");
    this.modal = !["brief", "kit", "dialogue"].includes(page);
    const cover =
      ["start", "loading", "error"].includes(page) ||
      (page === "controls" && (!game || game.controlsFrom === "start"));
    document.body.toggleAttribute("data-cover", cover);
    this.onPage?.(page);
    document.body.dataset.menu = page;
    this.panel.dataset.page = page;
    this.panel.hidden = false;
    this.panel.setAttribute("role", "dialog");
    this.panel.setAttribute("aria-modal", String(this.modal));
    this.panel.setAttribute("aria-labelledby", "panel-title");
    this.panel.innerHTML =
      '<section tabindex="-1">' + pageContent(page, game) + "</section>";
    setText("rec-state", !cover && this.modal ? "HOLD" : "REC");
    if (cover && !document.body.hasAttribute("data-watching"))
      setText("timecode", "00:00:00");
    this.footer();
    this.buttons = [...this.panel.querySelectorAll("button:enabled")];
    this.select(
      this.buttons.find(
        (b) =>
          (prev === "controls" &&
            (page === "start" || page === "pause") &&
            b.dataset.action === "controls") ||
          (prev === "brief" &&
            page === "brief" &&
            previousAction === "next-contract" &&
            b.dataset.action === "next-contract") ||
          (page === "kit" && prev === "kit" && b.dataset.action === "close"),
      ) || this.buttons[0],
      true,
    );
    if (page !== "kit") this.panel.firstChild.scrollTop = 0;
    this.toastTime = 0;
    get("toast").classList.remove("show");
  }
  progress(p) {
    setText("percent", Math.round(100 * p) + "%");
    get("bar").style.transform = "scaleX(" + p + ")";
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
    setText("toast", text);
    get("toast").classList.add("show");
    this.toastTime = duration;
  }
  paint(id, html) {
    if (this.last.get(id) === html) return;
    this.last.set(id, html);
    get(id).innerHTML = html;
  }
  update(dt, game) {
    if (this.open) {
      if (!this.modal) this.clock(game.recordTime);
      return;
    }
    if (this.toastTime > 0 && (this.toastTime -= dt) <= 0)
      get("toast").classList.remove("show");
    const s = game.session,
      mag = game.weapon.mag,
      held = game.distractions?.held;
    const safe = s.phase === "safehouse";
    const angle =
      ((Math.round((-game.heading() * 180) / Math.PI) % 360) + 360) % 360;
    setText("heading", String(angle).padStart(3, "0") + "°");
    setText("timecode", clock(game.recordTime ?? s.time));
    const o = game.objective();
    const inside = s.phase === "inside";
    if (this.lastTask !== o.text || this.lastPhase !== s.phase) {
      this.lastTask = o.text;
      this.lastPhase = s.phase;
      this.recall = 5;
    }
    this.recall = Math.max(0, (this.recall ?? 0) - dt);
    const quiet = inside && !this.recall && !s.complete;
    get("hud").classList.toggle("quiet", quiet);
    get("vitals").classList.toggle("essential", s.hp < 65);
    get("ammo").classList.toggle(
      "essential",
      !!held || !!mag.plan || mag.ammo < 4 || game.weapon.shotAge < 3,
    );
    get("heading").hidden = quiet;
    get("location").hidden = quiet;
    this.paint(
      "objective",
      `<small>${escape(o.label)}</small>${escape(o.text)}${o.hint ? `<em>${escape(o.hint)}</em>` : ""}`,
    );
    const offer = game.interaction;
    get("prompt").hidden = !offer;
    if (offer) {
      this.paint(
        "prompt",
        `<kbd>${offer.hold ? "Hold E" : "E"}</kbd>${escape(offer.label)}`,
      );
      const progress = offer.window
        ? offer.window.progress / 0.65
        : offer.film
          ? s.evidenceTime / 1.85
          : offer.monitor
            ? s.readTime / 1.6
            : s.extraction / 2;
      get("prompt").style.setProperty(
        "--progress",
        String(offer.hold ? Math.min(1, progress || 0) : 0),
      );
    }
    setText(
      "location",
      safe
        ? "Safehouse"
        : s.mode === "contracts"
          ? s.job.site
          : game.trainingName.split(" / ")[0],
    );
    setText("meta", this.sound.muted ? "MUTED" : "");
    this.paint(
      "vitals",
      safe
        ? money(game.profile.cash)
        : `<b class="${s.hp < 30 ? "critical" : ""}">✚</b> ${s.hp}<small>${s.mode === "contracts" ? "" : s.mode === "zombies" ? game.points + " PTS" : s.kills + " KILLS"}</small>`,
    );
    this.paint(
      "ammo",
      held
        ? `<strong>${{ bottle: "Glass bottle", can: "Empty tin", nut: "Steel fitting" }[held.kind]}</strong><small>LMB / G  Throw  ·  X  Set down</small>`
        : s.extraction > 0
          ? ""
          : game.weapon.drawn
            ? `<small>${escape(mag.weapon.name)}</small><strong class="${mag.ammo === 0 ? "critical" : ""}">${String(mag.ammo).padStart(2, "0")} <span>/ ${mag.reserve}</span></strong>${mag.plan ? `<small>${mag.plan.shell ? mag.plan.inserted + " / " + mag.plan.count + " shells" : "Reloading"}</small>` : mag.ammo < 3 ? "<small>R  Reload</small>" : ""}`
            : s.ready
              ? "<small>B  Draw</small>"
              : "",
    );
  }
}
