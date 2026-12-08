// Departments page: add, edit, delete, search with AJAX.
(function () {
  const session = Auth.requireRole(['hr', 'manager']);
  if (!session) return;
  AppCommon.buildShell(session, 'departments.html');
  const canWrite = session.role === 'hr';
  const esc = AppCommon.esc;

  async function load(q) {
    const res = await DB.api('GET', '/api/departments' + (q ? '?q=' + encodeURIComponent(q) : ''));
    const emps = (await DB.api('GET', '/api/employees')).data || [];
    const tbody = document.getElementById('rows');
    if (!res.ok) { tbody.innerHTML = `<tr><td colspan="4">${esc(res.error)}</td></tr>`; return; }
    if (!res.data.length) { tbody.innerHTML = '<tr><td colspan="4" class="empty">No departments found.</td></tr>'; return; }
    tbody.innerHTML = res.data.map(d => `
      <tr><td>${d.id}</td><td>${esc(d.name)}</td>
      <td>${emps.filter(e => e.department_id === d.id).length}</td>
      <td class="no-print">${canWrite ? `<button class="btn btn-sm btn-light" data-edit="${d.id}">Edit</button>
      <button class="btn btn-sm btn-danger" data-del="${d.id}">Delete</button>` : '-'}</td></tr>`).join('');
  }

  document.getElementById('search').addEventListener('input', e => load(e.target.value));

  document.getElementById('addBtn').addEventListener('click', () => {
    AppCommon.openForm('Add department', [{ name: 'name', label: 'Department name' }], {}, async (body) => {
      const res = await DB.api('POST', '/api/departments', body);
      if (res.ok) { AppCommon.toast('Department added', true); load(); }
      return res;
    });
  });

  document.getElementById('rows').addEventListener('click', async (e) => {
    const editId = e.target.dataset.edit;
    const delId = e.target.dataset.del;
    if (editId) {
      const cur = (await DB.api('GET', '/api/departments')).data.find(d => d.id == editId);
      AppCommon.openForm('Edit department', [{ name: 'name', label: 'Department name' }], cur, async (body) => {
        const res = await DB.api('PUT', '/api/departments/' + editId, body);
        if (res.ok) { AppCommon.toast('Saved', true); load(); }
        return res;
      });
    }
    if (delId && AppCommon.confirmBox('Delete this department?')) {
      const res = await DB.api('DELETE', '/api/departments/' + delId);
      AppCommon.toast(res.ok ? 'Deleted' : res.error, res.ok);
      load();
    }
  });

  load();
})();