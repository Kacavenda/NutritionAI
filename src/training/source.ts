import type { Source } from './model';
import { ImportError, maxFile } from './workbook';

export function resolveLink(
  link: string,
): { provider: Source['provider']; url: string; key: string } | undefined {
  try {
    const u = new URL(link.trim());
    if (u.protocol !== 'https:' || u.port || u.username || u.password || link.length > 2048) return;
    const host = u.hostname;
    u.hash = '';
    if (host === 'docs.google.com' || host === 'drive.google.com') {
      const id =
        host === 'docs.google.com'
          ? u.pathname.match(
              /^\/spreadsheets\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]+)(?:\/(?:edit|view|preview|export|copy|htmlview)?)?\/?$/,
            )?.[1]
          : (u.pathname.match(/^\/file\/d\/([a-zA-Z0-9_-]+)(?:\/|$)/)?.[1] ??
            (/^\/(open|uc)$/.test(u.pathname) ? u.searchParams.get('id') : null));
      if (!id || !/^[a-zA-Z0-9_-]+$/.test(id)) return;
      const url = new URL('https://docs.google.com/spreadsheets/d/' + id + '/export?format=xlsx');
      const resource = u.searchParams.get('resourcekey');
      if (resource) url.searchParams.set('resourcekey', resource);
      return { provider: 'Google Sheets', url: url.toString(), key: 'google/' + id };
    }
    if (/(^|\.)(1drv\.ms|sharepoint\.com|onedrive\.live\.com|excel\.cloud\.microsoft)$/.test(host)) {
      u.searchParams.delete('web');
      u.searchParams.set('download', '1');
    } else if (
      !/\.xlsx$/i.test(u.pathname) ||
      !/\.[a-z]{2,}$/.test(host) ||
      /\.(local|internal|localhost)$/.test(host)
    ) {
      return;
    }
    return { provider: 'Excel', url: u.toString(), key: u.toString() };
  } catch {
    return;
  }
}

export function safeSource(link: string, provider: Source['provider']) {
  return resolveLink(link)?.provider === provider;
}

const tooLarge = 'Izaberi .xlsx fajl manji od 12 MB.';
const needsAccess = 'Tabela nije dostupna bez prijave. Proveri link ili izaberi .xlsx iz Datoteka.';
const offline = 'Proveri vezu i pristup tabeli. Možeš i da izabereš preuzeti .xlsx fajl.';

function checkResponse(status: number, type: string | null, size: number) {
  if (status === 404)
    throw new ImportError('Tabela nije pronađena. Kopiraj ceo link iz Google Sheets ili Excela.');
  if (status === 429) throw new ImportError('Previše zahteva. Sačekaj minut pa pokušaj ponovo.');
  if (status >= 500) throw new ImportError('Servis za tabele trenutno nije dostupan. Pokušaj kasnije.');
  if (status === 401 || status === 403 || /text\/html/i.test(type ?? '')) throw new ImportError(needsAccess);
  if (status < 200 || status >= 300)
    throw new ImportError('Preuzimanje tabele nije uspelo (HTTP ' + status + ').');
  if (size > maxFile) throw new ImportError(tooLarge);
}

function checkedBytes(buffer: ArrayBuffer) {
  if (buffer.byteLength > maxFile) throw new ImportError(tooLarge);
  if (!buffer.byteLength) throw new Error('empty');
  const bytes = new Uint8Array(buffer);
  if (bytes[0] === 60) throw new ImportError(needsAccess);
  return bytes;
}

async function fetchWorkbook(url: string, signal: AbortSignal) {
  const response = await fetch(url, {
    signal,
    credentials: 'omit',
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
    redirect: 'follow',
  });
  checkResponse(
    response.status,
    response.headers.get('content-type'),
    Number(response.headers.get('content-length')),
  );
  return checkedBytes(await response.arrayBuffer());
}

// Expo Go and React Native's XMLHttpRequest use separate transports on iOS.
// Use a binary GET only. Never retry a POST or send pairing data with a download.
function retrySheet(url: string, signal: AbortSignal) {
  return new Promise<Uint8Array>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const cleanup = () => signal.removeEventListener('abort', abort);
    const fail = () => {
      cleanup();
      reject(
        new ImportError(
          'Google Sheets nije odgovorio ni na drugi pokušaj. Proveri vezu ili izaberi .xlsx iz Datoteka.',
        ),
      );
    };
    const abort = () => {
      cleanup();
      xhr.abort();
      reject(new ImportError('Učitavanje je prekinuto.'));
    };
    xhr.open('GET', url, true);
    xhr.withCredentials = false;
    xhr.responseType = 'arraybuffer';
    xhr.onerror = xhr.ontimeout = xhr.onabort = fail;
    xhr.onprogress = (event) => {
      if (event.loaded > maxFile || event.total > maxFile) {
        cleanup();
        reject(new ImportError(tooLarge));
        xhr.abort();
      }
    };
    xhr.onload = () => {
      cleanup();
      try {
        if (!xhr.status) return fail();
        checkResponse(
          xhr.status,
          xhr.getResponseHeader('content-type'),
          Number(xhr.getResponseHeader('content-length')),
        );
        resolve(checkedBytes(xhr.response));
      } catch (e) {
        if (e instanceof ImportError) reject(e);
        else fail();
      }
    };
    if (signal.aborted) return abort();
    signal.addEventListener('abort', abort);
    try {
      xhr.send();
    } catch {
      fail();
    }
  });
}

export async function download(link: string, signal: AbortSignal) {
  const resolved = resolveLink(link);
  if (!resolved) throw new ImportError('Unesi HTTPS link za Google Sheets, OneDrive ili .xlsx fajl.');
  if (signal.aborted) throw new ImportError('Učitavanje je prekinuto.');
  const google = resolved.provider === 'Google Sheets';
  // Expo's native fetch ignores the web cache option. Keep signed Excel URLs intact.
  const url = google ? resolved.url + '&_=' + Date.now() : resolved.url;
  const canRetry = google && typeof XMLHttpRequest !== 'undefined';
  const first = new AbortController();
  const abort = () => first.abort();
  signal.addEventListener('abort', abort);
  const timer = canRetry ? setTimeout(abort, 12000) : undefined;
  try {
    return await fetchWorkbook(url, first.signal);
  } catch (e) {
    if (e instanceof ImportError || signal.aborted) throw e;
    if (!canRetry) throw new ImportError(offline);
    const alternate = new URL(resolved.url);
    alternate.searchParams.set('exportFormat', 'xlsx');
    alternate.searchParams.set('_', String(Date.now()));
    return retrySheet(alternate.toString(), signal);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', abort);
  }
}
