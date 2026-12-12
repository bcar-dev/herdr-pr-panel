import { test } from "node:test";
import assert from "node:assert/strict";
import { Icon } from "../../mods/pr-panel/config.js";
import { message, placeholders } from "../../mods/pr-panel/parts/empty.js";
import { THEME } from "../fixtures/theme.js";
import { calls, elements, last, texts } from "../fixtures/tree.js";

test("three cards' shapes pulse while the first list loads, each with four squares", () => {
  const shapes = /** @type {any[]} */ (placeholders(THEME));
  assert.deepEqual(shapes.map((shape) => shape.$id), ["pr-placeholder-0", "pr-placeholder-1", "pr-placeholder-2"]);
  for (const shape of shapes) {
    assert.deepEqual(calls(shape, "loop")[0][0], "opacity");
    const [bars, squares] = shape.$children;
    assert.equal(squares.$children.length, 4);
    assert.equal(bars.$children.length, 3, "the repository, the number and the title");
  }
  const titles = shapes.map((shape) => last(shape.$children[0].$children[2], "w"));
  assert.ok(titles[0] > titles[1] && titles[1] > titles[2], "each next title is shorter");
});

test("a message has an icon, a title and a line of detail", () => {
  const shown = /** @type {any} */ (message(THEME, Icon.GIT_PULL_REQUEST, "Nothing here", "Assign yourself on one"));
  assert.deepEqual(texts(shown), ["Nothing here", "Assign yourself on one"]);
  const icon = elements(shown).find((element) => element.$kind === "svg");
  assert.deepEqual([icon.$args[0], last(icon, "text_color")], ["mods/pr-panel/icons/git-pull-request.svg", THEME.dim]);
  assert.equal(last(shown.$children[2], "text_color"), THEME.muted);
});
