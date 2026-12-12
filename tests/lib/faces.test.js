import { test } from "node:test";
import assert from "node:assert/strict";
import { FACE_COLORS, faceColor, faces, initials } from "../../mods/pr-panel/lib/faces.js";

test("initials come from a first and a last name, or a login's parts", () => {
  assert.equal(initials("Lea Martin"), "LM");
  assert.equal(initials("sofia.perez"), "SP");
  assert.equal(initials("marc_moreau-jr"), "MM", "two parts at most");
  assert.equal(initials("ana"), "A");
  assert.equal(initials("bea@example.com"), "B", "an email's address is left out");
  assert.equal(initials("élodie roux"), "ÉR");
});

test("a name with no letters to take shows a question mark", () => {
  assert.equal(initials(""), "?");
  assert.equal(initials(" ._-"), "?");
});

test("everyone fits in three circles, else two and a +N circle for the rest", () => {
  assert.deepEqual(faces([]), { shown: [], more: [] });
  assert.deepEqual(faces(["A", "B", "C"]), { shown: ["A", "B", "C"], more: [] });
  assert.deepEqual(faces(["A", "B", "C", "D", "E"]), { shown: ["A", "B"], more: ["C", "D", "E"] });
  assert.deepEqual(faces(["A", "B", "C"], 2), { shown: ["A"], more: ["B", "C"] });
});

test("a name always takes the same of the face colors, and names spread over them", () => {
  assert.equal(faceColor("Lea Martin"), faceColor("Lea Martin"));
  const colors = new Set(["ana", "bea", "lea", "marc", "sofia", "kofi", "élodie", "Lea Martin"].map(faceColor));
  for (const color of colors) assert.ok(FACE_COLORS.includes(color), color);
  assert.ok(colors.size > 2);
});
