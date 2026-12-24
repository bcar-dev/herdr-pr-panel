const Keycap = Object.freeze({ COMMAND: "⌘", CTRL: "Ctrl" });

/**
 * A shortcut needs no other key than those it names, so Shift with "r" does not reload. Shift may be up or down for
 * TICK, because it extends the tick to a range
 * @type {Readonly<Record<"RELOAD" | "LEGEND" | "ESCAPE" | "TICK" | "COPY", KeyShortcut>>}
 */
export const Keys = Object.freeze({
  RELOAD: { key: "r" },
  LEGEND: { key: "l" },
  ESCAPE: { key: "escape" },
  TICK: { key: "x", anyShift: true },
  COPY: { key: "c", command: true },
});

/**
 * The command key is Command on a Mac and Control elsewhere
 * @param {any} event
 * @param {KeyShortcut} shortcut
 * @param {boolean} mac
 */
export function matches(event, { key, anyShift = false, command = false }, mac) {
  const { control = false, platform = false, shift = false, alt = false } = event.modifiers ?? {};
  return event.key.toLowerCase() === key
    && platform === (command && mac)
    && control === (command && !mac)
    && !alt
    && (anyShift || !shift);
}

/**
 * @param {KeyShortcut} shortcut
 * @param {boolean} mac
 */
export function capsOf({ key, command = false }, mac) {
  return [
    ...(command ? [mac ? Keycap.COMMAND : Keycap.CTRL] : []),
    key.toUpperCase(),
  ];
}
