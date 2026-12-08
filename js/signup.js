// Signup page logic.
document.getElementById('signupForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const msg = document.getElementById('signupMsg');
  const data = {
    company: document.getElementById('company').value.trim(),
    name: document.getElementById('name').value.trim(),
    email: document.getElementById('email').value.trim(),
    password: document.getElementById('password').value,
    method: document.getElementById('method').value,
    txn: document.getElementById('txn').value.trim()
  };
  if (!data.company || !data.name || !data.email || !data.password) {
    msg.textContent = 'Please fill in all required fields.';
    msg.className = 'msg error';
    return;
  }
  const res = Auth.signup(data);
  if (!res.ok) {
    msg.textContent = res.error;
    msg.className = 'msg error';
    return;
  }
  msg.textContent = data.method === 'Bank Transfer'
    ? 'Account created. Your bank transfer is waiting for super admin approval.'
    : 'Account created and PKR 6,000 payment recorded. Redirecting to login...';
  msg.className = 'msg ok';
  setTimeout(() => window.location.href = 'login.html', 1500);
});