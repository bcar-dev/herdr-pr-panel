/**
 * The ids of the mod's elements. GPUI keeps an element's hover and focus under its id, and a tooltip finds its control
 * by it, so each must be unique in a view. `fill` in lib/format.js fills each `{name}` slot
 */
export const ElementId = Object.freeze({
  /** The panel, around the header and the list or the legend */
  PANEL: "pr-panel",
  /** The scrolling list of sections and cards */
  LIST: "pr-list",
  /** The legend of what the squares mean, in place of the list */
  LEGEND: "pr-legend",
  /** The panel's name in the header, which opens what is assigned to you */
  HOME: "pr-home",
  /** The header's warning that the last read failed */
  ERROR: "pr-error",
  /** The header's reload button */
  RELOAD: "pr-reload",
  /** The rings that breathe around the reload button while a reload runs */
  RELOAD_HALO: "reload-halo",
  /** The header's button that shows or hides the legend */
  LEGEND_BUTTON: "pr-legend-button",
  /** The top bar's band, around the button */
  BUTTON_BAR: "pr-button-bar",
  /** The top bar's button, which shows or hides the panel */
  BUTTON: "pr-button",
  /** One of the card shapes that pulse while the first list loads, by its place */
  PLACEHOLDER: "pr-placeholder-{nth}",
  /** A section's heading, which folds the section */
  SECTION: "pr-section-{section}",
  /** The words of a section's heading, which its tooltip hangs from */
  SECTION_WORDS: "pr-section-{section}-words",
  /** A card, by its key */
  CARD: "pr-card-{key}",
  /** A card's title line, which opens the pull request */
  OPEN: "pr-open-{key}",
  /** A card's square for one gate */
  GATE: "pr-gate-{key}-{kind}",
  /** A card's status after its squares */
  STATUS: "pr-status-{key}",
  /** A ready card's Merge button, in its status's place */
  MERGE: "pr-merge-{key}",
  /** One circle of the reviewers a status waits on, by its place, or the circle for the rest */
  FACE: "pr-status-{key}-face-{face}",
  /** The anchor a card's reviewers' picker pops up from, over its reviews square */
  PICKER_ANCHOR: "pr-picker-{key}-anchor",
  /** A card's reviewers' picker */
  PICKER: "pr-picker-{key}",
  /** The scrolling rows of a card's reviewers' picker */
  PICKER_LIST: "pr-picker-{key}-list",
  /** One row of a card's reviewers' picker, by its place */
  PICKER_ROW: "pr-picker-{key}-row-{nth}",
  /** The anchor a control's tooltip pops up from */
  HINT: "{id}-hint",
});

/**
 * The key a card's ids end with. A real card's is its repository and reference, unique in the list. A legend row's says
 * which look or state it shows, and which of its squares
 */
export const CardKey = Object.freeze({
  PULL: "{repo}{reference}",
  LEGEND_LOOK: "legend-{kind}-{at}",
  LEGEND_SQUARE: "{look}-{square}",
  LEGEND_STATE: "legend-state-{state}",
});

/** The squares of a legend row: its gate's square at rest, then filled as when it blocks the card */
export const LegendSquare = Object.freeze({ REST: "rest", LIT: "lit" });

/** The circle of faces that stands for the reviewers past the ones shown */
export const MORE_FACES = "more";
