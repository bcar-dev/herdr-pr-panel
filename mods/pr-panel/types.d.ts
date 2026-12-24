/**
 * The types here are global, so any file can name them in its JSDoc comments. Herdr's own types are named here instead
 * of imported by the files, since Herdr reads an import of "gpui-kit" as a real one even in a comment
 */
type Context = import("gpui-kit").Context;
type NativeElement = import("gpui-kit").NativeElement;
/** "#rrggbb" or "#rrggbbaa" */
type Color = import("gpui-kit").Color;
type ExecResult = import("herdr").ExecResult;
type Theme = Record<
  | "accent" | "background" | "border" | "chrome" | "dim" | "foreground" | "hover" | "input" | "muted" | "popover"
  | "raised" | "selected",
  Color
>;
type LayoutNode = { id?: string; hidden?: boolean; active?: string; children?: LayoutNode[];
  content?: { props?: Record<string, unknown> } };
type Lookup<T> = Readonly<Record<string, T>>;
type ThemedColor = { dark: Color; light: Color };
type Check = {
  name: string; tone: string; url: string | null; startedAt: string | null; workflow: number | string | null;
  run: number | string | null; manual?: boolean;
};
type Pull = {
  url: string; number: number; title: string; repo: string; owner: string; nameWithOwner: string; fork: boolean;
  base: string; head: string; draft: boolean; updatedAt: string; mergeable: string;
  mergeState: string; reviewDecision: string | null; reviews: { login: string; state: string }[]; requested: string[];
  threads: { total: number; open: number }; checks: Check[];
  behind: number | null; site?: "github" | "gitlab"; approvalsLeft: number | null;
  /** Always empty or missing on GitHub */
  approvers?: string[];
  /** By the person's name in `requested` */
  teamsOf?: Record<string, string[]>;
  headSha: string | null; canMerge: boolean;
  /** MERGE, SQUASH or REBASE. Null on GitLab */
  mergeMethod: string | null;
  /** A list stored before the picker has none */
  reviewers?: Reviewer[];
};
/** `id` is what the site takes: a login, a username or a team's "org/slug" */
type Reviewer = { name: string; id: string; group?: boolean };
/** Logins in lower case, by "org/slug" */
type TeamCache = { at: number; members: Readonly<Record<string, string[]>> };
/** `login` is in lower case, and `team` is an "org/slug" */
type Asked = { name: string; login?: string; team?: string };
type Gate = { kind: string; tone: string; icon: string; text: string; tip: string; action: string | null;
  people?: string[] };
type Judged = { pull: Pull; gates: Gate[]; state: string; section: string; lit: number };
type StoreData = {
  fetchedAt: number; login: string | null; gitlabLogin?: string | null; pulls: Pull[]; error: string | null;
};
type FailedJobs = { jobs: string[]; pipelines: string[] };
type WorkMark = { what: string; at: number };
type Settings = { search: string; fixPrompt: string; pipelinePrompt: string; agent: string | string[]; repos: string[];
  readyGlowSeconds: number; gitlab: boolean; gitlabHost: string };
type KeyShortcut = { key: string; anyShift?: boolean; command?: boolean };
type Drawing = { work: string | null; key: string; interactive: boolean };
type Look = { tone: string; name: string; work?: string; line?: string };
