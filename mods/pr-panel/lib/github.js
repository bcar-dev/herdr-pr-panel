import { batchAnswers, batchQuery } from "./graphql.js";
import { Site, Tone, Verdict } from "./model.js";
import { runPage } from "./links.js";

/** The GraphQL query for the pull requests a search finds, with everything the gates need */
export const PULLS_QUERY = `query($q: String!) {
  viewer { login }
  search(query: $q, type: ISSUE, first: 50) {
    nodes { ... on PullRequest {
      number title url isDraft createdAt updatedAt headRefOid
      repository { name nameWithOwner owner { login } viewerPermission viewerDefaultMergeMethod }
      headRepository { nameWithOwner }
      baseRefName headRefName mergeable mergeStateStatus reviewDecision
      baseRef { branchProtectionRule { requiredApprovingReviewCount } }
      reviewRequests(first: 10) { nodes { requestedReviewer {
        ... on User { login name } ... on Team { name combinedSlug }
      } } }
      latestOpinionatedReviews(first: 10) { nodes { author { login } state } }
      reviewThreads(first: 100) { totalCount nodes { isResolved } }
      commits(last: 1) { nodes { commit { statusCheckRollup { state contexts(first: 100) { nodes {
        __typename
        ... on CheckRun { name status conclusion startedAt detailsUrl
          checkSuite { workflowRun { databaseId workflow { databaseId } } } }
        ... on StatusContext { context state targetUrl createdAt }
      } } } } } }
    } }
  }
}`;

/** The people the reviewers' picker offers on a repository, past the ones GitHub suggests */
const CANDIDATES = 100;

/** A check is a CheckRun, from GitHub Actions or an app, or a StatusContext, from a commit status */
const STATUS_CONTEXT = "StatusContext";
const COMPLETED = "COMPLETED";
const DEFAULT_CHECK_NAME = "check";
/** The permissions on a repository that let the user merge its pull requests */
const MERGING_PERMISSIONS = Object.freeze(["ADMIN", "MAINTAIN", "WRITE"]);
const UNKNOWN_REVIEWER = "someone";
/** The prefix of each pull request's alias in the behind query, as in p0 and p1 */
const BEHIND_ALIAS = "p";
/** The prefix of each team's alias in the teams query, as in t0 and t1 */
const TEAM_ALIAS = "t";
/** The members read of each team. A person past them is not found in the team, and both stay to chase */
const TEAM_MEMBERS = 100;

/**
 * GitHub's check conclusions and commit states, as gate tones
 * @type {Lookup<string>}
 */
const CHECK_TONES = Object.freeze({
  SUCCESS: Tone.OK, NEUTRAL: Tone.OK, SKIPPED: Tone.OK, CANCELLED: Tone.OK, STALE: Tone.OK,
  FAILURE: Tone.FAILED, TIMED_OUT: Tone.FAILED, STARTUP_FAILURE: Tone.FAILED, ACTION_REQUIRED: Tone.FAILED,
  ERROR: Tone.FAILED,
  PENDING: Tone.RUNNING, EXPECTED: Tone.RUNNING, QUEUED: Tone.RUNNING, IN_PROGRESS: Tone.RUNNING,
  WAITING: Tone.RUNNING, REQUESTED: Tone.RUNNING,
});

/**
 * The GraphQL query for how far each pull request's branch is behind its base, with one alias per pull request. A
 * fork's branch lives in another repository, so it is left out. Null when every pull request is a fork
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
 * The reviewer a review is asked of. A person is named by their name when they gave one, else by their login, which is
 * kept in lower case to find them in a team. A team is named by its name, with its "org/slug" to read its members by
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
 * Whom a pull request asks a review of, from the answer to PULLS_QUERY
 * @param {any} node
 * @return {Asked[]}
 */
export function askedOf(node) {
  return (node.reviewRequests?.nodes ?? []).flatMap(readAsked);
}

/**
 * The teams to read the members of: the ones asked beside a person, who may be in them. Each "org/slug" once
 * @param {Asked[][]} asked whom each pull request asks
 */
export function teamsToRead(asked) {
  return [...new Set(asked.flatMap((ones) => (ones.some((one) => one.login)
    ? ones.flatMap((one) => (one.team ? [one.team] : [])) : [])))];
}

/**
 * The GraphQL query for the members of each team, with one alias per team. Null with no team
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
 * A pull request that asks a team and someone in it waits on that person: a member's review counts for the team. The
 * team leaves whom to chase, and the person keeps the team's name, for the chase line to say why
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
 * How many approvals are still missing. GitHub gives the count only through the branch's protection rule, so it is
 * null for a branch with no rule
 * @param {any} node
 * @param {{ state: string }[]} reviews
 */
function approvalsLeft(node, reviews) {
  const required = node.baseRef?.branchProtectionRule?.requiredApprovingReviewCount;
  if (typeof required !== "number") return null;
  return Math.max(0, required - reviews.filter((review) => review.state === Verdict.APPROVED).length);
}

/**
 * Reads one pull request from the answer to PULLS_QUERY
 * @param {any} node
 * @return {Pull}
 */
export function readPull(node) {
  const rollup = node.commits?.nodes?.[0]?.commit?.statusCheckRollup ?? null;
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
    createdAt: node.createdAt,
    updatedAt: node.updatedAt,
    mergeable: node.mergeable,
    mergeState: node.mergeStateStatus,
    reviewDecision: node.reviewDecision ?? null,
    reviews,
    requested: asked.map((one) => one.name),
    reviewers: asked.map((one) => ({ name: one.name, id: one.login ?? one.team, group: Boolean(one.team) })),
    threads: { total: threads.length, open: open.length },
    rollup: rollup?.state ?? null,
    checks: (rollup?.contexts?.nodes ?? []).map(readCheck),
    behind: null,
    site: Site.GITHUB,
    approvalsLeft: approvalsLeft(node, reviews),
    headSha: node.headRefOid ?? null,
    canMerge: MERGING_PERMISSIONS.includes(node.repository.viewerPermission),
    mergeMethod: node.repository.viewerDefaultMergeMethod ?? null,
  };
}

/**
 * A failed run's jobs and the runs they belong to. Each failed check is named by its page, or by its name when it has
 * no page
 * @param {Pull} pull
 * @return {FailedJobs}
 */
export function failedGithubJobs(pull) {
  const failed = pull.checks.filter((check) => check.tone === Tone.FAILED);
  const runs = failed.map((check) => (check.run ? runPage(pull, check.run) : check.url ?? `${pull.url}/checks`));
  return { jobs: failed.map((check) => check.url ?? check.name), pipelines: [...new Set(runs)] };
}

/**
 * The REST path to a workflow's last passed runs, whose lengths give how long it takes
 * @param {string} repository "owner/repo"
 * @param {string} workflow its id
 * @param {number} count
 */
export function passedRunsPath(repository, workflow, count) {
  return `repos/${repository}/actions/workflows/${workflow}/runs?status=success&per_page=${count}`;
}

/**
 * How long each run took in ms, from the answer to passedRunsPath
 * @param {any} answer
 * @return {number[]}
 */
export function runLengths(answer) {
  return (answer?.workflow_runs ?? []).map((/** @type {any} */ run) => Date.parse(run.updated_at)
    - Date.parse(run.run_started_at ?? run.created_at));
}

/**
 * The GraphQL query for whom the reviewers' picker offers on a pull request: the people GitHub suggests, then the
 * people the repository can assign
 * @param {Pull} pull
 */
export function candidatesQuery(pull) {
  return `{ repository(owner: ${JSON.stringify(pull.owner)}, name: ${JSON.stringify(pull.repo)}) {`
    + ` pullRequest(number: ${pull.number}) { suggestedReviewers { reviewer { login name } } }`
    + ` assignableUsers(first: ${CANDIDATES}) { nodes { login name } } } }`;
}

/**
 * The people from the answer to candidatesQuery, the suggested ones first, each once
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
