// ── Hardware Page ─────────────────────────────────────────────────────────────
let _hwAll = [], _hwPage = 1;
const HW_PER_PAGE = 15;

const CATEGORIES = ['Laptop','Desktop','Router','Switch','Monitor','Keyboard','Mouse',
                    'Printer','Server','UPS','Projector','Tablet','Phone','Headset','Cable','Other'];
const STATUSES   = ['Active','Damaged','Repair','Retired'];

async function renderHardware() {
  const content = document.getElementById('page-content');
  content.innerHTML = `
    <div class="page-header">
      <h3>Hardware Inventory</h3>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-ghost btn-sm" onclick="exportHwCSV()" aria-label="Export CSV">${SVG.download} Export CSV</button>
        <button class="btn btn-ghost btn-sm" onclick="openImportWizard()" aria-label="Import CSV or XLSX">${SVG.upload} Import</button>
        <button class="btn btn-primary" onclick="openHardwareForm()" aria-label="Add new hardware">${SVG.plus} Add Hardware</button>
      </div>
    </div>

    <div class="section-toolbar">
      <div class="form-group" style="flex:2">
        <label>Search</label>
        <input id="hw-search" class="form-control" placeholder="Name, model, serial, vendor…" oninput="filterHardware()" />
      </div>
      <div class="form-group">
        <label>Category</label>
        <select id="hw-cat" class="form-control" onchange="filterHardware()">
          <option value="">All Categories</option>
          ${CATEGORIES.map(c => `<option>${escHtml(c)}</option>`).join('')}
        </select>
      </div>
      <div class="form-group">
        <label>Status</label>
        <select id="hw-status" class="form-control" onchange="filterHardware()">
          <option value="">All Statuses</option>
          ${STATUSES.map(s => `<option>${escHtml(s)}</option>`).join('')}
        </select>
      </div>
      <div class="form-group" style="flex:0">
        <label>&nbsp;</label>
        <label style="display:flex;align-items:center;gap:6px;height:38px;cursor:pointer">
          <input type="checkbox" id="hw-low" onchange="filterHardware()" />
          <span style="font-size:13px">Low stock only</span>
        </label>
      </div>
    </div>

    <div class="table-wrap">
      <table>
        <thead><tr>
          <th>Name</th><th>Category</th><th>Vendor</th><th>Model</th>
          <th>Serial</th><th>Available</th><th>Assigned</th><th>Total</th>
          <th>Price</th><th>Status</th><th>Actions</th>
        </tr></thead>
        <tbody id="hw-tbody">${loadingRow(11)}</tbody>
      </table>
    </div>
    <div id="hw-pagination"></div>`;

  await loadHardware();
}

async function loadHardware() {
  try {
    _hwAll = await api.get('/hardware/');
    renderHwTable();
  } catch(e) {
    document.getElementById('hw-tbody').innerHTML = emptyRow(11, e.message);
  }
}

function filterHardware() { _hwPage = 1; renderHwTable(); }

function renderHwTable() {
  const search  = (document.getElementById('hw-search')?.value || '').toLowerCase();
  const cat     = document.getElementById('hw-cat')?.value    || '';
  const status  = document.getElementById('hw-status')?.value || '';
  const lowOnly = document.getElementById('hw-low')?.checked  || false;

  const data = _hwAll.filter(h => {
    if (cat    && h.category !== cat)   return false;
    if (status && h.status   !== status) return false;
    if (lowOnly && h.quantity_available > h.low_stock_threshold) return false;
    if (search) {
      const hay = [h.name, h.model, h.serial_number, h.vendor_name].join(' ').toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  const page  = paginateArray(data, _hwPage, HW_PER_PAGE);
  const tbody = document.getElementById('hw-tbody');
  if (!page.length) { tbody.innerHTML = emptyRow(11, 'No hardware items match the filters.'); return; }

  tbody.innerHTML = page.map(h => `
    <tr>
      <td><strong>${escHtml(h.name)}</strong>${lowStockBadge(h.quantity_available, h.low_stock_threshold)}</td>
      <td>${escHtml(h.category)}</td>
      <td>${escHtml(h.vendor_name || '—')}</td>
      <td>${escHtml(h.model || '—')}</td>
      <td style="font-family:var(--font-mono);font-size:12px">${escHtml(h.serial_number || '—')}</td>
      <td><span class="${h.quantity_available <= h.low_stock_threshold ? 'text-warning' : 'text-success'}" style="font-weight:700;font-family:var(--font-mono)">${h.quantity_available}</span></td>
      <td style="font-family:var(--font-mono)">${h.quantity_assigned}</td>
      <td style="font-family:var(--font-mono)">${h.quantity_total}</td>
      <td>${formatCurrency(h.purchase_price)}</td>
      <td>${statusBadge(h.status)}</td>
      <td><div class="actions-cell">
        <button class="btn btn-ghost btn-sm" data-action="view" data-id="${h.id}" aria-label="View ${escHtml(h.name)}">${SVG.eye} View</button>
        <button class="btn btn-ghost btn-sm" data-action="edit" data-id="${h.id}" aria-label="Edit ${escHtml(h.name)}">${SVG.pencil}</button>
        <button class="btn btn-danger btn-sm" data-action="delete" data-id="${h.id}" data-name="${escHtml(h.name)}" aria-label="Delete ${escHtml(h.name)}">${SVG.trash}</button>
      </div></td>
    </tr>`).join('');

  // BUG-07 VERIFIED: data-* + addEventListener pattern — no inline JS with user data
  tbody.querySelectorAll('button[data-action]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id   = Number(btn.dataset.id);
      const name = btn.dataset.name || '';
      if (btn.dataset.action === 'view')   viewHardware(id);
      if (btn.dataset.action === 'edit')   openHardwareForm(id);
      if (btn.dataset.action === 'delete') deleteHardware(id, name);
    });
  });

  renderPagination('hw-pagination', data.length, _hwPage, HW_PER_PAGE, 'hwGoPage');
}

function hwGoPage(p) { _hwPage = p; renderHwTable(); }

async function exportHwCSV() {
  try { await api.download('/hardware/export/csv', 'it_inventory.csv'); toast('CSV downloaded!', 'success'); }
  catch(e) { toast(e.message, 'error'); }
}

// ── View Details ──────────────────────────────────────────────────────────────
async function viewHardware(id) {
  let h;
  try { h = await api.get(`/hardware/${id}`); } catch(e) { toast(e.message,'error'); return; }

  // BUG-01 FIX: use new CSS vars (--text-dim not --c-text-dim etc.)
  openModal(escHtml(h.name), `
    <div class="form-row cols-2">
      <div><div class="text-muted" style="font-size:11px;text-transform:uppercase;letter-spacing:.5px">Category</div><div style="margin-top:3px">${escHtml(h.category)}</div></div>
      <div><div class="text-muted" style="font-size:11px;text-transform:uppercase;letter-spacing:.5px">Status</div><div style="margin-top:3px">${statusBadge(h.status)}</div></div>
      <div><div class="text-muted" style="font-size:11px;text-transform:uppercase;letter-spacing:.5px">Vendor</div><div style="margin-top:3px">${escHtml(h.vendor_name||'—')}</div></div>
      <div><div class="text-muted" style="font-size:11px;text-transform:uppercase;letter-spacing:.5px">Model</div><div style="margin-top:3px">${escHtml(h.model||'—')}</div></div>
      <div><div class="text-muted" style="font-size:11px;text-transform:uppercase;letter-spacing:.5px">Serial Number</div><div style="margin-top:3px;font-family:var(--font-mono);font-size:12px">${escHtml(h.serial_number||'—')}</div></div>
      <div><div class="text-muted" style="font-size:11px;text-transform:uppercase;letter-spacing:.5px">Purchase Price</div><div style="margin-top:3px">${formatCurrency(h.purchase_price)}</div></div>
      <div><div class="text-muted" style="font-size:11px;text-transform:uppercase;letter-spacing:.5px">Purchase Date</div><div style="margin-top:3px">${formatDate(h.purchase_date)}</div></div>
      <div><div class="text-muted" style="font-size:11px;text-transform:uppercase;letter-spacing:.5px">Warranty Expiry</div><div style="margin-top:3px">${formatDate(h.warranty_expiry)}</div></div>
      <div><div class="text-muted" style="font-size:11px;text-transform:uppercase;letter-spacing:.5px">Total Qty</div><div style="margin-top:3px;font-family:var(--font-mono)">${h.quantity_total}</div></div>
      <div><div class="text-muted" style="font-size:11px;text-transform:uppercase;letter-spacing:.5px">Available</div><div style="margin-top:3px;color:var(--green);font-family:var(--font-mono);font-weight:700">${h.quantity_available}</div></div>
      <div><div class="text-muted" style="font-size:11px;text-transform:uppercase;letter-spacing:.5px">Assigned</div><div style="margin-top:3px;color:var(--amber);font-family:var(--font-mono);font-weight:700">${h.quantity_assigned}</div></div>
      <div><div class="text-muted" style="font-size:11px;text-transform:uppercase;letter-spacing:.5px">Low Stock Alert At</div><div style="margin-top:3px;font-family:var(--font-mono)">${h.low_stock_threshold}</div></div>
    </div>
    ${h.notes ? `<hr class="divider"><div class="text-muted" style="font-size:11px;margin-bottom:4px;text-transform:uppercase;letter-spacing:.5px">Notes</div><div style="font-size:13px">${escHtml(h.notes)}</div>` : ''}
    <hr class="divider">
    <div style="font-size:11px;color:var(--text-dim)">Created: ${formatDateTime(h.created_at)} · Updated: ${formatDateTime(h.updated_at)}</div>
  `);
}

// ── Add / Edit Form ───────────────────────────────────────────────────────────
async function openHardwareForm(id = null) {
  let vendors = [], hw = null;
  try {
    vendors = await api.get('/vendors/');
    if (id) hw = await api.get(`/hardware/${id}`);
  } catch(e) { toast(e.message, 'error'); return; }

  const title = id ? 'Edit Hardware' : 'Add Hardware';
  const v = hw || {};

  openModal(title, `
    <form id="hw-form" novalidate>
      <div class="form-row cols-2">
        <div class="form-group">
          <label>Hardware Name <span class="required">*</span></label>
          <input id="hf-name" class="form-control" value="${escHtml(v.name||'')}" placeholder="e.g. Dell XPS 15" maxlength="300" />
          <span class="field-error" id="err-hf-name"></span>
        </div>
        <div class="form-group">
          <label>Category <span class="required">*</span></label>
          <select id="hf-cat" class="form-control">
            ${CATEGORIES.map(c => `<option ${c===v.category?'selected':''}>${escHtml(c)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label>Vendor</label>
          <select id="hf-vendor" class="form-control">
            <option value="">— None —</option>
            ${vendors.map(vn => `<option value="${vn.id}" ${vn.id===v.vendor_id?'selected':''}>${escHtml(vn.name)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label>Status <span class="required">*</span></label>
          <select id="hf-status" class="form-control">
            ${STATUSES.map(s => `<option ${s===v.status?'selected':''}>${escHtml(s)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label>Model</label>
          <input id="hf-model" class="form-control" value="${escHtml(v.model||'')}" placeholder="e.g. XPS 15 9530" maxlength="200" />
        </div>
        <div class="form-group">
          <label>Serial Number</label>
          <input id="hf-serial" class="form-control" value="${escHtml(v.serial_number||'')}" placeholder="Unique identifier" maxlength="200" />
        </div>
        <div class="form-group">
          <label>Purchase Price</label>
          <input id="hf-price" class="form-control" type="number" min="0" step="0.01" value="${v.purchase_price!=null?v.purchase_price:''}" placeholder="0.00" />
          <span class="field-error" id="err-hf-price"></span>
        </div>
        <div class="form-group">
          <label>Purchase Date</label>
          <input id="hf-pdate" class="form-control" type="date" min="${MIN_DATE}" max="${TODAY_STR}" value="${v.purchase_date||''}" />
          <span class="field-error" id="err-hf-pdate"></span>
        </div>
        <div class="form-group">
          <label>Warranty Expiry</label>
          <input id="hf-wdate" class="form-control" type="date" min="${MIN_DATE}" value="${v.warranty_expiry||''}" />
          <span class="field-error" id="err-hf-wdate"></span>
        </div>
        <div class="form-group">
          <label>Low Stock Alert Threshold <span class="required">*</span></label>
          <input id="hf-threshold" class="form-control" type="number" min="1" value="${v.low_stock_threshold||2}" />
          <span class="field-error" id="err-hf-threshold"></span>
        </div>
      </div>
      <div class="form-row cols-3">
        <div class="form-group">
          <label>Total Quantity <span class="required">*</span></label>
          <input id="hf-total" class="form-control" type="number" min="1" value="${v.quantity_total||1}" oninput="syncQtyFields()" />
          <span class="field-error" id="err-hf-total"></span>
        </div>
        <div class="form-group">
          <label>Available Qty <span class="required">*</span></label>
          <input id="hf-avail" class="form-control" type="number" min="0" value="${v.quantity_available!=null?v.quantity_available:1}" oninput="syncQtyFields()" />
          <span class="field-error" id="err-hf-avail"></span>
        </div>
        <div class="form-group">
          <label>Assigned Qty</label>
          <input id="hf-assigned" class="form-control" type="number" min="0" value="${v.quantity_assigned||0}" oninput="syncQtyFields()" />
          <span class="field-error" id="err-hf-assigned"></span>
        </div>
      </div>
      <span class="field-error" id="err-hf-qty" style="display:block;margin-top:-8px;margin-bottom:12px"></span>
      <div class="form-group">
        <label>Notes</label>
        <textarea id="hf-notes" class="form-control" rows="3" maxlength="2000" placeholder="Optional notes…">${escHtml(v.notes||'')}</textarea>
      </div>
      <div id="hf-error" class="form-error hidden"></div>
      <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:8px">
        <button type="button" class="btn btn-ghost" onclick="closeModal()">Cancel</button>
        <button type="submit" id="hf-submit" class="btn btn-primary">
          <span class="btn-text">${id ? 'Update' : 'Add Hardware'}</span>
          <span class="btn-spinner hidden">&#8635;</span>
        </button>
      </div>
    </form>`, {
    onOpen: () => {
      document.getElementById('hw-form').addEventListener('submit', e => { e.preventDefault(); submitHardwareForm(id); });
    }
  });
}

function syncQtyFields() {
  const total    = Number(document.getElementById('hf-total')?.value)    || 0;
  const avail    = Number(document.getElementById('hf-avail')?.value)    || 0;
  const assigned = Number(document.getElementById('hf-assigned')?.value) || 0;
  const errEl    = document.getElementById('err-hf-qty');
  if (errEl) errEl.textContent = avail + assigned > total
    ? `Available (${avail}) + Assigned (${assigned}) exceeds Total (${total}).` : '';
}

async function submitHardwareForm(id) {
  const name    = document.getElementById('hf-name').value.trim();
  const price   = document.getElementById('hf-price').value;
  const pdate   = document.getElementById('hf-pdate').value;
  const wdate   = document.getElementById('hf-wdate').value;
  const total   = Number(document.getElementById('hf-total').value);
  const avail   = Number(document.getElementById('hf-avail').value);
  const assigned= Number(document.getElementById('hf-assigned').value);
  const thresh  = Number(document.getElementById('hf-threshold').value);

  const ok = validateForm([
    { id:'hf-name',      value:name,   errId:'err-hf-name',      checks:[Validators.required, Validators.minLen(2), Validators.maxLen(300)] },
    { id:'hf-price',     value:price,  errId:'err-hf-price',     checks:[Validators.positiveNum] },
    { id:'hf-pdate',     value:pdate,  errId:'err-hf-pdate',     checks:[Validators.minYear(2010), Validators.notFuture] },
    { id:'hf-total',     value:total,  errId:'err-hf-total',     checks:[v => v < 1 ? 'Total must be at least 1.' : ''] },
    { id:'hf-avail',     value:avail,  errId:'err-hf-avail',     checks:[v => v < 0 ? 'Cannot be negative.' : ''] },
    { id:'hf-threshold', value:thresh, errId:'err-hf-threshold', checks:[v => v < 1 ? 'Must be at least 1.' : ''] },
  ]);

  const qtyErr = document.getElementById('err-hf-qty');
  const qtyMsg = Validators.qtyConsistency(total, avail, assigned);
  if (qtyErr) qtyErr.textContent = qtyMsg;
  if (!ok || qtyMsg) return;

  if (pdate && wdate && wdate <= pdate) {
    const wEl = document.getElementById('err-hf-wdate');
    if (wEl) wEl.textContent = 'Warranty expiry must be after purchase date.';
    return;
  }

  const payload = {
    name,
    category:        document.getElementById('hf-cat').value,
    vendor_id:       document.getElementById('hf-vendor').value ? Number(document.getElementById('hf-vendor').value) : null,
    status:          document.getElementById('hf-status').value,
    model:           document.getElementById('hf-model').value.trim()  || null,
    serial_number:   document.getElementById('hf-serial').value.trim() || null,
    purchase_price:  price !== '' ? Number(price) : null,
    purchase_date:   pdate || null,
    warranty_expiry: wdate || null,
    quantity_total: total, quantity_available: avail, quantity_assigned: assigned,
    low_stock_threshold: thresh,
    notes: document.getElementById('hf-notes').value.trim() || null,
  };

  const btn = document.getElementById('hf-submit');
  const errEl = document.getElementById('hf-error');
  setLoading(btn, true); errEl.classList.add('hidden');

  try {
    if (id) await api.put(`/hardware/${id}`, payload);
    else    await api.post('/hardware/', payload);
    closeModal();
    toast(id ? 'Hardware updated!' : 'Hardware added!', 'success');
    await loadHardware();
  } catch(e) {
    errEl.textContent = e.message;
    errEl.classList.remove('hidden');
  } finally {
    setLoading(btn, false);
  }
}

// BUG-06: await confirmAction (now async)
async function deleteHardware(id, name) {
  if (!await confirmAction(`Delete "${name}"? This cannot be undone.`)) return;
  try {
    await api.delete(`/hardware/${id}`);
    toast('Hardware deleted.', 'success');
    _hwAll = _hwAll.filter(h => h.id !== id);
    renderHwTable();
  } catch(e) { toast(e.message, 'error'); }
}

// ═══════════════════════════════════════════════════════════════════════════
// ── Import Wizard ──────────────────────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════════════════
async function openImportWizard() {
  let schema;
  try { schema = await api.get('/hardware/import/schema'); }
  catch(e) { toast(e.message, 'error'); return; }

  const cats  = schema.allowed_categories.join(', ');
  const stats = schema.allowed_statuses.join(', ');
  const notes = (schema.notes || []).map(n => `<li>${escHtml(n)}</li>`).join('');

  // BUG-01 FIX: all CSS vars use new naming (--surface2, --text-muted, --border, --accent etc.)
  openModal('Import Hardware — CSV / XLSX', `
    <div style="max-height:75vh;overflow-y:auto">

    <!-- Step 1: Format Guide -->
    <div id="import-step1">
      <div class="alert alert-info" style="margin-bottom:16px">
        ${SVG.info} <strong>Required File Format</strong> — Your file must contain a header row. Column names are case-insensitive.
      </div>

      <div style="margin-bottom:14px">
        <div style="font-size:11px;font-weight:700;color:var(--text-muted);margin-bottom:6px;text-transform:uppercase;letter-spacing:.7px">Required Columns</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          ${schema.required_columns.map(c =>
            `<span style="background:var(--red-bg);color:var(--red);padding:3px 10px;border-radius:12px;font-family:var(--font-mono);font-size:12px">${escHtml(c)}</span>`
          ).join('')}
        </div>
      </div>

      <div style="margin-bottom:14px">
        <div style="font-size:11px;font-weight:700;color:var(--text-muted);margin-bottom:6px;text-transform:uppercase;letter-spacing:.7px">Optional Columns</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          ${schema.optional_columns.map(c =>
            `<span style="background:var(--surface2);color:var(--text-muted);padding:3px 10px;border-radius:12px;font-family:var(--font-mono);font-size:12px">${escHtml(c)}</span>`
          ).join('')}
        </div>
      </div>

      <div style="margin-bottom:14px">
        <div style="font-size:11px;font-weight:700;color:var(--text-muted);margin-bottom:6px;text-transform:uppercase;letter-spacing:.7px">Allowed Values</div>
        <table style="font-size:12px;width:100%;border-collapse:collapse">
          <tr style="border-bottom:1px solid var(--border)">
            <td style="padding:6px 8px;color:var(--text-muted);width:140px">category</td>
            <td style="padding:6px 8px;color:var(--text);font-family:var(--font-mono)">${escHtml(cats)}</td>
          </tr>
          <tr style="border-bottom:1px solid var(--border)">
            <td style="padding:6px 8px;color:var(--text-muted)">status</td>
            <td style="padding:6px 8px;color:var(--text);font-family:var(--font-mono)">${escHtml(stats)}</td>
          </tr>
          <tr style="border-bottom:1px solid var(--border)">
            <td style="padding:6px 8px;color:var(--text-muted)">date fields</td>
            <td style="padding:6px 8px;color:var(--text);font-family:var(--font-mono)">${escHtml(schema.date_format)}</td>
          </tr>
          <tr>
            <td style="padding:6px 8px;color:var(--text-muted)">vendor_name</td>
            <td style="padding:6px 8px;color:var(--text)">${
              schema.existing_vendors && schema.existing_vendors.length
                ? '<div style="font-size:11px;color:var(--text-dim);margin-bottom:4px">Must match one of these vendors (case-insensitive):</div>' +
                  '<div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:4px">' +
                  schema.existing_vendors.map(v =>
                    '<span style="background:var(--surface2);color:var(--text);padding:2px 8px;border-radius:10px;font-family:var(--font-mono);font-size:11px">' + escHtml(v.name) + '</span>'
                  ).join('') + '</div>'
                : `<span style="color:var(--amber)">${SVG.warn} No vendors yet — add them in Vendors page first, or leave blank.</span>`
            }</td>
          </tr>
        </table>
      </div>

      <div style="background:var(--green-bg);border:1px solid rgba(52,211,153,0.2);border-radius:8px;padding:12px;margin-bottom:14px;font-size:12px">
        <div style="font-weight:700;color:var(--green);margin-bottom:6px;display:flex;align-items:center;gap:6px">${SVG.refresh} Smart Upsert Behaviour</div>
        <div style="color:var(--text-muted);line-height:1.7">${escHtml(schema.upsert_behaviour || '')}</div>
      </div>

      <div style="margin-bottom:16px">
        <div style="font-size:11px;font-weight:700;color:var(--text-muted);margin-bottom:6px;text-transform:uppercase;letter-spacing:.7px">Rules</div>
        <ul style="font-size:12px;color:var(--text-muted);margin:0;padding-left:18px;line-height:1.8">${notes}</ul>
      </div>

      <div style="background:var(--accent-bg);border:1px solid rgba(79,142,247,0.2);border-radius:8px;padding:12px;margin-bottom:16px;font-size:12px">
        <div style="display:flex;align-items:center;gap:6px;color:var(--accent);font-weight:600;margin-bottom:6px">${SVG.tip} Tip</div>
        Download our pre-formatted template to get started quickly.
        <br><a id="tmpl-link" href="#" style="color:var(--accent);font-weight:600;display:inline-flex;align-items:center;gap:4px;margin-top:6px"
               onclick="downloadImportTemplate(event)">${SVG.download} Download CSV Template</a>
      </div>

      <div style="display:flex;justify-content:flex-end">
        <button class="btn btn-primary" onclick="document.getElementById('import-step1').style.display='none';document.getElementById('import-step2').style.display='block'">
          Next: Choose File ${SVG.arrowR}
        </button>
      </div>
    </div>

    <!-- Step 2: File Upload -->
    <div id="import-step2" style="display:none">
      <div class="alert alert-info" style="margin-bottom:16px;font-size:13px">
        ${SVG.check} File format verified. Select your CSV or XLSX file.
        <br><strong>Max size: 5 MB.</strong> Duplicate serial numbers are skipped. Existing items (same name + category) will have their quantity <em>increased</em>, not duplicated.
      </div>

      <div class="form-group">
        <label>Select File <span class="required">*</span></label>
        <div id="import-drop-zone" style="border:2px dashed var(--border2);border-radius:8px;padding:32px;text-align:center;cursor:pointer;transition:border-color .2s"
             ondragover="event.preventDefault();this.style.borderColor='var(--accent)'"
             ondragleave="this.style.borderColor='var(--border2)'"
             ondrop="handleImportDrop(event)">
          <div style="color:var(--text-dim);margin-bottom:8px">${SVG.folder}</div>
          <div style="font-size:14px;color:var(--text-muted)">Drag & drop your CSV or XLSX file here</div>
          <div style="font-size:12px;color:var(--text-dim);margin:8px 0">— or —</div>
          <input type="file" id="import-file" accept=".csv,.xlsx" style="display:none" onchange="handleImportFileSelect(this)" />
          <button type="button" class="btn btn-ghost btn-sm" onclick="document.getElementById('import-file').click()">Browse Files</button>
        </div>
        <div id="import-file-name" style="font-size:12px;color:var(--text-muted);margin-top:6px;display:flex;align-items:center;gap:6px"></div>
        <span class="field-error" id="err-import-file"></span>
      </div>

      <div id="import-error" class="form-error hidden"></div>

      <div style="display:flex;gap:10px;justify-content:space-between;margin-top:16px">
        <button class="btn btn-ghost" onclick="document.getElementById('import-step1').style.display='block';document.getElementById('import-step2').style.display='none'">
          ${SVG.arrowL} Back
        </button>
        <button id="import-submit-btn" class="btn btn-primary" onclick="submitImport()" disabled>
          <span class="btn-text">${SVG.upload} Import</span><span class="btn-spinner hidden">&#8635;</span>
        </button>
      </div>
    </div>

    <!-- Step 3: Results -->
    <div id="import-step3" style="display:none">
      <div id="import-summary"></div>
      <div id="import-results-table"></div>
      <div style="display:flex;justify-content:flex-end;margin-top:16px">
        <button class="btn btn-primary" onclick="closeModal();loadHardware()">${SVG.check} Done</button>
      </div>
    </div>

    </div>
  `);
}

function handleImportFileSelect(input) {
  const file = input.files[0];
  if (!file) return;
  _setImportFile(file);
}

function handleImportDrop(event) {
  event.preventDefault();
  document.getElementById('import-drop-zone').style.borderColor = 'var(--border2)';
  const file = event.dataTransfer.files[0];
  if (!file) return;
  const dt = new DataTransfer();
  dt.items.add(file);
  document.getElementById('import-file').files = dt.files;
  _setImportFile(file);
}

function _setImportFile(file) {
  const allowed = ['.csv','.xlsx'];
  const ext = '.' + file.name.split('.').pop().toLowerCase();
  if (!allowed.includes(ext)) {
    document.getElementById('err-import-file').textContent = 'Only .csv and .xlsx files accepted.';
    document.getElementById('import-submit-btn').disabled = true;
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    document.getElementById('err-import-file').textContent = 'File must be under 5 MB.';
    document.getElementById('import-submit-btn').disabled = true;
    return;
  }
  document.getElementById('err-import-file').textContent = '';
  const nameEl = document.getElementById('import-file-name');
  nameEl.innerHTML = `${SVG.doc} <span>${escHtml(file.name)}</span> <span style="color:var(--text-dim)">(${(file.size/1024).toFixed(1)} KB)</span>`;
  document.getElementById('import-submit-btn').disabled = false;
}

async function downloadImportTemplate(e) {
  e.preventDefault();
  try { await api.download('/hardware/import/template/csv', 'hardware_import_template.csv'); }
  catch(err) { toast(err.message, 'error'); }
}

async function submitImport() {
  const fileInput = document.getElementById('import-file');
  if (!fileInput.files.length) {
    document.getElementById('err-import-file').textContent = 'Please select a file.';
    return;
  }
  const btn   = document.getElementById('import-submit-btn');
  const errEl = document.getElementById('import-error');
  setLoading(btn, true); errEl.classList.add('hidden');

  try {
    const fd = new FormData();
    fd.append('file', fileInput.files[0]);
    const result = await api.upload('/hardware/import', fd);
    document.getElementById('import-step2').style.display = 'none';
    document.getElementById('import-step3').style.display = 'block';
    _renderImportResults(result);
  } catch(e) {
    errEl.textContent = e.message;
    errEl.classList.remove('hidden');
  } finally {
    setLoading(btn, false);
  }
}

function _renderImportResults(r) {
  const summaryEl = document.getElementById('import-summary');
  const tableEl   = document.getElementById('import-results-table');

  // BUG-01 FIX: use new CSS vars
  summaryEl.innerHTML = `
    <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:10px;margin-bottom:16px">
      ${[
        { label:'New Items',   value:r.imported,    color:'var(--green)' },
        { label:'Qty Updated', value:r.updated||0,  color:'var(--accent)' },
        { label:'Skipped',     value:r.skipped,     color:'var(--amber)' },
        { label:'Errors',      value:r.errors,      color:'var(--red)' },
        { label:'Total Rows',  value:r.total,       color:'var(--text)' },
      ].map(s => `
        <div style="background:var(--surface2);border-radius:8px;padding:12px 16px;text-align:center">
          <div style="font-size:22px;font-weight:800;font-family:var(--font-display);color:${s.color}">${s.value}</div>
          <div style="font-size:11px;color:var(--text-muted);margin-top:4px;text-transform:uppercase;letter-spacing:.4px">${s.label}</div>
        </div>`).join('')}
    </div>`;

  if (!r.rows || !r.rows.length) {
    tableEl.innerHTML = `<div style="text-align:center;color:var(--text-muted);padding:20px">No rows processed.</div>`;
    return;
  }

  const rowStatusIcon = s => ({ imported: SVG.check, updated: SVG.refresh, skipped: SVG.warn, error: SVG.x }[s] || '');
  const rowStatusColor = s => ({ imported:'var(--green)', updated:'var(--accent)', skipped:'var(--amber)', error:'var(--red)' }[s] || 'var(--text-muted)');

  tableEl.innerHTML = `
    <div style="font-size:11px;font-weight:700;color:var(--text-muted);margin-bottom:8px;text-transform:uppercase;letter-spacing:.7px">Row Results</div>
    <div class="table-wrap" style="max-height:280px;overflow-y:auto">
      <table>
        <thead><tr><th style="width:60px">Row</th><th>Name</th><th style="width:100px">Status</th><th>Reason</th></tr></thead>
        <tbody>
          ${r.rows.map(row => `<tr>
            <td style="font-family:var(--font-mono);font-size:12px">#${row.row}</td>
            <td>${escHtml(row.name)}</td>
            <td><span style="color:${rowStatusColor(row.status)};font-weight:600;display:flex;align-items:center;gap:4px">${rowStatusIcon(row.status)} ${escHtml(row.status)}</span></td>
            <td style="font-size:12px;color:var(--text-muted)">${escHtml(row.reason||'')}</td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>`;
}
