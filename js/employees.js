// Employees page: add, edit, delete, search with AJAX.
(function () {
  const session = Auth.requireRole(['hr', 'manager', 'employee']);
  if (!session) return;
  AppCommon.buildShell(session, 'employees.html');
  const esc = AppCommon.esc;
  const canWrite = session.role === 'hr' || session.role === 'manager';

  let departments = [];

  async function loadDepartments() {
    const res = await DB.api('GET', '/api/departments');
    departments = res.ok ? res.data : [];
  }
  const depName = id => (departments.find(d => d.id === id) || {}).name || '-';

  function formFields() {
    return [
      { name: 'name', label: 'Full name' },
      { name: 'email', label: 'Email', type: 'email' },
      { name: 'phone', label: 'Phone' },
      { name: 'department_id', label: 'Department', options: [{ value: '', label: 'None' }].concat(departments.map(d => ({ value: d.id, label: d.name }))) },
      { name: 'designation', label: 'Designation' },
      { name: 'daily_rate', label: 'Daily rate (PKR)', type: 'number', step: '0.01' },
      { name: 'joined_on', label: 'Joined on', type: 'date' },
      { name: 'status', label: 'Status', options: ['active', 'inactive'] }
    ];
  }

  async function load(q) {
    const res = await DB.api('GET', '/api/employees' + (q ? '?q=' + encodeURIComponent(q) : ''));
    const tbody = document.getElementById('rows');
    if (!res.ok) { tbody.innerHTML = `<tr><td colspan="8">${esc(res.error)}</td></tr>`; return; }
    if (!res.data.length) { tbody.innerHTML = '<tr><td colspan="8" class="empty">No employees found.</td></tr>'; return; }
    tbody.innerHTML = res.data.map(e => `
      <tr><td>${e.id}</td><td>${esc(e.name)}</td><td>${esc(depName(e.department_id))}</td>
      <td>${esc(e.designation)}</td><td>${esc(e.email)}</td><td>PKR ${Number(e.daily_rate).toLocaleString()}</td>
      <td><span class="badge ${e.status === 'active' ? 'badge-green' : 'badge-red'}">${esc(e.status)}</span></td>
      <td class="no-print">${canWrite ? `<button class="btn btn-sm btn-light" data-edit="${e.id}">Edit</button>
      <button class="btn btn-sm btn-danger" data-del="${e.id}">Delete</button>` : '-'}</td></tr>`).join('');
  }

  document.getElementById('search').addEventListener('input', e => load(e.target.value));

  document.getElementById('addBtn').addEventListener('click', async () => {
    await loadDepartments();
    AppCommon.openForm('Add employee', formFields(), { status: 'active' }, async (body) => {
      const res = await DB.api('POST', '/api/employees', body);
      if (res.ok) { AppCommon.toast('Employee added', true); load(); }
      return res;
    });
  });

  document.getElementById('rows').addEventListener('click', async (e) => {
    const editId = e.target.dataset.edit;
    const delId = e.target.dataset.del;
    if (editId) {
      await loadDepartments();
      const cur = (await DB.api('GET', '/api/employees')).data.find(x => x.id == editId);
      AppCommon.openForm('Edit employee', formFields(), cur, async (body) => {
        const res = await DB.api('PUT', '/api/employees/' + editId, body);
        if (res.ok) { AppCommon.toast('Saved', true); load(); }
        return res;
      });
    }
    if (delId && AppCommon.confirmBox('Delete this employee?')) {
      const res = await DB.api('DELETE', '/api/employees/' + delId);
      AppCommon.toast(res.ok ? 'Deleted' : res.error, res.ok);
      load();
    }
  });

  loadDepartments().then(() => load());
})();