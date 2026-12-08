// Login page logic.
document.getElementById('loginForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const msg = document.getElementById('loginMsg');
  const email = document.getElementById('email').value;
  const password = document.getElementById('password').value;
  const res = Auth.login(email, password);
  if (!res.ok) {
    msg.textContent = res.error;
    msg.className = 'msg error';
    return;
  }
  window.location.href = res.redirect;
});