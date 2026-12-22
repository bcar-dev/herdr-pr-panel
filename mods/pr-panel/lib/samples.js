import { githubSamples } from "./samples/github.js";
import { gitlabSamples } from "./samples/gitlab.js";

/**
 * @param {number} now
 * @return {{ pulls: Pull[], work: Record<string, string>, durations: Record<string, number> }}
 */
export function samples(now) {
  const github = githubSamples(now);
  const gitlab = gitlabSamples(now);
  return {
    pulls: [...github.pulls, ...gitlab.pulls],
    work: { ...github.work, ...gitlab.work },
    durations: { ...github.durations, ...gitlab.durations },
  };
}
