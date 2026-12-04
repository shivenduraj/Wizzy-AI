/**
 * Wizzy AI - Profile Page Logic
 */
document.addEventListener('DOMContentLoaded', async () => {
  const { requireAuth, apiFetch, setAuth, clearAuth, getToken, logout, showAlert, clearAlert, showToast, escapeHtml, formatDate } = window.Wizzy;

  if (!requireAuth()) return;

  document.getElementById('logoutBtn')?.addEventListener('click', logout);
  document.getElementById('profileLogoutBtn')?.addEventListener('click', logout);

  const nameInput = document.getElementById('profileName');
  const emailInput = document.getElementById('profileEmail');
  const customInstructionsInput = document.getElementById('customInstructions');
  const avatarPreviewEl = document.getElementById('profileAvatarPreview');
  const avatarFileInput = document.getElementById('avatarFileInput');
  const uploadAvatarBtn = document.getElementById('uploadAvatarBtn');
  const removeAvatarBtn = document.getElementById('removeAvatarBtn');
  const displayNameEl = document.getElementById('profileDisplayName');
  const memberSinceEl = document.getElementById('profileMemberSince');
  const profileForm = document.getElementById('profileForm');
  const saveBtn = document.getElementById('saveProfileBtn');
  let pendingAvatar;

  try {
    const data = await apiFetch('/users/profile');
    const user = data.user;
    populateProfile(user);
  } catch (err) {
    showAlert('profileAlert', err.message || 'Failed to load profile.');
  }

  profileForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAlert('profileAlert');

    const name = nameInput.value.trim();
    const email = emailInput.value.trim();
    const customInstructions = (customInstructionsInput?.value || '').trim();

    if (name.length < 2) {
      return showAlert('profileAlert', 'Name must be at least 2 characters.');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return showAlert('profileAlert', 'Please enter a valid email address.');
    }

    saveBtn.disabled = true;
    saveBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Saving...';

    try {
      const payload = { name, email, customInstructions };
      if (pendingAvatar !== undefined) {
        payload.avatar = pendingAvatar;
      }
      const data = await apiFetch('/users/profile', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });

      pendingAvatar = undefined;
      setAuth(getToken(), data.user);
      populateProfile(data.user);
      showToast('Profile updated successfully!');
      showAlert('profileAlert', 'Your profile has been updated.', 'success');
    } catch (err) {
      showAlert('profileAlert', err.message || 'Failed to update profile.');
    } finally {
      saveBtn.disabled = false;
      saveBtn.innerHTML = '<i class="bi bi-check2-circle me-1"></i>Save Changes';
    }
  });

  function renderAvatarPreview(avatarUrl, userName) {
    if (!avatarPreviewEl) return;
    if (avatarUrl) {
      avatarPreviewEl.innerHTML = `<img src="${escapeHtml(avatarUrl)}" alt="${escapeHtml(userName || 'Avatar')}" class="w-full h-full object-cover" />`;
      removeAvatarBtn?.classList.remove('d-none');
    } else {
      const initials = (userName || 'W').trim().split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase() || 'W';
      avatarPreviewEl.textContent = initials;
      removeAvatarBtn?.classList.add('d-none');
    }
  }

  function populateProfile(user) {
    nameInput.value = user.name || '';
    emailInput.value = user.email || '';
    if (customInstructionsInput) {
      customInstructionsInput.value = user.customInstructions || '';
    }
    renderAvatarPreview(user.avatar || '', user.name);
    displayNameEl.textContent = user.name || 'User';
    memberSinceEl.textContent = user.createdAt ? `Member since ${formatDate(user.createdAt)}` : '';
  }

  uploadAvatarBtn?.addEventListener('click', () => avatarFileInput?.click());
  removeAvatarBtn?.addEventListener('click', () => {
    pendingAvatar = '';
    renderAvatarPreview('', nameInput.value);
  });

  avatarFileInput?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) {
      return showAlert('profileAlert', 'Please choose a PNG, JPG, WEBP, or GIF image.');
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 160;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        pendingAvatar = canvas.toDataURL('image/jpeg', 0.85);
        renderAvatarPreview(pendingAvatar, nameInput.value);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
    avatarFileInput.value = '';
  });

  document.querySelectorAll('.persona-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      if (customInstructionsInput) {
        customInstructionsInput.value = chip.dataset.persona || '';
        customInstructionsInput.focus();
      }
    });
  });

  // Change Password Form
  const passwordForm = document.getElementById('passwordForm');
  const changePasswordBtn = document.getElementById('changePasswordBtn');
  if (passwordForm) {
    passwordForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearAlert('passwordAlert');

      const currentPassword = document.getElementById('currentPassword').value;
      const newPassword = document.getElementById('newPassword').value;
      const confirmNewPassword = document.getElementById('confirmNewPassword').value;

      if (!currentPassword) {
        return showAlert('passwordAlert', 'Please enter your current password.');
      }
      if (newPassword.length < 6) {
        return showAlert('passwordAlert', 'New password must be at least 6 characters.');
      }
      if (newPassword !== confirmNewPassword) {
        return showAlert('passwordAlert', 'New passwords do not match.');
      }

      changePasswordBtn.disabled = true;
      changePasswordBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Updating...';

      try {
        await apiFetch('/users/password', {
          method: 'PUT',
          body: JSON.stringify({ currentPassword, newPassword }),
        });
        passwordForm.reset();
        showToast('Password updated successfully!');
        showAlert('passwordAlert', 'Your password has been updated.', 'success');
      } catch (err) {
        showAlert('passwordAlert', err.message || 'Failed to update password.');
      } finally {
        changePasswordBtn.disabled = false;
        changePasswordBtn.innerHTML = '<i class="bi bi-shield-lock me-1"></i>Update Password';
      }
    });
  }

  // Delete Account Flow
  const openDeleteBtn = document.getElementById('openDeleteAccountBtn');
  const deleteModalEl = document.getElementById('deleteAccountModal');
  const deleteModal = deleteModalEl ? new bootstrap.Modal(deleteModalEl) : null;
  const deleteForm = document.getElementById('deleteAccountForm');
  const confirmDeleteBtn = document.getElementById('confirmDeleteAccountBtn');

  if (openDeleteBtn && deleteModal) {
    openDeleteBtn.addEventListener('click', () => {
      clearAlert('deleteAccountAlert');
      const pwdInput = document.getElementById('deleteConfirmPassword');
      if (pwdInput) pwdInput.value = '';
      deleteModal.show();
    });
  }

  if (deleteForm) {
    deleteForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearAlert('deleteAccountAlert');

      const password = document.getElementById('deleteConfirmPassword').value;
      if (!password) {
        return showAlert('deleteAccountAlert', 'Please enter your password.');
      }

      confirmDeleteBtn.disabled = true;
      confirmDeleteBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Deleting...';

      try {
        await apiFetch('/users/profile', {
          method: 'DELETE',
          body: JSON.stringify({ password }),
        });
        clearAuth();
        window.location.href = 'index.html';
      } catch (err) {
        showAlert('deleteAccountAlert', err.message || 'Failed to delete account.');
        confirmDeleteBtn.disabled = false;
        confirmDeleteBtn.innerHTML = 'Permanently Delete';
      }
    });
  }

  // Load Login Activity & Sessions
  const sessionsListEl = document.getElementById('sessionsList');
  const logoutAllBtn = document.getElementById('logoutAllBtn');

  async function loadSessions() {
    if (!sessionsListEl) return;
    try {
      const data = await apiFetch('/users/sessions');
      const items = data.loginHistory || [];
      if (items.length === 0) {
        sessionsListEl.innerHTML = '<div class="text-secondary">No recent sign-in activity recorded yet.</div>';
        return;
      }
      sessionsListEl.innerHTML = items
        .map(
          (entry, idx) => `
        <div class="d-flex justify-content-between align-items-center py-2 ${idx < items.length - 1 ? 'border-bottom border-secondary-subtle' : ''}">
          <div class="text-truncate me-3">
            <i class="bi bi-laptop me-2 text-info"></i>
            <span class="text-light">${escapeHtml(entry.userAgent || 'Browser')}</span>
            ${entry.ip ? `<span class="text-secondary ms-2">(${escapeHtml(entry.ip)})</span>` : ''}
          </div>
          <span class="text-secondary text-nowrap">${formatDate(entry.timestamp)}</span>
        </div>
      `
        )
        .join('');
    } catch (err) {
      sessionsListEl.innerHTML = `<div class="text-danger">${escapeHtml(err.message || 'Failed to load sessions.')}</div>`;
    }
  }

  if (logoutAllBtn) {
    logoutAllBtn.addEventListener('click', async () => {
      if (!confirm('Log out of all active sessions and devices?')) return;
      logoutAllBtn.disabled = true;
      try {
        await apiFetch('/users/logout-all', { method: 'POST' });
        clearAuth();
        window.location.href = 'login.html?expired=1';
      } catch (err) {
        showToast(err.message || 'Failed to revoke sessions.', 'danger');
        logoutAllBtn.disabled = false;
      }
    });
  }

  loadSessions();
});
