import "./style.css";
import { opening } from "./opening.js";
import { UI } from "./ui.js";
import { Sound } from "./sound.js";

// Keep WebGL, level data and the model loader off the title path.
const sound = new Sound();
const ui = new UI(choose, sound);
let intro,
  request = 0,
  runtime;
ui.onPage = (page) => {
  clearTimeout(request);
  runtime?.dismissTitle();
  if (page !== "start" || navigator.connection?.saveData) return;
  request = setTimeout(async () => {
    try {
      // Avoid compiling WebGL shaders during the title move.
      await intro;
      if (ui.page !== "start") return;
      runtime = await import("./main.js");
      if (ui.page === "start") await runtime.titleScene(ui);
    } catch (error) {
      runtime?.dismissTitle();
      console.warn("Using static title", error);
    }
  }, 870);
};
ui.show("start");
intro = opening(ui.panel);
async function choose(action) {
  if (action === "back") return ui.show("start");
  if (action === "controls") return ui.show(action);
  if (action === "retry-load") return location.reload();
  ui.show("loading");
  // Capture while the original click still has transient user activation.
  try {
    document
      .getElementById("game")
      .requestPointerLock?.()
      ?.catch(() => {});
  } catch {}
  try {
    const runtime = await import("./main.js");
    await runtime.launch(ui, sound, action);
  } catch (error) {
    document.exitPointerLock?.();
    console.error(error);
    ui.action = choose;
    ui.show("error");
  }
}
