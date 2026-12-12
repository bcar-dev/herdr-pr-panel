import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { recorded, reset, stub } from "herdr";
import { GH_TIMEOUT_MS } from "../mods/pr-panel/config.js";
import { MissingTool, Tool, githubApi, githubGraphql, gitlabGraphql } from "../mods/pr-panel/cli.js";
import { failed, json, shell } from "./fixtures/shell.js";

beforeEach(reset);

test("the REST API is asked through gh api, and its JSON answer parsed", async () => {
  stub.exec = shell({ "gh api repos/example/storefront": json({ name: "storefront" }) });
  assert.deepEqual(await githubApi("repos/example/storefront"), { name: "storefront" });
  assert.deepEqual(recorded.executed, [["gh", ["api", "repos/example/storefront"], { timeout: GH_TIMEOUT_MS }]]);
});

test("GitHub's GraphQL API gets the query and each variable as a field", async () => {
  stub.exec = shell({ "gh api graphql": json({ data: { viewer: { login: "joe" } } }) });
  assert.deepEqual(await githubGraphql("query { viewer { login } }", { q: "is:pr", after: "x" }),
    { data: { viewer: { login: "joe" } } });
  assert.deepEqual(recorded.executed[0][1], ["api", "graphql", "-f", "query=query { viewer { login } }", "-f",
    "q=is:pr", "-f", "after=x"]);
});

test("GitLab's GraphQL API is asked on glab's default host, or on the host named", async () => {
  stub.exec = shell({ "glab api graphql": json({ data: {} }) });
  await gitlabGraphql("{ currentUser { username } }", "");
  await gitlabGraphql("{ currentUser { username } }", "gitlab.example.com");
  assert.deepEqual(recorded.executed.map(([tool, args]) => [tool, ...args]), [
    [Tool.GLAB, "api", "graphql", "-f", "query={ currentUser { username } }"],
    [Tool.GLAB, "api", "graphql", "--hostname", "gitlab.example.com", "-f", "query={ currentUser { username } }"],
  ]);
});

test("a tool that is not installed rejects with how to install it", async () => {
  stub.exec = shell({ gh: new Error("ENOENT"), glab: new Error("ENOENT") });
  await assert.rejects(githubApi("user"), (error) => error instanceof MissingTool
    && error.message === "Install the GitHub CLI (gh), then run gh auth login");
  await assert.rejects(gitlabGraphql("{}", ""), (error) => error instanceof MissingTool
    && error.message === "Install the GitLab CLI (glab), then run glab auth login");
});

test("a tool that fails rejects with the first line it printed, without glab's prefix", async () => {
  stub.exec = shell({ gh: failed("HTTP 401: Bad credentials\nTry gh auth login"),
    glab: failed("glab: 401 Unauthorized\n") });
  await assert.rejects(githubApi("user"), { message: "HTTP 401: Bad credentials" });
  await assert.rejects(gitlabGraphql("{}", ""), { message: "401 Unauthorized" });
});

test("a tool that fails silently rejects with its exit code", async () => {
  stub.exec = shell({ gh: failed("  \n", 4) });
  await assert.rejects(githubApi("user"), { message: "gh ended with code 4" });
});

test("a GraphQL answer with errors and no data rejects with the first error", async () => {
  stub.exec = shell({ gh: json({ errors: [{ message: "Field 'x' doesn't exist" }, { message: "second" }] }) });
  await assert.rejects(githubGraphql("{ x }"), { message: "Field 'x' doesn't exist" });
});

test("a GraphQL answer with errors beside its data keeps the data", async () => {
  const answer = { data: { p0: null }, errors: [{ message: "Could not resolve to a Ref" }] };
  stub.exec = shell({ gh: json(answer) });
  assert.deepEqual(await githubGraphql("{ p0 }"), answer);
});
