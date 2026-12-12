import { exec } from "herdr";
import { GH_TIMEOUT_MS } from "./config.js";

/** The command line tools the panel reads GitHub and GitLab through */
export const Tool = Object.freeze({ GH: "gh", GLAB: "glab" });

/**
 * What to do when a tool is not installed
 * @type {Lookup<string>}
 */
const INSTALL_HINTS = Object.freeze({
  [Tool.GH]: "Install the GitHub CLI (gh), then run gh auth login",
  [Tool.GLAB]: "Install the GitLab CLI (glab), then run glab auth login",
});
const GLAB_PREFIX = /^glab:\s*/;

/** A site's command line tool is not installed */
export class MissingTool extends Error {}

/**
 * The first line a failed tool printed, else its exit code
 * @param {string} tool
 * @param {{ code: number, stderr: string }} result
 */
function failure(tool, result) {
  const line = result.stderr.trim().split("\n")[0]?.replace(GLAB_PREFIX, "");
  return new Error(line || `${tool} ended with code ${result.code}`);
}

/**
 * Runs `gh` or `glab` and parses its JSON output. Rejects with the first line it printed, or with MissingTool
 * @param {string} tool one of Tool
 * @param {string[]} args
 */
async function cli(tool, args) {
  /** @type {{ code: number, stdout: string, stderr: string }} */
  let result;
  try {
    result = await exec(tool, args, { timeout: GH_TIMEOUT_MS });
  } catch {
    throw new MissingTool(INSTALL_HINTS[tool]);
  }
  if (result.code !== 0) throw failure(tool, result);
  const answer = JSON.parse(result.stdout);
  if (answer?.errors?.length && !answer.data) throw new Error(answer.errors[0].message);
  return answer;
}

/**
 * Asks GitHub's REST API
 * @param {string} path
 */
export function githubApi(path) {
  return cli(Tool.GH, ["api", path]);
}

/**
 * Asks GitHub's GraphQL API, with string variables
 * @param {string} query
 * @param {Record<string, string>} [fields]
 */
export function githubGraphql(query, fields = {}) {
  const args = ["api", "graphql", "-f", `query=${query}`];
  for (const [name, value] of Object.entries(fields)) args.push("-f", `${name}=${value}`);
  return cli(Tool.GH, args);
}

/**
 * Asks GitLab's GraphQL API, on a self-managed host when one is named
 * @param {string} query
 * @param {string} host glab's default host when empty
 */
export function gitlabGraphql(query, host) {
  const hostname = host ? ["--hostname", host] : [];
  return cli(Tool.GLAB, ["api", "graphql", ...hostname, "-f", `query=${query}`]);
}
