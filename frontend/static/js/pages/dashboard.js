// ── Dashboard Page ────────────────────────────────────────────────────────────

const METRIC_ICONS = {
  hardware: `<svg viewBox="0 0 24 24"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>`,
  units:    `<svg viewBox="0 0 24 24"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/><line x1="12" y1="12" x2="12" y2="17"/><line x1="9.5" y1="14.5" x2="14.5" y2="14.5"/></svg>`,
  avail:    `<svg viewBox="0 0 24 24"><polyline points="20,6 9,17 4,12"/></svg>`,
  assigned: `<svg viewBox="0 0 24 24"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
  vendors:  `<svg viewBox="0 0 24 24"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9,22 9,12 15,12 15,22"/></svg>`,
  value:    `<svg viewBox="0 0 24 24"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>`,
};

async function renderDashboard() {
  const content = document.getElementById('page-content');
  content.innerHTML = `<div class="spinner-full"><div class="spinner-ring"></div> Loading…</div>`;

  let data;
  try { data = await api.get('/dashboard'); }
  catch (e) {
    content.innerHTML = `<div class="alert alert-danger">${SVG.x} ${escHtml(e.message)}</div>`;
    return;
  }

  const avPct = data.total_quantity > 0 ? Math.round(data.available_quantity / data.total_quantity * 100) : 0;
  const asPct = data.total_quantity > 0 ? Math.round(data.assigned_quantity  / data.total_quantity * 100) : 0;

  content.innerHTML = `
    <div class="metrics-grid">
      ${metricCard(METRIC_ICONS.hardware, 'Hardware Types', data.total_hardware_items,             'blue')}
      ${metricCard(METRIC_ICONS.units,    'Total Units',    data.total_quantity,                    'blue')}
      ${metricCard(METRIC_ICONS.avail,    'Available',      data.available_quantity,                'green')}
      ${metricCard(METRIC_ICONS.assigned, 'Assigned',       data.assigned_quantity,                 'orange')}
      ${metricCard(METRIC_ICONS.vendors,  'Vendors',        data.total_vendors,                     'cyan')}
      ${metricCard(METRIC_ICONS.value,    'Asset Value',    formatCurrency(data.total_asset_value), 'purple')}
    </div>

    ${data.low_stock_items.length ? `
      <div class="alert alert-warning" style="margin-bottom:20px">
        ${SVG.warn} <strong>${data.low_stock_items.length} item(s)</strong> are at or below low-stock threshold.
      </div>
      <div class="card" style="margin-bottom:20px">
        <div class="card-header">
          <div class="card-title">${SVG.bolt} Low Stock Items</div>
        </div>
        ${data.low_stock_items.map(i => `
          <div class="low-stock-item">
            <div>
              <div class="low-stock-name">${escHtml(i.name)}</div>
              <div class="low-stock-meta">${escHtml(i.category)}</div>
            </div>
            <div style="text-align:right">
              <div class="low-stock-qty">${i.quantity_available}</div>
              <div class="low-stock-meta">threshold: ${i.low_stock_threshold}</div>
            </div>
          </div>`).join('')}
      </div>` : ''}

    <div class="dash-grid">
      <div class="card">
        <div class="card-header"><div class="card-title">Utilisation</div></div>
        <div style="padding:18px;display:flex;flex-direction:column;gap:18px">
          <div>
            <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:7px">
              <span style="color:var(--text-muted)">Available</span>
              <span style="color:var(--green);font-weight:700;font-family:var(--font-mono)">${avPct}%</span>
            </div>
            <div class="progress"><div class="progress-bar green" style="width:${avPct}%"></div></div>
          </div>
          <div>
            <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:7px">
              <span style="color:var(--text-muted)">Assigned</span>
              <span style="color:var(--amber);font-weight:700;font-family:var(--font-mono)">${asPct}%</span>
            </div>
            <div class="progress"><div class="progress-bar orange" style="width:${asPct}%"></div></div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><div class="card-title">By Status</div></div>
        <div style="padding:8px 18px">
          ${data.by_status.map(s => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:9px 0;border-bottom:1px solid var(--border)">
              <span>${statusBadge(s.status)}</span>
              <span style="font-weight:700;font-family:var(--font-mono)">${s.count}</span>
            </div>`).join('') || `<div class="text-muted" style="padding:12px 0;font-size:13px">No data</div>`}
        </div>
      </div>

      <div class="card full">
        <div class="card-header"><div class="card-title">By Category</div></div>
        <div class="table-wrap" style="border:none;border-radius:0">
          <table>
            <thead><tr><th>Category</th><th>Item Types</th><th>Total Units</th><th>Available</th></tr></thead>
            <tbody>
              ${data.by_category.map(c => `<tr>
                <td style="font-weight:500">${escHtml(c.category)}</td>
                <td style="font-family:var(--font-mono)">${c.item_types}</td>
                <td style="font-family:var(--font-mono)">${c.total_units}</td>
                <td style="font-family:var(--font-mono);color:var(--green)">${c.available_units}</td>
              </tr>`).join('') || emptyRow(4)}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card full">
        <div class="card-header"><div class="card-title">Recent Assignments</div></div>
        <div class="table-wrap" style="border:none;border-radius:0">
          <table>
            <thead><tr><th>Employee</th><th>Hardware</th><th>Category</th><th>Department</th><th>Date</th><th>Status</th></tr></thead>
            <tbody>
              ${data.recent_assignments.map(a => `<tr>
                <td style="font-weight:500">${escHtml(a.employee_name)}</td>
                <td>${escHtml(a.hardware_name||'—')}</td>
                <td>${escHtml(a.category||'—')}</td>
                <td>${escHtml(a.department||'—')}</td>
                <td style="font-family:var(--font-mono);font-size:12px;color:var(--text-muted)">${formatDate(a.assigned_date)}</td>
                <td>${assignBadge(a.is_active)}</td>
              </tr>`).join('') || emptyRow(6)}
            </tbody>
          </table>
        </div>
      </div>
    </div>`;
}

function metricCard(icon, label, value, color) {
  return `
    <div class="metric-card ${color}">
      <div class="metric-icon">${icon}</div>
      <div class="metric-value">${escHtml(String(value))}</div>
      <div class="metric-label">${escHtml(label)}</div>
    </div>`;
}
