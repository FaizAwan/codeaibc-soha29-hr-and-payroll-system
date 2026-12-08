// Shared app-shell helpers: builds the sidebar for the logged-in role,
// shows the user in the top bar, and provides a modal + toast helper.
const AppCommon = (function () {
  const MENUS = {
    hr: [
      ['dashboard.html', 'Dashboard'], ['departments.html', 'Departments'], ['employees.html', 'Employees'],
      ['attendance.html', 'Attendance'], ['leaves.html', 'Leaves'], ['salaries.html', 'Salary Slips'],
      ['reports.html', 'Reports'], ['subscription.html', 'Subscription']
    ],
    manager: [
      ['dashboard.html', 'Dashboard'], ['employees.html', 'Employees'], ['attendance.html', 'Attendance'],
      ['leaves.html', 'Leaves'], ['salaries.html', 'Salary Slips'], ['reports.html', 'Reports']
    ],
    employee: [
      ['dashboard.html', 'My Dashboard'], ['attendance.html', 'My Attendance'],
      ['leaves.html', 'My Leaves'], ['salaries.html', 'My Salary Slips']
    ]
  };

  function buildShell(session, active) {
    const links = (MENUS[session.role] || []).map(([href, label]) =>
      `<a href="${href}" class="${href === active ? 'active' : ''}">${label}</a>`).join('');
    const side = document.querySelector('.sidebar');
    if (side) {
      side.innerHTML = `<a href="dashboard.html" class="brand">PayrollPK</a><nav>${links}<a href="#" id="logoutLink">Logout</a></nav>`;
      document.getElementById('logoutLink').addEventListener('click', (e) => { e.preventDefault(); Auth.logout(); });
    }
    const who = document.getElementById('who');
    if (who) who.textContent = `${session.name} (${session.role.toUpperCase()})`;
  }

  function toast(text, ok) {
    const t = document.createElement('div');
    t.textContent = text;
    t.style.cssText = `position:fixed;bottom:20px;right:20px;padding:.8rem 1rem;border-radius:8px;color:#fff;z-index:200;background:${ok ? '#16a34a' : '#dc2626'}`;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2600);
  }

  // Build a simple form modal. fields: [{name,label,type,options?}]
  function openForm(title, fields, values, onSave) {
    let back = document.getElementById('modalBack');
    if (!back) {
      back = document.createElement('div');
      back.id = 'modalBack';
      back.className = 'modal-back';
      document.body.appendChild(back);
    }
    const inputs = fields.map(f => {
      const val = values && values[f.name] !== undefined ? values[f.name] : '';
      let input;
      if (f.options) {
        input = `<select name="${f.name}">${f.options.map(o => {
          const v = typeof o === 'object' ? o.value : o;
          const l = typeof o === 'object' ? o.label : o;
          return `<option value="${v}" ${String(val) === String(v) ? 'selected' : ''}>${l}</option>`;
        }).join('')}</select>`;
      } else {
        input = `<input name="${f.name}" type="${f.type || 'text'}" value="${String(val).replace(/"/g, '&quot;')}" ${f.step ? `step="${f.step}"` : ''}>`;
      }
      return `<div class="field"><label>${f.label}</label>${input}</div>`;
    }).join('');
    back.innerHTML = `<div class="modal"><h3>${title}</h3><form class="form" id="modalForm">${inputs}
      <p class="msg error" id="modalErr"></p>
      <div style="display:flex;gap:.6rem;justify-content:flex-end">
        <button type="button" class="btn btn-light" id="modalCancel">Cancel</button>
        <button class="btn btn-primary" type="submit">Save</button></div></form></div>`;
    back.classList.add('show');
    document.getElementById('modalCancel').onclick = () => back.classList.remove('show');
    document.getElementById('modalForm').onsubmit = async (e) => {
      e.preventDefault();
      const body = {};
      new FormData(e.target).forEach((v, k) => body[k] = v);
      const res = await onSave(body);
      if (res && res.ok === false) { document.getElementById('modalErr').textContent = res.error; return; }
      back.classList.remove('show');
    };
  }

  function confirmBox(text) { return window.confirm(text); }

  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  return { buildShell, toast, openForm, confirmBox, esc };
})();