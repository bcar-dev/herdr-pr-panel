import { Site, siteOf } from "./model.js";

export const SITE_NAMES = Object.freeze({ [Site.GITHUB]: "GitHub", [Site.GITLAB]: "GitLab" });

/** The sign before a number, as in "#12" for a pull request and "!491" for a merge request */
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
 * The host a pull request lives on, such as github.com or gitlab.com
 * @param {Pull} pull
 */
export function hostOf(pull) {
  return String(pull.url).match(HOST)?.[1] ?? GITHUB_HOST;
}

/**
 * The origin of a GitLab page, such as "https://gitlab.example.com". It is gitlab.com's when the page has none
 * @param {string} url
 */
export function gitlabOrigin(url) {
  return String(url).match(ORIGIN)?.[0] ?? GITLAB_ORIGIN;
}

/**
 * The repository's page, from a pull or merge request's page
 * @param {Pull} pull
 */
export function projectUrl(pull) {
  return pull.url.replace(/\/-\/merge_requests\/.*$/, "").replace(/\/pull\/\d+.*$/, "");
}

/**
 * The page listing a pull request's checks, or a merge request's pipelines
 * @param {Pull} pull
 */
export function checksPage(pull) {
  return siteOf(pull) === Site.GITLAB ? `${pull.url}/pipelines` : `${pull.url}/checks`;
}

/**
 * The page with a pull request's review threads, which is its files on GitHub and the merge request itself on GitLab
 * @param {Pull} pull
 */
export function threadsPage(pull) {
  return siteOf(pull) === Site.GITLAB ? pull.url : `${pull.url}/files`;
}

/**
 * A GitHub Actions run's page
 * @param {Pull} pull
 * @param {number | string} run
 */
export function runPage(pull, run) {
  return `https://${hostOf(pull)}/${pull.nameWithOwner}/actions/runs/${run}`;
}

/**
 * The pages listing what is assigned to you, one per site you have any on. On GitLab it is the list of merge requests
 * assigned to you on the GitLab they come from. With none on either site, it is GitHub's list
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
 * A remote's project path in lower case, such as "g/sub/r" for "git@gitlab.com:g/sub/r.git" or
 * "https://gitlab.com/g/sub/r". Null when the remote is on another host
 * @param {string} url
 * @param {string} host such as github.com or gitlab.com
 */
export function remotePath(url, host) {
  const escaped = host.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`^(?:[\\w+.-]+:\\/\\/)?(?:[^@/]+@)?${escaped}(?::\\d+)?[:/](.+?)(?:\\.git)?\\/?$`, "i");
  const match = url.trim().match(pattern);
  return match ? match[1].toLowerCase() : null;
}

/**
 * A GitHub remote's "owner/repo" in lower case. Null when it is not a GitHub remote
 * @param {string} url
 */
export function githubPath(url) {
  return remotePath(url, GITHUB_HOST);
}
