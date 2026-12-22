/**
 * An item whose part is null is left out, and keeps its index. Null when every item is left out
 * @param {string} prefix
 * @param {(string | null)[]} parts each item's part, without its alias
 */
export function batchQuery(prefix, parts) {
  const asked = parts.flatMap((part, nth) => (part === null ? [] : [`${prefix}${nth}: ${part}`]));
  return asked.length ? `{ ${asked.join("\n")} }` : null;
}

/**
 * Undefined for an item left out or not answered
 * @param {any} answer
 * @param {string} prefix
 * @param {number} count the items
 * @return {any[]}
 */
export function batchAnswers(answer, prefix, count) {
  return Array.from({ length: count }, (_item, nth) => answer?.data?.[`${prefix}${nth}`]);
}
