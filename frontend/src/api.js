const ADMIN_KEY = 'adminJwt';

export const getAdminToken = () => sessionStorage.getItem(ADMIN_KEY);
export const setAdminToken = (t) => (t ? sessionStorage.setItem(ADMIN_KEY, t) : sessionStorage.removeItem(ADMIN_KEY));

async function request(path, { method = 'GET', body, admin = false } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (admin) headers.Authorization = `Bearer ${getAdminToken()}`;
  let res;
  try {
    res = await fetch(`/api${path}`, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error('Cannot reach the server. Check your connection and try again.');
  }
  if (res.status === 401 && admin) {
    setAdminToken(null);
    window.location.assign('/login-as-admin');
    throw new Error('Session expired');
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

export const examApi = {
  start: (token) => request('/exam/start', { method: 'POST', body: { token } }),
  submit: (token, answers) => request('/exam/submit', { method: 'POST', body: { token, answers } }),
};

export const adminApi = {
  login: (username, password) => request('/admin/login', { method: 'POST', body: { username, password } }),
  get: (path) => request(`/admin${path}`, { admin: true }),
  post: (path, body) => request(`/admin${path}`, { method: 'POST', body: body ?? {}, admin: true }),
  put: (path, body) => request(`/admin${path}`, { method: 'PUT', body, admin: true }),
  del: (path) => request(`/admin${path}`, { method: 'DELETE', admin: true }),
  async download(path, filename) {
    const res = await fetch(`/api/admin${path}`, { headers: { Authorization: `Bearer ${getAdminToken()}` } });
    if (!res.ok) throw new Error('Download failed');
    const url = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement('a'), { href: url, download: filename });
    a.click();
    URL.revokeObjectURL(url);
  },
};

export const LOBS = {
  us: 'US',
  au: 'AU',
  uk: 'UK',
  host_claims: 'Host Claims',
  tier1: 'Tier 1',
  spanish: 'Spanish',
  canada_french: 'Canada (French)',
};

export const fmtDate = (iso) => (iso ? new Date(iso).toLocaleString() : '—');
