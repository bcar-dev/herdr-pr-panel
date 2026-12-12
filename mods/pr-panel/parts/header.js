import { div } from "gpui-kit";
import { h_flex } from "gpui-base";
import * as actions from "../actions.js";
import { Icon, NAME, Palette, Size, Space } from "../config.js";
import { fill } from "../lib/format.js";
import { GITHUB_HOST, assignedPages } from "../lib/links.js";
import { ElementId } from "./ids.js";
import { glyph, paint } from "./look.js";
import { reloadButton } from "./reload.js";

const LEFT = "left";
/** The keys for the header's buttons, as their tooltips show them */
export const Shortcut = Object.freeze({ RELOAD: "R", LEGEND: "L", BACK: "Esc" });
/** The header's tooltips */
const Tips = Object.freeze({
  HOME_BOTH: "Open what is assigned to you on GitHub and GitLab",
  HOME_GITHUB: "Open your assigned pull requests on GitHub",
  HOME_GITLAB: "Open your assigned merge requests on GitLab",
  ERROR: "Last read failed: {error}",
  RELOAD: "Reload",
  LEGEND: "What the squares mean",
  LEGEND_BACK: "Back to your pull/merge requests",
});
const Padding = Object.freeze({ HOME: 8, START: 8, END: 14 });

/**
 * The tooltip of the panel's name, which opens what is assigned to you
 * @param {string[]} pages
 */
function homeTip(pages) {
  if (pages.length > 1) return Tips.HOME_BOTH;
  return pages[0].includes(GITHUB_HOST) ? Tips.HOME_GITHUB : Tips.HOME_GITLAB;
}

/**
 * The panel's header. It has the panel's name, which opens what is assigned to you, then a warning when the last read
 * failed, the legend's button and the reload button
 */
export class Header {
  /** Whether the pointer is on the reload button, which brightens its arrows @private */
  reloadHovered = false;
  /** Whether the pointer is on the legend's button, which brightens its book @private */
  legendHovered = false;

  /**
   * @param {import("./hints.js").Hints} hints
   * @param {{ reload: (context: Context) => void, legend: (context: Context) => void }} on what the buttons do
   */
  constructor(hints, on) {
    /** @private */
    this.hints = hints;
    /** @private */
    this.on = on;
  }

  /**
   * @param {Theme} theme
   * @param {StoreData | null} current
   * @param {{ phase: string, legendShown: boolean }} state the reload's phase, and whether the legend shows
   */
  render(theme, current, { phase, legendShown }) {
    return h_flex()
      .h(Size.HEADER)
      .flex_none()
      .pl(Padding.START)
      .pr(Padding.END)
      .gap(Space.M)
      .items_center()
      .border_b(1)
      .border_color(theme.border)
      .child(this.home(theme, current))
      .child(div().flex_1())
      .child(h_flex()
        .flex_none()
        .gap(Space.XS)
        .items_center()
        .children([
          ...(current?.error && current.pulls.length ? [this.errorMark(theme, current.error)] : []),
          this.legendButton(theme, legendShown),
          this.reloadButton(theme, phase),
        ]));
  }

  /**
   * @param {Theme} theme
   * @param {StoreData | null} current
   * @private
   */
  home(theme, current) {
    const pages = assignedPages(current?.pulls ?? [], current?.gitlabLogin);
    const home = h_flex()
      .id(ElementId.HOME)
      .h(Size.CONTROL)
      .px(Padding.HOME)
      .gap(Space.S)
      .flex_none()
      .items_center()
      .rounded_full()
      .cursor_pointer()
      .font_semibold()
      .hover((style) => style.bg(theme.hover))
      .on_click(() => { for (const page of pages) actions.openPage(page); })
      .child(glyph(Icon.GIT_PULL_REQUEST, Size.ICON, theme.foreground))
      .child(NAME);
    return this.hints.on(theme, home, ElementId.HOME, homeTip(pages));
  }

  /**
   * @param {Theme} theme
   * @param {string} error
   * @private
   */
  errorMark(theme, error) {
    const mark = h_flex()
      .id(ElementId.ERROR)
      .flex_none()
      .child(glyph(Icon.TRIANGLE_ALERT, Size.ICON, paint(theme, Palette.BEHIND)));
    return this.hints.on(theme, mark, ElementId.ERROR, fill(Tips.ERROR, { error }));
  }

  /**
   * Hides the tooltip on a press of a header button, and stops the press from reaching the panel
   * @param {Context} context
   * @private
   */
  pressed(context) {
    this.hints.press(context);
    context.stop_propagation();
  }

  /**
   * @param {Theme} theme
   * @param {string} phase
   * @private
   */
  reloadButton(theme, phase) {
    const button = reloadButton(theme, {
      id: ElementId.RELOAD,
      phase,
      hovered: this.reloadHovered,
      size: Size.ICON_BUTTON,
      glyph: (name, color) => glyph(name, Size.ICON, color),
    })
      .on_mouse_down(LEFT, (_event, context) => this.pressed(context))
      .on_click((_event, context) => this.on.reload(context));
    return this.hints.on(theme, button, ElementId.RELOAD, Tips.RELOAD, {
      caps: [Shortcut.RELOAD],
      hover: (hovered, context) => {
        if (this.reloadHovered === hovered) return;
        this.reloadHovered = hovered;
        context.notify();
      },
    });
  }

  /**
   * The legend's button. Its book icon brightens under the pointer and while the legend shows
   * @param {Theme} theme
   * @param {boolean} legendShown
   * @private
   */
  legendButton(theme, legendShown) {
    const button = div()
      .id(ElementId.LEGEND_BUTTON)
      .size(Size.ICON_BUTTON)
      .flex_none()
      .flex()
      .items_center()
      .justify_center()
      .rounded_full()
      .cursor_pointer()
      .border_1()
      .border_color(theme.border)
      .on_mouse_down(LEFT, (_event, context) => this.pressed(context))
      .on_click((_event, context) => this.on.legend(context))
      .child(glyph(Icon.BOOK_OPEN, Size.ICON, this.legendHovered || legendShown ? theme.foreground : theme.muted));
    return this.hints.on(theme, button, ElementId.LEGEND_BUTTON,
      legendShown ? Tips.LEGEND_BACK : Tips.LEGEND, {
        caps: [Shortcut.LEGEND],
        hover: (hovered, context) => {
          if (this.legendHovered === hovered) return;
          this.legendHovered = hovered;
          context.notify();
        },
      });
  }
}
