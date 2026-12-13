// Independent equidistant bodycam optics. Screen coordinates are centred NDC.
export const LENS_HALF = 57.5 * Math.PI / 180;
export const SOURCE_HALF = 64.5 * Math.PI / 180;
export function lensHalf(aspect, focus = 0) {
  return LENS_HALF * Math.min(1, aspect) * (1 - focus * 0.065);
}
export function sourceFov(aspect, sprint = 0, attention = 0) {
  return 2 * Math.atan(Math.tan(SOURCE_HALF + sprint * 0.018) * (1 - .286 * attention) / aspect) * 180 / Math.PI;
}
export function screenToCamera(x, y, depth, aspect, focus = 0) {
  const qy = y / aspect, r = Math.hypot(x, qy), half = lensHalf(aspect, focus);
  const k = r > 1e-8 ? Math.tan(Math.min(1.48, r * half)) / r : half;
  return { x: x * k * depth, y: qy * k * depth, z: -depth };
}
export function cameraToScreen(x, y, z, aspect, focus = 0) {
  const rx = x / -z, ry = y / -z, r = Math.hypot(rx, ry);
  const k = r > 1e-8 ? Math.atan(r) / (lensHalf(aspect, focus) * r) : 1 / lensHalf(aspect, focus);
  return { x: rx * k, y: ry * k * aspect };
}
export function exposureTarget(logAverage, highlight) {
  // Limited gain: a dark room stays dark; the torch does not burn out the gun.
  return Math.max(0.35, Math.min(2.8, 0.145 / 2 ** logAverage, 2.4 / Math.max(0.001, highlight)));
}
export function adaptExposure(current, target, dt) {
  return current * (target / current) ** (1 - Math.exp(-Math.min(dt, 0.16) * (target < current ? 5 : 1.35)));
}
