import 'server-only';

export async function adminRequest(path, options) {
  if (!process.env.EDEN_ADMIN_KEY) throw new Error('Set EDEN_ADMIN_KEY for the admin server.');
  const base = process.env.EDEN_API_URL || 'http://127.0.0.1:3001/api';
  const response = await fetch(base + '/admin' + path, {
    ...options,
    cache: 'no-store',
    headers: {
      Authorization: 'Bearer ' + process.env.EDEN_ADMIN_KEY,
      'Content-Type': 'application/json',
    },
  });
  const data = await response.json().catch(() => null);
  if (response.status === 413) throw new Error('The server rejected this upload because the request was too large.');
  if (!response.ok) throw new Error(data?.message || 'The backend could not complete the request (HTTP ' + response.status + ').');
  if (data === null) throw new Error('The backend returned an unreadable response.');
  return data;
}
