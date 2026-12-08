// Salary slips: generate, edit, delete, search with AJAX.
// Formula: salary = days_worked * daily_rate - deductions.
(function () {
  const session = Auth.requireRole(['hr', 'manager', 'employee']);
  if (!session) return;
  AppCommon.buildShell(session, 'salaries.html');
  const esc = AppCommon.esc;
  const canWrite = session.role === 'hr' || session.role === 'manager';

  let employees = [];
  const empName = id => (employees.find(e => e.id === id) || {}).name || '-';
  const money = n => 'PKR ' + Number(n).toLocaleString();

  async function loadEmployees() {
    const res = await DB.api('GET', '/api/employees');
    employees = res.ok ? res.data : [];
  }

  async function load(q) {
    const res = await DB.api('GET', '/api/salaries' + (q ? '?q=' + encodeURIComponent(q) : ''));
    const tbody = document.getElementById('rows');
    if (!res.ok) { tbody.innerHTML = `<tr><td colspan="9">${esc(res.error)}</td></tr>`; return; }
    if (!res.data.length) { tbody.innerHTML = '<tr><td colspan="9" class="empty">No salary slips yet.</td></tr>'; return; }
    tbody.innerHTML = res.data.slice().reverse().map(s => `
      <tr><td>${s.id}</td><td>${esc(empName(s.employee_id))}</td><td>${esc(s.month)}</td>
      <td>${s.days_worked}</td><td>${money(s.daily_rate)}</td><td>${money(s.gross_salary)}</td>
      <td>${money(s.deductions)}</td><td><strong>${money(s.net_salary)}</strong></td>
      <td class="no-print">
        <button class="btn btn-sm btn-light" data-print="${s.id}">Slip</button>
        ${canWrite ? `<button class="btn btn-sm btn-light" data-edit="${s.id}">Edit</button>
        <button class="btn btn-sm btn-danger" data-del="${s.id}">Delete</button>` : ''}</td></tr>`).join('');
  }

  function slipFields() {
    return [
      { name: 'employee_id', label: 'Employee', options: employees.map(e => ({ value: e.id, label: e.name })) },
      { name: 'month', label: 'Month (YYYY-MM)', type: 'month' },
      { name: 'deductions', label: 'Deductions (PKR)', type: 'number', step: '0.01' }
    ];
  }

  document.getElementById('search').addEventListener('input', e => load(e.target.value));

  document.getElementById('addBtn').addEventListener('click', () => {
    AppCommon.openForm('Generate salary slip', slipFields(), { deductions: 0 }, async (body) => {
      const res = await DB.api('POST', '/api/salaries', body);
      if (res.ok) { AppCommon.toast('Slip generated', true); load(); }
      return res;
    });
  });

  document.getElementById('rows').addEventListener('click', async (e) => {
    const d = e.target.dataset;
    if (d.print) return printSlip(Number(d.print));
    if (d.edit) {
      const cur = (await DB.api('GET', '/api/salaries')).data.find(s => s.id == d.edit);
      AppCommon.openForm('Edit salary slip', [
        { name: 'days_worked', label: 'Days worked', type: 'number' },
        { name: 'deductions', label: 'Deductions (PKR)', type: 'number', step: '0.01' }
      ], cur, async (body) => {
        const res = await DB.api('PUT', '/api/salaries/' + d.edit, body);
        if (res.ok) { AppCommon.toast('Saved', true); load(); }
        return res;
      });
    }
    if (d.del && AppCommon.confirmBox('Delete this slip?')) {
      const res = await DB.api('DELETE', '/api/salaries/' + d.del);
      AppCommon.toast(res.ok ? 'Deleted' : res.error, res.ok);
      load();
    }
  });

  // Printable salary slip in a new window
  async function printSlip(id) {
    const s = (await DB.api('GET', '/api/salaries')).data.find(x => x.id === id);
    if (!s) return;
    const w = window.open('', '_blank', 'width=600,height=700');
    w.document.write(`<!DOCTYPE html><html><head><title>Salary Slip</title>
      <link rel="stylesheet" href="../css/stylex.css"></head><body style="padding:2rem">
      <h2>Salary Slip - ${esc(empName(s.employee_id))}</h2>
      <p>Month: ${esc(s.month)}</p>
      <table><tr><th>Days worked</th><td>${s.days_worked}</td></tr>
      <tr><th>Daily rate</th><td>${money(s.daily_rate)}</td></tr>
      <tr><th>Gross (days &times; rate)</th><td>${money(s.gross_salary)}</td></tr>
      <tr><th>Deductions</th><td>${money(s.deductions)}</td></tr>
      <tr><th>Net pay</th><td><strong>${money(s.net_salary)}</strong></td></tr></table>
      <p class="no-print"><button onclick="window.print()">Print</button></p></body></html>`);
    w.document.close();
  }

  loadEmployees().then(() => load());
})();