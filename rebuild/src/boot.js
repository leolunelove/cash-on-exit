import "./style.css";
import { UI } from "./ui.js";
import { Sound } from "./sound.js";

// Keep WebGL, level data and the model loader off the title path.
const sound = new Sound();
const ui = new UI(choose, sound);
ui.show("start");
async function choose(action) {
  if (action === "back") return ui.show("start");
  if (action === "controls" || action === "training") return ui.show(action);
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
