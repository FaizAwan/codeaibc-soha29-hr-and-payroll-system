// Super admin panel: tenants, payments approval, plans, contact messages.
(async function () {
  const session = Auth.getSession();
  if (!session || session.role !== 'super_admin') { location.href = '../login.html'; return; }
  const esc = AppCommon ? AppCommon.esc : (s => String(s));
  document.getElementById('who').textContent = session.name + ' (SUPER ADMIN)';
  document.getElementById('logoutLink').addEventListener('click', e => { e.preventDefault(); Auth.logout(); });

  const page = location.pathname.split('/').pop() || 'index.html';
  const money = n => 'PKR ' + Number(n).toLocaleString();

  // Dashboard totals
  if (page === 'index.html' || page === '') {
    const tenants = (await DB.api('GET', '/api/admin/tenants')).data || [];
    const pays = (await DB.api('GET', '/api/admin/payments')).data || [];
    const paid = pays.filter(p => p.status === 'paid').reduce((a, p) => a + p.amount_pkr, 0);
    const card = (l, v) => `<div class="stat-card"><div class="num">${v}</div><div class="label">${l}</div></div>`;
    document.getElementById('stats').innerHTML =
      card('Total tenants', tenants.length) +
      card('Active subscriptions', tenants.filter(t => t.active_subscription).length) +
      card('Pending payments', pays.filter(p => p.status === 'pending').length) +
      card('Revenue (PKR)', paid.toLocaleString());
  }

  // Tenants: block / unblock, search
  if (page === 'tenants.html') {
    async function loadTenants(q) {
      let rows = (await DB.api('GET', '/api/admin/tenants')).data || [];
      if (q) rows = rows.filter(t => t.name.toLowerCase().includes(q.toLowerCase()));
      document.getElementById('rows').innerHTML = rows.length ? rows.map(t => `
        <tr><td>${t.id}</td><td>${esc(t.name)}</td>
        <td><span class="badge ${t.status === 'active' ? 'badge-green' : 'badge-red'}">${t.status}</span></td>
        <td><span class="badge ${t.active_subscription ? 'badge-green' : 'badge-yellow'}">${t.active_subscription ? 'Active' : 'Unpaid / expired'}</span></td>
        <td><button class="btn btn-sm ${t.status === 'active' ? 'btn-danger' : 'btn-primary'}" data-id="${t.id}" data-status="${t.status === 'active' ? 'blocked' : 'active'}">
        ${t.status === 'active' ? 'Block' : 'Unblock'}</button></td></tr>`).join('')
        : '<tr><td colspan="5" class="empty">No tenants.</td></tr>';
    }
    document.getElementById('search').addEventListener('input', e => loadTenants(e.target.value));
    document.getElementById('rows').addEventListener('click', async (e) => {
      const id = e.target.dataset.id;
      if (!id) return;
      await DB.api('PUT', '/api/admin/tenants/' + id, { status: e.target.dataset.status });
      loadTenants();
    });
    loadTenants();
  }

  // Payments: approve bank transfers
  if (page === 'payments.html') {
    async function loadPayments() {
      const tenants = (await DB.api('GET', '/api/admin/tenants')).data || [];
      const pays = (await DB.api('GET', '/api/admin/payments')).data || [];
      document.getElementById('rows').innerHTML = pays.length ? pays.slice().reverse().map(p => {
        const t = tenants.find(x => x.id === p.tenant_id) || {};
        return `<tr><td>${p.id}</td><td>${esc(t.name)}</td><td>${money(p.amount_pkr)}</td><td>${esc(p.method)}</td>
          <td>${esc(p.reference || '-')}</td>
          <td><span class="badge ${p.status === 'paid' ? 'badge-green' : 'badge-yellow'}">${p.status}</span></td>
          <td>${p.status === 'pending' ? `<button class="btn btn-sm btn-primary" data-approve="${p.id}">Approve</button>` : '-'}</td></tr>`;
      }).join('') : '<tr><td colspan="7" class="empty">No payments.</td></tr>';
    }
    document.getElementById('rows').addEventListener('click', async (e) => {
      const id = e.target.dataset.approve;
      if (!id) return;
      await DB.api('PUT', '/api/admin/payments/' + id, { status: 'paid' });
      AppCommon.toast('Payment approved and subscription renewed', true);
      loadPayments();
    });
    loadPayments();
  }

  // Plans
  if (page === 'plans.html') {
    const plans = (await DB.api('GET', '/api/admin/plans')).data || [];
    document.getElementById('rows').innerHTML = plans.map(p => `
      <tr><td>${p.id}</td><td>${esc(p.name)}</td><td>${Number(p.price_pkr).toLocaleString()}</td><td>${p.duration_days}</td></tr>`).join('');
  }

  // Contact messages
  if (page === 'contacts.html') {
    const msgs = (await DB.api('GET', '/api/admin/contacts')).data || [];
    document.getElementById('rows').innerHTML = msgs.length ? msgs.slice().reverse().map(m => `
      <tr><td>${m.id}</td><td>${esc(m.name)}</td><td>${esc(m.email)}</td><td>${esc(m.message)}</td><td>${(m.created_at || '').slice(0, 10)}</td></tr>`).join('')
      : '<tr><td colspan="5" class="empty">No messages yet.</td></tr>';
  }
})();