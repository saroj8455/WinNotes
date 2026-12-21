/**
 * Talks to the user's Apps Script web app (google-apps-script/Code.gs).
 * Runs in the MAIN process: the renderer's CSP blocks network access on purpose.
 *
 * Apps Script answers a POST with a 302 to script.googleusercontent.com; fetch follows it
 * (as a GET, which is what Google expects) and we read the JSON from there.
 */
import { SCRIPT_TIMEOUT_MS, readScriptAnswer } from '../../shared/apps-script';

export interface ScriptRequest {
  action: 'ping' | 'backup' | 'list' | 'restore';
  [key: string]: unknown;
}

export async function callScript<T>(url: string, secret: string, request: ScriptRequest): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      // text/plain keeps it a "simple" request; the script reads e.postData.contents.
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...request, secret }),
      redirect: 'follow',
      signal: AbortSignal.timeout(SCRIPT_TIMEOUT_MS),
    });
  } catch (err) {
    const e = err as Error;
    if (e.name === 'TimeoutError') throw new Error('Google did not answer within a minute. Try again later.');
    throw new Error(`Couldn't reach the Apps Script web app. Check your internet connection. (${e.message})`);
  }

  return readScriptAnswer<T>(res.status, await res.text());
}
