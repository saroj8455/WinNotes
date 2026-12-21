/**
 * Pure helpers for talking to google-apps-script/Code.gs, shared by the Electron main process
 * and the Android app. Runtime module: never import it in the sandboxed preload.
 */
import type { RemoteBackup } from './contracts';

export const SCRIPT_TIMEOUT_MS = 60_000;

/** Turns the raw HTTP answer into the script's JSON body, or throws a user-facing error. */
export function readScriptAnswer<T>(status: number, data: unknown): T {
  if (status === 404) throw new Error('The web app URL was not found. Copy the URL of the current deployment (it ends with /exec).');
  if (status < 200 || status > 299) throw new Error(`The Apps Script web app answered with HTTP ${status}.`);
  let body = data as { ok?: boolean; error?: string } | null;
  if (typeof data === 'string') {
    try {
      body = JSON.parse(data);
    } catch {
      // A Google sign-in or error page instead of JSON: almost always the access setting.
      throw new Error(
        'The web app returned a web page instead of data. In Apps Script, deploy it with "Execute as: Me" and "Who has access: Anyone", then use the new /exec URL.',
      );
    }
  }
  if (!body?.ok) throw new Error(body?.error || 'The Apps Script web app reported an error.');
  return body as T;
}

export function toRemoteBackups(raw: unknown[] | undefined): RemoteBackup[] {
  return (raw ?? []).map((item) => {
    const b = item as Record<string, unknown>;
    const meta = (b['meta'] ?? {}) as Record<string, unknown>;
    const name = String(b['name'] ?? '');
    return {
      id: String(b['id'] ?? ''),
      name,
      createdAt: String(b['createdAt'] ?? ''),
      sizeBytes: Number(b['sizeBytes'] ?? 0),
      encrypted: meta['encrypted'] === true || name.includes('.enc.'),
      noteCount: typeof meta['noteCount'] === 'number' ? meta['noteCount'] : null,
      device: typeof meta['device'] === 'string' ? meta['device'] : null,
    };
  });
}
