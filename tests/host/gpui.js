/**
 * A stand-in for one of Herdr's elements. A real element is described by chained calls and drawn by Herdr; a stand-in
 * records the calls, so a test can read what it shows and fire its handlers. What it recorded reads under names with a
 * `$`, apart from the element's own methods: `$kind`, `$id`, `$children`, `$content`, `$handlers`, `$calls`. Every
 * handler is kept, in the order given, as Herdr runs each of them. A handler whose method names its button first, as
 * on_mouse_down("left", handler), is kept under "on_mouse_down:left"
 * @param {string} kind
 * @param {unknown[]} args
 */
function element(kind, ...args) {
  /** @type {Record<string, any>} */
  const node = { $kind: kind, $args: args, $id: null, $children: [], $content: null, $handlers: {}, $calls: [] };
  /** @type {any} */
  const proxy = new Proxy(node, {
    get(target, name) {
      if (typeof name === "string" && name.startsWith("$")) return target[name];
      return (/** @type {unknown[]} */ ...values) => {
        if (name === "when") return values[0] ? /** @type {Function} */ (values[1])(proxy) : proxy;
        if (name === "id") target.$id = values[0];
        else if (name === "child") target.$children.push(values[0]);
        else if (name === "children") target.$children.push(.../** @type {unknown[]} */ (values[0]));
        else if (name === "content") target.$content = values[0];
        else if (String(name).startsWith("on_")) {
          const key = values.length > 1 ? `${String(name)}:${values[0]}` : String(name);
          target.$handlers[key] = [...(target.$handlers[key] ?? []), values.at(-1)];
        }
        target.$calls.push([String(name), values]);
        return proxy;
      };
    },
  });
  return proxy;
}

export const div = () => element("div");
export const svg = (/** @type {string} */ path) => element("svg", path);
export const h_flex = () => element("h_flex");
export const v_flex = () => element("v_flex");
export const Popup = {
  new: (/** @type {string} */ id, /** @type {unknown} */ trigger) => element("Popup", id, trigger),
};

export const Input = { new: (/** @type {unknown} */ state) => element("Input", state) };

/**
 * A stand-in for a field's text, kept on the view. A test types in it with `type` and presses Enter with `submit`,
 * which run its handlers with the context given. It counts the times it took the keyboard, and records when it was
 * freed
 */
export const InputState = {
  new: (/** @type {{ placeholder?: string, value?: string }} */ options = {}) => {
    /** @type {Record<string, ((event: unknown, context: unknown) => void)[]>} */
    const handlers = {};
    const state = {
      options, text: options.value ?? "", focused: 0, released: false,
      value() { return state.text; },
      /** @param {string} text */
      set_value(text) { state.text = text; },
      /** @param {string} event @param {(event: unknown, context: unknown) => void} handler */
      on(event, handler) { (handlers[event] ??= []).push(handler); return true; },
      focus() { state.focused += 1; },
      release() { state.released = true; return true; },
      /** @param {string} text @param {unknown} context */
      type(text, context) {
        state.text = text;
        for (const run of handlers.change ?? []) run({}, context);
      },
      /** @param {unknown} context */
      submit(context) {
        for (const run of handlers.submit ?? []) run({}, context);
      },
    };
    return state;
  },
};

/** A stand-in for Herdr's view class, which a mod's default export extends */
export class View {}
