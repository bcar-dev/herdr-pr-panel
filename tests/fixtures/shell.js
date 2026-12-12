/**
 * A program's result that succeeded. Some programs print their news to stderr, as `gh` does
 * @param {string} [stdout]
 * @param {string} [stderr]
 */
export function ok(stdout = "", stderr = "") {
  return { code: 0, stdout, stderr };
}

/**
 * A program's result that failed
 * @param {string} [stderr]
 * @param {number} [code]
 * @param {string} [stdout]
 */
export function failed(stderr = "", code = 1, stdout = "") {
  return { code, stdout, stderr };
}

/**
 * A program's result that printed this value as JSON, as gh and glab do
 * @param {unknown} value
 */
export function json(value) {
  return ok(JSON.stringify(value));
}

/**
 * An answer for the `exec` stand-in, by command line. Each key is the start of a command line, and the first key the
 * command line starts with gives its result. A result may be an Error, which the program throws as one Herdr cannot
 * start, or a function of the arguments. A command line no key starts fails
 * @param {Record<string, any>} answers
 */
export function shell(answers) {
  return async (/** @type {string} */ command, /** @type {string[]} */ args) => {
    const line = [command, ...args].join(" ");
    const start = Object.keys(answers).find((key) => line.startsWith(key));
    if (start === undefined) return failed(`not scripted: ${line}`);
    const answer = answers[start];
    if (answer instanceof Error) throw answer;
    return typeof answer === "function" ? answer(args) : answer;
  };
}
