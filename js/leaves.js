// Leaves page: request, approve/reject, delete, search with AJAX.
(function () {
  const session = Auth.requireRole(['hr', 'manager', 'employee']);
  if (!session) return;
  AppCommon.buildShell(session, 'leaves.html');
  const esc = AppCommon.esc;
  const canDecide = session.role === 'hr' || session.role === 'manager';

  let employees = [];
  const empName = id => (employees.find(e => e.id === id) || {}).name || '-';

  async function loadEmployees() {
    const res = await DB.api('GET', '/api/employees');
    employees = res.ok ? res.data : [];
  }

  function formFields() {
    const fields = [];
    if (session.role !== 'employee') {
      fields.push({ name: 'employee_id', label: 'Employee', options: employees.map(e => ({ value: e.id, label: e.name })) });
    }
    fields.push(
      { name: 'from_date', label: 'From', type: 'date' },
      { name: 'to_date', label: 'To', type: 'date' },
      { name: 'reason', label: 'Reason' }
    );
    return fields;
  }

  async function load(q) {
    const res = await DB.api('GET', '/api/leaves' + (q ? '?q=' + encodeURIComponent(q) : ''));
    const tbody = document.getElementById('rows');
    if (!res.ok) { tbody.innerHTML = `<tr><td colspan="8">${esc(res.error)}</td></tr>`; return; }
    if (!res.data.length) { tbody.innerHTML = '<tr><td colspan="8" class="empty">No leave requests.</td></tr>'; return; }
    const colour = { pending: 'badge-yellow', approved: 'badge-green', rejected: 'badge-red' };
    tbody.innerHTML = res.data.slice().reverse().map(l => `
      <tr><td>${l.id}</td><td>${esc(empName(l.employee_id))}</td><td>${esc(l.from_date)}</td><td>${esc(l.to_date)}</td>
      <td>${l.days}</td><td>${esc(l.reason)}</td>
      <td><span class="badge ${colour[l.status]}">${esc(l.status)}</span></td>
      <td class="no-print">${canDecide && l.status === 'pending' ? `
        <button class="btn btn-sm btn-primary" data-approve="${l.id}">Approve</button>
        <button class="btn btn-sm btn-light" data-reject="${l.id}">Reject</button>` : ''}
        ${session.role !== 'employee' ? `<button class="btn btn-sm btn-danger" data-del="${l.id}">Delete</button>` : ''}</td></tr>`).join('');
  }

  document.getElementById('search').addEventListener('input', e => load(e.target.value));

  document.getElementById('addBtn').addEventListener('click', () => {
    AppCommon.openForm('Request leave', formFields(), {}, async (body) => {
      const res = await DB.api('POST', '/api/leaves', body);
      if (res.ok) { AppCommon.toast('Leave requested', true); load(); }
      return res;
    });
  });

  document.getElementById('rows').addEventListener('click', async (e) => {
    const d = e.target.dataset;
    if (d.approve || d.reject) {
      const id = d.approve || d.reject;
      const res = await DB.api('PUT', '/api/leaves/' + id + '/decide', { status: d.approve ? 'approved' : 'rejected' });
      AppCommon.toast(res.ok ? 'Updated' : res.error, res.ok);
      load();
    }
    if (d.del && AppCommon.confirmBox('Delete this leave request?')) {
      const res = await DB.api('DELETE', '/api/leaves/' + d.del);
      AppCommon.toast(res.ok ? 'Deleted' : res.error, res.ok);
      load();
    }
  });

  loadEmployees().then(() => load());
})();