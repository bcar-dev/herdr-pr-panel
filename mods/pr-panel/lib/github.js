import { batchAnswers, batchQuery } from "./graphql.js";
import { Site, Tone, Verdict } from "./model.js";
import { runPage } from "./links.js";

export const PULLS_QUERY = `query($q: String!) {
  viewer { login }
  search(query: $q, type: ISSUE, first: 50) {
    nodes { ... on PullRequest {
      number title url isDraft updatedAt headRefOid
      repository { name nameWithOwner owner { login } viewerPermission viewerDefaultMergeMethod }
      headRepository { nameWithOwner }
      baseRefName headRefName mergeable mergeStateStatus reviewDecision
      baseRef { branchProtectionRule { requiredApprovingReviewCount } }
      reviewRequests(first: 10) { nodes { requestedReviewer {
        ... on User { login name } ... on Team { name combinedSlug }
      } } }
      latestOpinionatedReviews(first: 10) { nodes { author { login } state } }
      reviewThreads(first: 100) { totalCount nodes { isResolved } }
      commits(last: 1) { nodes { commit { statusCheckRollup { contexts(first: 100) { nodes {
        __typename
        ... on CheckRun { name status conclusion startedAt detailsUrl
          checkSuite { workflowRun { databaseId workflow { databaseId } } } }
        ... on StatusContext { context state targetUrl createdAt }
      } } } } } }
    } }
  }
}`;

const CANDIDATES = 100;

/** A check is a CheckRun, from GitHub Actions or an app, or a StatusContext, from a commit status */
const STATUS_CONTEXT = "StatusContext";
const COMPLETED = "COMPLETED";
const DEFAULT_CHECK_NAME = "check";
const MERGING_PERMISSIONS = Object.freeze(["ADMIN", "MAINTAIN", "WRITE"]);
const UNKNOWN_REVIEWER = "someone";
const BEHIND_ALIAS = "p";
const TEAM_ALIAS = "t";
/** The members read of each team. A person past them is not found in the team, and both stay to chase */
const TEAM_MEMBERS = 100;

/** @type {Lookup<string>} */
const CHECK_TONES = Object.freeze({
  SUCCESS: Tone.OK, NEUTRAL: Tone.OK, SKIPPED: Tone.OK, CANCELLED: Tone.OK, STALE: Tone.OK,
  FAILURE: Tone.FAILED, TIMED_OUT: Tone.FAILED, STARTUP_FAILURE: Tone.FAILED, ACTION_REQUIRED: Tone.FAILED,
  ERROR: Tone.FAILED,
  PENDING: Tone.RUNNING, EXPECTED: Tone.RUNNING, QUEUED: Tone.RUNNING, IN_PROGRESS: Tone.RUNNING,
  WAITING: Tone.RUNNING, REQUESTED: Tone.RUNNING,
});

/**
 * A fork's branch lives in another repository, so it is left out. Null when every pull request is a fork
 * @param {Pull[]} pulls
 */
export function behindQuery(pulls) {
  return batchQuery(BEHIND_ALIAS, pulls.map((pull) => (pull.fork ? null
    : `repository(owner: ${JSON.stringify(pull.owner)}, name: ${JSON.stringify(pull.repo)}) {`
    + ` ref(qualifiedName: ${JSON.stringify(`refs/heads/${pull.base}`)}) {`
    + ` compare(headRef: ${JSON.stringify(`refs/heads/${pull.head}`)}) { behindBy } } }`)));
}

/**
 * @param {Pull[]} pulls
 * @param {any} answer GitHub's answer to behindQuery
 * @return {Record<string, number>} how many commits each branch is behind its base, by url
 */
export function readBehind(pulls, answer) {
  /** @type {Record<string, number>} */
  const behind = {};
  const answers = batchAnswers(answer, BEHIND_ALIAS, pulls.length);
  pulls.forEach((pull, nth) => {
    const count = answers[nth]?.ref?.compare?.behindBy;
    if (typeof count === "number") behind[pull.url] = count;
  });
  return behind;
}

/** @param {any} context a CheckRun or a StatusContext */
function checkTone(context) {
  if (context.__typename === STATUS_CONTEXT) return CHECK_TONES[context.state] ?? Tone.UNKNOWN;
  if (context.status !== COMPLETED) return Tone.RUNNING;
  return CHECK_TONES[context.conclusion] ?? Tone.UNKNOWN;
}

/**
 * @param {any} context a CheckRun or a StatusContext
 * @return {Check}
 */
function readCheck(context) {
  return {
    name: context.name ?? context.context ?? DEFAULT_CHECK_NAME,
    tone: checkTone(context),
    url: context.detailsUrl ?? context.targetUrl ?? null,
    startedAt: context.startedAt ?? context.createdAt ?? null,
    workflow: context.checkSuite?.workflowRun?.workflow?.databaseId ?? null,
    run: context.checkSuite?.workflowRun?.databaseId ?? null,
  };
}

/**
 * @param {any} request
 * @return {Asked[]}
 */
function readAsked(request) {
  const reviewer = request.requestedReviewer;
  if (reviewer?.login) return [{ name: reviewer.name || reviewer.login, login: reviewer.login.toLowerCase() }];
  if (reviewer?.name) return [{ name: reviewer.name, team: reviewer.combinedSlug }];
  return [];
}

/**
 * @param {any} node
 * @return {Asked[]}
 */
export function askedOf(node) {
  return (node.reviewRequests?.nodes ?? []).flatMap(readAsked);
}

/** @param {Asked[][]} asked whom each pull request asks */
export function teamsToRead(asked) {
  return [...new Set(asked.flatMap((ones) => (ones.some((one) => one.login)
    ? ones.flatMap((one) => (one.team ? [one.team] : [])) : [])))];
}

/**
 * Null with no team
 * @param {string[]} teams each by its "org/slug"
 */
export function teamsQuery(teams) {
  return batchQuery(TEAM_ALIAS, teams.map((team) => {
    const [org, slug] = team.split("/");
    return `organization(login: ${JSON.stringify(org)}) {`
      + ` team(slug: ${JSON.stringify(slug)}) { members(first: ${TEAM_MEMBERS}) { nodes { login } } } }`;
  }));
}

/**
 * @param {string[]} teams each by its "org/slug"
 * @param {any} answer GitHub's answer to teamsQuery
 * @return {Record<string, string[]>} each team's members by login in lower case, by "org/slug". A team GitHub did not
 *   answer for is left out
 */
export function readTeams(teams, answer) {
  /** @type {Record<string, string[]>} */
  const members = {};
  const answers = batchAnswers(answer, TEAM_ALIAS, teams.length);
  teams.forEach((team, nth) => {
    const nodes = answers[nth]?.team?.members?.nodes;
    if (Array.isArray(nodes)) {
      members[team] = nodes.map((/** @type {any} */ member) => String(member?.login).toLowerCase());
    }
  });
  return members;
}

/**
 * GitHub counts a member's review for the team, so someone asked beside their team stands for it
 * @param {Pull} pull
 * @param {Asked[]} asked whom it asks
 * @param {Readonly<Record<string, string[]>>} members each team's members by login in lower case, by "org/slug"
 * @return {Pull}
 */
export function withTeams(pull, asked, members) {
  /** @type {Record<string, string[]>} */
  const teamsOf = {};
  const covered = new Set();
  for (const { name, login } of asked) {
    if (!login) continue;
    const theirs = asked.filter((one) => one.team && members[one.team]?.includes(login));
    for (const team of theirs) covered.add(team);
    if (theirs.length) teamsOf[name] = theirs.map((team) => team.name);
  }
  if (!covered.size) return pull;
  return { ...pull, requested: asked.filter((one) => !covered.has(one)).map((one) => one.name), teamsOf };
}

/**
 * GitHub gives the count only through the branch's protection rule, so it is null for a branch with no rule
 * @param {any} node
 * @param {{ state: string }[]} reviews
 */
function approvalsLeft(node, reviews) {
  const required = node.baseRef?.branchProtectionRule?.requiredApprovingReviewCount;
  if (typeof required !== "number") return null;
  return Math.max(0, required - reviews.filter((review) => review.state === Verdict.APPROVED).length);
}

/**
 * @param {any} node
 * @return {Pull}
 */
export function readPull(node) {
  const contexts = node.commits?.nodes?.[0]?.commit?.statusCheckRollup?.contexts?.nodes ?? [];
  const reviews = (node.latestOpinionatedReviews?.nodes ?? []).map((/** @type {any} */ review) => ({
    login: review.author?.login ?? UNKNOWN_REVIEWER, state: review.state,
  }));
  const threads = node.reviewThreads?.nodes ?? [];
  const open = threads.filter((/** @type {any} */ thread) => !thread.isResolved);
  const asked = askedOf(node);
  return {
    url: node.url,
    number: node.number,
    title: node.title,
    repo: node.repository.name,
    owner: node.repository.owner.login,
    nameWithOwner: node.repository.nameWithOwner,
    // GitHub names no head repository once the fork is deleted
    fork: node.headRepository?.nameWithOwner !== node.repository.nameWithOwner,
    base: node.baseRefName,
    head: node.headRefName,
    draft: Boolean(node.isDraft),
    updatedAt: node.updatedAt,
    mergeable: node.mergeable,
    mergeState: node.mergeStateStatus,
    reviewDecision: node.reviewDecision ?? null,
    reviews,
    requested: asked.map((one) => one.name),
    reviewers: asked.map((one) => ({ name: one.name, id: one.login ?? one.team, group: Boolean(one.team) })),
    threads: { total: threads.length, open: open.length },
    checks: contexts.map(readCheck),
    behind: null,
    site: Site.GITHUB,
    approvalsLeft: approvalsLeft(node, reviews),
    headSha: node.headRefOid ?? null,
    canMerge: MERGING_PERMISSIONS.includes(node.repository.viewerPermission),
    mergeMethod: node.repository.viewerDefaultMergeMethod ?? null,
  };
}

/**
 * @param {Pull} pull
 * @return {FailedJobs}
 */
export function failedGithubJobs(pull) {
  const failed = pull.checks.filter((check) => check.tone === Tone.FAILED);
  const runs = failed.map((check) => (check.run ? runPage(pull, check.run) : check.url ?? `${pull.url}/checks`));
  return { jobs: failed.map((check) => check.url ?? check.name), pipelines: [...new Set(runs)] };
}

/**
 * @param {string} repository "owner/repo"
 * @param {string} workflow its id
 * @param {number} count
 */
export function passedRunsPath(repository, workflow, count) {
  return `repos/${repository}/actions/workflows/${workflow}/runs?status=success&per_page=${count}`;
}

/**
 * @param {any} answer
 * @return {number[]}
 */
export function runLengths(answer) {
  return (answer?.workflow_runs ?? []).map((/** @type {any} */ run) => Date.parse(run.updated_at)
    - Date.parse(run.run_started_at ?? run.created_at));
}

/** @param {Pull} pull */
export function candidatesQuery(pull) {
  return `{ repository(owner: ${JSON.stringify(pull.owner)}, name: ${JSON.stringify(pull.repo)}) {`
    + ` pullRequest(number: ${pull.number}) { suggestedReviewers { reviewer { login name } } }`
    + ` assignableUsers(first: ${CANDIDATES}) { nodes { login name } } } }`;
}

/**
 * @param {any} answer
 * @return {Reviewer[]}
 */
export function readGithubCandidates(answer) {
  const repository = answer?.data?.repository;
  const people = [...(repository?.pullRequest?.suggestedReviewers ?? []).map((/** @type {any} */ one) => one?.reviewer),
    ...(repository?.assignableUsers?.nodes ?? [])].filter((person) => person?.login);
  const seen = new Set();
  return people.flatMap((person) => {
    if (seen.has(person.login)) return [];
    seen.add(person.login);
    return [{ name: person.name || person.login, id: person.login }];
  });
}
