import { svg } from "gpui-kit";
import { Palette, TONE_COLORS, icon } from "../config.js";
import { mix, themed } from "../lib/color.js";
import { fill } from "../lib/format.js";
import { siteName } from "../lib/links.js";
import { Tone, Work } from "../lib/model.js";

export const CardLift = Object.freeze({ REST: 0.04, HOVER: 0.075 });
export const Emphasis = Object.freeze({ LIT_FILL: 0.12, LIT_EDGE: 0.34, READY_EDGE: 0.34 });
export const CLEAR = "#00000000";
/** @type {Color} */
export const FACE_INK = "#ffffff";
const WorkWords = Object.freeze({
  MERGING: "Merging into {base}",
  REBASING: "Rebasing on",
  AGENT: "Starting an agent",
  AGENT_TIP: "Starting an agent on the branch",
  REVIEWERS: "Changing the reviewers",
});

/**
 * @param {string} name one of Icon
 * @param {number} size
 * @param {Color} color
 */
export function glyph(name, size, color) {
  return svg(icon(name)).size(size).flex_none().text_color(color);
}

/**
 * @param {Theme} theme
 * @param {ThemedColor} pair one of Palette
 */
export function paint(theme, pair) {
  return themed(pair, theme.background);
}

/** @param {Theme} theme */
export function readyColor(theme) {
  return paint(theme, Palette.READY);
}

/**
 * @param {Theme} theme
 * @param {number} [lift]
 */
export function cardColor(theme, lift = CardLift.REST) {
  return mix(theme.background, theme.foreground, lift);
}

/**
 * @param {string} tone
 * @param {Theme} theme
 */
export function toneColor(tone, theme) {
  if (tone === Tone.RUNNING) return theme.accent;
  if (tone === Tone.WAITING || tone === Tone.UNKNOWN) return theme.muted;
  return themed(TONE_COLORS[tone], theme.background);
}

/**
 * @param {Gate} gate
 * @param {Theme} theme
 */
export function gateColor(gate, theme) {
  if (gate.tone === Tone.WAITING && !gate.people?.length) return paint(theme, Palette.UNASKED);
  return toneColor(gate.tone, theme);
}

/**
 * @param {string} work one of Work
 * @param {Pull} pull
 */
export function workWords(work, pull) {
  if (work === Work.MERGING) {
    const text = fill(WorkWords.MERGING, { base: pull.base });
    return { text, tip: text };
  }
  if (work === Work.REBASING) {
    const text = `${WorkWords.REBASING} ${siteName(pull)}`;
    return { text, tip: text };
  }
  if (work === Work.REVIEWERS) return { text: WorkWords.REVIEWERS, tip: WorkWords.REVIEWERS };
  return { text: WorkWords.AGENT, tip: WorkWords.AGENT_TIP };
}
