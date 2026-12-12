/** The relative luminance weights of red, green and blue, and the luminance under which a background is dark */
const LUMINANCE = Object.freeze({ RED: 0.2126, GREEN: 0.7152, BLUE: 0.0722, DARK_BELOW: 0.5 });
const CHANNEL_MAX = 255;
const RGB_LENGTH = "#rrggbb".length;

/** @param {string} hex "#rrggbb" or "#rrggbbaa" */
export function isDark(hex) {
  const value = /^#([0-9a-f]{6})/i.exec(hex)?.[1];
  if (!value) return true;
  const [red, green, blue] = [0, 2, 4].map((at) => parseInt(value.slice(at, at + 2), 16) / CHANNEL_MAX);
  return LUMINANCE.RED * red + LUMINANCE.GREEN * green + LUMINANCE.BLUE * blue < LUMINANCE.DARK_BELOW;
}

/**
 * A fixed color for the theme's background. It is the dark variant on a dark background and the light variant on a
 * light background. Null when there is no color
 * @param {ThemedColor | undefined} pair
 * @param {string} background
 * @return {Color | null}
 */
export function themed(pair, background) {
  if (!pair) return null;
  return isDark(background) ? pair.dark : pair.light;
}

/**
 * The color with an alpha, as "#rrggbb" and two hex digits
 * @param {Color} hex
 * @param {number} alpha 0 to 1
 * @return {Color}
 */
export function withAlpha(hex, alpha) {
  const digits = Math.round(Math.max(0, Math.min(1, alpha)) * CHANNEL_MAX).toString(16).padStart(2, "0");
  return /** @type {Color} */ (`${hex.slice(0, RGB_LENGTH)}${digits}`);
}

/**
 * A color a share of the way from one color to another, as "#rrggbb"
 * @param {string} from
 * @param {string} to
 * @param {number} share 0 to 1
 * @return {Color}
 */
export function mix(from, to, share) {
  const channels = (/** @type {string} */ hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) || 0);
  const [a, b] = [channels(from), channels(to)];
  const mixed = a.map((value, nth) => Math.round(value + (b[nth] - value) * share));
  return `#${mixed.map((value) => value.toString(16).padStart(2, "0")).join("")}`;
}
