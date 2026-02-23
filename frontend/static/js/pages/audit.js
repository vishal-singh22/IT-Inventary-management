// ── Audit Log Page ────────────────────────────────────────────────────────────
let _auditPage = 1, _auditTotal = 0;
const AUDIT_PER_PAGE = 50;

const ACTION_COLORS = {
  CREATE: 'badge-active', UPDATE: 'badge-assigned',
  DELETE: 'badge-damaged', ASSIGN: 'badge-repair',
  RETURN: 'badge-returned', LOGIN: 'badge-retired',
  IMPORT: 'badge-active', CHANGE_PASSWORD: 'badge-retired'
};

async function renderAudit() {
  const content = document.getElementById('page-content');
  content.innerHTML = `
    <div class="page-header">
      <h3>Audit Log</h3>
      <span class="text-muted" style="font-size:12px">Full trail of all admin actions</span>
    </div>
    <div class="section-toolbar">
      <div class="form-group">
        <label>Table</label>
        <select id="audit-table" class="form-control" onchange="loadAudit(1)">
          <option value="">All Tables</option>
          <option>hardware</option><option>vendors</option>
          <option>assignments</option><option>users</option>
        </select>
      </div>
      <div class="form-group">
        <label>Action</label>
        <select id="audit-action" class="form-control" onchange="loadAudit(1)">
          <option value="">All Actions</option>
          <option>CREATE</option><option>UPDATE</option><option>DELETE</option>
          <option>ASSIGN</option><option>RETURN</option><option>LOGIN</option><option>IMPORT</option>
        </select>
      </div>
      <div class="form-group" style="flex:2">
        <label>Username</label>
        <input id="audit-user" class="form-control" placeholder="Filter by username…" oninput="loadAudit(1)" />
      </div>
    </div>
    <div class="table-wrap">
      <table>
        <thead><tr><th>Timestamp</th><th>User</th><th>Action</th><th>Table</th><th>Record ID</th><th>IP Address</th><th>Details</th></tr></thead>
        <tbody id="audit-tbody">${loadingRow(7)}</tbody>
      </table>
    </div>
    <div id="audit-pagination"></div>`;

  await loadAudit(1);
}

async function loadAudit(page = 1) {
  _auditPage = page;
  const params = { limit: AUDIT_PER_PAGE, offset: (page - 1) * AUDIT_PER_PAGE };
  const t = document.getElementById('audit-table')?.value;
  const a = document.getElementById('audit-action')?.value;
  const u = document.getElementById('audit-user')?.value;
  if (t) params.table_name = t;
  if (a) params.action = a;
  if (u) params.username = u;

  const tbody = document.getElementById('audit-tbody');
  tbody.innerHTML = loadingRow(7);

  try {
    const res = await api.get('/audit-logs', params);
    _auditTotal = res.total || 0;
    _renderAuditRows(res.items || []);
    renderPagination('audit-pagination', _auditTotal, _auditPage, AUDIT_PER_PAGE, 'loadAudit');
  } catch(e) {
    tbody.innerHTML = emptyRow(7, e.message);
  }
}

function _renderAuditRows(items) {
  const tbody = document.getElementById('audit-tbody');
  if (!items.length) { tbody.innerHTML = emptyRow(7, 'No audit records found.'); return; }

  tbody.innerHTML = items.map(log => {
    const cls = ACTION_COLORS[log.action] || 'badge-returned';
    const hasDetail = log.old_values || log.new_values;
    return `<tr>
      <td style="white-space:nowrap;font-size:12px;font-family:var(--font-mono)">${formatDateTime(log.created_at)}</td>
      <td><strong>${escHtml(log.username)}</strong></td>
      <td><span class="badge ${cls}">${escHtml(log.action)}</span></td>
      <td style="font-size:12px;font-family:var(--font-mono)">${escHtml(log.table_name)}</td>
      <td style="font-family:var(--font-mono)">${log.record_id ?? '—'}</td>
      <td style="font-size:12px;color:var(--text-muted)">${escHtml(log.ip_address||'—')}</td>
      <td>${hasDetail
        ? `<button class="btn btn-ghost btn-sm view-audit-btn" data-id="${log.id}" aria-label="View audit detail">${SVG.search} View</button>`
        : '—'}</td>
    </tr>`;
  }).join('');

  tbody.querySelectorAll('.view-audit-btn').forEach(btn => {
    btn.addEventListener('click', () => viewAuditDetail(Number(btn.dataset.id), items));
  });
}

function viewAuditDetail(id, items) {
  const log = items.find(l => l.id === id);
  if (!log) return;

  // BUG-01 FIX: use new CSS vars (--surface2, --text, --text-muted, --text-dim, --border)
  const fmtJson = obj => {
    if (!obj) return '<em class="text-muted">—</em>';
    try {
      const parsed = typeof obj === 'string' ? JSON.parse(obj) : obj;
      return `<pre style="background:var(--surface2);padding:12px;border-radius:6px;font-size:12px;overflow-x:auto;color:var(--text)">${escHtml(JSON.stringify(parsed, null, 2))}</pre>`;
    } catch { return escHtml(String(obj)); }
  };

  // BUG-11: no emoji in modal title
  openModal(`Audit Detail #${log.id}`, `
    <div style="margin-bottom:12px;display:flex;align-items:center;gap:6px;flex-wrap:wrap">
      <span class="badge ${ACTION_COLORS[log.action]||''}">${escHtml(log.action)}</span>
      <span style="color:var(--text-muted)">on</span> <strong>${escHtml(log.table_name)}</strong>
      <span style="color:var(--text-muted)">(ID: ${log.record_id || '—'})</span>
      <span style="color:var(--text-muted)">by</span> <strong>${escHtml(log.username)}</strong>
      <span style="color:var(--text-muted)">at</span> <span style="font-family:var(--font-mono);font-size:12px">${formatDateTime(log.created_at)}</span>
    </div>
    <div style="font-size:12px;color:var(--text-dim);margin-bottom:16px;font-family:var(--font-mono)">
      IP: ${escHtml(log.ip_address||'—')} &nbsp;|&nbsp; UA: ${escHtml((log.user_agent||'').substring(0,80))}
    </div>
    <div style="font-size:11px;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:.7px;margin-bottom:6px">Before</div>
    ${fmtJson(log.old_values)}
    <div style="font-size:11px;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:.7px;margin:12px 0 6px">After</div>
    ${fmtJson(log.new_values)}
  `);
}
