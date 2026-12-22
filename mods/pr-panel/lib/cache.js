/**
 * @param {{ at: number } | null | undefined} entry
 * @param {number} now
 * @param {number} ttl
 */
export function isFresh(entry, now, ttl) {
  return entry != null && now - entry.at < ttl;
}
