// ── API Client ────────────────────────────────────────────────────────────────
// QA #24: token in localStorage is a known XSS risk — httpOnly cookie is ideal
// for production, but requires backend cookie support. Documented here.
const API_BASE = '/api';

const api = {
  _token: () => localStorage.getItem('token'),

  _headers(extra = {}) {
    const h = { 'Content-Type': 'application/json' };
    const t = this._token();
    if (t) h['Authorization'] = `Bearer ${t}`;
    return { ...h, ...extra };
  },

  async _request(method, endpoint, body = null, opts = {}) {
    const options = { method, headers: this._headers(opts.headers || {}) };
    if (body !== null) options.body = JSON.stringify(body);

    let res;
    try {
      res = await fetch(`${API_BASE}${endpoint}`, options);
    } catch (e) {
      throw new Error('Network error: Cannot reach the server. Is the backend running?');
    }

    if (res.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.reload();
      return;
    }

    // QA #4: viewer gets 403 on audit logs — surface clearly
    if (res.status === 403) {
      throw new Error('Access denied. Admin role required.');
    }

    if (res.status === 429) {
      throw new Error('Too many login attempts. Please wait 60 seconds and try again.');
    }

    const text = await res.text();
    let data;
    try { data = JSON.parse(text); } catch { data = { detail: text || 'Unknown error' }; }

    if (!res.ok) {
      const msg = data?.detail || `Server error (${res.status})`;
      throw new Error(Array.isArray(msg) ? msg.map(e => e.msg || JSON.stringify(e)).join('; ') : msg);
    }
    return data;
  },

  get:    (ep, params) => { const url = params ? `${ep}?${new URLSearchParams(params)}` : ep; return api._request('GET', url); },
  post:   (ep, body)   => api._request('POST', ep, body),
  put:    (ep, body)   => api._request('PUT', ep, body),
  delete: (ep)         => api._request('DELETE', ep),

  // Multipart file upload (for import)
  async upload(endpoint, formData) {
    const res = await fetch(`${API_BASE}${endpoint}`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${api._token()}` },
      body: formData,
    });
    if (res.status === 401) { localStorage.removeItem('token'); window.location.reload(); return; }
    const text = await res.text();
    let data;
    try { data = JSON.parse(text); } catch { data = { detail: text || 'Unknown error' }; }
    if (!res.ok) {
      const msg = data?.detail || `Upload failed (${res.status})`;
      throw new Error(Array.isArray(msg) ? msg.map(e => e.msg || JSON.stringify(e)).join('; ') : msg);
    }
    return data;
  },

  async download(endpoint, filename) {
    const res = await fetch(`${API_BASE}${endpoint}`, {
      headers: { 'Authorization': `Bearer ${this._token()}` }
    });
    if (!res.ok) throw new Error('Download failed');
    const blob = await res.blob();
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
  }
};
