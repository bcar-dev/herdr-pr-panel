import { test } from "node:test";
import assert from "node:assert/strict";
import { FACE_COLORS, faceColor, faces, initials } from "../../mods/pr-panel/lib/faces.js";

test("initials come from a first and a last name, or a login's parts", () => {
  assert.equal(initials("Jane Doe"), "JD");
  assert.equal(initials("erika.mustermann"), "EM");
  assert.equal(initials("max_mustermann-jr"), "MM", "two parts at most");
  assert.equal(initials("joe"), "J");
  assert.equal(initials("mario@example.com"), "M", "an email's address is left out");
  assert.equal(initials("émile dupont"), "ÉD");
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
  assert.equal(faceColor("Jane Doe"), faceColor("Jane Doe"));
  const colors = new Set(["joe", "mario", "jane", "max", "erika", "juan", "émile", "Jane Doe"].map(faceColor));
  for (const color of colors) assert.ok(FACE_COLORS.includes(color), color);
  assert.ok(colors.size > 2);
});
