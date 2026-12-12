import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { recorded, reset, setShared, shared, stub } from "herdr";
import { hide, isShown, register, show, toggle } from "../mods/pr-panel/dock.js";

beforeEach(reset);

/**
 * The layout with the side panel, which shows the stack's child named `active` unless hidden
 * @param {{ hidden?: boolean, active?: string }} panel
 */
function layoutWith({ hidden = false, active = "pull-requests" }) {
  return { id: "root", children: [{ id: "panel", hidden, children: [{ id: "panel-body", active }] }] };
}

test("the panel shows while the side panel shows with this panel's block on top", () => {
  stub.layout = () => layoutWith({});
  assert.equal(isShown(), true);
  stub.layout = () => layoutWith({ hidden: true });
  assert.equal(isShown(), false);
  stub.layout = () => layoutWith({ active: "files" });
  assert.equal(isShown(), false);
  stub.layout = () => ({ id: "root", children: [] });
  assert.equal(isShown(), false);
});

test("showing puts the panel's block on top of the side panel, then shows the side panel", () => {
  show();
  assert.deepEqual(recorded.ran, [["layout.select", { stack: "panel-body", child: "pull-requests" }],
    ["layout.show", { id: "panel" }]]);
});

test("hiding hides the side panel", () => {
  hide();
  assert.deepEqual(recorded.ran, [["layout.hide", { id: "panel" }]]);
});

test("a toggle hides the panel when it shows, and shows it otherwise", () => {
  stub.layout = () => layoutWith({});
  toggle();
  assert.deepEqual(recorded.ran, [["layout.hide", { id: "panel" }]]);
  recorded.ran.length = 0;
  stub.layout = () => layoutWith({ active: "changes" });
  toggle();
  assert.deepEqual(recorded.ran.map(([command]) => command), ["layout.select", "layout.show"]);
});

test("the panel joins the tab bar's side panels once, after Files and Changes when none are listed", () => {
  register();
  assert.deepEqual(shared("workspace.panels"), ["files", "changes", "pull-requests"]);
  register();
  assert.deepEqual(shared("workspace.panels"), ["files", "changes", "pull-requests"]);
  setShared("workspace.panels", ["notes"]);
  register();
  assert.deepEqual(shared("workspace.panels"), ["notes", "pull-requests"]);
});
