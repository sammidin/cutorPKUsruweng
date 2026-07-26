/**
 * auth.js — Handles login & register pages
 */
import { initDB } from './db.js';

// ── Helpers ────────────────────────────────────────────────────────
function $(id) { return document.getElementById(id); }
function showLoader(show) { $('pageLoader').style.display = show ? 'flex' : 'none'; }
function showToast(msg, type = 'info') {
  const c = $('toastContainer');
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.textContent = msg;
  c.appendChild(t);
  setTimeout(() => { t.style.animation = 'slideOutRight 0.3s ease forwards'; setTimeout(() => t.remove(), 300); }, 3000);
}

// ── Toggle password visibility ─────────────────────────────────────
function setupToggle(btnId, inputId) {
  const btn = $(btnId);
  const inp = $(inputId);
  if (!btn || !inp) return;
  btn.addEventListener('click', () => {
    inp.type = inp.type === 'password' ? 'text' : 'password';
    btn.textContent = inp.type === 'password' ? '👁️' : '🙈';
  });
}

// ── Main Init ──────────────────────────────────────────────────────
(async () => {
  const { auth, settings } = await initDB();

  // Apply branding
  const siteName = await settings.get('siteName', 'MotoWash Pro');
  const logo = await settings.get('logo', '');
  document.title = `${document.title.includes('Login') ? 'Login Admin' : 'Daftar'} — ${siteName}`;

  const siteNameEl = $('authSiteName');
  if (siteNameEl) siteNameEl.textContent = siteName;
  if (logo) {
    const logoEl = $('authLogoIcon');
    if (logoEl) { logoEl.innerHTML = `<img src="${logo}" alt="Logo" style="width:48px;height:48px;object-fit:contain;border-radius:var(--r-sm)">`; }
  }

  showLoader(false);

  // ══ LOGIN PAGE ══
  const loginForm = $('loginForm');
  if (loginForm) {
    // Already logged in?
    if (auth.isLoggedIn()) { window.location.href = 'admin.html'; return; }

    setupToggle('togglePassword', 'loginPassword');

    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const username = $('loginUsername').value.trim();
      const password = $('loginPassword').value;
      const errEl = $('loginError');
      const btn = $('loginBtn');

      if (!username || !password) {
        errEl.classList.remove('hidden');
        $('loginErrorMsg').textContent = 'Username dan password wajib diisi.';
        return;
      }

      btn.disabled = true;
      btn.textContent = 'Memproses...';
      errEl.classList.add('hidden');

      try {
        const user = await auth.login(username, password);
        if (user) {
          showToast('Login berhasil! Mengalihkan...', 'success');
          setTimeout(() => { window.location.href = 'admin.html'; }, 800);
        } else {
          errEl.classList.remove('hidden');
          $('loginErrorMsg').textContent = 'Username atau password salah.';
          btn.disabled = false;
          btn.textContent = 'Masuk ke Dashboard';
        }
      } catch (err) {
        errEl.classList.remove('hidden');
        $('loginErrorMsg').textContent = 'Terjadi kesalahan sistem.';
        btn.disabled = false;
        btn.textContent = 'Masuk ke Dashboard';
      }
    });
  }

  // ══ REGISTER PAGE ══
  const registerForm = $('registerForm');
  if (registerForm) {
    // Check if first user
    const hasUsers = await auth.hasUsers();
    const subtitle = $('registerSubtitle');
    if (hasUsers && subtitle) {
      subtitle.textContent = 'Buat akun admin tambahan';
    }

    setupToggle('togglePassword1', 'regPassword');
    setupToggle('togglePassword2', 'regConfirm');

    registerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fullname = $('regFullname').value.trim();
      const username = $('regUsername').value.trim();
      const password = $('regPassword').value;
      const confirm = $('regConfirm').value;
      const errEl = $('registerError');
      const btn = $('registerBtn');

      errEl.classList.add('hidden');

      if (!username || !password || !confirm) {
        errEl.classList.remove('hidden');
        $('registerErrorMsg').textContent = 'Semua field wajib diisi.';
        return;
      }
      if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
        errEl.classList.remove('hidden');
        $('registerErrorMsg').textContent = 'Username tidak valid (3-20 karakter, huruf/angka/underscore).';
        return;
      }
      if (password.length < 6) {
        errEl.classList.remove('hidden');
        $('registerErrorMsg').textContent = 'Password minimal 6 karakter.';
        return;
      }
      if (password !== confirm) {
        errEl.classList.remove('hidden');
        $('registerErrorMsg').textContent = 'Password tidak cocok.';
        return;
      }

      btn.disabled = true;
      btn.textContent = 'Mendaftar...';

      try {
        await auth.register(username, password, fullname, 'admin');
        showToast('Akun berhasil dibuat!', 'success');
        setTimeout(() => { window.location.href = 'login.html'; }, 1000);
      } catch (err) {
        errEl.classList.remove('hidden');
        $('registerErrorMsg').textContent = err.name === 'ConstraintError'
          ? 'Username sudah digunakan, pilih username lain.'
          : 'Terjadi kesalahan sistem.';
        btn.disabled = false;
        btn.textContent = '✅ Buat Akun';
      }
    });
  }
})();
