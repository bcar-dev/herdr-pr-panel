import { test } from "node:test";
import assert from "node:assert/strict";
import { Icon, Palette } from "../../mods/pr-panel/config.js";
import { GateKind, Tone, Work } from "../../mods/pr-panel/lib/model.js";
import {
  CardLift, cardColor, gateColor, glyph, paint, readyColor, toneColor, workWords,
} from "../../mods/pr-panel/parts/look.js";
import { githubPull, gitlabPull } from "../fixtures/pulls.js";
import { LIGHT_THEME, THEME } from "../fixtures/theme.js";
import { last } from "../fixtures/tree.js";

/**
 * A gate with this tone, and the reviewers it waits on
 * @param {string} tone
 * @param {string[]} [people]
 * @return {Gate}
 */
const gate = (tone, people) => ({ kind: GateKind.REVIEWS, tone, icon: Icon.USERS, text: "", tip: "", action: null,
  people });

test("a glyph is one of the mod's icons, at a size and in a color, that never shrinks", () => {
  const drawn = /** @type {any} */ (glyph(Icon.CHECK, 14, THEME.accent));
  assert.deepEqual(drawn.$args, ["mods/pr-panel/icons/check.svg"]);
  assert.deepEqual([last(drawn, "size"), last(drawn, "text_color")], [14, THEME.accent]);
  assert.ok(drawn.$calls.some((/** @type {[string]} */ [name]) => name === "flex_none"));
});

test("a fixed color takes the variant made for the theme's background", () => {
  assert.equal(paint(THEME, Palette.CONFLICT), Palette.CONFLICT.dark);
  assert.equal(paint(LIGHT_THEME, Palette.CONFLICT), Palette.CONFLICT.light);
  assert.equal(readyColor(THEME), Palette.READY.dark);
});

test("a card is lifted from the panel toward the text color, more under the pointer", () => {
  assert.equal(cardColor(THEME, 0), THEME.background);
  assert.equal(cardColor(THEME, 1), THEME.foreground);
  const brightness = (/** @type {string} */ hex) => parseInt(hex.slice(1, 3), 16);
  assert.ok(brightness(THEME.background) < brightness(cardColor(THEME)));
  assert.ok(brightness(cardColor(THEME)) < brightness(cardColor(THEME, CardLift.HOVER)));
});

test("a tone's color is its own, the accent for what runs, or the muted text for what waits", () => {
  assert.equal(toneColor(Tone.RUNNING, THEME), THEME.accent);
  assert.equal(toneColor(Tone.WAITING, THEME), THEME.muted);
  assert.equal(toneColor(Tone.UNKNOWN, THEME), THEME.muted);
  for (const tone of [Tone.CONFLICT, Tone.BEHIND, Tone.FAILED, Tone.CHANGES, Tone.THREADS]) {
    assert.match(String(toneColor(tone, THEME)), /^#[0-9a-f]{6}$/, tone);
  }
  assert.equal(toneColor(Tone.FAILED, LIGHT_THEME), Palette.FAILED.light);
  assert.equal(toneColor(Tone.OK, THEME), null);
  assert.equal(toneColor(Tone.NONE, THEME), null);
});

test("a review nobody was asked for has a color of its own, since it is yours to ask", () => {
  assert.equal(gateColor(gate(Tone.WAITING), THEME), Palette.UNASKED.dark);
  assert.equal(gateColor(gate(Tone.WAITING, []), THEME), Palette.UNASKED.dark);
  assert.equal(gateColor(gate(Tone.WAITING, ["jane"]), THEME), THEME.muted);
  assert.equal(gateColor(gate(Tone.CHANGES), THEME), Palette.CHANGES.dark);
});

test("a rebase names the site it runs on, and an agent's start has a longer tooltip", () => {
  assert.deepEqual(workWords(Work.REBASING, githubPull()), { text: "Rebasing on GitHub", tip: "Rebasing on GitHub" });
  assert.deepEqual(workWords(Work.REBASING, gitlabPull()), { text: "Rebasing on GitLab", tip: "Rebasing on GitLab" });
  for (const work of [Work.CONFLICT_AGENT, Work.PIPELINE_AGENT]) {
    assert.deepEqual(workWords(work, githubPull()),
      { text: "Starting an agent", tip: "Starting an agent on the branch" });
  }
});
