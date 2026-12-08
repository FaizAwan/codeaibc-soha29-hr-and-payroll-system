// js/auth.js
// Sign up, login, logout, session and page guards.
// Roles: hr (HR officer), manager, employee, super_admin.

const Auth = (function () {
  const SESSION_KEY = 'payrollpk_session';

  function getSession() {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  }

  function setSession(user) {
    const session = {
      user_id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      tenant_id: user.tenant_id,
      employee_id: user.employee_id || null
    };
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return session;
  }

  function logout() {
    sessionStorage.removeItem(SESSION_KEY);
    window.location.href = 'login.html';
  }

  // Login: finds the user, checks password hash, checks subscription for tenant users.
  function login(email, password) {
    const users = DB.readTable('users');
    const user = users.find(u => u.email === email.trim().toLowerCase() && u.password_hash === DB.hash(password));
    if (!user || !user.active) return { ok: false, error: 'Wrong email or password.' };

    if (user.role !== 'super_admin') {
      const tenant = DB.readTable('tenants').find(t => t.id === user.tenant_id);
      if (!tenant || tenant.status === 'blocked') {
        return { ok: false, error: 'This company account is blocked. Contact support.' };
      }
      if (!DB.isSubscriptionActive(user.tenant_id)) {
        // Still allow login so the user sees the "renew" screen, but app pages block them.
        setSession(user);
        return { ok: true, redirect: 'app/subscription.html' };
      }
    }
    setSession(user);
    return { ok: true, redirect: user.role === 'super_admin' ? 'admin/index.html' : 'app/dashboard.html' };
  }

  // Signup: creates tenant, HR officer user, subscription and payment record.
  function signup(data) {
    const email = data.email.trim().toLowerCase();
    if (DB.readTable('users').some(u => u.email === email)) {
      return { ok: false, error: 'This email is already registered.' };
    }
    if (data.password.length < 6) return { ok: false, error: 'Password must be at least 6 characters.' };

    const tenant = DB.insert('tenants', null, { name: data.company, status: 'active' });
    // Fix tenant_id on tenant row: a tenant owns itself
    DB.update('tenants', null, tenant.id, {});

    const user = DB.insert('users', tenant.id, {
      name: data.name,
      email: email,
      password_hash: DB.hash(data.password),
      role: 'hr',
      employee_id: null,
      active: true
    });

    const method = data.method;
    const status = method === 'Bank Transfer' ? 'pending' : 'paid';
    DB.insert('payments', tenant.id, {
      amount_pkr: 6000,
      method: method,
      reference: data.txn || '',
      status: status
    });

    if (status === 'paid') {
      DB.renewSubscription(tenant.id);
    } else {
      // Bank transfer: subscription waits for super admin approval
      DB.insert('subscriptions', tenant.id, { plan_id: 1, status: 'pending', starts_at: DB.now(), ends_at: DB.now() });
    }
    return { ok: true, user: user };
  }

  // Page guard: call on every app page. Redirects if not logged in or wrong role.
  function requireRole(allowedRoles) {
    const session = getSession();
    if (!session) {
      window.location.href = '../login.html';
      return null;
    }
    if (!DB.isSubscriptionActive(session.tenant_id) && session.role !== 'super_admin') {
      if (!location.pathname.endsWith('subscription.html')) {
        window.location.href = 'subscription.html';
      }
      return session;
    }
    if (allowedRoles && !allowedRoles.includes(session.role)) {
      window.location.href = 'dashboard.html';
      return null;
    }
    return session;
  }

  return { login, signup, logout, getSession, requireRole, setSession };
})();