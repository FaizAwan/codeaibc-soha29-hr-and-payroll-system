// Reports page: monthly payroll report with totals, printable.
(function () {
  const session = Auth.requireRole(['hr', 'manager']);
  if (!session) return;
  AppCommon.buildShell(session, 'reports.html');
  const esc = AppCommon.esc;
  const money = n => 'PKR ' + Number(n).toLocaleString();

  const monthInput = document.getElementById('month');
  monthInput.value = new Date().toISOString().slice(0, 7);

  async function show() {
    const month = monthInput.value;
    const sal = (await DB.api('GET', '/api/salaries')).data || [];
    const emps = (await DB.api('GET', '/api/employees')).data || [];
    const deps = (await DB.api('GET', '/api/departments')).data || [];
    const rows = sal.filter(s => s.month === month);
    const totalGross = rows.reduce((a, s) => a + s.gross_salary, 0);
    const totalDed = rows.reduce((a, s) => a + s.deductions, 0);
    const totalNet = rows.reduce((a, s) => a + s.net_salary, 0);

    document.getElementById('totals').innerHTML = `
      <div class="stat-card"><div class="num">${money(totalGross)}</div><div class="label">Total gross</div></div>
      <div class="stat-card"><div class="num">${money(totalDed)}</div><div class="label">Total deductions</div></div>
      <div class="stat-card"><div class="num">${money(totalNet)}</div><div class="label">Total net payroll (${esc(month)})</div></div>`;

    document.getElementById('rows').innerHTML = rows.length ? rows.map(s => {
      const e = emps.find(x => x.id === s.employee_id) || {};
      const d = deps.find(x => x.id === e.department_id) || {};
      return `<tr><td>${esc(e.name)}</td><td>${esc(d.name || '-')}</td><td>${s.days_worked}</td>
        <td>${money(s.daily_rate)}</td><td>${money(s.gross_salary)}</td><td>${money(s.deductions)}</td>
        <td><strong>${money(s.net_salary)}</strong></td></tr>`;
    }).join('') : '<tr><td colspan="7" class="empty">No salary slips for this month.</td></tr>';
  }

  document.getElementById('showBtn').addEventListener('click', show);
  show();
})();