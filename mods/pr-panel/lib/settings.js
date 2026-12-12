import { DEFAULT_FIX_PROMPT, DEFAULT_PIPELINE_PROMPT } from "./agent.js";

/** The settings used when the panel block's props leave them out */
export const DEFAULTS = Object.freeze({
  search: "is:open is:pr assignee:@me archived:false",
  fixPrompt: DEFAULT_FIX_PROMPT,
  pipelinePrompt: DEFAULT_PIPELINE_PROMPT,
  /**
   * An agent's key, such as "claude", or its command, such as ["claude"]. When empty, the panel starts the first
   * installed agent Herdr knows
   */
  agent: /** @type {string | string[]} */ ([]),
  /** Folders whose sub-folders are searched for a clone of a pull request's repository */
  repos: /** @type {string[]} */ ([]),
  /** How long the button glows once a pull request turns ready to merge. 0 turns the glow off */
  readyGlowSeconds: 30,
  gitlab: true,
  /** The GitLab host, for a self-managed GitLab. When empty, glab's default host */
  gitlabHost: "",
});

/**
 * @param {unknown} value
 * @param {string} fallback
 */
function text(value, fallback) {
  return typeof value === "string" && value.trim() ? value : fallback;
}

/** @param {unknown} value */
function strings(value) {
  return Array.isArray(value) ? value.filter((item) => typeof item === "string") : [];
}

/**
 * The settings from the panel block's props, which name them in snake case, with the defaults for what they leave out
 * @param {Record<string, unknown>} props
 * @return {Settings}
 */
export function parseSettings(props) {
  const glow = props.ready_glow_seconds;
  return {
    search: text(props.search, DEFAULTS.search),
    fixPrompt: text(props.fix_prompt, DEFAULTS.fixPrompt),
    pipelinePrompt: text(props.pipeline_prompt, DEFAULTS.pipelinePrompt),
    agent: typeof props.agent === "string" ? props.agent.trim() : strings(props.agent),
    repos: strings(props.repos),
    readyGlowSeconds: typeof glow === "number" && glow >= 0 ? glow : DEFAULTS.readyGlowSeconds,
    gitlab: props.gitlab !== false,
    gitlabHost: typeof props.gitlab_host === "string" ? props.gitlab_host.trim() : DEFAULTS.gitlabHost,
  };
}

/**
 * The layout node with this id, searched depth first
 * @param {LayoutNode | null | undefined} node
 * @param {string} id
 * @return {LayoutNode | null}
 */
export function findNode(node, id) {
  if (!node) return null;
  if (node.id === id) return node;
  for (const child of node.children ?? []) {
    const found = findNode(child, id);
    if (found) return found;
  }
  return null;
}
