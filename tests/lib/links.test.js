import { test } from "node:test";
import assert from "node:assert/strict";
import {
  GITHUB_HOST, SITE_NAMES, assignedPages, checksPage, githubPath, gitlabOrigin, hostOf, projectUrl, reference,
  remotePath, runPage, siteName, threadsPage,
} from "../../mods/pr-panel/lib/links.js";
import { Site } from "../../mods/pr-panel/lib/model.js";
import { MERGE_URL, PULL_URL, githubPull, gitlabPull } from "../fixtures/pulls.js";

const SELF_MANAGED = "https://gitlab.example.com/example/catalog/-/merge_requests/12";

test("each site has its name and its sign before a number", () => {
  assert.deepEqual(SITE_NAMES, { [Site.GITHUB]: "GitHub", [Site.GITLAB]: "GitLab" });
  assert.deepEqual([siteName(githubPull()), reference(githubPull())], ["GitHub", "#118"]);
  assert.deepEqual([siteName(gitlabPull()), reference(gitlabPull())], ["GitLab", "!491"]);
});

test("the host comes from the page, and is GitHub's when the page has none", () => {
  assert.equal(hostOf(githubPull()), GITHUB_HOST);
  assert.equal(hostOf(gitlabPull({ webUrl: SELF_MANAGED })), "gitlab.example.com");
  assert.equal(hostOf(githubPull({}, { url: "storefront#118" })), GITHUB_HOST);
});

test("a GitLab page's origin keeps its host, and is gitlab.com's when the page has none", () => {
  assert.equal(gitlabOrigin(SELF_MANAGED), "https://gitlab.example.com");
  assert.equal(gitlabOrigin(""), "https://gitlab.com");
});

test("the project's page drops the pull or merge request from its page", () => {
  assert.equal(projectUrl(githubPull()), "https://github.com/example/storefront");
  assert.equal(projectUrl(githubPull({ url: `${PULL_URL}/files` })), "https://github.com/example/storefront");
  assert.equal(projectUrl(gitlabPull()), "https://gitlab.com/example/catalog");
});

test("the checks open on GitHub's checks tab or GitLab's pipelines tab, and threads on the files or the MR", () => {
  assert.equal(checksPage(githubPull()), `${PULL_URL}/checks`);
  assert.equal(checksPage(gitlabPull()), `${MERGE_URL}/pipelines`);
  assert.equal(threadsPage(githubPull()), `${PULL_URL}/files`);
  assert.equal(threadsPage(gitlabPull()), MERGE_URL);
});

test("a GitHub Actions run's page is on the pull request's host and repository", () => {
  assert.equal(runPage(githubPull(), 9), "https://github.com/example/storefront/actions/runs/9");
});

test("the pages of what is assigned to you are one per site you have any on", () => {
  const lab = gitlabPull();
  const hub = githubPull();
  assert.deepEqual(assignedPages([lab], "erika.mustermann"),
    ["https://gitlab.com/dashboard/merge_requests?assignee_username=erika.mustermann"]);
  assert.deepEqual(assignedPages([hub, lab], null),
    ["https://github.com/pulls/assigned", "https://gitlab.com/dashboard/merge_requests"]);
  assert.deepEqual(assignedPages([hub], "erika"), ["https://github.com/pulls/assigned"]);
  assert.deepEqual(assignedPages([], null), ["https://github.com/pulls/assigned"]);
  assert.deepEqual(assignedPages([gitlabPull({ webUrl: SELF_MANAGED })], "mario rossi"),
    ["https://gitlab.example.com/dashboard/merge_requests?assignee_username=mario%20rossi"]);
});

test("a remote on the host reads as its project path in lower case, whatever its form", () => {
  for (const url of ["git@gitlab.com:Example/Catalog.git", "https://gitlab.com/example/catalog",
    "https://gitlab.com/example/catalog.git/", "ssh://git@gitlab.com:2222/example/catalog.git",
    "https://joe@gitlab.com/example/catalog", " git@gitlab.com:example/catalog.git\n"]) {
    assert.equal(remotePath(url, "gitlab.com"), "example/catalog", url);
  }
  assert.equal(remotePath("https://gitlab.com/example/libraries/utils", "gitlab.com"), "example/libraries/utils");
});

test("a remote on another host has no path, and the host's dots match only dots", () => {
  assert.equal(remotePath("git@github.com:example/catalog.git", "gitlab.com"), null);
  assert.equal(remotePath("git@gitlabXcom:example/catalog.git", "gitlab.com"), null);
  assert.equal(remotePath("/code/catalog", "gitlab.com"), null);
});

test("a GitHub remote reads as its owner and repository", () => {
  assert.equal(githubPath("git@github.com:Example/Storefront.git"), "example/storefront");
  assert.equal(githubPath("https://github.com/example/storefront"), "example/storefront");
  assert.equal(githubPath("git@gitlab.com:a/b.git"), null);
});
