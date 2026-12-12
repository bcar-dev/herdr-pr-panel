import { test } from "node:test";
import assert from "node:assert/strict";
import { Halo, Palette } from "../../mods/pr-panel/config.js";
import { logo } from "../../mods/pr-panel/parts/logo.js";
import { THEME } from "../fixtures/theme.js";
import { calls, last } from "../fixtures/tree.js";

/** @param {{ shown?: boolean, glowing?: boolean }} state */
const draw = ({ shown = false, glowing = false }) => /** @type {any} */ (logo(THEME, { shown, glowing }));

test("the icon is two layers, its base branch blue and its other branch green", () => {
  const [base, branch] = draw({}).$children;
  assert.deepEqual([base.$args[0], last(base, "text_color")],
    ["mods/pr-panel/icons/pr-base.svg", Palette.THREADS.dark]);
  assert.deepEqual([branch.$args[0], last(branch, "text_color")], ["mods/pr-panel/icons/pr-branch.svg",
    Palette.READY.dark]);
});

test("the icon is dimmed while the panel is hidden, and bright while it shows", () => {
  assert.deepEqual(draw({}).$children.map((/** @type {any} */ layer) => last(layer, "opacity")), [0.7, 0.7]);
  assert.deepEqual(draw({ shown: true }).$children.map((/** @type {any} */ layer) => last(layer, "opacity")), [1, 1]);
});

test("a glowing icon has breathing discs behind it, one per halo color", () => {
  const [halo] = draw({ glowing: true }).$children;
  assert.equal(calls(halo, "loop")[0][0], "opacity");
  assert.equal(halo.$children.length, Halo.COLORS.length);
  assert.deepEqual(halo.$children.map((/** @type {any} */ disc) => last(disc, "bg")),
    Halo.COLORS.map((color) => `${color}${Halo.ALPHA}`));
  const sizes = halo.$children.map((/** @type {any} */ disc) => last(disc, "size"));
  assert.ok(sizes.every((/** @type {number} */ size, /** @type {number} */ nth) => nth === 0 || size > sizes[nth - 1]));
  assert.equal(draw({}).$children.length, 2, "no discs at rest");
});
