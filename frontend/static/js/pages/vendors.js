// ── Vendors Page ──────────────────────────────────────────────────────────────
let _vendorAll = [];

async function renderVendors() {
  const content = document.getElementById('page-content');
  content.innerHTML = `
    <div class="page-header">
      <h3>Vendors</h3>
      <button class="btn btn-primary" onclick="openVendorForm()" aria-label="Add new vendor">${SVG.plus} Add Vendor</button>
    </div>
    <div class="section-toolbar">
      <div class="form-group" style="flex:1">
        <label>Search</label>
        <input id="vendor-search" class="form-control" placeholder="Name, contact, email…" oninput="renderVendorTable()" />
      </div>
    </div>
    <div class="table-wrap">
      <table>
        <thead><tr><th>Name</th><th>Contact Person</th><th>Email</th><th>Phone</th><th>Address</th><th>Actions</th></tr></thead>
        <tbody id="vendor-tbody">${loadingRow(6)}</tbody>
      </table>
    </div>`;

  try {
    _vendorAll = await api.get('/vendors/');
    renderVendorTable();
  } catch(e) {
    document.getElementById('vendor-tbody').innerHTML = emptyRow(6, e.message);
  }
}

function renderVendorTable() {
  const search = (document.getElementById('vendor-search')?.value || '').toLowerCase();
  const data = _vendorAll.filter(v =>
    !search || [v.name, v.contact_person, v.email, v.phone].join(' ').toLowerCase().includes(search)
  );
  const tbody = document.getElementById('vendor-tbody');
  if (!data.length) { tbody.innerHTML = emptyRow(6); return; }

  // BUG-02 FIX: use data-* attributes + addEventListener — never interpolate name into onclick JS string
  tbody.innerHTML = data.map(v => `<tr>
    <td><strong>${escHtml(v.name)}</strong></td>
    <td>${escHtml(v.contact_person||'—')}</td>
    <td>${v.email ? `<a href="mailto:${escHtml(v.email)}" style="color:var(--accent)">${escHtml(v.email)}</a>` : '—'}</td>
    <td style="font-family:var(--font-mono);font-size:12px">${escHtml(v.phone||'—')}</td>
    <td style="max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${escHtml(v.address||'')}">${escHtml(v.address||'—')}</td>
    <td><div class="actions-cell">
      <button class="btn btn-ghost btn-sm vendor-edit-btn" data-id="${v.id}" aria-label="Edit ${escHtml(v.name)}">${SVG.pencil} Edit</button>
      <button class="btn btn-danger btn-sm vendor-delete-btn" data-id="${v.id}" data-name="${escHtml(v.name)}" aria-label="Delete ${escHtml(v.name)}">${SVG.trash}</button>
    </div></td>
  </tr>`).join('');

  tbody.querySelectorAll('.vendor-edit-btn').forEach(btn =>
    btn.addEventListener('click', () => openVendorForm(Number(btn.dataset.id))));
  tbody.querySelectorAll('.vendor-delete-btn').forEach(btn =>
    btn.addEventListener('click', () => deleteVendor(Number(btn.dataset.id), btn.dataset.name)));
}

async function openVendorForm(id = null) {
  let v = {};
  if (id) {
    try { v = await api.get(`/vendors/${id}`); }
    catch(e) { toast(e.message,'error'); return; }
  }

  // BUG-11: no emoji in modal title
  openModal(id ? 'Edit Vendor' : 'Add Vendor', `
    <form id="vendor-form" novalidate>
      <div class="form-row cols-2">
        <div class="form-group" style="grid-column:1/-1">
          <label>Vendor Name <span class="required">*</span></label>
          <input id="vf-name" class="form-control" value="${escHtml(v.name||'')}" placeholder="Company name" maxlength="200" />
          <span class="field-error" id="err-vf-name"></span>
        </div>
        <div class="form-group">
          <label>Contact Person</label>
          <input id="vf-contact" class="form-control" value="${escHtml(v.contact_person||'')}" placeholder="Full name" maxlength="200" />
        </div>
        <div class="form-group">
          <label>Email</label>
          <input id="vf-email" class="form-control" type="email" value="${escHtml(v.email||'')}" placeholder="vendor@company.com" maxlength="200" />
          <span class="field-error" id="err-vf-email"></span>
        </div>
        <div class="form-group">
          <label>Phone</label>
          <input id="vf-phone" class="form-control" value="${escHtml(v.phone||'')}" placeholder="+1-800-000-0000" maxlength="50" />
          <span class="field-error" id="err-vf-phone"></span>
        </div>
      </div>
      <div class="form-group">
        <label>Address</label>
        <textarea id="vf-address" class="form-control" rows="2" maxlength="1000" placeholder="Street, City, State, Country">${escHtml(v.address||'')}</textarea>
      </div>
      <div id="vf-error" class="form-error hidden"></div>
      <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:8px">
        <button type="button" class="btn btn-ghost" onclick="closeModal()">Cancel</button>
        <button type="submit" id="vf-submit" class="btn btn-primary">
          <span class="btn-text">${id ? 'Update' : 'Add Vendor'}</span>
          <span class="btn-spinner hidden">&#8635;</span>
        </button>
      </div>
    </form>`, {
    onOpen: () => {
      document.getElementById('vendor-form').addEventListener('submit', async e => {
        e.preventDefault();
        const name  = document.getElementById('vf-name').value.trim();
        const email = document.getElementById('vf-email').value.trim();
        const phone = document.getElementById('vf-phone').value.trim();

        if (!validateForm([
          { id:'vf-name',  value:name,  errId:'err-vf-name',  checks:[Validators.required, Validators.minLen(2)] },
          { id:'vf-email', value:email, errId:'err-vf-email', checks:[Validators.email] },
          { id:'vf-phone', value:phone, errId:'err-vf-phone', checks:[Validators.phone] },
        ])) return;

        const btn   = document.getElementById('vf-submit');
        const errEl = document.getElementById('vf-error');
        setLoading(btn, true); errEl.classList.add('hidden');

        const payload = {
          name,
          contact_person: document.getElementById('vf-contact').value.trim() || null,
          email: email || null, phone: phone || null,
          address: document.getElementById('vf-address').value.trim() || null,
        };

        try {
          if (id) await api.put(`/vendors/${id}`, payload);
          else    await api.post('/vendors/', payload);
          closeModal();
          toast(id ? 'Vendor updated!' : 'Vendor added!', 'success');
          _vendorAll = await api.get('/vendors/');
          renderVendorTable();
        } catch(e2) { errEl.textContent = e2.message; errEl.classList.remove('hidden'); }
        finally { setLoading(btn, false); }
      });
    }
  });
}

// BUG-02 + BUG-06: data-* pattern already used above; await confirmAction here
async function deleteVendor(id, name) {
  if (!await confirmAction(`Delete vendor "${name}"?`)) return;
  try {
    await api.delete(`/vendors/${id}`);
    toast('Vendor deleted.', 'success');
    _vendorAll = _vendorAll.filter(v => v.id !== id);
    renderVendorTable();
  } catch(e) { toast(e.message, 'error'); }
}
