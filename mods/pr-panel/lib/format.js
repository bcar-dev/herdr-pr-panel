const SECOND_MS = 1000;
const MINUTE_MS = 60 * SECOND_MS;
const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR;
const NAMED_AT_MOST = 2;

/**
 * The template with each `{name}` filled in from the values. A name with no value stays as written
 * @param {string} template
 * @param {Record<string, string>} values
 */
export function fill(template, values) {
  return template.replace(/\{(\w+)\}/g, (match, key) => (Object.hasOwn(values, key) ? values[key] : match));
}

/**
 * A count and its noun, such as "1 check" or "3 checks"
 * @param {number} count
 * @param {string} one
 * @param {string} [many]
 */
export function plural(count, one, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`;
}

/**
 * Names as an English list, such as "A and B", or "A, B and 3 more" for a longer list
 * @param {string[]} names
 */
export function listed(names) {
  if (names.length <= NAMED_AT_MOST) return names.join(" and ");
  return `${names.slice(0, NAMED_AT_MOST).join(", ")} and ${names.length - NAMED_AT_MOST} more`;
}

/**
 * Every name as an English list, such as "A", "A and B" or "A, B and C"
 * @param {string[]} names
 */
export function everyone(names) {
  return names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/**
 * A time left, such as "40s", "5m" or "2h", rounded up so it never shows 0
 * @param {number} ms
 */
export function short(ms) {
  const seconds = Math.ceil(ms / SECOND_MS);
  const minutes = Math.ceil(ms / MINUTE_MS);
  if (seconds < 60) return `${seconds}s`;
  return minutes < MINUTES_PER_HOUR ? `${minutes}m` : `${Math.round(minutes / MINUTES_PER_HOUR)}h`;
}

/**
 * The time since a date, such as "now", "12m", "5h" or "3d"
 * @param {string} at ISO date
 * @param {number} now ms
 */
export function age(at, now) {
  const minutes = Math.floor((now - Date.parse(at)) / MINUTE_MS);
  if (!(minutes >= 1)) return "now";
  if (minutes < MINUTES_PER_HOUR) return `${minutes}m`;
  return minutes < MINUTES_PER_DAY ? `${Math.floor(minutes / MINUTES_PER_HOUR)}h`
    : `${Math.floor(minutes / MINUTES_PER_DAY)}d`;
}
