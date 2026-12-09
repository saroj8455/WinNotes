/**
 * Turns IPC errors into user-facing text.
 * Electron wraps handler errors as: "Error invoking remote method 'notes:create': Error: Title is required"
 */
export function toUserMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? 'Unknown error');
  const cleaned = raw.replace(/^Error invoking remote method '[^']+':\s*/, '').replace(/^(\w*Error):\s*/, '');
  return cleaned || 'Something went wrong.';
}
