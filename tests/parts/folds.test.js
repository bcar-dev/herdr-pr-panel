import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { Section } from "../../mods/pr-panel/lib/model.js";
import { Folds } from "../../mods/pr-panel/parts/folds.js";

const KEY = "pr-panel/folded";
const scope = /** @type {any} */ (globalThis);

/**
 * Gives the folds a storage, as Herdr's web view does, holding these items
 * @param {Record<string, string>} [items]
 * @param {{ full?: boolean }} [options] `full` makes every write fail
 */
function useStorage(items = {}, { full = false } = {}) {
  const kept = new Map(Object.entries(items));
  scope.localStorage = {
    getItem: (/** @type {string} */ key) => kept.get(key) ?? null,
    setItem: (/** @type {string} */ key, /** @type {string} */ value) => {
      if (full) throw new Error("QuotaExceededError");
      kept.set(key, value);
    },
  };
  return kept;
}

afterEach(() => { delete scope.localStorage; });

test("waiting for approval starts folded, and the other sections open", () => {
  useStorage();
  const folds = new Folds();
  assert.equal(folds.isFolded(Section.APPROVAL), true);
  for (const id of [Section.NEEDS, Section.READY, Section.WAITING]) assert.equal(folds.isFolded(id), false, id);
});

test("a toggle folds or opens a section, and is kept for the next start", () => {
  const kept = useStorage();
  const folds = new Folds();
  folds.toggle(Section.APPROVAL);
  folds.toggle(Section.NEEDS);
  assert.deepEqual([folds.isFolded(Section.APPROVAL), folds.isFolded(Section.NEEDS)], [false, true]);
  assert.deepEqual(JSON.parse(kept.get(KEY) ?? ""), { [Section.APPROVAL]: false, [Section.NEEDS]: true });
  const next = new Folds();
  assert.deepEqual([next.isFolded(Section.APPROVAL), next.isFolded(Section.NEEDS)], [false, true]);
});

test("folds stored in a shape the panel cannot read are left for the defaults", () => {
  for (const stored of ["{ not json", "[true]", "null", "3"]) {
    useStorage({ [KEY]: stored });
    assert.equal(new Folds().isFolded(Section.APPROVAL), true, stored);
  }
});

test("without a storage, or with one that refuses writes, the folds last for this run only", () => {
  const unstored = new Folds();
  unstored.toggle(Section.READY);
  assert.equal(unstored.isFolded(Section.READY), true);
  useStorage({}, { full: true });
  const refused = new Folds();
  refused.toggle(Section.READY);
  assert.equal(refused.isFolded(Section.READY), true);
});
