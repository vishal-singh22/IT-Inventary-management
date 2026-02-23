// ── Utilities ────────────────────────────────────────────────────────────────

// Central SVG icon library — all icons, no emoji anywhere
const SVG = {
  // Status / feedback
  check:    `<svg viewBox="0 0 24 24" width="15" height="15" stroke="currentColor" fill="none" stroke-width="2.5"><polyline points="20,6 9,17 4,12"/></svg>`,
  x:        `<svg viewBox="0 0 24 24" width="15" height="15" stroke="currentColor" fill="none" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
  info:     `<svg viewBox="0 0 24 24" width="15" height="15" stroke="currentColor" fill="none" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><circle cx="12" cy="16" r="0.5" fill="currentColor"/></svg>`,
  warn:     `<svg viewBox="0 0 24 24" width="15" height="15" stroke="currentColor" fill="none" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><circle cx="12" cy="17" r="0.5" fill="currentColor"/></svg>`,
  bolt:     `<svg viewBox="0 0 24 24" width="15" height="15" stroke="currentColor" fill="none" stroke-width="2"><polygon points="13,2 3,14 12,14 11,22 21,10 12,10"/></svg>`,

  // Actions
  plus:     `<svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" fill="none" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
  pencil:   `<svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" fill="none" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>`,
  trash:    `<svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" fill="none" stroke-width="2"><polyline points="3,6 5,6 21,6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/></svg>`,
  eye:      `<svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" fill="none" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`,
  search:   `<svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" fill="none" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`,
  download: `<svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" fill="none" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7,10 12,15 17,10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`,
  upload:   `<svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" fill="none" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17,8 12,3 7,8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>`,
  link:     `<svg viewBox="0 0 24 24" width="13" height="13" stroke="currentColor" fill="none" stroke-width="2"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`,
  back:     `<svg viewBox="0 0 24 24" width="13" height="13" stroke="currentColor" fill="none" stroke-width="2"><polyline points="9,11 4,6 9,1"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/></svg>`,
  arrowL:   `<svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" fill="none" stroke-width="2"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12,19 5,12 12,5"/></svg>`,
  arrowR:   `<svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" fill="none" stroke-width="2"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12,5 19,12 12,19"/></svg>`,
  doc:      `<svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" fill="none" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14,2 14,8 20,8"/></svg>`,
  monitor:  `<svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" fill="none" stroke-width="2"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>`,
  user:     `<svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" fill="none" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
  building: `<svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" fill="none" stroke-width="2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9,22 9,12 15,12 15,22"/></svg>`,
  badge:    `<svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" fill="none" stroke-width="2"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/><circle cx="12" cy="10" r="3"/></svg>`,
  folder:   `<svg viewBox="0 0 24 24" width="28" height="28" stroke="currentColor" fill="none" stroke-width="1.5"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>`,
  calendar: `<svg viewBox="0 0 24 24" width="13" height="13" stroke="currentColor" fill="none" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`,
  notes:    `<svg viewBox="0 0 24 24" width="13" height="13" stroke="currentColor" fill="none" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>`,
  hardware: `<svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" fill="none" stroke-width="2"><rect x="4" y="8" width="16" height="8" rx="1"/><path d="M8 8V6M16 8V6M8 16v2M16 16v2"/></svg>`,
  refresh:  `<svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" fill="none" stroke-width="2"><polyline points="23,4 23,10 17,10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>`,
  tip:      `<svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" fill="none" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><circle cx="12" cy="16" r="0.5" fill="currentColor"/></svg>`,
  pwdShow:  `<svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" fill="none" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`,
  pwdHide:  `<svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" fill="none" stroke-width="2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`,
  lock:     `<svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" fill="none" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`,
  logout:   `<svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" fill="none" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16,17 21,12 16,7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`,
};

// ── Toast ─────────────────────────────────────────────────────────────────────
function toast(msg, type = 'info') {
  const icons = { success: SVG.check, error: SVG.x, info: SVG.info, warning: SVG.warn };
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.innerHTML = `${icons[type] || SVG.info}<span>${escHtml(msg)}</span>`;
  document.getElementById('toast-container').appendChild(el);
  setTimeout(() => {
    el.style.transition = 'opacity 0.4s, transform 0.4s';
    el.style.opacity = '0'; el.style.transform = 'translateX(120%)';
    setTimeout(() => el.remove(), 400);
  }, 3500);
}

// ── HTML escape ───────────────────────────────────────────────────────────────
function escHtml(str) {
  if (!str && str !== 0) return '';
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// ── Badge helpers ─────────────────────────────────────────────────────────────
function statusBadge(status) {
  const map = { Active:'active', Damaged:'damaged', Repair:'repair', Retired:'retired' };
  return `<span class="badge badge-${map[status] || 'active'}">${escHtml(status)}</span>`;
}
function assignBadge(active) {
  return active
    ? `<span class="badge badge-assigned">${SVG.link} Active</span>`
    : `<span class="badge badge-returned">${SVG.back} Returned</span>`;
}
function lowStockBadge(avail, threshold) {
  return avail <= threshold ? `<span class="badge badge-low">${SVG.warn} Low</span>` : '';
}

// ── Date helpers ──────────────────────────────────────────────────────────────
const TODAY_STR = new Date().toISOString().split('T')[0];
const MIN_DATE  = '2010-01-01';

function formatDate(d) { return d ? d.split('T')[0] : '—'; }
function formatDateTime(d) {
  if (!d) return '—';
  const dt = new Date(d);
  return dt.toLocaleDateString() + ' ' + dt.toLocaleTimeString([], { hour:'2-digit', minute:'2-digit' });
}
// BUG-10 FIX: treat 0 as valid value, only skip null/undefined
function formatCurrency(n) {
  if (n === null || n === undefined || n === '') return '—';
  return new Intl.NumberFormat('en-IN', { style:'currency', currency:'INR', notation:'compact' }).format(Number(n));
}

// ── Toggle password (SVG-based, BUG-05 fix) ───────────────────────────────────
function togglePwd(id, btn) {
  const inp = document.getElementById(id);
  if (!inp) return;
  inp.type = inp.type === 'password' ? 'text' : 'password';
  btn.innerHTML = inp.type === 'password' ? SVG.pwdShow : SVG.pwdHide;
}

// ── Modal helpers ─────────────────────────────────────────────────────────────
function openModal(title, html, opts = {}) {
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-body').innerHTML = html;
  document.getElementById('modal-overlay').classList.remove('hidden');
  if (opts.onOpen) opts.onOpen();
}
// BUG-04 FIX: use e.target === e.currentTarget for robust overlay detection
function closeModal(e) {
  if (e && e.target !== e.currentTarget) return;
  document.getElementById('modal-overlay').classList.add('hidden');
  document.getElementById('modal-body').innerHTML = '';
}

// ── Loading button ────────────────────────────────────────────────────────────
function setLoading(btn, loading) {
  btn.querySelector('.btn-text')?.classList.toggle('hidden', loading);
  btn.querySelector('.btn-spinner')?.classList.toggle('hidden', !loading);
  btn.disabled = loading;
}

// ── BUG-06 FIX: Custom confirm dialog (replaces window.confirm) ───────────────
function confirmAction(message) {
  return new Promise(resolve => {
    // Temporarily open a confirm modal
    const prev = {
      title: document.getElementById('modal-title').textContent,
      body:  document.getElementById('modal-body').innerHTML,
      open:  !document.getElementById('modal-overlay').classList.contains('hidden'),
    };

    document.getElementById('modal-title').textContent = 'Confirm Action';
    document.getElementById('modal-body').innerHTML = `
      <p style="font-size:14px;color:var(--text);margin-bottom:20px">${escHtml(message)}</p>
      <div style="display:flex;gap:10px;justify-content:flex-end">
        <button id="confirm-cancel" class="btn btn-ghost">Cancel</button>
        <button id="confirm-ok" class="btn btn-danger">${SVG.trash} Confirm</button>
      </div>`;
    document.getElementById('modal-overlay').classList.remove('hidden');

    const cleanup = (result) => {
      if (prev.open) {
        document.getElementById('modal-title').textContent = prev.title;
        document.getElementById('modal-body').innerHTML = prev.body;
      } else {
        document.getElementById('modal-overlay').classList.add('hidden');
        document.getElementById('modal-body').innerHTML = '';
      }
      resolve(result);
    };

    document.getElementById('confirm-ok').addEventListener('click', () => cleanup(true));
    document.getElementById('confirm-cancel').addEventListener('click', () => cleanup(false));
  });
}

// ── Form validation ───────────────────────────────────────────────────────────
function validateForm(rules) {
  let valid = true;
  for (const { id, value, checks, errId } of rules) {
    const errEl = document.getElementById(errId);
    const input = document.getElementById(id);
    let msg = '';
    for (const check of checks) {
      const result = check(value);
      if (result) { msg = result; break; }
    }
    if (errEl) errEl.textContent = msg;
    if (input) input.classList.toggle('error', !!msg);
    if (msg) valid = false;
  }
  return valid;
}

// ── Validators ────────────────────────────────────────────────────────────────
const Validators = {
  required:    v => (!v || !String(v).trim()) ? 'This field is required.' : '',
  minLen: n => v => (v && v.length < n) ? `Minimum ${n} characters.` : '',
  maxLen: n => v => (v && v.length > n) ? `Maximum ${n} characters.` : '',
  email:       v => v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? 'Invalid email address.' : '',
  phone:       v => { if (!v) return ''; const d = v.replace(/[\s\-\(\)\+]/g,''); return !/^\d{7,15}$/.test(d) ? 'Phone must have 7–15 digits.' : ''; },
  positiveNum: v => (v !== '' && v !== null && Number(v) < 0) ? 'Must be a positive number.' : '',
  minYear: (y=2010) => v => { if (!v) return ''; return new Date(v).getFullYear() < y ? `Year cannot be before ${y}.` : ''; },
  notFuture:   v => { if (!v) return ''; return v > TODAY_STR ? 'Date cannot be in the future.' : ''; },
  qtyConsistency: (total, avail, assigned) => {
    if (Number(avail) + Number(assigned) > Number(total)) return `Available + Assigned cannot exceed Total (${total}).`;
    return '';
  }
};

// ── Date input builder ────────────────────────────────────────────────────────
function dateInput(id, label, required, extraAttr = '') {
  const req = required ? '<span class="required">*</span>' : '';
  return `
    <div class="form-group">
      <label for="${id}">${escHtml(label)}${req}</label>
      <input type="date" id="${id}" class="form-control" min="${MIN_DATE}" max="${TODAY_STR}" ${extraAttr} />
      <span class="field-error" id="err-${id}"></span>
    </div>`;
}

// ── Table loading / empty states ──────────────────────────────────────────────
function loadingRow(cols) {
  return `<tr><td colspan="${cols}" class="table-empty"><div class="spinner-full" style="height:80px"><div class="spinner-ring"></div> Loading…</div></td></tr>`;
}
function emptyRow(cols, msg = 'No records found.') {
  return `<tr><td colspan="${cols}" class="table-empty">${escHtml(msg)}</td></tr>`;
}

// ── Pagination ────────────────────────────────────────────────────────────────
function paginateArray(arr, page, size) {
  return arr.slice((page - 1) * size, page * size);
}
function renderPagination(containerId, total, page, size, onPage) {
  const pages = Math.ceil(total / size);
  if (pages <= 1) { document.getElementById(containerId).innerHTML = ''; return; }
  let html = `<div class="pagination">`;
  html += `<button class="btn btn-ghost btn-sm" onclick="${onPage}(${page-1})" ${page===1?'disabled':''}>‹</button>`;
  for (let i = 1; i <= pages; i++) {
    if (pages > 7 && Math.abs(i - page) > 2 && i !== 1 && i !== pages) {
      if (i === 2 || i === pages - 1) html += `<span style="color:var(--text-dim);padding:0 4px">…</span>`;
      continue;
    }
    html += `<button class="btn btn-ghost btn-sm ${i===page?'active':''}" onclick="${onPage}(${i})">${i}</button>`;
  }
  html += `<button class="btn btn-ghost btn-sm" onclick="${onPage}(${page+1})" ${page===pages?'disabled':''}>›</button>`;
  html += `<span class="page-info">${total} records</span></div>`;
  document.getElementById(containerId).innerHTML = html;
}

// ── Tabs ──────────────────────────────────────────────────────────────────────
function initTabs(containerSel) {
  document.querySelectorAll(`${containerSel} .tab-btn`).forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll(`${containerSel} .tab-btn`).forEach(b => b.classList.remove('active'));
      document.querySelectorAll(`${containerSel} .tab-panel`).forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(btn.dataset.tab)?.classList.add('active');
    });
  });
}
