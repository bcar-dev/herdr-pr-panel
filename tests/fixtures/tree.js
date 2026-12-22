import { div } from "gpui-kit";
import { fill } from "../../mods/pr-panel/lib/format.js";

/**
 * @param {any} node
 * @return {any[]}
 */
export function elements(node) {
  if (!node || typeof node !== "object" || !("$children" in node)) return [];
  return [node, ...node.$children.flatMap(elements), ...elements(node.$content)];
}

/**
 * @param {string} template
 * @param {Record<string, string>} [values]
 */
export function idStart(template, values = {}) {
  const filled = fill(template, values);
  const slot = filled.indexOf("{");
  return slot < 0 ? filled : filled.slice(0, slot);
}

/**
 * @param {any} node
 * @return {string[]}
 */
export function ids(node) {
  return elements(node).map((element) => element.$id).filter(Boolean);
}

/**
 * @param {any} node
 * @param {string} id
 */
export function byId(node, id) {
  const found = elements(node).find((element) => element.$id === id);
  if (!found) throw new Error(`no element ${id} in ${ids(node).join(", ")}`);
  return found;
}

/**
 * @param {any} node
 * @return {string[]}
 */
export function texts(node) {
  if (!node || typeof node !== "object" || !("$children" in node)) return [];
  return [...node.$children.flatMap((/** @type {any} */ child) => (typeof child === "string" ? [child] : texts(child))),
    ...texts(node.$content)];
}

/**
 * @param {any} node
 * @param {string} method
 * @return {unknown[][]}
 */
export function calls(node, method) {
  return node.$calls.filter((/** @type {[string, unknown[]]} */ [name]) => name === method)
    .map((/** @type {[string, unknown[]]} */ [, values]) => values);
}

/**
 * @param {any} node
 * @param {string} method
 */
export function last(node, method) {
  return calls(node, method).at(-1)?.[0];
}

/**
 * @param {any} node
 * @param {string} state
 */
export function styled(node, state) {
  const style = div();
  /** @type {(style: any) => unknown} */ (last(node, state))(style);
  return style;
}

/**
 * @param {any} node
 * @param {string} handler such as "on_click" or "on_mouse_down:left"
 * @param {unknown[]} values the event's arguments
 */
export function fire(node, handler, ...values) {
  const runs = node.$handlers[handler];
  if (!runs) throw new Error(`${node.$id ?? node.$kind} has no ${handler}`);
  for (const run of runs) run(...values);
}

/**
 * @param {any} node
 * @param {string} handler
 */
export function handles(node, handler) {
  return handler in node.$handlers;
}

/**
 * @param {{ shown: string | null }} hints the tooltips of the view that draws the control
 * @param {() => any} draw draws the view
 * @param {string} id the control's
 */
export function tipOf(hints, draw, id) {
  hints.shown = id;
  return texts(byId(draw(), id).$children.at(-1).$content);
}
