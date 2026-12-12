import { githubSamples } from "./samples/github.js";
import { gitlabSamples } from "./samples/gitlab.js";

/**
 * The made-up pull and merge requests the legend is drawn from. Together they have every look of a gate's square and
 * every state of a card's line. The result also has the work under way on some of them and how long their pipelines
 * take. Some cards have several problems at once, to show that the most urgent fills its square and gives the line
 * while the others keep their color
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
