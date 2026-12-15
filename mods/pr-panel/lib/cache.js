/**
 * Whether what was learned at `entry.at` is still trusted, less than `ttl` ago. Nothing learned is not
 * @param {{ at: number } | null | undefined} entry
 * @param {number} now
 * @param {number} ttl
 */
export function isFresh(entry, now, ttl) {
  return entry != null && now - entry.at < ttl;
}
