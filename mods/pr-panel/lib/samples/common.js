/** A minute, in milliseconds */
export const MINUTE = 60_000;
/** The made-up owner of every sample repository and project */
export const OWNER = "example";

/**
 * A moment some minutes before now, as GitHub and GitLab write it
 * @param {number} now
 * @param {number} minutes
 */
export function ago(now, minutes) {
  return new Date(now - minutes * MINUTE).toISOString();
}
