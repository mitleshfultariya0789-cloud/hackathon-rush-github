/**
 * Plain-text sanitization helpers for user-entered strings (names, labels).
 * Strips control characters, bidi override characters, null bytes, and angle brackets.
 */
export function sanitizeUserName(input: string, maxLength: number = 20): string {
  return input
    .replace(/[\u0000-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, "")
    .replace(/[<>]/g, "")
    .slice(0, maxLength);
}
