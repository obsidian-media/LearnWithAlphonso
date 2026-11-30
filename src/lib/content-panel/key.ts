// Reading the OpenRouter key for the panel runner, and keeping it out of anything printed or written. Pure: the runner
// passes in the file's text. No message here ever contains the key or any part of the file.

const TOKEN = /^[\w.-]+$/;

/**
 * The key from a key file's text: the first non-empty line only, an optional `OPENROUTER_API_KEY=` prefix and quotes
 * removed, and it must look like a token (letters, digits, `_`, `.`, `-`). A file that is empty, or whose first line is
 * not a token (a sentence, a second value, a URL), is refused with a message that does not quote it.
 */
export function parseKeyFile(raw: string): { key: string } | { error: string } {
  const first = raw.split(/\r?\n/).find((l) => l.trim() !== "");
  if (first === undefined) return { error: "the key file is empty" };
  const key = first
    .trim()
    .replace(/^OPENROUTER_API_KEY\s*=\s*/, "")
    .replace(/^(["'])(.*)\1$/, "$2")
    .trim();
  if (!TOKEN.test(key)) {
    return { error: "the first line of the key file is not a single key token" };
  }
  return { key };
}

/** Text with every occurrence of the key replaced. A key too short to be one is not matched (nothing to hide). */
export function redact(text: string, key: string): string {
  return key.length >= 8 ? text.split(key).join("[redacted]") : text;
}
