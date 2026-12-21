import { svg } from "gpui-kit";
import { Palette, TONE_COLORS, icon } from "../config.js";
import { mix, themed } from "../lib/color.js";
import { fill } from "../lib/format.js";
import { siteName } from "../lib/links.js";
import { Tone, Work } from "../lib/model.js";

/** How far a card is lifted from the panel toward the text color, at rest and under the pointer */
export const CardLift = Object.freeze({ REST: 0.04, HOVER: 0.075 });
/** How strongly the gate that blocks a card is filled and edged, and a ready card edged, in its color */
export const Emphasis = Object.freeze({ LIT_FILL: 0.12, LIT_EDGE: 0.34, READY_EDGE: 0.34 });
export const CLEAR = "#00000000";
/**
 * White initials on a face's color
 * @type {Color}
 */
export const FACE_INK = "#ffffff";
/**
 * What a card says while the panel works on its branch. A merge names the branch it merges into, and a rebase the site
 * after REBASING; the status and the tooltip both say it. An agent's start has a short status and a longer tooltip
 */
const WorkWords = Object.freeze({
  MERGING: "Merging into {base}",
  REBASING: "Rebasing on",
  AGENT: "Starting an agent",
  AGENT_TIP: "Starting an agent on the branch",
  REVIEWERS: "Changing the reviewers",
});

/**
 * One of the mod's Lucide icons
 * @param {string} name one of Icon
 * @param {number} size
 * @param {Color} color
 */
export function glyph(name, size, color) {
  return svg(icon(name)).size(size).flex_none().text_color(color);
}

/**
 * A fixed color for the theme
 * @param {Theme} theme
 * @param {ThemedColor} pair one of Palette
 */
export function paint(theme, pair) {
  return /** @type {Color} */ (themed(pair, theme.background));
}

/** @param {Theme} theme */
export function readyColor(theme) {
  return paint(theme, Palette.READY);
}

/**
 * A card's background, lifted from the panel's toward the text color
 * @param {Theme} theme
 * @param {number} [lift]
 */
export function cardColor(theme, lift = CardLift.REST) {
  return mix(theme.background, theme.foreground, lift);
}

/**
 * A tone's color. It is the tone's own, the theme's accent for what runs, or its muted text for what waits. Null for a
 * tone with none
 * @param {string} tone
 * @param {Theme} theme
 */
export function toneColor(tone, theme) {
  if (tone === Tone.RUNNING) return theme.accent;
  if (tone === Tone.WAITING || tone === Tone.UNKNOWN) return theme.muted;
  return themed(TONE_COLORS[tone], theme.background);
}

/**
 * A gate's color, which is its tone's. A review nobody was asked for is the user's to ask, so it has a color of its own
 * @param {Gate} gate
 * @param {Theme} theme
 */
export function gateColor(gate, theme) {
  if (gate.tone === Tone.WAITING && !gate.people?.length) return paint(theme, Palette.UNASKED);
  return toneColor(gate.tone, theme);
}

/**
 * What a card's status and its tooltip say while the panel works on its branch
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
