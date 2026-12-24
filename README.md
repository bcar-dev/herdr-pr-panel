# Pull/Merge requests panel for Herdr

A [Herdr](https://herdr.dev) mod: a side panel that lists the open GitHub pull requests and GitLab merge requests
assigned to you with what blocks each one. It does not show the ones you created on which you are not assigned !
A top-bar button shows and hides the panel and shows how many pull/merge requests need you.
When one turns ready to merge the button glows green for 30 seconds.

![Pull/Merge requests panel](preview.png)

## Cards

Cards represent each pull/merge requests with all the information you need in a tight layout.

You have all the informations at hand to know:
- when a PR/MR can be merged and why it can't
- how to track which one requires your attention and which one requires reviewers attention

The book button next to the reload button or pressing the L key shows a legend of every square and status
instead of the cards.

## Merging

A ready card has a green Merge button in its status's place when you can merge on that repository:
- write access or more on GitHub
- GitLab's own merge right on GitLab. 

A first click arms it, it fills green and names the card's own base branch, such as "Merge into dev?", "Merge into
main?", or the branch of the merge request it is stacked on. 

The merge is the one the site's own button would make:

- it merges only the head commit the panel read (`gh pr merge --match-head-commit`, GitLab's merge API with `sha`) and
  a push since the last read makes the site refuse it, so nothing merges unseen
- GitHub merges with your merge method on the repository, the one its own button offers first; a base behind a merge
  queue takes the pull request in the queue, and the notice says so
- GitLab applies the project's merge method and commit template, and the merge request's own squash and branch
  deletion
- the branch is deleted only by the site's own setting. The panel never merges with administrator rights, and never
  turns on auto-merge.

## Reviewers

A click on a card's reviews square, or on its status when a review waits, opens a picker under the square. It lists
the reviewers asked, with a check, and whom the site suggests: the people by name, then under a line the teams and bot
accounts by name. The site suggests:
- GitHub: the people it suggests for the pull request, then the people the repository can assign
- GitLab: the project's members

Typing in its field narrows the list by name or login. A click on a reviewer asked takes them off, a click on anyone
else asks them, and Enter asks the first one offered and empties the field. The picker stays open to choose several
reviewers, and shows each choice at once. Escape or a click outside closes it.

The squares only act: rebase, start an agent or pick reviewers. A square with nothing to do takes no click, and none
opens a page. The card's title line opens the pull/merge request.

## Copying links

A right-click on a card opens a menu to copy its link, select it or open it. To copy several at once, tick the box that
takes the place of a card's age under the pointer: Shift and a click ticks a range, and a pill under the list then
copies them all or clears the selection. The links paste as a list, in the panel's order, ready for Slack:

```text
- :github: [storefront#118](https://github.com/example/storefront/pull/118)
- :gitlab: [catalog!491](https://gitlab.com/example/catalog/-/merge_requests/491)
```

The panel has the keyboard while the pointer rests on it, and gives it back to the terminal when the pointer leaves. X
ticks the card under the pointer (Shift and X a range), `Cmd+C` (`Ctrl+C` off macOS) copies the ticked cards or else
the one under the pointer, and Escape clears the selection. A selection
stays after a copy, and a card in a folded section stays selected.

## Sections

Cards sort into four sections.
- "Needs you": what you can fix
- "Ready to merge": what passes every gate
- "Waiting for approval": the pull requests whose reviewers you have to chase
- "In progress": all the rest

A click on a section's heading folds or opens it and the panel keeps the choice across restarts.

## Reloading

Click on R or press the reload button to retry reading the list or PRs/MRs. It is done every minute or every 15 seconds
while a check runs or work is under way.

To toggle the panel from the keyboard, bind `pr-panel.toggle` in `keys.json`, for example
`"cmd-shift-2": "pr-panel.toggle"`.

## Agents

A click on a conflict starts an agent in a new space, on a worktree of the branch, with this first message:

```text
<pull request URL> -> Rebase on the base branch, resolve the conflicts and commit. When done ask me to push.
```

A click on a failed pipeline starts an agent the same way on the branch pulled to its latest commit so what the agent
commits and pushes adds to the pull or merge request. Its first message names the failed jobs and their pipeline. 
- On GitLab the panel asks the pipeline for its failed jobs and leaves out the jobs allowed to fail
- On GitHub the failed checks are the jobs

```text
Job <job URL> on pipeline <pipeline URL> is failing, investigate and fix on branch <branch>. Commit and push the fix:
it adds to <pull request URL>
```

The panel looks for a clone of the repository in every terminal's folder, every space's folder and the folders the
`repos` setting names. It clones the repository under Herdr's worktrees folder when it finds none. A pull request
from a fork has no checkout to work in: the panel says to check it out by hand.

## Install

The panel needs Herdr, `gh` or `glab` or both, each signed in with `gh auth login` or `glab auth login`.

```sh
git clone https://github.com/bcar-dev/herdr-pr-panel.git
cd herdr-pr-panel
pnpm run link   # links mods/pr-panel into ~/.config/herdr-app/mods
```

Then add the button to your top bar and the panel to the side panel's stack:

```jsonc
// in the "top" row
{ "id": "pr-panel-button", "type": "block", "window_drag": true, "size": { "px": 44 },
  "content": { "mod": "pr-panel", "props": { "part": "button", "width": 44 } } }

// in the "panel-body" stack
{ "id": "pull-requests", "type": "block", "content": { "mod": "pr-panel", "props": { "bare": true } } }
```

Keep the panel's block id `pull-requests`: the button shows the panel by that id, and both read the settings from its
props. The button adds the panel to the tab bar's list of side panels on its own.

## Settings

The panel block's props hold the settings.

| Prop | Default | What it sets |
| --- | --- | --- |
| `search` | `is:open is:pr assignee:@me archived:false` | the GitHub search for the pull requests |
| `gitlab` | `true` | `false` leaves GitLab out |
| `gitlab_host` | glab's default | the GitLab host, for a self-managed GitLab |
| `fix_prompt` | the conflict message above | the conflict agent's first message, with `{url}`, `{base}`, `{head}`, `{number}` and `{repo}` filled in |
| `pipeline_prompt` | the pipeline message above | the failed pipeline agent's first message, with `{job}`, `{pipeline}`, `{branch}`, `{url}`, `{base}`, `{number}` and `{repo}` filled in |
| `agent` | the first installed agent | the agent, by its key such as `"claude"`, or by its command as an array such as `["claude", "--model", "opus"]` |
| `repos` | `[]` | folders holding your clones, searched for the repository before cloning it |
| `ready_glow_seconds` | `30` | how long the top-bar button glows once a pull request turns ready to merge. `0` turns the glow off |

The button takes `width`, a fixed width so the top bar's buttons share one size, and `block`, its block's id, which
defaults to `pr-panel-button`.

## Code

| Folder or file | What it holds |
| --- | --- |
| `main.js` | the view, which draws the button or the panel by its `part` prop, and starts the reads |
| `config.js` | the mod's name and ids, the timings, the icons, the sizes and the fixed colors |
| `dock.js` | shows and hides the panel in the side panel |
| `lib/` | pure logic with no Herdr calls, tested on its own |
| `lib/model.js` | the enums for tones, states, sections, gate kinds, actions and the work under way |
| `lib/github.js`, `lib/gitlab.js` | the queries, and the readers that turn each site's answer into a pull request |
| `lib/gates.js` | the four gates, the card's state and section, the status line and the button's counts |
| `lib/words.js` | the texts the gates and the status line show, with `{name}` slots that `fill` in `lib/format.js` fills |
| `lib/settings.js` | the settings, parsed from the panel block's props |
| `lib/durations.js` | the time left on running checks, from the length of past runs |
| `lib/links.js`, `lib/faces.js` | the pages and projects of a pull request, and the reviewers' initials and colors |
| `lib/agent.js` | the agents' first messages, and the folder name of a branch's checkout |
| `lib/format.js`, `lib/color.js` | `fill`, counts, lists and ages, and the color helpers |
| `lib/samples.js`, `lib/legend.js` | the made-up pull requests the legend is drawn from, and how it picks them |
| `lib/samples/` | the GitHub and the GitLab samples, each named for the look it gives the legend |
| `cli.js`, `sources.js` | the calls to `gh` and `glab`, and the reads of each site |
| `store.js` | the state the button and the panel share, and the refresh |
| `checkout.js`, `actions.js` | the clone and worktree lookup, and a click's work: rebases, agents, merges, reviewers |
| `parts/` | the views for the panel, header, cards, legend, button, tooltips and reload button |
| `parts/arming.js` | the Merge button armed by a first click, which a second click merges and a wait disarms |
| `parts/picker.js` | the reviewers' picker under a card's reviews square |
| `parts/ids.js` | the ids of the views' elements, with `{name}` slots that `fill` fills |

## Develop

```sh
pnpm install        # once: TypeScript, for the type check
pnpm test           # node --test, with stand-ins for Herdr's elements in tests/host
pnpm coverage       # the same, with the lines, branches and functions each file leaves untested; it fails
                    # under 98 % of any of them
pnpm run typecheck  # the strict TypeScript check of the mod; needs gpui-kit.d.ts, which Herdr writes into the mod's
                    # folder
pnpm check          # herdr-app check mods/pr-panel
```

The tests mirror the mod's folders: `tests/lib` and `tests/parts` hold the tests of `lib/` and `parts/`, and the
others sit at the top. They reach every line, branch and function of the mod. They run without Herdr, `gh` or `glab`:

| Folder or file | What it holds |
| --- | --- |
| `tests/host/` | the stand-ins for the `herdr` module and Herdr's elements. An element keeps its calls, children and handlers |
| `tests/fixtures/pulls.js` | made-up pull and merge requests, as each site answers them and as the panel reads them |
| `tests/fixtures/shell.js` | scripted answers to `gh`, `glab` and `git`, keyed by the start of the command line |
| `tests/fixtures/store.js` | the store's shared-state keys, and a stored read |
| `tests/fixtures/theme.js` | a dark and a light theme, with a color of its own for each name |
| `tests/fixtures/context.js` | a view context whose timers run on a clock the test moves |
| `tests/fixtures/tree.js` | finds elements, texts and calls in a drawn tree, and fires its handlers |
| `tests/recipe.test.js` | checks that every constant `RECIPE.md` names has the value it gives |

CI runs on every push to `main` and every pull request (`.github/workflows/test.yml`). It installs Herdr's latest
release and runs `herdr-app check mods/pr-panel` first, which also writes `gpui-kit.d.ts` into the mod's folder, then
`pnpm install --frozen-lockfile`, the type check, `pnpm audit --audit-level high` and `pnpm coverage`, which fails
under 98 % of the mod's lines, branches or functions. Dependabot proposes updates of the actions and of TypeScript once
a week, none younger than ten days, the wait `pnpm-workspace.yaml` also sets for installs (`.github/dependabot.yml`).

Icons are [Lucide](https://lucide.dev), under the ISC license in `mods/pr-panel/icons/LUCIDE-LICENSE.txt`, except the
section carets and the progress and done marks, which are MIT licensed as their files say. The top-bar icon is Lucide's
pull request icon split in two so its right branch shows green.
