import "./style.css";
import { opening } from "./opening.js";
import { UI } from "./ui.js";
import { Sound } from "./sound.js";

// Keep WebGL, level data and the model loader off the title path.
const sound = new Sound();
const ui = new UI(choose, sound);
const body = document.body;
let intro, request, runtime;

function ambience() {
  if (document.hidden) return sound.panel.silence();
  sound.panel.ambience(
    (ui.launching || (ui.open && body.hasAttribute("data-cover"))) &&
      ui.page !== "error",
  );
}
ui.audioState = ambience;
document.addEventListener("visibilitychange", ambience);
ui.onPage = (page) => {
  ambience();
  clearTimeout(request);
  if (
    body.hasAttribute("data-watching") &&
    (page === "controls" || page === "start")
  )
    return;
  runtime?.dismissTitle();
  if (page !== "start" || navigator.connection?.saveData) return;
  request = setTimeout(async () => {
    try {
      // Avoid compiling WebGL shaders during the title move.
      await intro;
      if (ui.page !== "start" || ui.launching) return;
      runtime = await import("./main.js");
      if (ui.page === "start" && !ui.launching) await runtime.titleScene(ui);
    } catch (error) {
      runtime?.dismissTitle();
      console.warn("Using static title", error);
    }
  }, 870);
};
function choose(action) {
  if (action === "back") return ui.show("start");
  if (action === "controls") return ui.show(action);
  if (action === "retry-load") return location.reload();
}

ui.onLaunch = async (action) => {
  ui.launching = true;
  clearTimeout(request);
  // Capture while the original input still has transient user activation.
  try {
    document
      .getElementById("game")
      .requestPointerLock?.()
      ?.catch(() => {});
  } catch {}
  const curtain = document.getElementById("curtain");
  try {
    body.dataset.entering = "";
    curtain.classList.add("on");
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
      await new Promise((resolve) => setTimeout(resolve, 230));
    ui.show("loading");
    delete body.dataset.entering;
    runtime = await import("./main.js");
    await runtime.launch(ui, sound, action);
    // The runtime queues its first render before we reveal the feed.
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    if (!ui.open) sound.panel.play("live");
  } catch (error) {
    document.exitPointerLock?.();
    console.error(error);
    ui.action = choose;
    ui.show("error");
  } finally {
    delete body.dataset.entering;
    curtain.classList.remove("on");
    ui.launching = false;
    ambience();
  }
};

// Never schedule the title against a suspended clock. On browsers that
// require activation the first input arms the recorder, the second skips.
function arm() {
  const wake = document.getElementById("wake");
  const events = new AbortController();
  const options = { capture: true, signal: events.signal };
  function begin() {
    events.abort();
    wake.remove();
    ui.show("start");
    intro = opening(ui.panel, sound.panel);
  }
  function activate(event) {
    if (event.repeat || event.metaKey || event.altKey || event.ctrlKey) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.code === "KeyM") sound.mute();
    sound.start();
    // If the audio device is unavailable, still let the player in.
    setTimeout(() => {
      if (!events.signal.aborted) begin();
    }, 160);
  }
  sound.start();
  sound.ctx?.addEventListener("statechange", () => {
    if (sound.ctx.state !== "running") return;
    if (!events.signal.aborted) begin();
    else ambience();
  });
  if (
    !sound.ctx ||
    sound.ctx.state === "running" ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    return begin();
  wake.hidden = false;
  wake.focus({ preventScroll: true });
  addEventListener("click", activate, options);
  addEventListener("keydown", activate, options);
}
arm();
