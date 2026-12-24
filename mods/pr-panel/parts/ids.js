/** GPUI keeps an element's hover and focus under its id, so each must be unique in a view */
export const ElementId = Object.freeze({
  PANEL: "pr-panel",
  LIST: "pr-list",
  LEGEND: "pr-legend",
  HOME: "pr-home",
  ERROR: "pr-error",
  RELOAD: "pr-reload",
  RELOAD_HALO: "reload-halo",
  LEGEND_BUTTON: "pr-legend-button",
  BUTTON_BAR: "pr-button-bar",
  BUTTON: "pr-button",
  PLACEHOLDER: "pr-placeholder-{nth}",
  SECTION: "pr-section-{section}",
  SECTION_WORDS: "pr-section-{section}-words",
  CARD: "pr-card-{key}",
  OPEN: "pr-open-{key}",
  TICK: "pr-tick-{key}",
  GATE: "pr-gate-{key}-{kind}",
  STATUS: "pr-status-{key}",
  MERGE: "pr-merge-{key}",
  FACE: "pr-status-{key}-face-{face}",
  PICKER_ANCHOR: "pr-picker-{key}-anchor",
  PICKER: "pr-picker-{key}",
  PICKER_LIST: "pr-picker-{key}-list",
  PICKER_ROW: "pr-picker-{key}-row-{nth}",
  MENU_ANCHOR: "pr-menu-{key}-anchor",
  MENU: "pr-menu-{key}",
  MENU_ROW: "pr-menu-{key}-row-{nth}",
  PILL: "pr-pill",
  PILL_COPY: "pr-pill-copy",
  PILL_CLEAR: "pr-pill-clear",
  HINT: "{id}-hint",
});

export const CardKey = Object.freeze({
  PULL: "{repo}{reference}",
  LEGEND_LOOK: "legend-{kind}-{at}",
  LEGEND_SQUARE: "{look}-{square}",
  LEGEND_STATE: "legend-state-{state}",
});

export const LegendSquare = Object.freeze({ REST: "rest", LIT: "lit" });

export const MORE_FACES = "more";
