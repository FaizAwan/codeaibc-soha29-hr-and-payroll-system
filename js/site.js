// Public website behaviour: mobile menu and contact form.
(function () {
  const toggle = document.getElementById('navToggle');
  const nav = document.getElementById('mainNav');
  if (toggle && nav) {
    toggle.addEventListener('click', () => nav.classList.toggle('open'));
  }

  const form = document.getElementById('contactForm');
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const msg = document.getElementById('contactMsg');
      const data = {
        name: form.name.value.trim(),
        email: form.email.value.trim(),
        message: form.message.value.trim()
      };
      if (!data.name || !data.email || !data.message) {
        msg.textContent = 'Please fill in all fields.';
        msg.className = 'msg error';
        return;
      }
      // "POST /api/contact" handled by the local data layer (saved to contact_messages table).
      const res = await DB.api('POST', '/api/contact', data);
      msg.textContent = res.ok ? 'Thank you! Your message was saved. We will reply soon.' : res.error;
      msg.className = 'msg ' + (res.ok ? 'ok' : 'error');
      if (res.ok) form.reset();
    });
  }
})();