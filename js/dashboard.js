// Dashboard: loads totals with fetch-style DB.api calls (no page reload).
(async function () {
  const session = Auth.requireRole(null);
  if (!session) return;
  AppCommon.buildShell(session, 'dashboard.html');

  const res = await DB.api('GET', '/api/dashboard');
  const box = document.getElementById('stats');
  if (!res.ok) { box.innerHTML = `<div class="banner">${res.error}</div>`; return; }
  const d = res.data;
  const card = (label, value) => `<div class="stat-card"><div class="num">${value}</div><div class="label">${label}</div></div>`;

  if (d.role === 'employee') {
    box.innerHTML = card('My record', 'Active') + card('Pending leaves (company)', d.pending_leaves);
  } else {
    box.innerHTML =
      card('Total employees', d.total_employees) +
      card('Departments', d.total_departments) +
      card('Present today', d.present_today) +
      card('Absent today', d.absent_today) +
      card('Pending leaves', d.pending_leaves) +
      (d.role === 'hr' || d.role === 'manager' ? card('Total payroll (PKR)', d.total_payroll.toLocaleString()) : '');
  }
})();