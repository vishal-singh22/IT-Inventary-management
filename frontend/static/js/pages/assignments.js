// ── Assignments Page ──────────────────────────────────────────────────────────
let _assignAll = [], _assignPage = 1, _activePage = 1;
const ASSIGN_PER_PAGE = 15;

async function renderAssignments() {
  const content = document.getElementById('page-content');
  content.innerHTML = `
    <div class="page-header">
      <h3>Hardware Assignments</h3>
      <button class="btn btn-primary" onclick="openAssignmentForm()" aria-label="New assignment">${SVG.plus} New Assignment</button>
    </div>

    <div class="tab-bar">
      <button class="tab-btn active" data-tab="tab-active">${SVG.link} Active</button>
      <button class="tab-btn" data-tab="tab-all">${SVG.doc} All Assignments</button>
    </div>

    <div class="section-toolbar">
      <div class="form-group" style="flex:2">
        <label>Search</label>
        <input id="assign-search" class="form-control" placeholder="Name, department, employee ID…" oninput="filterAssign()" />
      </div>
    </div>

    <div id="tab-active" class="tab-panel active">
      <div class="table-wrap">
        <table>
          <thead><tr><th>Employee</th><th>Emp ID</th><th>Department</th><th>Hardware</th><th>Assigned Date</th><th>Notes</th><th>Actions</th></tr></thead>
          <tbody id="assign-active-tbody">${loadingRow(7)}</tbody>
        </table>
      </div>
      <div id="assign-active-pagination"></div>
    </div>

    <div id="tab-all" class="tab-panel">
      <div class="table-wrap">
        <table>
          <thead><tr><th>Employee</th><th>Department</th><th>Hardware</th><th>Assigned</th><th>Returned</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody id="assign-all-tbody">${loadingRow(7)}</tbody>
        </table>
      </div>
      <div id="assign-pagination"></div>
    </div>`;

  initTabs('#page-content');
  await loadAssignments();
}

async function loadAssignments() {
  try {
    _assignAll = await api.get('/assignments/');
    renderAssignTable();
  } catch(e) {
    document.getElementById('assign-active-tbody').innerHTML = emptyRow(7, e.message);
    document.getElementById('assign-all-tbody').innerHTML   = emptyRow(7, e.message);
  }
}

function filterAssign() { _assignPage = 1; _activePage = 1; renderAssignTable(); }

function renderAssignTable() {
  const search = (document.getElementById('assign-search')?.value || '').toLowerCase();

  const data = _assignAll.filter(a => {
    if (!search) return true;
    return [a.employee_name, a.department, a.employee_id, a.hardware_name].join(' ').toLowerCase().includes(search);
  });

  const active = data.filter(a => a.is_active);

  // BUG-03 FIX: Active tab is also paginated
  const activePage = paginateArray(active, _activePage, ASSIGN_PER_PAGE);
  const activeTbody = document.getElementById('assign-active-tbody');
  if (activePage.length) {
    activeTbody.innerHTML = activePage.map(a => `<tr>
      <td>
        <strong>${escHtml(a.employee_name)}</strong>
        ${a.employee_id ? `<div style="font-size:11px;color:var(--text-muted);font-family:var(--font-mono)">${escHtml(a.employee_id)}</div>` : ''}
      </td>
      <td>${a.employee_id
        ? `<button class="btn btn-ghost btn-sm emp-profile-btn" data-empid="${escHtml(a.employee_id)}" data-empname="${escHtml(a.employee_name)}"
             style="font-family:var(--font-mono);font-size:12px;padding:2px 8px;gap:4px">${SVG.badge} ${escHtml(a.employee_id)}</button>`
        : `<span style="color:var(--text-dim)">—</span>`
      }</td>
      <td>${escHtml(a.department||'—')}</td>
      <td>${escHtml(a.hardware_name||'—')}</td>
      <td style="font-family:var(--font-mono);font-size:12px">${formatDate(a.assigned_date)}</td>
      <td style="color:var(--text-muted);font-size:12px">${escHtml(a.notes||'—')}</td>
      <td><div class="actions-cell">
        <button class="btn btn-warning btn-sm return-btn" data-id="${a.id}" data-name="${escHtml(a.employee_name)}">${SVG.back} Return</button>
        <button class="btn btn-ghost btn-sm edit-assign-btn" data-id="${a.id}" aria-label="Edit assignment">${SVG.pencil}</button>
      </div></td>
    </tr>`).join('');
    activeTbody.querySelectorAll('.return-btn').forEach(b =>
      b.addEventListener('click', () => returnHardware(Number(b.dataset.id), b.dataset.name)));
    activeTbody.querySelectorAll('.edit-assign-btn').forEach(b =>
      b.addEventListener('click', () => openEditAssignment(Number(b.dataset.id))));
    activeTbody.querySelectorAll('.emp-profile-btn').forEach(b =>
      b.addEventListener('click', () => openEmployeeProfile(b.dataset.empid, b.dataset.empname)));
  } else {
    activeTbody.innerHTML = emptyRow(7, 'No active assignments.');
  }
  renderPagination('assign-active-pagination', active.length, _activePage, ASSIGN_PER_PAGE, 'activeGoPage');

  // All tab
  const allPage  = paginateArray(data, _assignPage, ASSIGN_PER_PAGE);
  const allTbody = document.getElementById('assign-all-tbody');
  if (allPage.length) {
    allTbody.innerHTML = allPage.map(a => `<tr>
      <td><strong>${escHtml(a.employee_name)}</strong></td>
      <td>${escHtml(a.department||'—')}</td>
      <td>${escHtml(a.hardware_name||'—')}</td>
      <td style="font-family:var(--font-mono);font-size:12px">${formatDate(a.assigned_date)}</td>
      <td style="font-family:var(--font-mono);font-size:12px">${formatDate(a.returned_date)}</td>
      <td>${assignBadge(a.is_active)}</td>
      <td><div class="actions-cell">
        ${a.is_active  ? `<button class="btn btn-warning btn-sm return-btn" data-id="${a.id}" data-name="${escHtml(a.employee_name)}">${SVG.back} Return</button>` : ''}
        ${!a.is_active ? `<button class="btn btn-danger btn-sm delete-assign-btn" data-id="${a.id}" aria-label="Delete record">${SVG.trash}</button>` : ''}
      </div></td>
    </tr>`).join('');
    allTbody.querySelectorAll('.return-btn').forEach(b =>
      b.addEventListener('click', () => returnHardware(Number(b.dataset.id), b.dataset.name)));
    allTbody.querySelectorAll('.delete-assign-btn').forEach(b =>
      b.addEventListener('click', () => deleteAssignment(Number(b.dataset.id))));
  } else {
    allTbody.innerHTML = emptyRow(7, 'No assignments found.');
  }
  renderPagination('assign-pagination', data.length, _assignPage, ASSIGN_PER_PAGE, 'assignGoPage');
}

function assignGoPage(p) { _assignPage = p; renderAssignTable(); }
function activeGoPage(p)  { _activePage  = p; renderAssignTable(); }

// ── New Assignment Form ───────────────────────────────────────────────────────
async function openAssignmentForm() {
  let hardware = [];
  try { hardware = await api.get('/hardware/', { status: 'Active' }); }
  catch(e) { toast(e.message, 'error'); return; }

  const available = hardware.filter(h => h.quantity_available > 0);

  openModal('Assign Hardware', `
    <form id="assign-form" novalidate>
      <div class="form-group">
        <label>Hardware <span class="required">*</span></label>
        <select id="af-hw" class="form-control" onchange="updateMinAssignDate()">
          <option value="">— Select Hardware —</option>
          ${available.map(h => `<option value="${h.id}" data-purchase="${escHtml(h.purchase_date||'')}">${escHtml(h.name)} — Available: ${h.quantity_available}</option>`).join('')}
        </select>
        <span class="field-error" id="err-af-hw"></span>
        ${!available.length ? `<div class="alert alert-warning" style="margin-top:8px">${SVG.warn} No Active hardware units are currently available.</div>` : ''}
      </div>
      <div class="form-row cols-2">
        <div class="form-group">
          <label>Employee Name <span class="required">*</span></label>
          <input id="af-emp" class="form-control" placeholder="Full name" maxlength="200" />
          <span class="field-error" id="err-af-emp"></span>
        </div>
        <div class="form-group">
          <label>Employee ID</label>
          <input id="af-empid" class="form-control" placeholder="EMP001" maxlength="100" />
        </div>
        <div class="form-group">
          <label>Department</label>
          <input id="af-dept" class="form-control" placeholder="Engineering, HR…" maxlength="200" />
        </div>
        <div class="form-group">
          <label>Assigned Date <span class="required">*</span></label>
          <input id="af-date" class="form-control" type="date" min="${MIN_DATE}" max="${TODAY_STR}" value="${TODAY_STR}" />
          <span class="field-error" id="err-af-date"></span>
          <span style="font-size:11px;color:var(--text-muted)">Cannot be before purchase date or in the future</span>
        </div>
      </div>
      <div class="form-group">
        <label>Notes</label>
        <textarea id="af-notes" class="form-control" rows="2" maxlength="2000"></textarea>
      </div>
      <div id="af-error" class="form-error hidden"></div>
      <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:8px">
        <button type="button" class="btn btn-ghost" onclick="closeModal()">Cancel</button>
        <button type="submit" id="af-submit" class="btn btn-primary" ${!available.length?'disabled':''}>
          <span class="btn-text">Assign</span><span class="btn-spinner hidden">&#8635;</span>
        </button>
      </div>
    </form>`, {
    onOpen: () => {
      document.getElementById('assign-form').addEventListener('submit', e => { e.preventDefault(); submitAssignForm(); });
    }
  });
}

function updateMinAssignDate() {
  const sel = document.getElementById('af-hw');
  const opt = sel.options[sel.selectedIndex];
  const purchase = opt?.dataset?.purchase || '';
  const dateInput = document.getElementById('af-date');
  if (dateInput) {
    dateInput.min = purchase || MIN_DATE;
    if (dateInput.value && purchase && dateInput.value < purchase) dateInput.value = purchase;
  }
}

async function submitAssignForm() {
  const hwId = document.getElementById('af-hw').value;
  const emp  = document.getElementById('af-emp').value.trim();
  const date = document.getElementById('af-date').value;

  const ok = validateForm([
    { id:'af-hw',   value:hwId, errId:'err-af-hw',  checks:[Validators.required] },
    { id:'af-emp',  value:emp,  errId:'err-af-emp',  checks:[Validators.required, Validators.minLen(2)] },
    { id:'af-date', value:date, errId:'err-af-date', checks:[Validators.required, Validators.notFuture, Validators.minYear(2010)] },
  ]);
  if (!ok) return;

  const sel = document.getElementById('af-hw');
  const opt = sel.options[sel.selectedIndex];
  const purchase = opt?.dataset?.purchase || '';
  if (purchase && date < purchase) {
    document.getElementById('err-af-date').textContent = `Date cannot be before hardware purchase date (${purchase}).`;
    return;
  }

  const btn = document.getElementById('af-submit');
  const errEl = document.getElementById('af-error');
  setLoading(btn, true); errEl.classList.add('hidden');

  try {
    await api.post('/assignments/', {
      hardware_id:   Number(hwId),
      employee_name: emp,
      employee_id:   document.getElementById('af-empid').value.trim() || null,
      department:    document.getElementById('af-dept').value.trim()  || null,
      assigned_date: date,
      notes:         document.getElementById('af-notes').value.trim() || null,
    });
    closeModal();
    toast('Hardware assigned successfully!', 'success');
    await loadAssignments();
  } catch(e) {
    errEl.textContent = e.message;
    errEl.classList.remove('hidden');
  } finally {
    setLoading(btn, false);
  }
}

// ── Edit Assignment ────────────────────────────────────────────────────────────
async function openEditAssignment(id) {
  const a = _assignAll.find(x => x.id === id);
  if (!a) { toast('Assignment not found.', 'error'); return; }

  openModal('Edit Assignment', `
    <form id="edit-assign-form" novalidate>
      <div class="form-row cols-2">
        <div class="form-group">
          <label>Employee Name <span class="required">*</span></label>
          <input id="ea-emp" class="form-control" value="${escHtml(a.employee_name)}" maxlength="200" />
          <span class="field-error" id="err-ea-emp"></span>
        </div>
        <div class="form-group">
          <label>Employee ID</label>
          <input id="ea-empid" class="form-control" value="${escHtml(a.employee_id||'')}" maxlength="100" />
        </div>
        <div class="form-group">
          <label>Department</label>
          <input id="ea-dept" class="form-control" value="${escHtml(a.department||'')}" maxlength="200" />
        </div>
      </div>
      <div class="form-group">
        <label>Notes</label>
        <textarea id="ea-notes" class="form-control" rows="2" maxlength="2000">${escHtml(a.notes||'')}</textarea>
      </div>
      <div id="ea-error" class="form-error hidden"></div>
      <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:8px">
        <button type="button" class="btn btn-ghost" onclick="closeModal()">Cancel</button>
        <button type="submit" id="ea-submit" class="btn btn-primary">
          <span class="btn-text">Update</span><span class="btn-spinner hidden">&#8635;</span>
        </button>
      </div>
    </form>`, {
    onOpen: () => {
      document.getElementById('edit-assign-form').addEventListener('submit', async e => {
        e.preventDefault();
        const emp = document.getElementById('ea-emp').value.trim();
        if (!validateForm([{ id:'ea-emp', value:emp, errId:'err-ea-emp', checks:[Validators.required, Validators.minLen(2)] }])) return;
        const btn = document.getElementById('ea-submit');
        const errEl = document.getElementById('ea-error');
        setLoading(btn, true); errEl.classList.add('hidden');
        try {
          await api.put(`/assignments/${id}`, {
            employee_name: emp,
            employee_id:   document.getElementById('ea-empid').value.trim() || null,
            department:    document.getElementById('ea-dept').value.trim()  || null,
            notes:         document.getElementById('ea-notes').value.trim() || null,
          });
          closeModal();
          toast('Assignment updated!', 'success');
          await loadAssignments();
        } catch(e2) { errEl.textContent = e2.message; errEl.classList.remove('hidden'); }
        finally { setLoading(btn, false); }
      });
    }
  });
}

// BUG-06: await confirmAction
async function returnHardware(id, name) {
  if (!await confirmAction(`Mark hardware for "${name}" as returned?`)) return;
  try {
    await api.put(`/assignments/${id}/return`, {});
    toast('Hardware returned!', 'success');
    await loadAssignments();
  } catch(e) { toast(e.message, 'error'); }
}

async function deleteAssignment(id) {
  if (!await confirmAction('Delete this returned assignment record?')) return;
  try {
    await api.delete(`/assignments/${id}`);
    toast('Assignment deleted.', 'success');
    _assignAll = _assignAll.filter(a => a.id !== id);
    renderAssignTable();
  } catch(e) { toast(e.message, 'error'); }
}

// ── Employee Profile Modal ────────────────────────────────────────────────────
async function openEmployeeProfile(empId, empName) {
  // BUG-01 FIX: all CSS vars use new names
  openModal('Employee Profile', `
    <div style="text-align:center;padding:24px;color:var(--text-muted)">
      <div class="spinner-ring" style="margin:0 auto 12px"></div>
      Loading profile for <strong>${escHtml(empId)}</strong>…
    </div>`);

  let profile;
  try {
    profile = await api.get(`/assignments/employee/${encodeURIComponent(empId)}`);
  } catch(e) {
    document.querySelector('.modal-body').innerHTML =
      `<div class="alert alert-warning">${SVG.warn} ${escHtml(e.message)}</div>`;
    return;
  }

  // BUG-11 FIX: replace emoji category icons with a single generic hardware SVG icon
  const deviceCard = (d, active) => `
    <div style="background:var(--surface2);border-radius:8px;padding:12px 14px;
                border-left:3px solid ${active ? 'var(--accent)' : 'var(--border)'}">
      <div style="display:flex;justify-content:space-between;align-items:flex-start">
        <div>
          <div style="font-weight:600;font-size:14px;display:flex;align-items:center;gap:6px">
            <span style="color:var(--text-muted)">${SVG.hardware}</span> ${escHtml(d.hardware_name || '—')}
          </div>
          <div style="font-size:12px;color:var(--text-muted);margin-top:2px">
            ${escHtml(d.hardware_category || '')}
            ${d.hardware_model ? ' · ' + escHtml(d.hardware_model) : ''}
            ${d.hardware_serial ? ` · <span style="font-family:var(--font-mono)">${escHtml(d.hardware_serial)}</span>` : ''}
          </div>
        </div>
        <span class="badge ${active ? 'badge-assigned' : 'badge-returned'}">
          ${active ? `${SVG.link} Active` : `${SVG.back} Returned`}
        </span>
      </div>
      <div style="display:flex;gap:16px;margin-top:10px;font-size:12px;color:var(--text-muted)">
        <span style="display:flex;align-items:center;gap:4px">${SVG.calendar} ${formatDate(d.assigned_date)}</span>
        ${d.returned_date ? `<span style="display:flex;align-items:center;gap:4px">${SVG.back} ${formatDate(d.returned_date)}</span>` : ''}
        ${d.assignment_notes ? `<span style="display:flex;align-items:center;gap:4px">${SVG.notes} ${escHtml(d.assignment_notes)}</span>` : ''}
      </div>
    </div>`;

  document.querySelector('.modal-body').innerHTML = `
    <div style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:20px">
      <div style="flex:1;min-width:180px">
        <div style="font-family:var(--font-display);font-size:20px;font-weight:800">${escHtml(profile.employee_name)}</div>
        <div style="font-size:13px;color:var(--text-muted);margin-top:4px;display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <span style="display:flex;align-items:center;gap:4px">${SVG.badge} ${escHtml(profile.employee_id)}</span>
          ${profile.department ? `<span style="display:flex;align-items:center;gap:4px">${SVG.building} ${escHtml(profile.department)}</span>` : ''}
        </div>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        ${[
          { value:profile.currently_holding, label:'Holding Now',  color:'var(--accent)' },
          { value:profile.total_assigned,    label:'All Time',     color:'var(--text)' },
          { value:profile.total_returned,    label:'Returned',     color:'var(--text-muted)' },
        ].map(s => `
          <div style="background:var(--surface2);border-radius:8px;padding:10px 18px;text-align:center;min-width:80px">
            <div style="font-family:var(--font-display);font-size:24px;font-weight:800;color:${s.color}">${s.value}</div>
            <div style="font-size:11px;color:var(--text-muted);text-transform:uppercase;letter-spacing:.4px;margin-top:3px">${s.label}</div>
          </div>`).join('')}
      </div>
    </div>

    ${profile.active_devices.length ? `
    <div style="font-size:11px;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:.7px;margin-bottom:8px">Currently Holding (${profile.active_devices.length})</div>
    <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:18px">
      ${profile.active_devices.map(d => deviceCard(d, true)).join('')}
    </div>` : `<div style="color:var(--text-dim);font-size:13px;margin-bottom:18px">No devices currently assigned.</div>`}

    ${profile.history.length ? `
    <div style="font-size:11px;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:.7px;margin-bottom:8px">Return History (${profile.history.length})</div>
    <div style="display:flex;flex-direction:column;gap:8px;max-height:220px;overflow-y:auto">
      ${profile.history.map(d => deviceCard(d, false)).join('')}
    </div>` : ''}
  `;
}
