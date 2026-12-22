import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { Palette } from "../../mods/pr-panel/config.js";
import {
  Phase, RELOAD_MIN_MS, RESULT_MS, Reloading, phaseColor, reloadButton,
} from "../../mods/pr-panel/parts/reload.js";
import { ElementId } from "../../mods/pr-panel/parts/ids.js";
import { clock, fakeContext } from "../fixtures/context.js";
import { LIGHT_THEME, THEME } from "../fixtures/theme.js";
import { last } from "../fixtures/tree.js";

/** @type {any} */
let context;
beforeEach(() => {
  clock.start();
  context = fakeContext();
});
afterEach(() => clock.stop());

const succeeded = () => false;
const failedRead = () => true;

test("a quick reload still shows for a moment, then a check, then the arrows", async () => {
  const reloading = new Reloading();
  reloading.start(async () => {}, succeeded, context);
  assert.equal(reloading.phase, Phase.BUSY);
  await context.settle();
  context.wait(RELOAD_MIN_MS - 1);
  assert.equal(reloading.phase, Phase.BUSY);
  context.wait(1);
  assert.equal(reloading.phase, Phase.DONE);
  context.wait(RESULT_MS);
  assert.equal(reloading.phase, Phase.IDLE);
  assert.equal(context.notified, 3, "busy, done, then idle");
});

test("a slow reload shows how it ended as soon as it ends", async () => {
  const reloading = new Reloading();
  reloading.start(async () => { clock.advance(RELOAD_MIN_MS); }, succeeded, context);
  await context.settle();
  assert.equal(reloading.phase, Phase.DONE);
});

test("a reload whose read failed, or whose work threw, ends on a warning", async () => {
  const failing = new Reloading();
  failing.start(async () => { clock.advance(RELOAD_MIN_MS); }, failedRead, context);
  const throwing = new Reloading();
  throwing.start(async () => { throw new Error("offline"); }, succeeded, context);
  await context.settle();
  context.wait(RELOAD_MIN_MS);
  assert.deepEqual([failing.phase, throwing.phase], [Phase.FAILED, Phase.FAILED]);
});

test("a reload asked while one runs is dropped", async () => {
  const reloading = new Reloading();
  let runs = 0;
  reloading.start(async () => { runs += 1; }, succeeded, context);
  reloading.start(async () => { runs += 1; }, succeeded, context);
  await context.settle();
  assert.equal(runs, 1);
});

test("a reload started while the last one shows how it ended keeps its own look", async () => {
  const reloading = new Reloading();
  reloading.start(async () => {}, succeeded, context);
  await context.settle();
  context.wait(RELOAD_MIN_MS);
  assert.equal(reloading.phase, Phase.DONE);
  reloading.start(async () => {}, succeeded, context);
  context.wait(RESULT_MS);
  assert.equal(reloading.phase, Phase.BUSY, "the first reload's end does not hide the second");
});

test("a phase colors the button with the accent while busy, a fixed color at its end, and nothing at rest", () => {
  assert.equal(phaseColor(THEME, Phase.BUSY), THEME.accent);
  assert.equal(phaseColor(THEME, Phase.DONE), Palette.READY.dark);
  assert.equal(phaseColor(LIGHT_THEME, Phase.FAILED), Palette.BEHIND.light);
  assert.equal(phaseColor(THEME, Phase.IDLE), null);
});

test("the button breathes while busy, and shows a check, a warning, then the arrows", () => {
  /** @param {string} phase @param {boolean} [hovered] */
  const draw = (phase, hovered = false) => /** @type {any} */ (reloadButton(THEME, phase, hovered));
  /** @param {any} button */
  const iconOf = (button) => {
    const icon = button.$children.at(-1);
    return [icon.$args[0], last(icon, "text_color")];
  };
  const REFRESH = "mods/pr-panel/icons/refresh-cw.svg";
  const busy = draw(Phase.BUSY);
  const halo = busy.$children.find((/** @type {any} */ child) => child.$id === ElementId.RELOAD_HALO);
  assert.equal(halo.$children.length, 4, "four rings");
  assert.equal(last(halo.$children[0], "border_color"), `${THEME.accent}66`);
  assert.deepEqual(iconOf(busy), [REFRESH, THEME.accent]);
  assert.deepEqual(iconOf(draw(Phase.DONE)), ["mods/pr-panel/icons/check.svg", Palette.READY.dark]);
  assert.equal(iconOf(draw(Phase.FAILED))[0], "mods/pr-panel/icons/triangle-alert.svg");
  const idle = draw(Phase.IDLE);
  assert.ok(!idle.$children.some((/** @type {any} */ child) => child.$id === ElementId.RELOAD_HALO));
  assert.deepEqual(iconOf(idle), [REFRESH, THEME.muted]);
  assert.deepEqual(last(idle, "border_color"), THEME.border);
  assert.deepEqual(iconOf(draw(Phase.IDLE, true)), [REFRESH, THEME.foreground]);
});
