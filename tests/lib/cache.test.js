import { test } from "node:test";
import assert from "node:assert/strict";
import { isFresh } from "../../mods/pr-panel/lib/cache.js";

test("what was learned is trusted until its time to live has passed, and nothing learned never is", () => {
  assert.equal(isFresh({ at: 1000 }, 1999, 1000), true);
  assert.equal(isFresh({ at: 1000 }, 2000, 1000), false);
  assert.equal(isFresh(undefined, 0, 1000), false);
  assert.equal(isFresh(null, 0, 1000), false);
});
