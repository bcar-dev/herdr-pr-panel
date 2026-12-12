import { test } from "node:test";
import assert from "node:assert/strict";
import { isDark, mix, themed, withAlpha } from "../../mods/pr-panel/lib/color.js";

const PAIR = Object.freeze({ dark: "#30d158", light: "#1f8f43" });

test("a background is dark when its luminance is under half", () => {
  assert.equal(isDark("#011627"), true);
  assert.equal(isDark("#fbfbfb"), false);
  assert.equal(isDark("#FBFBFB80"), false, "an alpha and capitals change nothing");
  assert.equal(isDark("#00ff00"), false, "green weighs the most");
  assert.equal(isDark("#ff0000"), true);
});

test("a color that is not hex counts as dark", () => {
  assert.equal(isDark("red"), true);
  assert.equal(isDark(""), true);
});

test("a fixed color takes its dark variant on a dark background and its light one on a light background", () => {
  assert.equal(themed(PAIR, "#011627"), PAIR.dark);
  assert.equal(themed(PAIR, "#fbfbfb"), PAIR.light);
  assert.equal(themed(undefined, "#011627"), null);
});

test("an alpha replaces the color's own, as two hex digits, within 0 and 1", () => {
  assert.equal(withAlpha("#00d3fe", 0.5), "#00d3fe80");
  assert.equal(withAlpha("#00d3fe80", 1), "#00d3feff");
  assert.equal(withAlpha("#00d3fe", 0), "#00d3fe00");
  assert.equal(withAlpha("#00d3fe", -1), "#00d3fe00");
  assert.equal(withAlpha("#00d3fe", 2), "#00d3feff");
});

test("a mix moves each channel a share of the way, reading a channel that is not hex as 0", () => {
  assert.equal(mix("#000000", "#ffffff", 0.5), "#808080");
  assert.equal(mix("#011627", "#d6deeb", 0), "#011627");
  assert.equal(mix("#011627", "#d6deeb", 1), "#d6deeb");
  assert.equal(mix("#zzzzzz", "#ffffff", 0), "#000000");
});
