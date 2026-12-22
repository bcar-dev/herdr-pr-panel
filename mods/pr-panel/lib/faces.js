/** Colors that keep white initials readable */
export const FACE_COLORS = /** @type {readonly Color[]} */ (Object.freeze(["#1b8a7e", "#c8653a", "#3f74d9", "#7461e0",
  "#2f8f55", "#c24f84"]));

/** Circles at most, the "+N" one included */
const MAX_CIRCLES = 3;

/**
 * Everyone when they fit, else the first people and the rest for a "+N" circle
 * @param {string[]} people
 */
export function faces(people) {
  return people.length <= MAX_CIRCLES
    ? { shown: people, more: [] }
    : { shown: people.slice(0, MAX_CIRCLES - 1), more: people.slice(MAX_CIRCLES - 1) };
}

/**
 * A name's initials, such as "JD" for "Jane Doe", "EM" for "erika.mustermann" and "J" for "joe"
 * @param {string} name
 */
export function initials(name) {
  const words = name.replace(/@.*/, "").split(/[\s._-]+/).filter(Boolean);
  return words.slice(0, 2).map((word) => [...word][0]).join("").toUpperCase() || "?";
}

/**
 * The same color for a name every time
 * @param {string} name
 */
export function faceColor(name) {
  const sum = [...name].reduce((total, char) => total + char.codePointAt(0), 0);
  return FACE_COLORS[sum % FACE_COLORS.length];
}
