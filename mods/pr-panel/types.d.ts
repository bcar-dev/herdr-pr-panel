/**
 * Herdr's view context. The types here are global, so any file can name them in its JSDoc comments. Herdr's own types
 * are named here instead of imported by the files, since Herdr reads an import of "gpui-kit" as a real one even in a
 * comment
 */
type Context = import("gpui-kit").Context;
type NativeElement = import("gpui-kit").NativeElement;
/** A color as Herdr's style methods take it, as "#rrggbb" or "#rrggbbaa" */
type Color = import("gpui-kit").Color;
/** The result of a command run through Herdr */
type ExecResult = import("herdr").ExecResult;
/** The theme's colors the mod draws with, by name, so a misspelled one fails the type check */
type Theme = Record<
  | "accent" | "background" | "border" | "chrome" | "dim" | "foreground" | "hover" | "input" | "muted" | "popover"
  | "raised" | "selected",
  Color
>;
type LayoutNode = { id?: string; hidden?: boolean; active?: string; children?: LayoutNode[];
  content?: { mod?: string; props?: Record<string, unknown> } };
/** A frozen map read by any key, such as a value GitHub or GitLab answers */
type Lookup<T> = Readonly<Record<string, T>>;
/** A fixed color, with one variant for dark themes and one for light themes */
type ThemedColor = { dark: Color; light: Color };
type Check = {
  name: string; tone: string; url: string | null; startedAt: string | null; workflow: number | string | null;
  run: number | string | null; manual?: boolean;
};
type Pull = {
  url: string; number: number; title: string; repo: string; owner: string; nameWithOwner: string; fork: boolean;
  base: string; head: string; draft: boolean; createdAt: string; updatedAt: string; mergeable: string;
  mergeState: string; reviewDecision: string | null; reviews: { login: string; state: string }[]; requested: string[];
  threads: { total: number; open: number }; rollup: string | null; checks: Check[];
  behind: number | null; site?: "github" | "gitlab"; approvalsLeft: number | null;
  /** Whom the approvals left wait on, from GitLab's approval rules, by group or person. GitHub has none */
  approvers?: string[];
  /** The teams asked that each person asked is in, by the person's name in requested */
  teamsOf?: Record<string, string[]>;
  /** The head commit the panel read, which a merge must still find, and whether the user may merge */
  headSha: string | null; canMerge: boolean;
  /** GitHub's merge method for the user on this repository, as MERGE, SQUASH or REBASE. Null on GitLab */
  mergeMethod: string | null;
  /** The reviewers asked, whom the reviewers' picker can take off. A list stored before the picker has none */
  reviewers?: Reviewer[];
};
/**
 * A person or a team that can review, with the id the site takes: a login, a username or a team's "org/slug". `group`
 * marks a team or a bot account, which the picker lists after the people
 */
type Reviewer = { name: string; id: string; group?: boolean };
/** The members of GitHub teams by login in lower case, by "org/slug", and when they were read together */
type TeamCache = { at: number; members: Readonly<Record<string, string[]>> };
/** A person or a team asked for a review: a person with their login in lower case, a team with its "org/slug" */
type Asked = { name: string; login?: string; team?: string };
type Gate = { kind: string; tone: string; icon: string; text: string; tip: string; action: string | null;
  people?: string[] };
type Judged = { pull: Pull; gates: Gate[]; state: string; section: string; lit: number };
type StoreData = {
  fetchedAt: number; login: string | null; gitlabLogin?: string | null; pulls: Pull[]; error: string | null;
  failedOnce?: boolean;
};
/** A failed pipeline's jobs and the pipelines they ran in, each by its page */
type FailedJobs = { jobs: string[]; pipelines: string[] };
/** A mark of work under way on a pull request: what it is, one of Work, and when the copy doing it last renewed it */
type WorkMark = { what: string; at: number };
/** The panel's settings, from its block's props */
type Settings = { search: string; fixPrompt: string; pipelinePrompt: string; agent: string | string[]; repos: string[];
  readyGlowSeconds: number; gitlab: boolean; gitlabHost: string };
/** How a card's part is drawn, with the work under way on the branch, its key, and whether a click acts */
type Drawing = { work: string | null; key: string; interactive: boolean };
/**
 * A look of a gate's square in the legend. It has a tone, the work under way on the branch, and for a review that waits
 * what the card's status says, before its words are filled in
 */
type Look = { tone: string; name: string; work?: string; line?: string };
