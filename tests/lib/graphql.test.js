import { test } from "node:test";
import assert from "node:assert/strict";
import { batchAnswers, batchQuery } from "../../mods/pr-panel/lib/graphql.js";

test("a batch query asks each item's part under its prefix and index, leaving out an item with none", () => {
  assert.equal(batchQuery("p", ["a { x }", null, "b { y }"]), "{ p0: a { x }\np2: b { y } }");
  assert.equal(batchQuery("p", [null]), null);
  assert.equal(batchQuery("p", []), null);
});

test("each item's answer to a batch query is found by its index, and is undefined when there is none", () => {
  assert.deepEqual(batchAnswers({ data: { p0: { x: 1 }, p2: { y: 2 } } }, "p", 3), [{ x: 1 }, undefined, { y: 2 }]);
  assert.deepEqual(batchAnswers(null, "p", 2), [undefined, undefined]);
});
