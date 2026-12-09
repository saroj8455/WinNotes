/**
 * Talks to the user's Apps Script web app (google-apps-script/Code.gs).
 * Runs in the MAIN process: the renderer's CSP blocks network access on purpose.
 *
 * Apps Script answers a POST with a 302 to script.googleusercontent.com; fetch follows it
 * (as a GET, which is what Google expects) and we read the JSON from there.
 */
export interface ScriptRequest {
  action: 'ping' | 'backup' | 'list' | 'restore';
  [key: string]: unknown;
}

const TIMEOUT_MS = 60_000;

export async function callScript<T>(url: string, secret: string, request: ScriptRequest): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      // text/plain keeps it a "simple" request; the script reads e.postData.contents.
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...request, secret }),
      redirect: 'follow',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    const e = err as Error;
    if (e.name === 'TimeoutError') throw new Error('Google did not answer within a minute. Try again later.');
    throw new Error(`Couldn't reach the Apps Script web app. Check your internet connection. (${e.message})`);
  }

  const text = await res.text();
  if (!res.ok) {
    if (res.status === 404) throw new Error('The web app URL was not found. Copy the URL of the current deployment (it ends with /exec).');
    throw new Error(`The Apps Script web app answered with HTTP ${res.status}.`);
  }
  let body: { ok?: boolean; error?: string } & Record<string, unknown>;
  try {
    body = JSON.parse(text);
  } catch {
    // A Google sign-in or error page instead of JSON: almost always the access setting.
    throw new Error(
      'The web app returned a web page instead of data. In Apps Script, deploy it with "Execute as: Me" and "Who has access: Anyone", then use the new /exec URL.',
    );
  }
  if (!body.ok) throw new Error(body.error || 'The Apps Script web app reported an error.');
  return body as T;
}
