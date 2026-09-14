/**
 * Safely serializes an object into a JSON string suitable for inclusion inside an HTML <script> tag.
 * Neutralizes characters that could terminate the script element or introduce script injection:
 * - '<' replaced with '\u003c' (prevents </script> tag breakout)
 * - '>' replaced with '\u003e' (prevents HTML tag closers)
 * - '&' replaced with '\u0026' (prevents entity decoding ambiguity)
 * - '\u2028' (LINE SEPARATOR) replaced with '\u2028' (prevents JS syntax error in ECMAScript engines)
 * - '\u2029' (PARAGRAPH SEPARATOR) replaced with '\u2029' (prevents JS syntax error in ECMAScript engines)
 *
 * When parsed by JSON.parse or browser JSON-LD parsers, these escape sequences decode back
 * to their exact original characters, preserving 100% semantic fidelity.
 */
export function safeJsonLdStringify(obj: unknown): string {
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}
