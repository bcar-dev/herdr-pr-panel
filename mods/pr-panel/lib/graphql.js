/**
 * One GraphQL query that asks a part for each item, each part under its own alias: the prefix and the item's index, as
 * in p0 and p1. An item whose part is null is left out, and keeps its index. Null when every item is left out
 * @param {string} prefix
 * @param {(string | null)[]} parts each item's part, without its alias
 */
export function batchQuery(prefix, parts) {
  const asked = parts.flatMap((part, nth) => (part === null ? [] : [`${prefix}${nth}: ${part}`]));
  return asked.length ? `{ ${asked.join("\n")} }` : null;
}

/**
 * Each item's answer to batchQuery, by its index. Undefined for an item left out or not answered
 * @param {any} answer
 * @param {string} prefix
 * @param {number} count the items
 * @return {any[]}
 */
export function batchAnswers(answer, prefix, count) {
  return Array.from({ length: count }, (_item, nth) => answer?.data?.[`${prefix}${nth}`]);
}
