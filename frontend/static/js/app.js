// ── App Entry ──────────────────────────────────────────────────────────────────
const PAGE_TITLES = {
  dashboard: 'Dashboard', hardware: 'Hardware Inventory',
  assignments: 'Assignments', vendors: 'Vendors', audit: 'Audit Log'
};
const PAGE_RENDERERS = {
  dashboard: renderDashboard, hardware: renderHardware,
  assignments: renderAssignments, vendors: renderVendors, audit: renderAudit
};

// ── Bootstrap ─────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  const token = localStorage.getItem('token');
  const user  = JSON.parse(localStorage.getItem('user') || 'null');

  if (token && user) {
    showApp(user);
    navigate(localStorage.getItem('current_page') || 'dashboard');
  } else {
    showLogin();
  }

  document.getElementById('login-form').addEventListener('submit', async e => {
    e.preventDefault();
    const username = document.getElementById('login-username').value.trim();
    const password = document.getElementById('login-password').value;
    const errEl    = document.getElementById('login-error');
    const btn      = document.getElementById('login-btn');

    document.getElementById('err-username').textContent = username ? '' : 'Username is required.';
    document.getElementById('err-password').textContent = password ? '' : 'Password is required.';
    if (!username || !password) return;

    errEl.textContent = ''; errEl.classList.add('hidden');
    setLoading(btn, true);

    try {
      const data = await api.post('/auth/login', { username, password });
      localStorage.setItem('token', data.access_token);
      localStorage.setItem('user', JSON.stringify({ username: data.username, full_name: data.full_name, role: data.role }));
      showApp(data);
      navigate('dashboard');
    } catch(err) {
      errEl.textContent = err.message;
      errEl.classList.remove('hidden');
    } finally {
      setLoading(btn, false);
    }
  });
});

function showLogin() {
  document.getElementById('login-screen').classList.remove('hidden');
  document.getElementById('app').classList.add('hidden');
}

function showApp(user) {
  document.getElementById('login-screen').classList.add('hidden');
  document.getElementById('app').classList.remove('hidden');
  document.getElementById('sb-username').textContent = user.username || user.sub || '';
  document.getElementById('topbar-user').textContent = user.full_name || user.username || '';
}

// ── Navigation ────────────────────────────────────────────────────────────────
function navigate(page) {
  if (!PAGE_RENDERERS[page]) page = 'dashboard';
  document.querySelectorAll('.nav-item').forEach(el => {
    el.classList.toggle('active', el.dataset.page === page);
  });
  document.getElementById('page-title').textContent = PAGE_TITLES[page] || page;
  localStorage.setItem('current_page', page);
  if (window.innerWidth < 900) closeSidebar();
  PAGE_RENDERERS[page]();
}

// ── Sidebar ────────────────────────────────────────────────────────────────────
function toggleSidebar() { document.getElementById('sidebar').classList.toggle('open'); }
function closeSidebar()  { document.getElementById('sidebar').classList.remove('open'); }

// ── Logout (await confirmAction) ───────────────────────────────────────────────
async function logout() {
  if (!await confirmAction('Are you sure you want to log out?')) return;
  try { await api.post('/auth/logout', {}); } catch(_) {}
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  localStorage.removeItem('current_page');
  window.location.reload();
}

// ── Change Password ────────────────────────────────────────────────────────────
function openChangePassword() {
  openModal('Change Password', `
    <form id="chpwd-form" novalidate>
      <div class="form-group">
        <label>Current Password <span class="required">*</span></label>
        <div class="input-icon-wrap">
          <input id="cp-old" class="form-control" type="password" placeholder="Current password" />
          <button type="button" class="toggle-pwd" aria-label="Toggle password visibility" onclick="togglePwd('cp-old',this)">${SVG.pwdShow}</button>
        </div>
        <span class="field-error" id="err-cp-old"></span>
      </div>
      <div class="form-group">
        <label>New Password <span class="required">*</span></label>
        <div class="input-icon-wrap">
          <input id="cp-new" class="form-control" type="password" placeholder="Min 8 chars, 1 upper, 1 digit, 1 special" />
          <button type="button" class="toggle-pwd" aria-label="Toggle password visibility" onclick="togglePwd('cp-new',this)">${SVG.pwdShow}</button>
        </div>
        <span class="field-error" id="err-cp-new"></span>
      </div>
      <div class="form-group">
        <label>Confirm New Password <span class="required">*</span></label>
        <div class="input-icon-wrap">
          <input id="cp-confirm" class="form-control" type="password" placeholder="Repeat new password" />
          <button type="button" class="toggle-pwd" aria-label="Toggle password visibility" onclick="togglePwd('cp-confirm',this)">${SVG.pwdShow}</button>
        </div>
        <span class="field-error" id="err-cp-confirm"></span>
      </div>
      <div class="alert alert-info" style="font-size:12px">
        Password must be at least 8 characters with an uppercase letter, a digit, and a special character.
      </div>
      <div id="cp-error" class="form-error hidden"></div>
      <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:16px">
        <button type="button" class="btn btn-ghost" onclick="closeModal()">Cancel</button>
        <button type="submit" id="cp-submit" class="btn btn-primary">
          <span class="btn-text">Change Password</span>
          <span class="btn-spinner hidden">&#8635;</span>
        </button>
      </div>
    </form>`, {
    onOpen: () => {
      document.getElementById('chpwd-form').addEventListener('submit', async e => {
        e.preventDefault();
        const old     = document.getElementById('cp-old').value;
        const newPwd  = document.getElementById('cp-new').value;
        const confirm = document.getElementById('cp-confirm').value;

        const pwdStrength = v => {
          if (v.length < 8)            return 'Minimum 8 characters.';
          if (!/[A-Z]/.test(v))        return 'Must include an uppercase letter.';
          if (!/[0-9]/.test(v))        return 'Must include a digit.';
          if (!/[^A-Za-z0-9]/.test(v)) return 'Must include a special character.';
          return '';
        };

        if (!validateForm([
          { id:'cp-old',     value:old,     errId:'err-cp-old',     checks:[Validators.required] },
          { id:'cp-new',     value:newPwd,  errId:'err-cp-new',     checks:[Validators.required, pwdStrength] },
          { id:'cp-confirm', value:confirm, errId:'err-cp-confirm', checks:[v => v !== newPwd ? 'Passwords do not match.' : ''] },
        ])) return;

        const btn   = document.getElementById('cp-submit');
        const errEl = document.getElementById('cp-error');
        setLoading(btn, true); errEl.classList.add('hidden');

        try {
          await api.post('/auth/change-password', { old_password: old, new_password: newPwd });
          closeModal();
          toast('Password changed! Please log in again.', 'success');
          setTimeout(() => {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            localStorage.removeItem('current_page');
            window.location.reload();
          }, 1500);
        } catch(err) {
          errEl.textContent = err.message;
          errEl.classList.remove('hidden');
        } finally {
          setLoading(btn, false);
        }
      });
    }
  });
}
