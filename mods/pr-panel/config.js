import { Tone } from "./lib/model.js";

/** The mod's folder under Herdr's home. Icon paths start with it, so rename it with the folder */
export const MOD = "pr-panel";
/** The panel's block id in the side panel's stack, `panel-body`, and its name in the tab bar's list of panels */
export const SLOT = "pull-requests";
export const NAME = "Pull/Merge requests";
/** The button's block id, unless its props name another */
export const DEFAULT_BUTTON_BLOCK = "pr-panel-button";

/** The icons in icons/. Each is Lucide's, except progress and passed */
export const Icon = Object.freeze({
  BOOK_OPEN: "book-open",
  CARET_DOWN: "caret-down",
  CARET_RIGHT: "caret-right",
  CHECK: "check",
  CIRCLE_CHECK: "circle-check",
  CIRCLE_DASHED: "circle-dashed",
  CIRCLE_X: "circle-x",
  FILE_DIFF: "file-diff",
  GIT_BRANCH: "git-branch",
  GIT_MERGE: "git-merge",
  GIT_PULL_REQUEST: "git-pull-request",
  MESSAGE_SQUARE: "message-square",
  MESSAGE_SQUARE_MORE: "message-square-more",
  PASSED: "passed",
  PR_BASE: "pr-base",
  PR_BRANCH: "pr-branch",
  PROGRESS: "progress",
  REFRESH: "refresh-cw",
  TRIANGLE_ALERT: "triangle-alert",
  USER_CHECK: "user-check",
  USERS: "users",
});

/** @param {string} name one of Icon */
export function icon(name) {
  return `mods/${MOD}/icons/${name}.svg`;
}

/**
 * The button's glow after a pull request turns ready to merge, as green discs that breathe. The discs ring the icon's
 * visible 16 px, since a Lucide icon draws in 20 of its 24 units
 */
export const Halo = Object.freeze({
  COLORS: /** @type {readonly Color[]} */ (Object.freeze(["#ffffff", "#d7f5a8", "#addb67", "#6fdc7d", "#30d158"])),
  ALPHA: "1a",
  CORE: 16,
  PULSE: Object.freeze({ from: 0, to: 1, period: 5_000 }),
});

export const REFRESH_MS = 60_000;
/** How often the list is read while a check runs or work is under way */
export const FAST_REFRESH_MS = 15_000;
export const TICK_MS = 5_000;
/** How often the button checks whether its glow starts or ends */
export const GLOW_TICK_MS = 1_000;
/** How long a workflow's median length is trusted */
export const DURATION_TTL_MS = 30 * 60_000;
/** How long a team's members are trusted, or that GitHub would not name them */
export const TEAMS_TTL_MS = 60 * 60_000;
export const GH_TIMEOUT_MS = 30_000;
export const CLONE_TIMEOUT_MS = 600_000;

export const Text = Object.freeze({ FACE: 7.5, CAPTION: 11, SMALL: 12, BAR: 12.5, BODY: 13, HEADING: 14 });
export const Space = Object.freeze({ XXS: 2, XS: 4, S: 6, M: 8, L: 12, XL: 16 });
export const Radius = Object.freeze({ GATE: 5, ROW: 6, CONTROL: 7, CARD: 8 });
export const Size = Object.freeze({
  BAND: 35, BAR_PADDING: 9, BAR_END_PADDING: 8, CONTROL: 28, BAR_ICON: 19.2, HEADER: 42, ICON: 14, GATE_ICON: 12,
  GATE: 20, SECTION: 32, ICON_BUTTON: 26, FACE: 16, FACE_OVERLAP: 3,
});

/**
 * The fixed colors, the same in every theme. Each has a variant for dark themes and one darkened to a 3:1 contrast on a
 * light background. A conflict is orange and a branch that only needs a rebase is yellow
 */
export const Palette = Object.freeze({
  CONFLICT: Object.freeze({ dark: "#ff8a1f", light: "#c25e00" }),
  BEHIND: Object.freeze({ dark: "#ffd60a", light: "#9a7600" }),
  FAILED: Object.freeze({ dark: "#ef5350", light: "#c62828" }),
  CHANGES: Object.freeze({ dark: "#f78c6c", light: "#c4572f" }),
  THREADS: Object.freeze({ dark: "#82aaff", light: "#3f6fd8" }),
  READY: Object.freeze({ dark: "#30d158", light: "#1f8f43" }),
  /** A review nobody was asked for, which is yours to ask */
  UNASKED: Object.freeze({ dark: "#c792ea", light: "#8844ae" }),
  /** The button's count of what needs you */
  NEEDS: Object.freeze({ dark: "#addb67", light: "#5f8c00" }),
});

/**
 * The color of each tone that has one of its own. The other tones take the theme's colors
 * @type {Lookup<ThemedColor>}
 */
export const TONE_COLORS = Object.freeze({
  [Tone.CONFLICT]: Palette.CONFLICT,
  [Tone.BEHIND]: Palette.BEHIND,
  [Tone.FAILED]: Palette.FAILED,
  [Tone.CHANGES]: Palette.CHANGES,
  [Tone.THREADS]: Palette.THREADS,
});
