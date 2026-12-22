/**
 * Each name has a color of its own, so a test can tell which of the theme's colors a part drew with
 * @type {Theme}
 */
export const THEME = Object.freeze({
  accent: "#00d3fe", background: "#011627", border: "#1d3b53", chrome: "#010e1a", dim: "#5f7e97",
  foreground: "#d6deeb", hover: "#0b2942", input: "#13344f", muted: "#8badc1", popover: "#0b253a", raised: "#112f49",
  selected: "#234d70",
});

/** @type {Theme} */
export const LIGHT_THEME = Object.freeze({ ...THEME, background: "#fbfbfb", foreground: "#403f53" });
