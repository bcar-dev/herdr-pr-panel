import { layout, run, setShared, shared } from "herdr";
import { SLOT } from "./config.js";
import { findNode } from "./lib/settings.js";

const DEFAULT_PANELS = ["files", "changes"];
const PANEL = "panel";
const PANELS = "workspace.panels";
const STACK = "panel-body";

export function isShown() {
  const root = /** @type {LayoutNode} */ (layout());
  const panel = findNode(root, PANEL);
  return panel !== null && !panel.hidden && findNode(root, STACK)?.active === SLOT;
}

export function show() {
  run("layout.select", { stack: STACK, child: SLOT });
  run("layout.show", { id: PANEL });
}

export function hide() {
  run("layout.hide", { id: PANEL });
}

export function toggle() {
  if (isShown()) hide();
  else show();
}

/** Adds the panel to the tab bar's list of side panels, which it restores per space */
export function register() {
  const panels = /** @type {string[]} */ (shared(PANELS)) ?? DEFAULT_PANELS;
  if (!panels.includes(SLOT)) setShared(PANELS, [...panels, SLOT]);
}
