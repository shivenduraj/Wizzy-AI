/**
 * Nexora AI - Authentication Logic (Login & Register)
 */
document.addEventListener('DOMContentLoaded', () => {
  const { redirectIfAuthenticated, apiFetch, setAuth, showAlert, clearAlert } = window.Nexora;

  // Redirect already authenticated users on login/register pages only
  const isResetPage = Boolean(document.getElementById('resetPasswordForm'));
  if (!isResetPage && redirectIfAuthenticated()) return;

  // Check for expired session or reset success query param
  const params = new URLSearchParams(window.location.search);
  if (params.get('expired') === '1' && document.getElementById('loginAlert')) {
    showAlert('loginAlert', 'Your session has expired. Please sign in again.', 'warning');
  }
  if (params.get('reset') === '1' && document.getElementById('loginAlert')) {
    showAlert('loginAlert', 'Password reset successfully! Please sign in with your new password.', 'success');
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
      const btn = document.getElementById('registerBtn');

      if (name.length < 2) {
        return showAlert('registerAlert', 'Full name must be at least 2 characters.');
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return showAlert('registerAlert', 'Please enter a valid email address.');
      }
      if (password.length < 6) {
        return showAlert('registerAlert', 'Password must be at least 6 characters long.');
      }
      if (password !== confirmPassword) {
        return showAlert('registerAlert', 'Passwords do not match.');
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
      const btn = document.getElementById('loginBtn');

      if (!email || !password) {
        return showAlert('loginAlert', 'Please enter both email and password.');
      }

      btn.disabled = true;
      btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Signing In...';

      try {
        const data = await apiFetch('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });

        setAuth(data.token, data.user);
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
