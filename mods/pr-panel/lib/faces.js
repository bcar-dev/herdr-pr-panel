/** Colors that keep white initials readable */
export const FACE_COLORS = /** @type {readonly Color[]} */ (Object.freeze(["#1b8a7e", "#c8653a", "#3f74d9", "#7461e0",
  "#2f8f55", "#c24f84"]));
const MAX_CIRCLES = 3;

/** @param {string[]} people */
export function faces(people) {
  return people.length <= MAX_CIRCLES
    ? { shown: people, more: [] }
    : { shown: people.slice(0, MAX_CIRCLES - 1), more: people.slice(MAX_CIRCLES - 1) };
}

/** @param {string} name */
export function initials(name) {
  const words = name.replace(/@.*/, "").split(/[\s._-]+/).filter(Boolean);
  return words.slice(0, 2).map((word) => [...word][0]).join("").toUpperCase() || "?";
}

/** @param {string} name */
export function faceColor(name) {
  const sum = [...name].reduce((total, char) => total + char.codePointAt(0), 0);
  return FACE_COLORS[sum % FACE_COLORS.length];
}
