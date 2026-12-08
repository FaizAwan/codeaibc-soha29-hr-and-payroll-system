// Attendance page: add, edit, delete, search with AJAX.
(function () {
  const session = Auth.requireRole(['hr', 'manager', 'employee']);
  if (!session) return;
  AppCommon.buildShell(session, 'attendance.html');
  const esc = AppCommon.esc;
  const canWrite = session.role === 'hr' || session.role === 'manager';

  let employees = [];
  const empName = id => (employees.find(e => e.id === id) || {}).name || '-';

  function formFields() {
    return [
      { name: 'employee_id', label: 'Employee', options: employees.map(e => ({ value: e.id, label: e.name })) },
      { name: 'date', label: 'Date', type: 'date' },
      { name: 'status', label: 'Status', options: [
        { value: 'present', label: 'Present' }, { value: 'absent', label: 'Absent' }, { value: 'leave', label: 'On leave' }
      ]}
    ];
  }

  async function loadEmployees() {
    const res = await DB.api('GET', '/api/employees');
    employees = res.ok ? res.data : [];
  }

  async function load(q) {
    const res = await DB.api('GET', '/api/attendance' + (q ? '?q=' + encodeURIComponent(q) : ''));
    const tbody = document.getElementById('rows');
    if (!res.ok) { tbody.innerHTML = `<tr><td colspan="5">${esc(res.error)}</td></tr>`; return; }
    if (!res.data.length) { tbody.innerHTML = '<tr><td colspan="5" class="empty">No attendance records.</td></tr>'; return; }
    const colour = { present: 'badge-green', absent: 'badge-red', leave: 'badge-yellow' };
    tbody.innerHTML = res.data.slice().reverse().map(a => `
      <tr><td>${a.id}</td><td>${esc(empName(a.employee_id))}</td><td>${esc(a.date)}</td>
      <td><span class="badge ${colour[a.status] || ''}">${esc(a.status)}</span></td>
      <td class="no-print">${canWrite ? `<button class="btn btn-sm btn-light" data-edit="${a.id}">Edit</button>
      <button class="btn btn-sm btn-danger" data-del="${a.id}">Delete</button>` : '-'}</td></tr>`).join('');
  }

  document.getElementById('search').addEventListener('input', e => load(e.target.value));

  document.getElementById('addBtn').addEventListener('click', () => {
    AppCommon.openForm('Mark attendance', formFields(), { date: new Date().toISOString().slice(0, 10), status: 'present' }, async (body) => {
      const res = await DB.api('POST', '/api/attendance', body);
      if (res.ok) { AppCommon.toast('Attendance saved', true); load(); }
      return res;
    });
  });

  document.getElementById('rows').addEventListener('click', async (e) => {
    const editId = e.target.dataset.edit;
    const delId = e.target.dataset.del;
    if (editId) {
      const cur = (await DB.api('GET', '/api/attendance')).data.find(a => a.id == editId);
      AppCommon.openForm('Edit attendance', formFields(), cur, async (body) => {
        const res = await DB.api('PUT', '/api/attendance/' + editId, body);
        if (res.ok) { AppCommon.toast('Saved', true); load(); }
        return res;
      });
    }
    if (delId && AppCommon.confirmBox('Delete this record?')) {
      const res = await DB.api('DELETE', '/api/attendance/' + delId);
      AppCommon.toast(res.ok ? 'Deleted' : res.error, res.ok);
      load();
    }
  });

  loadEmployees().then(() => load());
})();