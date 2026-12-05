/**
 * Wizzy AI - Authentication Logic (Login & Register)
 */
document.addEventListener('DOMContentLoaded', async () => {
  const { API_BASE_URL, redirectIfAuthenticated, apiFetch, setAuth, showAlert, clearAlert, openModal, closeModal } = window.Wizzy;

  // Handle OAuth callback redirect (?oauth_token=... or ?oauth_error=...)
  const params = new URLSearchParams(window.location.search);
  const oauthToken = params.get('oauth_token');
  const oauthError = params.get('oauth_error');
  if (oauthToken) {
    try {
      setAuth(oauthToken, null, true);
      const me = await apiFetch('/auth/me');
      setAuth(oauthToken, me.user, true);
      window.location.href = 'dashboard.html';
      return;
    } catch (err) {
      if (document.getElementById('loginAlert')) {
        showAlert('loginAlert', err.message || 'OAuth sign-in failed.');
      }
    }
  }
  if (oauthError && document.getElementById('loginAlert')) {
    showAlert('loginAlert', oauthError);
  }

  // Redirect already authenticated users on login/register pages only
  const isResetPage = Boolean(document.getElementById('resetPasswordForm'));
  if (!isResetPage && redirectIfAuthenticated()) return;

  // Check for expired session or reset success query param
  if (params.get('expired') === '1' && document.getElementById('loginAlert')) {
    showAlert('loginAlert', 'Your session has expired. Please sign in again.', 'warning');
  }
  if (params.get('reset') === '1' && document.getElementById('loginAlert')) {
    showAlert('loginAlert', 'Password reset successfully! Please sign in with your new password.', 'success');
  }

  // Show/Hide Password Toggles
  document.querySelectorAll('[data-toggle-password]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-toggle-password');
      const input = document.getElementById(targetId);
      if (!input) return;
      const isHidden = input.type === 'password';
      input.type = isHidden ? 'text' : 'password';
      const icon = btn.querySelector('.material-symbols-outlined');
      if (icon) icon.textContent = isHidden ? 'visibility_off' : 'visibility';
      btn.setAttribute('aria-label', isHidden ? 'Hide password' : 'Show password');
    });
  });

  // Password Strength Meter (Register page)
  const regPasswordInput = document.getElementById('password');
  const strengthBar = document.getElementById('passwordStrengthBar');
  const strengthText = document.getElementById('passwordStrengthText');
  if (regPasswordInput && strengthBar && strengthText) {
    regPasswordInput.addEventListener('input', () => {
      const val = regPasswordInput.value;
      if (!val) {
        strengthBar.style.width = '0%';
        strengthText.textContent = 'Use 8+ chars with letters, numbers & symbols';
        return;
      }
      let score = 0;
      if (val.length >= 6) score += 1;
      if (val.length >= 10) score += 1;
      if (/[A-Z]/.test(val) && /[a-z]/.test(val)) score += 1;
      if (/\d/.test(val) && /[^A-Za-z0-9]/.test(val)) score += 1;

      const levels = [
        { width: '25%', color: '#DC2626', label: 'Weak password' },
        { width: '50%', color: '#B45309', label: 'Fair password' },
        { width: '75%', color: '#1D4ED8', label: 'Good password' },
        { width: '100%', color: '#15803D', label: 'Strong password' },
      ];
      const lvl = levels[Math.max(0, Math.min(3, score - 1))];
      strengthBar.style.width = lvl.width;
      strengthBar.style.backgroundColor = lvl.color;
      strengthText.textContent = lvl.label;
    });
  }

  // Terms of Service & Privacy Policy Modals
  document.getElementById('openTermsBtn')?.addEventListener('click', () => openModal('termsModal'));
  document.getElementById('openPrivacyBtn')?.addEventListener('click', () => openModal('privacyModal'));
  document.getElementById('acceptTermsFromModalBtn')?.addEventListener('click', () => {
    const cb = document.getElementById('acceptTerms');
    if (cb) cb.checked = true;
    closeModal('termsModal');
  });
  document.getElementById('acceptPrivacyFromModalBtn')?.addEventListener('click', () => {
    const cb = document.getElementById('acceptTerms');
    if (cb) cb.checked = true;
    closeModal('privacyModal');
  });

  // Google & GitHub OAuth Sign-In
  const alertBoxId = document.getElementById('registerAlert') ? 'registerAlert' : 'loginAlert';
  document.querySelectorAll('[data-oauth-provider]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const provider = btn.getAttribute('data-oauth-provider');
      clearAlert(alertBoxId);
      try {
        const providers = await apiFetch('/auth/oauth/providers');
        if (!providers[provider]) {
          const upper = provider === 'google' ? 'GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET' : 'GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET';
          const label = provider === 'google' ? 'Google' : 'GitHub';
          return showAlert(
            alertBoxId,
            `${label} OAuth is ready—configure ${upper} in backend/.env to enable live ${label} sign-in.`,
            'warning'
          );
        }
        window.location.href = `${API_BASE_URL}/auth/${provider}`;
      } catch (err) {
        showAlert(alertBoxId, err.message || 'Unable to start OAuth sign-in.');
      }
    });
  });

  const GENUINE_EMAIL_DOMAINS = new Set([
    'gmail.com',
    'googlemail.com',
    'yahoo.com',
    'yahoo.co.in',
    'yahoo.in',
    'outlook.com',
    'hotmail.com',
    'live.com',
    'msn.com',
    'icloud.com',
    'me.com',
    'mac.com',
    'rediffmail.com',
    'proton.me',
    'protonmail.com',
    'zoho.com',
    'aol.com',
    'gmx.com',
    'yandex.com',
  ]);

  function isGenuineEmailDomain(email) {
    const domain = String(email || '').trim().toLowerCase().split('@')[1] || '';
    if (!domain) return false;
    if (GENUINE_EMAIL_DOMAINS.has(domain)) return true;
    if (/\.(edu|ac\.in|edu\.in|gov|gov\.in)$/.test(domain)) return true;
    return false;
  }

  // Registration Form
  const registerForm = document.getElementById('registerForm');
  if (registerForm) {
    registerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearAlert('registerAlert');

      const name = document.getElementById('name').value.trim();
      const email = document.getElementById('email').value.trim();
      const password = document.getElementById('password').value;
      const confirmPassword = document.getElementById('confirmPassword').value;
      const acceptTerms = document.getElementById('acceptTerms');
      const btn = document.getElementById('registerBtn');

      if (name.length < 2) {
        return showAlert('registerAlert', 'Full name must be at least 2 characters.');
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return showAlert('registerAlert', 'Please enter a valid email address.');
      }
      if (!isGenuineEmailDomain(email)) {
        return showAlert(
          'registerAlert',
          'Please use a genuine email provider (e.g., gmail.com, yahoo.com, outlook.com, icloud.com, rediffmail.com, or .edu/.ac.in).'
        );
      }
      if (password.length < 6) {
        return showAlert('registerAlert', 'Password must be at least 6 characters long.');
      }
      if (password !== confirmPassword) {
        return showAlert('registerAlert', 'Passwords do not match.');
      }
      if (acceptTerms && !acceptTerms.checked) {
        return showAlert('registerAlert', 'Please accept the Terms of Service and Privacy Policy.');
      }

      btn.disabled = true;
      btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Creating Account...';

      try {
        const data = await apiFetch('/auth/register', {
          method: 'POST',
          body: JSON.stringify({ name, email, password }),
        });

        setAuth(data.token, data.user);
        showAlert('registerAlert', 'Registration successful! Redirecting to dashboard...', 'success');
        setTimeout(() => {
          window.location.href = 'dashboard.html';
        }, 700);
      } catch (err) {
        showAlert('registerAlert', err.message || 'Registration failed. Please try again.');
        btn.disabled = false;
        btn.innerHTML = '<span class="btn-text">Create Account</span>';
      }
    });
  }

  // Login Form
  const loginForm = document.getElementById('loginForm');
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearAlert('loginAlert');

      const email = document.getElementById('email').value.trim();
      const password = document.getElementById('password').value;
      const rememberMe = document.getElementById('rememberMe')?.checked ?? true;
      const btn = document.getElementById('loginBtn');

      if (!email || !password) {
        return showAlert('loginAlert', 'Please enter both email and password.');
      }

      btn.disabled = true;
      btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Signing In...';

      try {
        const data = await apiFetch('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password, rememberMe }),
        });

        setAuth(data.token, data.user, rememberMe);
        window.location.href = 'dashboard.html';
      } catch (err) {
        showAlert('loginAlert', err.message || 'Invalid email or password.');
        btn.disabled = false;
        btn.innerHTML = '<span class="btn-text">Sign In</span>';
      }
    });
  }

  // Forgot Password Form (Step 1)
  const forgotPasswordForm = document.getElementById('forgotPasswordForm');
  if (forgotPasswordForm) {
    const tokenInput = document.getElementById('resetToken');
    const urlToken = params.get('token');
    if (urlToken && tokenInput) {
      tokenInput.value = urlToken;
    }

    forgotPasswordForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearAlert('resetAlert');

      const email = document.getElementById('resetEmail').value.trim();
      const btn = document.getElementById('forgotBtn');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return showAlert('resetAlert', 'Please enter a valid email address.');
      }

      btn.disabled = true;
      btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Generating...';

      try {
        const data = await apiFetch('/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ email }),
        });

        if (data.resetToken && tokenInput) {
          tokenInput.value = data.resetToken;
          showAlert('resetAlert', 'Reset token generated and auto-filled below! Enter your new password.', 'success');
        } else {
          showAlert('resetAlert', data.message || 'Reset instructions sent.', 'success');
        }
      } catch (err) {
        showAlert('resetAlert', err.message || 'Could not generate reset token.');
      } finally {
        btn.disabled = false;
        btn.innerHTML = '<i class="bi bi-envelope me-1"></i>Generate Reset Token';
      }
    });
  }

  // Reset Password Form (Step 2)
  const resetPasswordForm = document.getElementById('resetPasswordForm');
  if (resetPasswordForm) {
    resetPasswordForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearAlert('resetAlert');

      const token = document.getElementById('resetToken').value.trim();
      const password = document.getElementById('newResetPassword').value;
      const confirmPassword = document.getElementById('confirmResetPassword').value;
      const btn = document.getElementById('resetBtn');

      if (!token) {
        return showAlert('resetAlert', 'Please enter or generate a reset token.');
      }
      if (password.length < 6) {
        return showAlert('resetAlert', 'New password must be at least 6 characters long.');
      }
      if (password !== confirmPassword) {
        return showAlert('resetAlert', 'Passwords do not match.');
      }

      btn.disabled = true;
      btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Resetting...';

      try {
        await apiFetch('/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({ token, password }),
        });
        window.location.href = 'login.html?reset=1';
      } catch (err) {
        showAlert('resetAlert', err.message || 'Failed to reset password.');
        btn.disabled = false;
        btn.innerHTML = '<i class="bi bi-key me-1"></i>Reset Password';
      }
    });
  }
});
