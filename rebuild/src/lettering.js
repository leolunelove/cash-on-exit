// Display cuts for the short, fixed menu titles. Widths are in cap-height
// units. Variable names, instructions and dialogue stay in live text.
const letters = {
  A: [60, "M0 100L12 0H48L60 100H38L36 81H24L22 100ZM25 67H35L31 16H29Z"],
  B: [
    55,
    "M0 0H29Q54 0 54 21V31Q54 44 43 48Q55 51 55 66V78Q55 100 30 100H0ZM22 15V41H26Q33 41 33 34V22Q33 15 26 15ZM22 56V85H26Q33 85 33 78V63Q33 56 26 56Z",
  ],
  C: [
    55,
    "M55 42H33V19Q33 14 28 14Q22 14 22 19V81Q22 86 28 86Q33 86 33 81V56H55V78Q55 101 28 101Q0 101 0 78V22Q0 -1 28 -1Q55 -1 55 22Z",
  ],
  D: [
    56,
    "M0 0H28Q56 0 56 24V76Q56 100 28 100H0ZM22 15V85H26Q34 85 34 78V22Q34 15 26 15Z",
  ],
  E: [46, "M0 0H46V16H22V41H43V57H22V84H46V100H0Z"],
  F: [45, "M0 0H45V16H22V43H42V59H22V100H0Z"],
  G: [
    56,
    "M56 36H34V20Q34 14 28 14Q22 14 22 20V80Q22 86 28 86Q34 86 34 80V60H28V45H56V100H42L40 95Q34 101 23 101Q0 101 0 78V22Q0 -1 28 -1T56 22Z",
  ],
  H: [56, "M0 0H22V41H34V0H56V100H34V57H22V100H0Z"],
  I: [22, "M0 0H22V100H0Z"],
  J: [
    47,
    "M25 0H47V78Q47 101 23 101Q0 101 0 78V59H18V82Q18 86 22 86Q25 86 25 82Z",
  ],
  K: [59, "M0 0H22V41L36 0H58L41 45L59 100H36L22 53V100H0Z"],
  L: [45, "M0 0H22V84H45V100H0Z"],
  M: [76, "M0 0H30L38 60L46 0H76V100H57V34L47 100H29L19 34V100H0Z"],
  N: [57, "M0 0H21L38 55V0H57V100H36L19 44V100H0Z"],
  O: [
    56,
    "M56 22V78Q56 101 28 101T0 78V22Q0 -1 28 -1T56 22ZM22 20V80Q22 86 28 86T34 80V20Q34 14 28 14T22 20Z",
  ],
  P: [
    54,
    "M0 0H29Q54 0 54 23V40Q54 63 29 63H22V100H0ZM22 15V48H26Q33 48 33 41V22Q33 15 26 15Z",
  ],
  R: [
    56,
    "M0 0H29Q55 0 55 21V33Q55 47 43 51Q55 54 55 68V88L56 100H34L33 90V66Q33 59 26 59H22V100H0ZM22 15V44H26Q33 44 33 37V22Q33 15 26 15Z",
  ],
  S: [
    55,
    "M55 34H33V19Q33 14 28 14Q22 14 22 19V26C22 38 55 48 55 70V79Q55 101 27 101Q0 101 0 79V63H22V81Q22 86 27 86Q33 86 33 81V74C33 62 0 51 0 30V21Q0 -1 28 -1Q55 -1 55 21Z",
  ],
  T: [58, "M0 0H58V16H40V100H18V16H0Z"],
  U: [56, "M0 0H22V80Q22 86 28 86T34 80V0H56V78Q56 101 28 101T0 78Z"],
  V: [60, "M0 0H22L30 80L38 0H60L48 100H12Z"],
  W: [80, "M0 0H20L25 69L31 0H49L55 69L60 0H80L70 100H44L40 47L36 100H10Z"],
  X: [60, "M1 0H23L30 33L38 0H59L45 49L60 100H38L30 64L22 100H0L15 49Z"],
  Y: [60, "M0 0H22L30 42L38 0H60L41 63V100H19V63Z"],
  Z: [50, "M0 0H50V16L22 84H50V100H0V84L28 16H0Z"],
  3: [
    53,
    "M0 34V22Q0 -1 26 -1T52 22V32Q52 44 42 48Q53 52 53 65V78Q53 101 26 101Q0 101 0 78V64H21V81Q21 86 26 86T32 81V64Q32 56 23 56H17V41H23Q31 41 31 34V19Q31 14 26 14T21 19V34Z",
  ],
  9: [
    55,
    "M0 78V68H21V81Q21 86 27 86Q33 86 33 81V57Q29 62 19 62Q0 62 0 43V22Q0 -1 27 -1Q55 -1 55 22V78Q55 101 27 101Q0 101 0 78ZM22 19V42Q22 47 27 47Q33 47 33 42V19Q33 14 27 14Q22 14 22 19Z",
  ],
};
const kern = {
  TA: -5,
  VA: -4,
  AT: -5,
  AY: -5,
  VI: -1,
  OW: -1,
  LA: -1,
  RA: -1,
  IT: -1,
  WA: -3,
};
function layout(text) {
  let x = 0,
    previous = "",
    paths = [];
  for (const char of text.toUpperCase()) {
    if (char === " ") {
      x += 20;
      previous = "";
      continue;
    }
    if (!Object.hasOwn(letters, char)) return null;
    const [width, d] = letters[char];
    x += kern[previous + char] ?? 0;
    paths.push({ x, d });
    x += width + 6;
    previous = char;
  }
  return paths.length ? { width: x - 6, paths } : null;
}

export function lettering(text) {
  const line = layout(text);
  if (!line) return null;
  const { width, paths } = line;
  const shapes = paths
    .map(({ x, d }) => `<path transform="translate(${x})" d="${d}"/>`)
    .join("");
  return `<svg aria-hidden="true" viewBox="0 -1 ${width} 102" width="${(width / 102).toFixed(3)}em" fill="currentColor" fill-rule="evenodd">${shapes}</svg>`;
}

// Use the same cuts on the physical sign above the safehouse desk.
export function deskSign(ctx) {
  const { width, paths } = layout("Contracts");
  ctx.save();
  ctx.translate(58, 40);
  ctx.scale(652 / width, 1.16);
  for (const { x, d } of paths) {
    ctx.save();
    ctx.translate(x, 0);
    ctx.fill(new Path2D(d), "evenodd");
    ctx.restore();
  }
  ctx.restore();
  ctx.fillStyle = "#ff5427";
  ctx.fill(
    new Path2D("M58 184H668L653 172H682L710 194L682 216H653L668 204H58Z"),
  );
}
