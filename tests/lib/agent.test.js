import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_FIX_PROMPT, DEFAULT_PIPELINE_PROMPT, fixPrompt, pipelinePrompt, slug, worktrees,
} from "../../mods/pr-panel/lib/agent.js";
import { PULL_URL, githubPull } from "../fixtures/pulls.js";

const JOB = "https://github.com/example/storefront/actions/runs/9/job/31";
const RUN = "https://github.com/example/storefront/actions/runs/9";

test("the conflict's prompt fills the pull request's page, branches, number and repository", () => {
  const pull = githubPull();
  assert.equal(fixPrompt("{url} {base} {head} {number} {repo}", pull),
    `${PULL_URL} dev feature-retry 118 example/storefront`);
  assert.equal(fixPrompt(DEFAULT_FIX_PROMPT, pull), `${PULL_URL} -> Rebase on the base branch, resolve the conflicts`
    + " and commit. When done ask me to push.");
});

test("the pipeline's prompt names every failed job and run, then the branch and the pull request", () => {
  const pull = githubPull();
  assert.equal(pipelinePrompt("{job} | {pipeline} | {branch} {base} {number} {repo}", pull,
    { jobs: [JOB, "lint"], pipelines: [RUN, `${RUN}0`] }),
  `${JOB}, lint | ${RUN}, ${RUN}0 | feature-retry dev 118 example/storefront`);
  assert.equal(pipelinePrompt(DEFAULT_PIPELINE_PROMPT, pull, { jobs: [JOB], pipelines: [RUN] }),
    `Job ${JOB} on pipeline ${RUN} is failing, investigate and fix on branch feature-retry. Commit and push the fix:`
    + ` it adds to ${PULL_URL}`);
});

test("a branch's folder keeps letters, digits, dots, dashes and underscores, and joins the rest with a dash", () => {
  assert.equal(slug("feat/retry 812"), "feat-retry-812");
  assert.equal(slug("--fix//webhooks--"), "fix-webhooks");
  assert.equal(slug("release_2.4"), "release_2.4");
  assert.equal(slug("été/ça"), "été-ça");
  assert.equal(slug("café"), "café", "the name is composed first, as Herdr does");
});

test("a branch that leaves no usable folder name gets a fallback", () => {
  for (const branch of ["", "///", ".", ".."]) assert.equal(slug(branch), "branch", JSON.stringify(branch));
});

test("the worktree list reads each checkout's folder and branch, the main checkout first", () => {
  const porcelain = [
    "worktree /code/storefront\nHEAD 1a2b\nbranch refs/heads/dev",
    "worktree /herdr/worktrees/storefront/feature-retry\nHEAD 3c4d\nbranch refs/heads/feature/retry",
    "worktree /herdr/worktrees/storefront/detached\nHEAD 5e6f\ndetached",
    "bare",
  ].join("\n\n");
  assert.deepEqual(worktrees(porcelain), [
    { path: "/code/storefront", branch: "dev" },
    { path: "/herdr/worktrees/storefront/feature-retry", branch: "feature/retry" },
    { path: "/herdr/worktrees/storefront/detached", branch: null },
  ]);
  assert.deepEqual(worktrees(""), []);
});
