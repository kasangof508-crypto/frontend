const configuredApiUrl = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
const BASE = configuredApiUrl
  ? (/\/api\/v1$/i.test(configuredApiUrl) ? configuredApiUrl : `${configuredApiUrl}/api/v1`)
  : '/api/v1';
const KEY = 'safm_session';

let session = JSON.parse(localStorage.getItem(KEY) || 'null');
let onLogout = () => {};
let refreshing = null;

export const getSession = () => session;
export const setLogoutHandler = (fn) => { onLogout = fn; };
export function saveSession(s) { session = s; if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); }

async function refresh() {
  refreshing ??= (async () => {
    try {
      const res = await fetch(`${BASE}/auth/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: session?.refreshToken }) });
      if (!res.ok) return false;
      saveSession(await res.json());
      return true;
    } catch { return false; } finally { setTimeout(() => { refreshing = null; }, 0); }
  })();
  return refreshing;
}

/** JSON API helper with bearer token and one automatic refresh-token retry. */
export async function api(path, { method = 'GET', body, raw = false } = {}, retried = false) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(session ? { Authorization: `Bearer ${session.accessToken}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 401 && session?.refreshToken && !retried && !path.startsWith('/auth/')) {
    if (await refresh()) return api(path, { method, body, raw }, true);
    saveSession(null); onLogout();
  }
  if (raw) return res;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const detail = data?.details?.map((d) => `${d.field}: ${d.message}`).join('; ');
    throw Object.assign(new Error(detail ? `${data.error} (${detail})` : data?.error || res.statusText), { status: res.status });
  }
  if (data === null) throw new Error('The server returned an empty or non-JSON response. Check that VITE_API_URL points to the deployed backend API.');
  return data;
}

export async function download(path, filename) {
  const res = await api(path, { raw: true });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Download failed');
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
