# Pull/Merge requests panel

A side panel that lists the open GitHub pull requests and GitLab merge requests assigned to you. Each one is a card
with four small squares, for its branch, its checks, its reviews and its threads, and a short line that says what
blocks it. A button in the top bar shows and hides the panel and counts the pull requests that need you; it glows
green for a while when one turns ready to merge. A click on a square that blocks does the fix: it rebases the branch,
or starts an agent on a conflict or a failed pipeline. A card that is ready to merge has a Merge button, which merges
on a second click.

![Pull/Merge requests panel](preview.png)

## What you see

**The top-bar button.** A 44 px block in the top bar's row, after the tab bar, filled with the theme's chrome color.
The button sits in the bar's bottom 35 px, centered there like the tab bar's Files and Changes buttons: 28 px high,
7 px corners, 12.5 px text, its parts 6 px apart, 9 px padding a side, or none with its content centered when the
block's props give a `width`. It holds the pull request icon at 19.2 px, which shows 16 px like the bar's other icons:
Lucide's `git-pull-request` cut in two layers, the base branch on the left in blue `#82aaff` and the head branch on
the right in green `#30d158`, both at 70 % opacity while the panel is hidden. Then, when there are any, a semibold
count: the pull requests that need you in lime `#addb67`, else those ready to merge in green. While the panel shows,
the button's background is the theme's selected color and its text the foreground color; otherwise chrome and muted.
Under the pointer it takes the hover color. When the read failed and nothing was ever read, the icon is Lucide's
`circle-dashed` instead.

When a pull request turns ready to merge, the icon glows: five discs around its visible 16 px, each 1 px wider than
the last, in white, `#d7f5a8`, `#addb67`, `#6fdc7d` and `#30d158`, each at 10 % opacity. Their opacity swings from 0
to 1 and back every 5 seconds, for 30 seconds.

After the pointer rests on the button for 0.75 s, its tooltip opens below it, on the theme's background color:
"Pull/Merge requests:" over one row per section that has cards, such as "• Needs you" with its count at the
right, at least 16 px away. With no card it says "No open pull/merge request assigned to you"; before the first
read, "Reading your pull/merge requests"; after a failed read, "Pull/Merge requests: " and the error.

**The side panel.** One child of the side panel's stack, 368 px wide by default. It has no background of its own, so
it sits on the side panel's, and a 1 px clear edge rounded 11 px on its right, like the sheet's corners, that turns
the theme's accent color while the panel has the keyboard. Its text is 13 px, in the foreground color.

- **Header,** 42 px high, 8 px padding on the left and 14 px on the right, a 1 px border below. On the left the
  panel's name: a 28 px pill with 8 px padding, a 14 px `git-pull-request` icon and "Pull/Merge requests" in
  semibold, taking the hover color under the pointer. On the right, 4 px apart: a yellow `triangle-alert` when the
  last read failed but a list remains; the legend's button, a 26 px circle with a 1 px border and a 14 px
  `book-open`, muted, in the foreground color under the pointer or while the legend shows; the reload button, the
  same circle with `refresh-cw`.
- **The list** scrolls, with 8 px padding at its sides and bottom. Its sections come in this order, each only when it
  has cards: Needs you, Ready to merge, Waiting for approval, In progress. A section's heading is 32 px high with 4 px
  padding, 14 px bold muted text that turns foreground under the pointer: a 14 px dim caret, down when open and right
  when folded, the section's name and its count in dim. Each section after the first has 6 px above it, a 1 px
  hairline and 4 px more. Cards are 6 px apart.
- **A card** has 8 px corners and a 1 px edge. Its background is the panel's mixed 4 % toward the text color, 7.5 %
  under the pointer. Its edge is that color too, or green at 34 % opacity on a card ready to merge. It has 8 px
  padding at its sides, 7 px on top and 8 px below, and two lines 6 px apart:
  - the title line, 20 px high with 6 px gaps: the repository's name in 12 px muted, the number in 12 px dim (`#12`
    on GitHub, `!491` on GitLab), the title in the foreground color (muted for a draft), cut with an ellipsis, a
    "Draft" mark on a draft (11 px muted, 4 px padding, 5 px corners, a 1 px border), and the age in 12 px dim:
    "now", "12m", "5h" or "3d". On a card under the pointer, or ticked, a tick box takes the age's place, whose room
    it keeps: a 14 px mark with 4 px corners in a 20 px target, edged with the theme's input color, or filled with the
    accent with a 10 px `check` in the background color once ticked;
  - the gate row, 4 px gaps: four 20 px squares with 5 px corners and a 1 px border in the theme's border color, each
    with a 12 px icon, then 4 px and the status in 12 px medium, cut with an ellipsis on a narrow card.

The squares, in this order:

| Square | Icon at rest | Icon on a problem |
| --- | --- | --- |
| Branch | `git-branch`, up to date | `triangle-alert`, orange `#ff8a1f` for a conflict, yellow `#ffd60a` when behind; `circle-dashed` in muted while the site works out whether it merges |
| Checks | `circle-check` in dim with no checks; `passed`, a filled circle with a check, when they passed | `progress`, a ring around a core three quarters full, in the accent color while they run; `circle-x` in red `#ef5350` when one failed |
| Reviews | `users` in dim when none was asked; `user-check` when approved | `file-diff` in `#f78c6c` for changes requested; `users` in muted while it waits, purple `#c792ea` when nobody was asked |
| Threads | `message-square`, dim with no thread, green when all are resolved | `message-square-more` in blue `#82aaff` for open threads |

An icon is green `#30d158` when its gate passes. The square that blocks the card is filled with its color at 12 %
opacity and edged with it at 34 %; the card's other problems keep their icon's color.

The status says what blocks the card, in that square's color: "Conflicts with dev", "Behind dev" or "3 commits behind
dev", "Checks failed" ("Pipeline failed" on GitLab), "Checks running" or "Checks running, 5m left", "Changes
requested", "2 open threads", "Waiting on" followed by the reviewers' faces, "No reviewer yet" in purple, "Checking if
it merges" in muted. When no square blocks it: "Ready to merge" in green, "Draft" or "Blocked by a rule of the branch"
in muted.

**The Merge button** takes the status's place on a card ready to merge, when you may merge it and the panel read its
head commit. It is 20 px high, with 6 px padding at its sides, 4 px between Lucide's 12 px `git-merge` and "Merge" in
12 px medium text, 5 px corners, green: green text and icon on green at 12 % opacity, edged at 34 %, the edge full
green under the pointer. Armed by a first click, it fills with green, its text and icon take the theme's background
color, and it names the card's own base branch: "Merge into dev?", "Merge into main?", or the branch of the merge
request it is stacked on, cut short with an ellipsis when the card is too narrow. Its tooltip says "Every gate passes"
then "Click to merge into dev, then click again to confirm"; armed, "Click again to merge into dev" then "Esc, waiting
or moving away cancels".

The faces are 16 px circles with white 7.5 px bold initials ("JD" for "Jane Doe", "EM" for "erika.mustermann"), on one
of six colors that the name always picks (`#1b8a7e`, `#c8653a`, `#3f74d9`, `#7461e0`, `#2f8f55`, `#c24f84`), ringed
1 px in the card's color. Each overlaps the one before by 3 px. Up to three show; with more, two show and a "+N"
circle on the theme's selected color stands for the rest.

**The card's menu,** which a right-click opens at the pointer: 228 px wide, 4 px padding, 8 px corners, the popover
color, a 1 px border, a large shadow, 31 px rows with a 14 px muted icon, 13 px text and the shortcut's keys. It holds
"Copy link" `⌘` `C`, "Select" or "Deselect" `X`, and "Open on GitHub". On one of several ticked cards it holds
"Copy 3 links" and "Clear selection" `Esc`.

**The pill of the ticked cards,** in its own strip under the list, which grows from 0 to 58 px in 180 ms: 42 px high,
8 px under the strip's top, round ends, the popover color, a border and a shadow. It reads "2 selected", then a "Copy
links" button with `copy-diffs`, and a borderless cross.

**Before the first read,** three card shapes pulse, their opacity swinging between 0.35 and 0.8 every 1.4 s: 8 px
bars 54 and 28 px wide for the repository and the number, a title bar 150, 120 then 90 px wide, and four 20 px high
boxes sharing the width. Without cards, the list shows a message 32 px below the header, centered: a 20 px dim icon, a
title in the foreground color and a 12 px muted line. **With no list and an error,** `circle-dashed`, "Can't read your
pull/merge requests" and the error. **With nothing assigned,** `git-pull-request`, "No open pull/merge request
assigned to you" and "Assign yourself on one and it shows here, with what blocks it".

**The legend** takes the list's place. A 12 px muted line, "What the squares mean: each at rest, then filled when it
is the one that blocks the card, with what the status says", then "Press L or Esc to go back to your pull/merge
requests" with L and Esc drawn as keys. Then a block per square, each a 32 px heading over 26 px rows: the square at
rest, the square filled as when it blocks (or an empty 20 px when that look never blocks), the look's name in 92 px of
12 px text, and the status a card shows, or "Never blocks" in dim. The looks are:

- Branch: Up to date, Conflict, Behind, Checking, Agent starting, Rebasing, Merging
- Checks: No checks, Passed, Running, Failed
- Reviews: None asked, Approved, Waiting, Needs a group, No reviewer, Changes
- Threads: None, Resolved, Open

A last block, "When no gate blocks", shows a whole card's four squares and status for Ready, Draft and Blocked. Every
row is drawn from made-up cards with the cards' own drawing, and its clicks do nothing. The three waiting looks are told
apart by the status they give, "Waiting on", "Needs {people}" or "No reviewer yet", from the same function that writes
a card's status, so a row always shows the status it names.

**Tooltips.** A control's tooltip is a card below it, 6 px down: 9 px padding at its sides and 5 px above and below,
8 px corners, the theme's popover color, a 1 px border, a medium shadow, 12 px text, at most 300 px wide. A short one
is a line with its key at the end, drawn as a 20 px key (5 px padding and corners, a 1 px border, the theme's raised
color, 11 px muted): "Reload" with R, "What the squares mean" or "Back to your pull/merge requests" with L. A square's
tooltip has two lines: what it found, then what a click does, such as "Behind dev by 3 commits" over "Click to rebase
it on GitHub". No line ends with a period.

## How it behaves

**Reading.** The panel reads GitHub and GitLab through `gh` and `glab`, so it never sees a token. A site whose tool is
not installed is left out. With neither installed, the panel says "Install the GitHub CLI (gh), then run gh auth
login". A site that fails keeps the cards it had, and the header's warning says "Last read failed: " and the first
line the tool printed.

- GitHub: the pull requests a search finds, by default `is:open is:pr assignee:@me archived:false`, at most 50.
- GitLab: the open merge requests assigned to you, at most 50.
- It reads when it starts, then every minute, and every 15 seconds while a check runs or work is under way. It skips
  the read while Herdr's window is hidden. R, or a click on the reload button, reads at once.

**The squares.**

- Branch: a conflict when GitHub says the branch conflicts, or GitLab reports conflicts. Behind when GitHub counts
  commits on the base that the branch lacks, or says it is behind, and when GitLab says it needs a rebase, which only
  a project that merges fast-forward says. Checking while GitHub has not worked out whether it merges. Else up to
  date.
- Checks: failed when any check failed, running while any runs, else passed, or no checks. On GitLab the one check is
  the head pipeline, and a pipeline waiting on a manual job has passed ("The pipeline passed" over "A manual job is
  left to run when you choose"). The time left is how long the workflow's last 5 passed runs took, in the middle of
  them, minus how long it has run; with several runs, the longest. It is learned again after 30 minutes.
- Reviews: changes when a reviewer asked for changes. Waiting when reviewers are asked or an approval is required; its
  tooltip says "1 approval left" (or "Approval required", "No approval required"), then "Chase Jane Doe and joe for
  a review" or "No reviewer yet: ask for a review", then "Approved by joe" when someone did. Approved when the site
  says so or a reviewer approved. On GitHub a person asked beside a team asked that they are in stands for it, since
  their review counts for the team: the team leaves the faces and the person is chased with its name, as in "Chase
  john (Backend) for a review". On GitLab it waits while the rules require approvals, or, with no rule, while
  reviewers are asked and nobody approved; "1 approval left from platform" names the groups and people of the rules
  not approved yet, and with nobody asked the status says "Needs platform" in purple.
- Threads: open while review threads are unresolved, resolved when all are, else none.

**The card's state** is its most urgent problem, in this order: conflict, behind, failed, changes, threads, running,
waiting, blocked by a rule, checking; with none, a draft is a draft and the rest is ready. Its section:

- Needs you: a conflict, behind, failed, changes or threads. A draft goes there only for a conflict or behind.
- Ready to merge: nothing blocks it and it is no draft.
- Waiting for approval: it waits on reviewers and is no draft, whatever else still runs. Its status then says
  "Waiting on". It starts folded.
- In progress: the rest.

Within a section the most urgent card comes first, then the most recently updated.

**Clicks.**

- The title line opens the pull request in the browser. Its tooltip says "Open example/storefront#204 on GitHub".
- A square: a conflict starts the conflict agent, behind rebases, failed starts the pipeline agent, running or passed
  opens the run or the list of checks, the reviews square opens the pull request, open threads open the first
  unresolved one. Checking, up to date, no checks, no thread and resolved threads do nothing.
- The status does what its square does; on a card nothing blocks, it opens the pull request.
- The panel's name opens what is assigned to you, one browser tab per site that has cards:
  `https://github.com/pulls/assigned`, and GitLab's merge requests assigned to you on the GitLab they come from.
- A section's heading folds or opens it ("Hide needs you", "Show needs you"); the choice survives restarts.
- The top-bar button shows or hides the panel. A key bound to `pr-panel.toggle` does the same.
- The panel takes the keyboard once the pointer has rested on it for `HOVER_FOCUS_MS = 150`, or on a click in it, and
  gives it back with `pane.focus` when the pointer leaves, unless its menu or reviewers' picker is open.
- While the panel has the keyboard, R reloads, L shows or hides the legend, and Escape
  disarms an armed Merge button, else hides the legend, else clears the selection. X ticks the card under the pointer,
  and with Shift every card from the last one ticked. `⌘` `C` (`Ctrl` `C` off macOS) copies. Keys pressed
  with another modifier go to Herdr.

**Copying links.** A copy takes the ticked cards in the list's order, else the card under the pointer; a menu copies
what it was opened on. Each gives a line, `- :github: [storefront#118](<url>)` or `- :gitlab: [catalog!491](<url>)`,
with Slack's emoji names. A toast says "Copied 2 links" for 3 seconds and the selection stays. A card that leaves the
list is unticked; one in a folded section stays ticked, but a range skips it.

**Rebasing.** GitHub's "Update branch" with a rebase, or GitLab's rebase, which runs in the background. While it runs
the branch square shows `progress` in the accent color and the status says "Rebasing on GitHub". Then a toast says
"Rebased storefront#201 on dev" for 3 seconds, or "GitLab is rebasing catalog!302 on dev", or "Could not rebase …"
with the first line of the error, and the panel reads again.

**Merging.** A first click on Merge arms it, and disarms any other. A second click within `ARMED_MS = 4_000` merges;
the wait, Escape or the pointer leaving the button disarms it. While the merge runs, the branch square shows
`progress` in the accent color and the status says "Merging into dev". Then a toast says "Merged storefront#204 into
dev" for 3 seconds, or "Added storefront#204 to the merge queue of dev" when the base takes pull requests through a
merge queue, or "Could not merge …" with the first line of the error, and the panel reads again. The merge takes only
the head commit the panel read, so a push since makes the site refuse it. GitHub merges with the user's merge method
on the repository, the one its own button offers first. GitLab applies the project's merge method and commit template,
and the merge request's own squash and branch deletion. The branch is deleted only by the site's own setting; the
panel never merges with administrator rights and never turns on auto-merge.

**Agents.** A conflict's click starts an agent in a new space named after the card, such as `storefront#209`, in a tab
`conflicts`, on a checkout of the branch, with "<url> -> Rebase on the base branch, resolve the conflicts and commit.
When done ask me to push." as its first message. A failed pipeline's click does the same in a tab `pipeline`, first
moving the checkout to the branch's latest commit, with "Job <jobs> on pipeline <pipelines> is failing, investigate
and fix on branch <branch>. Commit and push the fix: it adds to <url>". On GitLab the jobs are the pipeline's failed
jobs that are not allowed to fail; on GitHub, the failed checks. Until Herdr makes the space, the square shows
`progress` in the accent color and the status says "Starting an agent".

The checkout is the branch's worktree in a clone on this computer, else a new worktree of that clone, else a fresh
clone. The clones are searched for in every terminal's folder, every local space's folder, and the sub-folders of
the folders that the `repos` setting names. A new worktree or clone goes to
`<worktrees folder>/<repository>/<branch>`. A pull request from a fork says "Its branch is on a fork: check it out
by hand". With no agent, it says "No agent installed: name one in the panel's settings (agent)".

**The glow.** At each read, a pull request that is ready to merge now and was not at the last read starts the button's
glow, for 30 seconds or `ready_glow_seconds`; 0 turns it off. The very first read, with nothing stored before it,
starts no glow.

**The reload button.** While a reload runs, for at least 0.6 s, its ring turns the accent color, with a halo of four
rings 1 px apart outside it, fading outward, whose opacity swings between 0.15 and 1 every 1.2 s. Then it shows a
green `check`, or a yellow `triangle-alert` when the read failed, for 0.7 s, and its arrows again. A reload asked
while one runs is dropped.

**Tooltips** wait for the pointer to rest 1 s on a control, 0.75 s on the top-bar button. While one shows, and for
half a second after it hides, the next control's shows at once, so you can read along a row. A press hides it until
the pointer leaves the control.

**What moves:** the shapes while the first list loads, the reload halo and the button's glow. A running check shows a
still mark: nothing in the panel spins.

## Built from

**The layout.** Shipped layouts are read-only, so work in a clone
(`herdr-app do layout.clone '{"name":"main","as":"main-prs"}'`). In Herdr 0.1.21's `main`, the tab bar is the block
`tabs` (46 px, `window_drag`) at the top of the `work` column, and the side panel is the column `panel` (hidden,
368 px, between 280 and 900, padding `[1, 0]`) at the end of the `sheet` row. It holds the stack `panel-body`, with
`files` and `changes`.

1. Replace `tabs` with a row `top` (`"size": { "px": 46 }`, `"resizable": false`) holding `tabs`
   (`"size": { "weight": 1 }`, `window_drag`) and the button's block. If the layout already has such a row, add the
   block after `tabs`:

   ```json
   { "id": "pr-panel-button", "type": "block", "window_drag": true, "size": { "px": 44 },
     "content": { "mod": "pr-panel", "props": { "part": "button", "width": 44 } } }
   ```

2. Add the panel's block to `panel-body`:

   ```json
   { "id": "pull-requests", "type": "block", "content": { "mod": "pr-panel", "props": { "bare": true } } }
   ```

**Props.** `part: "button"` draws the button; any other block of the mod draws the panel. The button takes `width`, a
fixed width, and `block`, its block's id. The panel takes `bare`, which draws it on the side panel's background with
the clear edge; without it the panel has the theme's background and a 1 px border in its border color. It also takes
the settings, which both copies read from the `pull-requests` block: `search`, `gitlab` (false
leaves GitLab out), `gitlab_host` (a self-managed GitLab), `fix_prompt` and `pipeline_prompt` (the agents' first
messages, with `{url}`, `{base}`, `{head}`, `{number}`, `{repo}`, and for the pipeline `{job}`, `{pipeline}` and
`{branch}`), `agent` (a key Herdr knows, such as `"claude"`, or a command as an array; by default the first installed
agent), `repos` (folders whose sub-folders hold clones) and `ready_glow_seconds`.

**The mod folder,** `mods/pr-panel/`, plain JavaScript typed through JSDoc and `types.d.ts`:

- `mod.json`: `{ "place": "none", "title": "Pull/Merge requests" }`.
- `main.js`: the one `View` (`export default`). `init` draws the button or the panel by the `part` prop. Unless
  `checking()`, both read now and check every `TICK_MS = 5_000` whether a read is due; the button also redraws when
  its glow starts or ends, checked every `GLOW_TICK_MS = 1_000`, and loops on `nextCommand()` for `toggle`.
- `config.js`: `MOD = "pr-panel"`, the folder's name, which starts every icon path (`mods/pr-panel/icons/<name>.svg`);
  `SLOT = "pull-requests"`; `DEFAULT_BUTTON_BLOCK = "pr-panel-button"`; `REFRESH_MS = 60_000`,
  `FAST_REFRESH_MS = 15_000`, `DURATION_TTL_MS = 30 * 60_000`, `GH_TIMEOUT_MS = 30_000`,
  `CLONE_TIMEOUT_MS = 600_000`; the scales and the fixed colors below.
- `dock.js`: shows the panel (`layout.select` of `pull-requests` in `panel-body`, then `layout.show` of `panel`),
  hides it (`layout.hide`), and adds `pull-requests` to the shared `workspace.panels`, the tab bar's list of side
  panels, which starts as `["files", "changes"]`.
- `store.js`: what the two copies share, under the shared keys `pr-panel/data`, `pr-panel/durations`, `pr-panel/busy`
  (the work under way, by url, with when its mark was last renewed), `pr-panel/fetching`, `pr-panel/ready` and
  `pr-panel/glow-until`. A copy skips a read while another's, started less than `FETCH_STALE_MS = 2 * GH_TIMEOUT_MS`
  ago, has not ended. The copy doing a piece of work renews its mark on each tick, and a mark not renewed for
  `WORK_STALE_MS = 3 * TICK_MS` counts as ended.
- `cli.js` runs the tools; `sources.js` reads each site; `checkout.js` finds or makes the checkout; `actions.js` opens
  pages, rebases, merges and starts agents.
- `lib/`, free of Herdr: `github.js` and `gitlab.js` hold the queries and turn each answer into one shape of pull
  request, with `graphql.js` building every query that asks one aliased part per item and reading its answers back;
  `cache.js` tells whether a cached value is still fresh; `gates.js` judges the squares, the state, the section, the
  status and the button's counts; `model.js` the
  closed sets; `words.js` every text, with `{name}` slots that `fill` in `format.js` fills; `durations.js` the time
  left, from `LEARNED_RUNS = 5`; `faces.js`, `links.js`, `keys.js`, `selection.js`, `agent.js`, `settings.js`, `color.js`; `samples/` and
  `legend.js`, the made-up cards the legend is drawn from.
- `parts/`: `panel.js` (`SHEET_CORNER = 11`), `header.js`, `cards.js`, `arming.js` (`ARMED_MS = 4_000`), `ticks.js`, `menu.js`,
  `pill.js`, `shortcuts.js`, `keyboard.js`, `look.js`
  (`CardLift.REST = 0.04`, `CardLift.HOVER = 0.075`, `Emphasis.LIT_FILL = 0.12`, `Emphasis.LIT_EDGE = 0.34`,
  `Emphasis.READY_EDGE = 0.34`), `legend-view.js` (`NAME_WIDTH = 92`), `empty.js` (`PLACEHOLDERS = 3`), `folds.js`,
  `button.js`, `logo.js` (`DIM = 0.7`), `reload.js` (`RELOAD_MIN_MS = 600`, `RESULT_MS = 700`), `hints.js`
  (`TOOLTIP_DELAY_MS = 1000`, `BAR_TOOLTIP_DELAY_MS = 750`, `TOOLTIP_WARM_MS = 500`), `tooltip.js`
  (`Look.MAX_WIDTH = 300`, `Look.PADDING_X = 9`, `Look.PADDING_Y = 5`, `Look.RADIUS = 8`, `Look.TEXT = 12`), and
  `ids.js`, every element id.

The scales: `Size.BAND = 35`, `Size.CONTROL = 28`, `Size.BAR_PADDING = 9`, `Size.BAR_ICON = 19.2`,
`Size.HEADER = 42`, `Size.ICON = 14`, `Size.ICON_BUTTON = 26`, `Size.SECTION = 32`, `Size.GATE = 20`,
`Size.GATE_ICON = 12`, `Size.FACE = 16`, `Size.FACE_OVERLAP = 3`; `Text.BODY = 13`, `Text.SMALL = 12`,
`Text.BAR = 12.5`, `Text.HEADING = 14`, `Text.CAPTION = 11`, `Text.FACE = 7.5`; `Radius.CARD = 8`, `Radius.MARK = 4`,
`Radius.GATE = 5`, `Radius.CONTROL = 7`; spaces of 2, 4, 6, 8, 12 and 16 px. The glow: `Halo.CORE = 16`,
`Halo.ALPHA = "1a"`, a period of 5000 ms.

The fixed colors, the same in every theme, each with a variant darkened to a 3:1 contrast on a light background:

| Name | Dark | Light | Used for |
| --- | --- | --- | --- |
| Conflict | `#ff8a1f` | `#c25e00` | a conflict |
| Behind | `#ffd60a` | `#9a7600` | behind its base, the header's warning, a failed reload |
| Failed | `#ef5350` | `#c62828` | failed checks |
| Changes | `#f78c6c` | `#c4572f` | changes requested |
| Threads | `#82aaff` | `#3f6fd8` | open threads, the icon's base branch |
| Ready | `#30d158` | `#1f8f43` | a passing gate, a ready card, the icon's head branch, a done reload |
| Unasked | `#c792ea` | `#8844ae` | a review nobody was asked for |
| Needs | `#addb67` | `#5f8c00` | the button's count of what needs you |

A background is dark when its luminance is under 0.5. What runs takes the theme's accent; what waits, and checking,
take its muted color. The theme colors used: `accent`, `background`, `border`, `chrome`, `dim`, `foreground`,
`hover`, `input`, `muted`, `popover`, `raised`, `selected`.

**The programs it runs,** with `exec` from `herdr`, each with a 30 s timeout unless said. Through them it reaches
api.github.com and the GitLab host.

- `gh api graphql -f query=<query> -f q=<search>`. The query asks `viewer { login }` and `search(query: $q, type: ISSUE,
  first: 50)`, and on each pull request: number, title, url, draft, `updatedAt`, `headRefOid`, repository with its
  `viewerPermission` (ADMIN, MAINTAIN and WRITE may merge) and `viewerDefaultMergeMethod`, head repository (a different
  one, or none, is a fork), base and head branches, `mergeable`, `mergeStateStatus`, `reviewDecision`, the base branch's
  `requiredApprovingReviewCount`, `reviewRequests(first: 10)` (a user by their name, else their login; a team by its
  name, with its `combinedSlug`), `latestOpinionatedReviews(first: 10)`, `reviewThreads(first: 100)` with each one's
  first comment's url, and the last commit's `statusCheckRollup` with `contexts(first: 100)`: each `CheckRun` (name,
  status, conclusion, start, page, workflow run and workflow ids) or `StatusContext`.
- `gh api graphql -f query=<query>` with one alias per pull request not from a fork, such as
  `p0: repository(owner: "<owner>", name: "<repo>") { ref(qualifiedName: "refs/heads/<base>") {
  compare(headRef: "refs/heads/<head>") { behindBy } } }`. When it fails, the count stays unknown.
- `gh api graphql -f query=<query>` with one alias per team asked beside a person, at the same time as the behind
  query and only when some pull request asks both, such as `t0: organization(login: "<org>") { team(slug: "<slug>")
  { members(first: 100) { nodes { login } } } }`. It needs the `read:org` scope, which `gh auth login` asks for. When
  it fails, the team and the person both stay to chase. The members of the teams, or that GitHub would not name them,
  are kept in the shared state with when they were read. Every team asked is read again together once they are
  `TEAMS_TTL_MS = 60 * 60_000` old, or when a team they lack is asked; until then nothing is asked or stored.
- `gh api repos/<owner>/<repo>/actions/workflows/<id>/runs?status=success&per_page=5`: each run's length is its
  `updated_at` minus its `run_started_at`, or its `created_at`.
- `glab api graphql [--hostname <host>] -f query=<query>`: `currentUser { username assignedMergeRequests(state:
  opened, first: 50) }` with each one's iid, title, `webUrl`, draft, `updatedAt`, branches, project ids, `conflicts`,
  `detailedMergeStatus`, `shouldBeRebased`, `approvalsLeft`, `resolvableDiscussionsCount`,
  `resolvedDiscussionsCount`, `diffHeadSha`, `userPermissions { canMerge }`, `project { fullPath path }`,
  `reviewers(first: 20)` with their review state, and
  `headPipeline { id status path startedAt createdAt }`. Then, for those with open threads, each one's
  `discussions(first: 100)`; for running pipelines, each project's
  `pipelines(status: SUCCESS, source: "merge_request_event", first: 5) { nodes { duration } }`; and on a click on a
  failed pipeline, its `jobs(statuses: [FAILED])` with `name webPath allowFailure`.
- `gh pr update-branch <url> --rebase` or `glab mr rebase <iid> -R <project url>`, with a 60 s timeout.
- `gh pr merge <url> --merge|--squash|--rebase --match-head-commit <headRefOid>`, by `viewerDefaultMergeMethod`, else
  `--merge`; or `glab api --method PUT --hostname <host> projects/<url-encoded path>/merge_requests/<iid>/merge -f
  sha=<diffHeadSha>`; with a 60 s timeout. A merge queue shows in what `gh` prints, matched by `/merge queue/i`.
- `git -C <folder> rev-parse --show-toplevel`, `remote get-url origin`, `config --file .gitmodules --get-regexp url`,
  `fetch origin refs/heads/<head> refs/heads/<base>` (600 s), `worktree prune`, `worktree list --porcelain`, `show-ref
  --verify --quiet`, `worktree add`, and `merge --ff-only origin/<head>` before the pipeline agent. `ls -1 <folder>`
  lists the `repos` folders. `gh repo clone <owner/repo> <path> -- --branch <head>`, or `glab repo clone` with the
  project's url on a self-managed GitLab, with a 600 s timeout.
- `open <url>` on macOS, `xdg-open <url>` on Linux (`window().platform`), for `https://` addresses only.

**From Herdr:** from `herdr`, `exec`, `run` (`layout.resize`, `layout.select`, `layout.show`, `layout.hide`,
`pane.focus`, `space.new` with `name`, `folder`, `tab`, `argv` and `task`), `notify`, `layout`, `props`, `settings` (its `zoom`),
`theme`, `window` (its `platform` and `visible`), `checking`, `nextCommand`, `shared`, `setShared`, `knownAgents`,
`focused`, `panes`, `spaces`, `home`, `appHome` and `readTextFile` (for `worktrees.directory` in `settings.json`, by default
`~/.herdr/worktrees`); the global `localStorage` (the folded sections, under `pr-panel/folded`); `View`, `div` and
`svg` from `gpui-kit`; `h_flex`, `v_flex` and `Popup` from `gpui-base`. The pulses use `loop("opacity", { from, to,
period })`. The keyboard uses `context.focus_handle()`, `track_focus`, `focus` and `on_key_down`.

**Its art:** Lucide's `book-open`, `check`, `circle-check`, `circle-dashed`, `circle-x`, `external-link`, `file-diff`, `git-branch`,
`git-merge`, `git-pull-request`, `message-square`, `message-square-more`, `refresh-cw`, `triangle-alert`, `user-check`
and `users`, under the ISC license in `icons/LUCIDE-LICENSE.txt`; `pr-base` and `pr-branch`, Lucide's
`git-pull-request` cut in two; and the mod's own MIT-licensed `caret-down`, `caret-right`, `close`, `copy-diffs`, `passed` and `progress`.

## Watch out

- **The ids are wired in.** The panel finds its block as `pull-requests` in the stack `panel-body` of the column
  `panel`, and the button resizes `pr-panel-button` unless its `block` prop names another. The folder's name is in
  every icon path: rename it and `MOD` together.
- **Two copies run.** The button and the panel are each a copy of the mod, and both read. They share the list through
  Herdr's shared state, and `pr-panel/fetching` keeps one copy from reading while the other does; it goes stale after
  60 seconds, so a copy that ended mid-read does not block the other for good.
- **Shared state survives a restart** (Herdr keeps it in `shared.json`). The last list shows at once after a restart,
  and the stored ready list carries over, so a pull request that turned ready while Herdr was closed glows at the
  first read. So a work mark carries its time and is renewed while the work runs: a rebase or an agent's start cut
  short by quitting Herdr would otherwise show on its card for good. A mark stored as a bare string, without its time,
  counts as ended.
- **A Lucide icon draws in 20 of its 24 units.** Draw the bar's icon at 19.2 px to show 16 px, and center the glow on
  the visible 16 px.
- **Center the button in the bar's bottom 35 px,** not in the whole 46 px block, or it sits 5 px higher than Files
  and Changes.
- **A layout block keeps the width the layout gives it.** The button runs `layout.resize` with its own width, which
  `on_size_change` gives in window pixels: divide it by `settings().zoom`.
- **The bar drags the window** (`window_drag`), so the button stops its own `on_mouse_down("left")`.
- **A tooltip must not wrap its control,** or it takes room in the row. Lay a `Popup` over the control, `absolute`
  and `size_full`, anchored `top_center`, and set its `content` only while it shows. A control takes one hover
  handler, so the tooltip's handler also does the control's own hover work. A control that stops its presses must
  hide the tooltip itself.
- **A view gets keys only while it has focus:** make a focus handle, `track_focus` it and focus it on a press or once the
  pointer rests on it. Give it back when the pointer leaves, or what is typed next goes to the panel. Leave keys with a
  modifier to Herdr, except the copy's.
- **Pointer positions are in window pixels,** and Herdr scales lengths by the zoom: divide a position by
  `settings().zoom` before placing the menu there.
- **A missing program rejects `exec`; a failing one resolves** with a nonzero code. Read the rejection as "not
  installed" and leave the site out; keep a failing tool (signed out, offline) as an error. `glab` starts its errors
  with `glab: `.
- **A GraphQL answer can hold `errors` beside partial `data`.** Fail only when there is no data.
- **GitHub reports `mergeable: UNKNOWN`** for a while after a push: show Checking, not a conflict.
- **GitLab checks a merge only when asked,** so an unchecked merge request counts as clean. It says a branch needs a
  rebase only when its project merges fast-forward, and a pipeline paused on a manual job has passed.
- **GitHub gives the approvals left only through the base branch's protection rule.** With no rule it is unknown.
- **Merge only the commit the panel read:** pass `--match-head-commit` to `gh` and `sha` to GitLab's merge API. Never
  pass `--admin`, `--auto` or `--delete-branch`; the repository's own setting deletes the branch.
- **Not `glab mr merge`.** It replaces the project's merge commit template with the merge request's title, and turns
  on auto-merge by default. GitLab's merge API with only `sha` keeps the project's settings.
- **`gh pr merge` prints its news to stderr.** Look for the merge queue in stdout and stderr both.
- **Test the merge with scripted answers,** never with a click on a real pull request: a merge cannot be undone.
- **Open only `https://` addresses.** They come from the sites' answers and go to `open`, which also opens files and
  apps. Refuse a branch whose name starts with `-` before it reaches git.
- **`gh repo clone` and `glab repo clone` pass git's own options after `--`,** as in `-- --branch <head>`.
- **Read nothing while Herdr's window is hidden,** and start nothing while `checking()` is true, or the work outlives
  `herdr-app check`.
- **Write `mod.json` before `main.js`.** Without `"place": "none"`, Herdr docks a new mod folder on its own.
- **Herdr does not watch a linked mod folder.** After a change, touch its link in `mods/` to reload it.
- **Limits:** 50 pull requests a site; on GitHub 10 review requests, 10 reviews, 100 threads and 100 checks each; on
  GitLab 20 reviewers and 100 discussions each; three faces; 300 px wide tooltips. The header's GitHub link is
  github.com's. There is no opener on Windows, so a click there only shows "Could not open <url>".
- **It assumes** `gh` and `glab` signed in, `git` installed, and an agent Herdr knows or one the `agent` setting
  names.

## Done when

- `herdr-app check mods/pr-panel` passes.
- In a clone of Herdr 0.1.21's `main`, the button sits level with the tab bar's Files and Changes buttons, and its
  icon shows the same 16 px as theirs.
- The button's count equals the cards in Needs you, in lime; with none, the cards in Ready to merge, in green.
- A click on the button, or `pr-panel.toggle`, shows the side panel with this panel on top, and hides it again.
- The cards are the pull requests GitHub's search `is:open is:pr assignee:@me archived:false` finds, with the merge
  requests assigned to you on GitLab, each in the section above, the most urgent first.
- A branch behind its base shows a filled yellow branch square; a click on it rebases it, shows the toast and reads
  again.
- A click on a conflict opens a new space named after the card, on the branch, with the agent and its first message.
- A running check shows "Checks running, 5m left" once its workflow has passed runs to learn from.
- R, with the panel focused, shows the halo for at least 0.6 s, then a green check.
- L shows the legend, where every row has its squares; L or Escape goes back.
- A ready card you may merge shows Merge; a first click arms it, and 4 s later, Escape or moving away disarms it. With
  scripted `gh` and `glab` answers, a second click runs the merge command above, then reads again.
- A right-click on a card copies its link. With two cards ticked, the pill and the menu copy both, one line each, in the
  list's order.
- A folded section stays folded after Herdr restarts; Waiting for approval starts folded.
- A tooltip opens after the pointer rests 1 s, and the next one along the row opens at once.
- A pull request that turns ready to merge makes the button glow for 30 seconds.
- With `glab` missing, GitLab is left out; with both tools missing, the panel says "Can't read your pull/merge
  requests" with the install hint.
