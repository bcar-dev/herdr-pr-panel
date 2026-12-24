import { Site, siteOf } from "./model.js";

const SITE_NAMES = Object.freeze({ [Site.GITHUB]: "GitHub", [Site.GITLAB]: "GitLab" });

const NUMBER_SIGNS = Object.freeze({ [Site.GITHUB]: "#", [Site.GITLAB]: "!" });

export const GITHUB_HOST = "github.com";
const GITLAB_ORIGIN = "https://gitlab.com";
const GITHUB_ASSIGNED = "https://github.com/pulls/assigned";

const ORIGIN = /^https?:\/\/[^/]+/;
const HOST = /^https?:\/\/([^/]+)/;

/** @param {Pull} pull */
export function siteName(pull) {
  return SITE_NAMES[siteOf(pull)];
}

/** @param {Pull} pull */
export function reference(pull) {
  return `${NUMBER_SIGNS[siteOf(pull)]}${pull.number}`;
}

/**
 * Such as "storefront#118"
 * @param {Pull} pull
 */
export function nameOf(pull) {
  return `${pull.repo}${reference(pull)}`;
}

/**
 * A Markdown list, each line starting with the Slack emoji of its site
 * @param {Pull[]} pulls
 */
export function linkList(pulls) {
  return pulls.map((pull) => `- :${siteOf(pull)}: [${nameOf(pull)}](${pull.url})`).join("\n");
}

/** @param {Pull} pull */
export function hostOf(pull) {
  return String(pull.url).match(HOST)?.[1] ?? GITHUB_HOST;
}

/**
 * gitlab.com's when the page has none
 * @param {string} url
 */
export function gitlabOrigin(url) {
  return String(url).match(ORIGIN)?.[0] ?? GITLAB_ORIGIN;
}

/** @param {Pull} pull */
export function projectUrl(pull) {
  return pull.url.replace(/\/-\/merge_requests\/.*$/, "").replace(/\/pull\/\d+.*$/, "");
}

/**
 * @param {Pull} pull
 * @param {number | string} run
 */
export function runPage(pull, run) {
  return `https://${hostOf(pull)}/${pull.nameWithOwner}/actions/runs/${run}`;
}

/**
 * @param {Pull[]} pulls
 * @param {string | null | undefined} gitlabLogin
 */
export function assignedPages(pulls, gitlabLogin) {
  const merge = pulls.find((pull) => siteOf(pull) === Site.GITLAB);
  const pages = [];
  if (!merge || pulls.some((pull) => siteOf(pull) !== Site.GITLAB)) pages.push(GITHUB_ASSIGNED);
  if (merge) {
    const assignee = gitlabLogin ? `?assignee_username=${encodeURIComponent(gitlabLogin)}` : "";
    pages.push(`${gitlabOrigin(merge.url)}/dashboard/merge_requests${assignee}`);
  }
  return pages;
}

/**
 * In lower case. Null when the remote is on another host
 * @param {string} url
 * @param {string} host such as github.com or gitlab.com
 */
export function remotePath(url, host) {
  const escaped = host.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`^(?:[\\w+.-]+:\\/\\/)?(?:[^@/]+@)?${escaped}(?::\\d+)?[:/](.+?)(?:\\.git)?\\/?$`, "i");
  const match = url.trim().match(pattern);
  return match ? match[1].toLowerCase() : null;
}
