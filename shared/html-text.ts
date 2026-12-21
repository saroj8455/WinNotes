/**
 * Minimal HTML -> plain text conversion for search + list previews.
 * Shared by the main process (no DOM there) and the phone/browser store. Good enough for editor output;
 * not a general-purpose HTML parser.
 */
const ENTITIES: Record<string, string> = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  '#39': "'",
};

export function htmlToText(html: string): string {
  return (
    html
      // drop content of non-visible elements
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
      // block boundaries -> newline
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|h[1-6]|pre|blockquote|tr)>/gi, '\n')
      // strip remaining tags
      .replace(/<[^>]+>/g, '')
      // decode entities
      .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+|#39);/gi, (m, e: string) => {
        if (e[0] === '#') {
          const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
          return Number.isFinite(code) ? String.fromCodePoint(code) : m;
        }
        return ENTITIES[e.toLowerCase()] ?? m;
      })
      .replace(/[ \t]+/g, ' ')
      .replace(/\n\s*\n+/g, '\n')
      .trim()
  );
}

export function makeExcerpt(text: string, max = 160): string {
  const oneLine = text.replace(/\s+/g, ' ').trim();
  return oneLine.length > max ? oneLine.slice(0, max - 1).trimEnd() + '…' : oneLine;
}
