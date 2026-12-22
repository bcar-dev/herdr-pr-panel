export const MINUTE = 60_000;
export const OWNER = "example";

/**
 * @param {number} now
 * @param {number} minutes
 */
export function ago(now, minutes) {
  return new Date(now - minutes * MINUTE).toISOString();
}
