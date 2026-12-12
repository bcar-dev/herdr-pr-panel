import { test } from "node:test";
import assert from "node:assert/strict";
import { age, everyone, fill, listed, plural, short } from "../../mods/pr-panel/lib/format.js";
import { NOW } from "../fixtures/pulls.js";

const MINUTE = 60_000;
/** @param {number} minutes */
const minutesAgo = (minutes) => new Date(NOW - minutes * MINUTE).toISOString();

test("a template fills the names it has a value for and keeps the others", () => {
  assert.equal(fill("{job} on {branch}, {unknown}", { job: "unit", branch: "dev" }), "unit on dev, {unknown}");
  assert.equal(fill("{count}/{count}", { count: "2" }), "2/2");
  assert.equal(fill("no names", { job: "unit" }), "no names");
});

test("a count takes its noun in the singular for one, else the plural given or an added s", () => {
  assert.equal(plural(1, "check"), "1 check");
  assert.equal(plural(0, "check"), "0 checks");
  assert.equal(plural(3, "check"), "3 checks");
  assert.equal(plural(2, "person", "people"), "2 people");
});

test("a short list names everyone, a longer one names two and counts the rest", () => {
  assert.equal(listed([]), "");
  assert.equal(listed(["joe"]), "joe");
  assert.equal(listed(["joe", "jane"]), "joe and jane");
  assert.equal(listed(["joe", "jane", "max", "erika"]), "joe, jane and 2 more");
});

test("a whole list names everyone, joining the last with and", () => {
  assert.equal(everyone([]), "");
  assert.equal(everyone(["joe"]), "joe");
  assert.equal(everyone(["joe", "jane"]), "joe and jane");
  assert.equal(everyone(["joe", "jane", "max"]), "joe, jane and max");
});

test("a time left rounds up to the second, then the minute, then the nearest hour", () => {
  assert.equal(short(1), "1s");
  assert.equal(short(40_000), "40s");
  assert.equal(short(59_000), "59s");
  assert.equal(short(60_000), "1m");
  assert.equal(short(5 * MINUTE + 1), "6m");
  assert.equal(short(59 * MINUTE), "59m");
  assert.equal(short(89 * MINUTE), "1h");
  assert.equal(short(90 * MINUTE), "2h");
});

test("an age counts whole minutes, hours or days, and says now under a minute", () => {
  assert.equal(age(minutesAgo(0.5), NOW), "now");
  assert.equal(age(minutesAgo(-5), NOW), "now", "a date in the future");
  assert.equal(age("not a date", NOW), "now");
  assert.equal(age(minutesAgo(1), NOW), "1m");
  assert.equal(age(minutesAgo(40), NOW), "40m");
  assert.equal(age(minutesAgo(60), NOW), "1h");
  assert.equal(age(minutesAgo(23 * 60 + 59), NOW), "23h");
  assert.equal(age(minutesAgo(2 * 24 * 60 + 30), NOW), "2d");
});
