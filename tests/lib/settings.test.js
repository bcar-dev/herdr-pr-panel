import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_FIX_PROMPT } from "../../mods/pr-panel/lib/agent.js";
import { DEFAULTS, findNode, parseSettings } from "../../mods/pr-panel/lib/settings.js";

test("settings left out, or blank, take their defaults", () => {
  assert.deepEqual(parseSettings({}), { ...DEFAULTS });
  const blank = parseSettings({ search: " ", fix_prompt: "", ready_glow_seconds: -1, agent: 7, repos: "~/code",
    gitlab_host: 3 });
  assert.equal(blank.search, DEFAULTS.search);
  assert.equal(blank.fixPrompt, DEFAULT_FIX_PROMPT);
  assert.equal(blank.readyGlowSeconds, DEFAULTS.readyGlowSeconds);
  assert.deepEqual(blank.agent, []);
  assert.deepEqual(blank.repos, []);
  assert.equal(blank.gitlabHost, "");
  assert.equal(parseSettings({ ready_glow_seconds: "30" }).readyGlowSeconds, DEFAULTS.readyGlowSeconds);
});

test("the props' snake case names read as the settings", () => {
  const settings = parseSettings({ search: "is:pr author:@me", pipeline_prompt: "Fix {job}", agent: " claude ",
    repos: ["~/code", 3], ready_glow_seconds: 0, gitlab: false, gitlab_host: " gitlab.example.com " });
  assert.equal(settings.search, "is:pr author:@me");
  assert.equal(settings.pipelinePrompt, "Fix {job}");
  assert.equal(settings.agent, "claude");
  assert.deepEqual(settings.repos, ["~/code"]);
  assert.equal(settings.readyGlowSeconds, 0);
  assert.equal(settings.gitlab, false);
  assert.equal(settings.gitlabHost, "gitlab.example.com");
  assert.deepEqual(parseSettings({ agent: ["claude", "--model", 4] }).agent, ["claude", "--model"]);
});

test("GitLab is read unless the props turn it off", () => {
  assert.equal(parseSettings({ gitlab: true }).gitlab, true);
  assert.equal(parseSettings({ gitlab: "no" }).gitlab, true);
  assert.equal(parseSettings({ gitlab: false }).gitlab, false);
});

test("the panel's block is found anywhere in the layout, depth first", () => {
  const layout = { id: "root", children: [{ id: "bar" }, { id: "panel", children: [
    { id: "pull-requests", content: { props: { at: "panel" } } }] }, { id: "pull-requests", content: { props: {} } }] };
  assert.deepEqual(findNode(layout, "pull-requests")?.content?.props, { at: "panel" });
  assert.equal(findNode(layout, "root"), layout);
  assert.equal(findNode(layout, "nowhere"), null);
  assert.equal(findNode(null, "root"), null);
  assert.equal(findNode(undefined, "root"), null);
});
