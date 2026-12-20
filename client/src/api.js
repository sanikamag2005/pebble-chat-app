import { API_URL } from './config';

let token = null;
export const setToken = (t) => { token = t; };

// Called when the server says the saved login is no longer valid (401),
// so the app can log out cleanly instead of getting stuck.
let onUnauthorized = null;
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

export async function api(path, { method = 'GET', body, form } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  // Never hang forever on a wrong IP / sleeping server. Uploads get longer.
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), form ? 60000 : 30000);
  let res;
  try {
    res = await fetch(`${API_URL}/api${path}`, {
      method, headers, signal: ctrl.signal,
      body: form || (body ? JSON.stringify(body) : undefined),
    });
  } catch {
    throw new Error('Cannot reach the server. Check your connection.');
  } finally {
    clearTimeout(timer);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && token && !path.startsWith('/auth/')) onUnauthorized?.();
    throw new Error(data.error || 'Something went wrong');
  }
  return data;
}
