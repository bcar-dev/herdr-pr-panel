import { window } from "herdr";
import { capsOf, matches } from "../lib/keys.js";

const MAC = "macos";

function isMac() {
  return (window()?.platform ?? MAC) === MAC;
}

/**
 * @param {any} event
 * @param {KeyShortcut} shortcut one of Keys
 */
export function pressed(event, shortcut) {
  return matches(event, shortcut, isMac());
}

/** @param {KeyShortcut} shortcut one of Keys */
export function shortcutCaps(shortcut) {
  return capsOf(shortcut, isMac());
}
