import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { recorded, reset, setShared, shared, stub } from "herdr";
import { GLOW_TICK_MS, TICK_MS } from "../mods/pr-panel/config.js";
import { Work } from "../mods/pr-panel/lib/model.js";
import PullRequests from "../mods/pr-panel/main.js";
import { PanelButton } from "../mods/pr-panel/parts/button.js";
import { ElementId } from "../mods/pr-panel/parts/ids.js";
import { Panel } from "../mods/pr-panel/parts/panel.js";
import { setWork } from "../mods/pr-panel/store.js";
import { fakeContext } from "./fixtures/context.js";
import { StoreKey } from "./fixtures/store.js";
import { THEME } from "./fixtures/theme.js";

beforeEach(() => {
  reset();
  stub.theme = () => THEME;
});

/** Lets the work the view spawned run until it waits on something that does not come */
const settled = () => new Promise((resolve) => setImmediate(resolve));

/**
 * A view of the mod, started as Herdr starts it, with the block's props
 * @param {Record<string, unknown>} props
 * @param {{ checking?: boolean }} [options]
 */
function start(props, { checking = false } = {}) {
  stub.props = () => props;
  stub.checking = () => checking;
  const view = new PullRequests();
  const context = fakeContext();
  view.init(null, context);
  return { view, context };
}

test("a block draws the panel, or the top-bar button when its part prop names the button", () => {
  const panel = start({}, { checking: true }).view;
  assert.ok(panel.part instanceof Panel);
  assert.equal(panel.render().$id, ElementId.PANEL);
  const button = start({ part: "button" }, { checking: true }).view;
  assert.ok(button.part instanceof PanelButton);
  assert.equal(button.render().$id, ElementId.BUTTON_BAR);
});

test("a block with no props draws the panel", () => {
  stub.props = () => null;
  assert.ok(start(/** @type {any} */ (null), { checking: true }).view.part instanceof Panel);
});

test("under herdr-app check, the view starts no work that would outlive the check", () => {
  for (const props of [{}, { part: "button" }]) {
    const { context } = start(props, { checking: true });
    assert.deepEqual([context.spawned, context.repeats], [[], []]);
  }
});

test("the panel reads the list at once, then on every tick", async () => {
  const { context } = start({});
  assert.equal(context.spawned.length, 1);
  assert.deepEqual(context.repeats.map((/** @type {{ ms: number }} */ repeat) => repeat.ms), [TICK_MS]);
  context.repeats[0].run(context);
  assert.equal(context.spawned.length, 2);
  await context.settle();
  assert.ok(recorded.executed.some(([tool]) => tool === "gh"), "each read asks GitHub");
});

test("each tick also renews the marks of the work the copy has under way", () => {
  const { context } = start({});
  const url = "https://github.com/example/storefront/pull/7";
  setWork(url, Work.REBASING);
  const marked = shared(StoreKey.WORK);
  context.repeats[0].run(context);
  assert.notEqual(shared(StoreKey.WORK), marked);
  assert.deepEqual(Object.keys(/** @type {object} */ (shared(StoreKey.WORK))), [url]);
  setWork(url, null);
});

test("the button also watches its glow and answers the mod's commands", async () => {
  stub.nextCommand = () => new Promise(() => {});
  const { context } = start({ part: "button" });
  assert.deepEqual(context.repeats.map((/** @type {{ ms: number }} */ repeat) => repeat.ms), [TICK_MS, GLOW_TICK_MS]);
  assert.equal(context.spawned.length, 2);
});

test("the button draws again when its glow starts, and not while it stays the same", () => {
  stub.nextCommand = () => new Promise(() => {});
  const { view, context } = start({ part: "button" });
  const glow = context.repeats[1];
  const ticked = fakeContext();
  glow.run(ticked);
  assert.equal(ticked.notified, 0);
  setShared(StoreKey.GLOW_UNTIL, Date.now() + 60_000);
  glow.run(ticked);
  assert.equal(ticked.notified, 1);
  view.render();
  glow.run(ticked);
  assert.equal(ticked.notified, 1);
});

test("the toggle command shows or hides the panel, and every command draws the button again", async () => {
  const commands = ["toggle", "unknown"];
  stub.nextCommand = () => (commands.length ? Promise.resolve(commands.shift() ?? null) : new Promise(() => {}));
  const { context } = start({ part: "button" });
  await settled();
  assert.deepEqual(recorded.ran.map(([command]) => command), ["layout.select", "layout.show"]);
  assert.equal(context.notified, 2);
});
