// js/db.js
// A small "database" layer that behaves like PostgreSQL tables.
// Data is stored in localStorage as JSON, one key per table.
// Every table row has a tenant_id (except global tables like tenants, plans, super admin data).
// Every read/write goes through DB functions that REQUIRE a tenant_id, so a
// tenant can never see another tenant's rows.

const DB = (function () {
  const PREFIX = 'payrollpk_';

  // ---------- low level storage ----------
  function readTable(name) {
    const raw = localStorage.getItem(PREFIX + name);
    return raw ? JSON.parse(raw) : [];
  }
  function writeTable(name, rows) {
    localStorage.setItem(PREFIX + name, JSON.stringify(rows));
  }
  function nextId(rows) {
    return rows.reduce((max, r) => Math.max(max, r.id), 0) + 1;
  }
  function now() {
    return new Date().toISOString();
  }

  // ---------- seed data (first run only) ----------
  function seed() {
    if (localStorage.getItem(PREFIX + 'seeded')) return;
    writeTable('plans', [
      { id: 1, name: 'Business', price_pkr: 6000, duration_days: 30 }
    ]);
    writeTable('tenants', []);
    writeTable('users', [
      // Super admin has tenant_id null (global, not tied to any company)
      { id: 1, tenant_id: null, name: 'Super Admin', email: 'admin@payrollpk.example', password_hash: hash('admin123'), role: 'super_admin', employee_id: null, active: true }
    ]);
    writeTable('subscriptions', []);
    writeTable('payments', []);
    writeTable('contact_messages', []);
    writeTable('departments', []);
    writeTable('employees', []);
    writeTable('attendance', []);
    writeTable('leaves', []);
    writeTable('salaries', []);
    localStorage.setItem(PREFIX + 'seeded', '1');
  }

  // ---------- password safety ----------
  // Demo only: a simple salted hash. A real Django app uses PBKDF2 (make_password).
  function hash(text) {
    let h = 5381;
    const salted = 'payrollpk-salt:' + text;
    for (let i = 0; i < salted.length; i++) {
      h = ((h << 5) + h) + salted.charCodeAt(i);
      h |= 0;
    }
    return 'h1$' + (h >>> 0).toString(16);
  }

  // ---------- tenant scoped queries ----------
  // Every helper requires tenantId. Super admin uses tenantId = null via the "global" helpers.
  function scoped(table, tenantId) {
    return readTable(table).filter(r => r.tenant_id === tenantId);
  }
  function insert(table, tenantId, data) {
    const rows = readTable(table);
    const row = Object.assign({ id: nextId(rows), tenant_id: tenantId, created_at: now() }, data);
    rows.push(row);
    writeTable(table, rows);
    return row;
  }
  function update(table, tenantId, id, data) {
    const rows = readTable(table);
    const idx = rows.findIndex(r => r.id === id && r.tenant_id === tenantId);
    if (idx === -1) return null; // not found OR belongs to another tenant
    rows[idx] = Object.assign({}, rows[idx], data, { updated_at: now() });
    writeTable(table, rows);
    return rows[idx];
  }
  function remove(table, tenantId, id) {
    const rows = readTable(table);
    const remaining = rows.filter(r => !(r.id === id && r.tenant_id === tenantId));
    if (remaining.length === rows.length) return false;
    writeTable(table, remaining);
    return true;
  }

  // ---------- AJAX style API (like fetch to a Django view) ----------
  // The page calls DB.api(method, url, body). It returns { ok, data } or { ok:false, error }.
  // This is a fake server response; the logic mirrors what Django views would do.
  async function api(method, url, body) {
    // Tiny delay so the UI behaves like a real network call.
    await new Promise(r => setTimeout(r, 60));
    try {
      return await route(method, url, body || {});
    } catch (err) {
      return { ok: false, error: err.message || 'Server error' };
    }
  }

  function getSession() {
    const raw = sessionStorage.getItem(PREFIX + 'session');
    return raw ? JSON.parse(raw) : null;
  }

  async function route(method, url, body) {
    const session = getSession();
    const clean = url.split('?')[0];
    const params = new URLSearchParams(url.split('?')[1] || '');

    // Public routes
    if (method === 'POST' && clean === '/api/contact') {
      if (!body.name || !body.email || !body.message) return { ok: false, error: 'All fields are required.' };
      insert('contact_messages', null, body);
      return { ok: true };
    }
    if (method === 'POST' && clean === '/api/login') {
      const user = readTable('users').find(u => u.email === body.email && u.password_hash === hash(body.password));
      if (!user || !user.active) return { ok: false, error: 'Wrong email or password.' };
      return { ok: true, data: { user_id: user.id } };
    }

    // All routes below need a logged in session
    if (!session) return { ok: false, error: 'Please login first.', code: 401 };
    const tenantId = session.tenant_id; // null for super admin

    // Super admin routes
    if (clean.startsWith('/api/admin/')) {
      if (session.role !== 'super_admin') return { ok: false, error: 'Forbidden', code: 403 };
      return adminRoute(method, clean, body);
    }

    // Subscription gate: block tenants with unpaid / expired plans
    if (tenantId !== null && !isSubscriptionActive(tenantId)) {
      return { ok: false, error: 'Your subscription is unpaid or expired. Please renew.', code: 402 };
    }

    // Each module
    if (clean.startsWith('/api/dashboard')) return dashboardRoute(tenantId, session);
    if (clean.startsWith('/api/departments')) return crud('departments', tenantId, method, clean, body, session, departmentFields);
    if (clean.startsWith('/api/employees')) return crud('employees', tenantId, method, clean, body, session, employeeFields);
    if (clean.startsWith('/api/attendance')) return crud('attendance', tenantId, method, clean, body, session, attendanceFields);
    if (clean.startsWith('/api/leaves')) return leaveRoute(tenantId, method, clean, body, session, params);
    if (clean.startsWith('/api/salaries')) return salaryRoute(tenantId, method, clean, body, session, params);
    if (clean.startsWith('/api/settings/payment')) return paymentRoute(tenantId, method, body, session);
    return { ok: false, error: 'Not found', code: 404 };
  }

  // ---------- subscription ----------
  function isSubscriptionActive(tenantId) {
    const subs = scoped('subscriptions', tenantId);
    const latest = subs.sort((a, b) => new Date(b.ends_at) - new Date(a.ends_at))[0];
    if (!latest) return false;
    return latest.status === 'active' && new Date(latest.ends_at) > new Date();
  }

  // ---------- column whitelists (safety: only known fields are saved) ----------
  const departmentFields = ['name'];
  const employeeFields = ['name', 'email', 'phone', 'department_id', 'designation', 'daily_rate', 'joined_on', 'role', 'status'];
  const attendanceFields = ['employee_id', 'date', 'status'];

  // ---------- generic CRUD with search ----------
  // Routes: GET /api/x?q=  (list)   POST /api/x (create)   PUT /api/x/:id   DELETE /api/x/:id
  function crud(table, tenantId, method, url, body, session, fields) {
    const parts = url.split('/');
    const id = parts[3] ? Number(parts[3]) : null;
    const q = (new URLSearchParams(url.split('?')[1] || '')).get('q') || '';

    // Employees-only role may only read; managers/HR may write
    const canWrite = session.role === 'hr' || session.role === 'manager';
    if (method !== 'GET' && !canWrite) return { ok: false, error: 'You do not have permission.', code: 403 };
    if (method !== 'GET' && session.role === 'manager' && table === 'departments') {
      return { ok: false, error: 'Only HR can change departments.', code: 403 };
    }

    if (method === 'GET') {
      let rows = scoped(table, tenantId);
      if (session.role === 'employee' && table === 'employees') {
        rows = rows.filter(r => r.id === session.employee_id);
      }
      if (session.role === 'employee' && table === 'attendance') {
        rows = rows.filter(r => r.employee_id === session.employee_id);
      }
      if (q) rows = rows.filter(r => JSON.stringify(r).toLowerCase().includes(q.toLowerCase()));
      return { ok: true, data: rows };
    }
    if (method === 'POST') {
      const clean = pick(body, fields);
      const err = validate(table, clean, tenantId);
      if (err) return { ok: false, error: err };
      const row = insert(table, tenantId, clean);
      return { ok: true, data: row };
    }
    if (method === 'PUT') {
      const clean = pick(body, fields);
      const err = validate(table, clean, tenantId);
      if (err) return { ok: false, error: err };
      const row = update(table, tenantId, id, clean);
      return row ? { ok: true, data: row } : { ok: false, error: 'Record not found.', code: 404 };
    }
    if (method === 'DELETE') {
      const ok = remove(table, tenantId, id);
      return ok ? { ok: true } : { ok: false, error: 'Record not found.', code: 404 };
    }
    return { ok: false, error: 'Method not allowed', code: 405 };
  }

  function pick(body, fields) {
    const out = {};
    fields.forEach(f => { if (body[f] !== undefined) out[f] = body[f]; });
    return out;
  }

  function validate(table, row, tenantId) {
    if (table === 'employees') {
      if (!row.name) return 'Employee name is required.';
      if (row.daily_rate !== undefined && (isNaN(row.daily_rate) || Number(row.daily_rate) < 0)) return 'Daily rate must be a positive number.';
      if (row.department_id) {
        const dep = scoped('departments', tenantId).find(d => d.id === Number(row.department_id));
        if (!dep) return 'Department does not belong to your company.';
      }
      row.daily_rate = Number(row.daily_rate || 0);
      row.department_id = row.department_id ? Number(row.department_id) : null;
    }
    if (table === 'departments' && !row.name) return 'Department name is required.';
    if (table === 'attendance') {
      if (!row.employee_id || !row.date) return 'Employee and date are required.';
      if (!scoped('employees', tenantId).find(e => e.id === Number(row.employee_id))) return 'Employee not found in your company.';
      row.employee_id = Number(row.employee_id);
    }
    return null;
  }

  // ---------- dashboard ----------
  function dashboardRoute(tenantId, session) {
    const employees = scoped('employees', tenantId);
    const leaves = scoped('leaves', tenantId);
    const salaries = scoped('salaries', tenantId);
    const today = new Date().toISOString().slice(0, 10);
    const attToday = scoped('attendance', tenantId).filter(a => a.date === today);
    return {
      ok: true,
      data: {
        total_employees: employees.length,
        total_departments: scoped('departments', tenantId).length,
        present_today: attToday.filter(a => a.status === 'present').length,
        absent_today: attToday.filter(a => a.status === 'absent').length,
        pending_leaves: leaves.filter(l => l.status === 'pending').length,
        total_payroll: salaries.reduce((s, x) => s + Number(x.net_salary), 0),
        role: session.role
      }
    };
  }

  // ---------- leaves ----------
  function leaveRoute(tenantId, method, url, body, session, params) {
    const parts = url.split('?')[0].split('/');
    const id = parts[3] ? Number(parts[3]) : null;
    const action = parts[4] || '';
    if (method === 'GET') {
      let rows = scoped('leaves', tenantId);
      if (session.role === 'employee') rows = rows.filter(r => r.employee_id === session.employee_id);
      const q = params.get('q') || '';
      if (q) rows = rows.filter(r => JSON.stringify(r).toLowerCase().includes(q.toLowerCase()));
      return { ok: true, data: rows };
    }
    if (method === 'POST' && !id) {
      // Any role can request leave for themselves; HR/manager can pick any employee.
      const employeeId = session.role === 'employee' ? session.employee_id : Number(body.employee_id);
      if (!scoped('employees', tenantId).find(e => e.id === employeeId)) return { ok: false, error: 'Employee not found.' };
      if (!body.from_date || !body.to_date || !body.reason) return { ok: false, error: 'Dates and reason are required.' };
      const days = daysBetween(body.from_date, body.to_date);
      if (days <= 0) return { ok: false, error: 'End date must be on or after start date.' };
      const row = insert('leaves', tenantId, { employee_id: employeeId, from_date: body.from_date, to_date: body.to_date, days, reason: body.reason, status: 'pending' });
      return { ok: true, data: row };
    }
    if (method === 'PUT' && id && action === 'decide') {
      if (session.role === 'employee') return { ok: false, error: 'Only HR or manager can approve.', code: 403 };
      const row = update('leaves', tenantId, id, { status: body.status === 'approved' ? 'approved' : 'rejected' });
      return row ? { ok: true, data: row } : { ok: false, error: 'Leave not found.' };
    }
    if (method === 'DELETE' && id) {
      if (session.role === 'employee') return { ok: false, error: 'You cannot delete leave.', code: 403 };
      return remove('leaves', tenantId, id) ? { ok: true } : { ok: false, error: 'Leave not found.' };
    }
    return { ok: false, error: 'Not allowed', code: 405 };
  }

  function daysBetween(a, b) {
    return Math.round((new Date(b) - new Date(a)) / 86400000) + 1;
  }

  // ---------- salaries ----------
  // salary = days worked * daily rate - deductions
  function salaryRoute(tenantId, method, url, body, session, params) {
    const parts = url.split('?')[0].split('/');
    const id = parts[3] ? Number(parts[3]) : null;
    if (method === 'GET') {
      let rows = scoped('salaries', tenantId);
      if (session.role === 'employee') rows = rows.filter(r => r.employee_id === session.employee_id);
      const q = params.get('q') || '';
      if (q) rows = rows.filter(r => JSON.stringify(r).toLowerCase().includes(q.toLowerCase()));
      return { ok: true, data: rows };
    }
    if (session.role === 'employee') return { ok: false, error: 'You cannot generate salaries.', code: 403 };
    if (method === 'POST' && !id) {
      const emp = scoped('employees', tenantId).find(e => e.id === Number(body.employee_id));
      if (!emp) return { ok: false, error: 'Employee not found.' };
      const month = body.month; // e.g. 2025-05
      if (!month) return { ok: false, error: 'Month is required.' };
      const deductions = Number(body.deductions || 0);
      const daysWorked = countPresentDays(tenantId, emp.id, month);
      const row = buildSalary(emp, month, daysWorked, deductions);
      const dup = scoped('salaries', tenantId).find(s => s.employee_id === emp.id && s.month === month);
      if (dup) return { ok: false, error: 'Salary already generated for this month. Edit it instead.' };
      return { ok: true, data: insert('salaries', tenantId, row) };
    }
    if (method === 'PUT' && id) {
      const existing = scoped('salaries', tenantId).find(s => s.id === id);
      if (!existing) return { ok: false, error: 'Salary not found.' };
      const emp = scoped('employees', tenantId).find(e => e.id === existing.employee_id);
      const deductions = Number(body.deductions !== undefined ? body.deductions : existing.deductions);
      const days = Number(body.days_worked !== undefined ? body.days_worked : existing.days_worked);
      const row = buildSalary(emp, existing.month, days, deductions);
      return { ok: true, data: update('salaries', tenantId, id, row) };
    }
    if (method === 'DELETE' && id) {
      return remove('salaries', tenantId, id) ? { ok: true } : { ok: false, error: 'Salary not found.' };
    }
    return { ok: false, error: 'Not allowed', code: 405 };
  }

  function countPresentDays(tenantId, employeeId, month) {
    return scoped('attendance', tenantId).filter(a =>
      a.employee_id === employeeId && a.date.startsWith(month) && a.status === 'present'
    ).length;
  }

  function buildSalary(emp, month, daysWorked, deductions) {
    const gross = round2(daysWorked * Number(emp.daily_rate));
    const net = round2(gross - deductions);
    return {
      employee_id: emp.id,
      month: month,
      days_worked: daysWorked,
      daily_rate: Number(emp.daily_rate),
      gross_salary: gross,
      deductions: deductions,
      net_salary: net < 0 ? 0 : net
    };
  }
  function round2(n) { return Math.round(n * 100) / 100; }

  // ---------- payment settings (tenant pays / submits transaction) ----------
  function paymentRoute(tenantId, method, body, session) {
    if (method === 'POST') {
      if (session.role !== 'hr') return { ok: false, error: 'Only the HR officer can pay.', code: 403 };
      const pay = insert('payments', tenantId, {
        amount_pkr: 6000,
        method: body.method || 'JazzCash',
        reference: body.reference || '',
        status: body.method === 'Bank Transfer' ? 'pending' : 'paid'
      });
      if (pay.status === 'paid') renewSubscription(tenantId);
      return { ok: true, data: pay };
    }
    return { ok: true, data: scoped('payments', tenantId) };
  }

  function renewSubscription(tenantId) {
    const ends = new Date(Date.now() + 30 * 86400000).toISOString();
    insert('subscriptions', tenantId, { plan_id: 1, status: 'active', starts_at: now(), ends_at: ends });
  }

  // ---------- super admin ----------
  function adminRoute(method, url, body) {
    const parts = url.split('?')[0].split('/'); // ['', 'api', 'admin', 'x', id]
    const what = parts[3];
    const id = parts[4] ? Number(parts[4]) : null;
    if (what === 'tenants' && method === 'GET') {
      return { ok: true, data: readTable('tenants').map(t => ({ ...t, active_subscription: isSubscriptionActive(t.id) })) };
    }
    if (what === 'payments' && method === 'GET') {
      return { ok: true, data: readTable('payments') };
    }
    if (what === 'payments' && method === 'PUT' && id) {
      const pay = readTable('payments').find(p => p.id === id);
      if (!pay) return { ok: false, error: 'Payment not found.' };
      const row = update('payments', pay.tenant_id, id, { status: body.status });
      if (row && body.status === 'paid') renewSubscription(pay.tenant_id);
      return { ok: true, data: row };
    }
    if (what === 'tenants' && method === 'PUT' && id) {
      const row = readTable('tenants').find(t => t.id === id);
      if (!row) return { ok: false, error: 'Tenant not found.' };
      const updated = update('tenants', null, id, { status: body.status });
      return { ok: true, data: updated };
    }
    if (what === 'plans' && method === 'GET') return { ok: true, data: readTable('plans') };
    if (what === 'contacts' && method === 'GET') return { ok: true, data: readTable('contact_messages') };
    return { ok: false, error: 'Not found', code: 404 };
  }

  // Export internal helpers used by auth.js
  seed();
  return {
    api,
    hash,
    readTable,
    writeTable,
    insert,
    update,
    remove,
    scoped,
    nextId,
    now,
    renewSubscription,
    isSubscriptionActive,
    PREFIX
  };
})();