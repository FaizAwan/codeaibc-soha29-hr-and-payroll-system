// Renew subscription page: shows history and submits payments via DB.api.
(async function () {
  const session = Auth.getSession();
  if (!session) { location.href = '../login.html'; return; }
  if (session.role === 'super_admin') { location.href = '../admin/index.html'; return; }

  const pay = document.getElementById('payForm');
  const msg = document.getElementById('payMsg');

  async function loadHistory() {
    const res = await DB.api('GET', '/api/settings/payment');
    const tbody = document.getElementById('payRows');
    if (!res.ok) { tbody.innerHTML = '<tr><td colspan="5">' + res.error + '</td></tr>'; return; }
    tbody.innerHTML = res.data.length ? res.data.map(p => `
      <tr><td>${(p.created_at || '').slice(0, 10)}</td><td>PKR ${p.amount_pkr}</td><td>${p.method}</td><td>${p.reference || '-'}</td>
      <td><span class="badge ${p.status === 'paid' ? 'badge-green' : 'badge-yellow'}">${p.status}</span></td></tr>`).join('')
      : '<tr><td colspan="5" class="empty">No payments yet.</td></tr>';
  }

  pay.addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await DB.api('POST', '/api/settings/payment', {
      method: document.getElementById('method').value,
      reference: document.getElementById('reference').value.trim()
    });
    msg.textContent = res.ok
      ? (res.data.status === 'paid' ? 'Payment received. Subscription renewed.' : 'Payment submitted. Waiting for super admin approval.')
      : res.error;
    msg.className = 'msg ' + (res.ok ? 'ok' : 'error');
    if (res.ok && res.data.status === 'paid') setTimeout(() => location.href = 'dashboard.html', 1200);
    loadHistory();
  });

  loadHistory();
})();