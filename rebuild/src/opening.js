// Animate the real menu mark from the optical centre. The end transform is
// identity so no second logo or replacement frame is needed.
export function opening(panel, audio) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const mark = panel.querySelector("h1");
  if (!mark || reduced.matches) return;
  const body = document.body;
  body.dataset.intro = "";
  function position() {
    // Read untransformed layout, even halfway through the move. A browser
    // can change available height as its own controls settle at launch.
    const section = mark.parentElement.getBoundingClientRect();
    const width = mark.offsetWidth,
      height = mark.offsetHeight;
    const scale = Math.min(
      (innerWidth * 0.63) / width,
      (innerHeight * 0.525) / height,
      2,
    );
    mark.style.setProperty(
      "--dx",
      (innerWidth - width) / 2 - section.left - mark.offsetLeft + "px",
    );
    mark.style.setProperty(
      "--dy",
      (innerHeight - height) / 2 - section.top - mark.offsetTop + "px",
    );
    mark.style.setProperty("--zoom", scale);
  }
  position();
  const track = audio?.play("opening");
  const events = new AbortController();
  const options = { capture: true, signal: events.signal };
  return new Promise((resolve) => {
    function finish() {
      events.abort();
      audio?.fade(track, 0.055);
      clearTimeout(fallback);
      delete body.dataset.intro;
      resolve();
    }
    const fallback = setTimeout(finish, 2650);
    mark.addEventListener(
      "animationend",
      (event) => {
        if (event.animationName === "dock") finish();
      },
      options,
    );
    addEventListener("resize", position, options);
    reduced.addEventListener("change", finish, options);
    addEventListener(
      "keydown",
      (event) => {
        if (event.metaKey || event.ctrlKey || event.altKey || event.repeat)
          return;
        if (["Escape", "Space", "Enter", "NumpadEnter"].includes(event.code)) {
          event.stopPropagation();
          event.preventDefault();
        }
        finish();
      },
      options,
    );
    addEventListener(
      "click",
      (event) => {
        if (!event.target.closest?.("button")) {
          event.stopPropagation();
          event.preventDefault();
        }
        finish();
      },
      options,
    );
  });
}
