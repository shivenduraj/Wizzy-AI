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

  // --- Phase 2: AI Memory Manager ---
  const memoryForm = document.getElementById('memoryForm');
  const memoryFactInput = document.getElementById('memoryFactInput');
  const memoryCategorySelect = document.getElementById('memoryCategorySelect');
  const memoryListEl = document.getElementById('memoryList');

  async function loadMemories() {
    if (!memoryListEl) return;
    try {
      const data = await apiFetch('/memory');
      const items = data.memories || [];
      if (!items.length) {
        memoryListEl.innerHTML = '<p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">No saved memories yet. Add a preference above.</p>';
        return;
      }
      memoryListEl.innerHTML = items
        .map(
          (m) => `
            <div class="p-3 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface flex flex-wrap items-center justify-between gap-2">
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1.5 mb-0.5">
                  <span class="px-1.5 py-0.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-[11px] uppercase">${escapeHtml(m.category)}</span>
                  <span class="text-[11px] ${m.enabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-light-on-surface-variant'}">${m.enabled ? 'Active' : 'Paused'}</span>
                </div>
                <p class="text-body-sm ${m.enabled ? '' : 'opacity-60 line-through'}">${escapeHtml(m.fact)}</p>
              </div>
              <div class="flex items-center gap-1.5">
                <button type="button" data-toggle-mem="${escapeHtml(m._id)}" data-enabled="${m.enabled ? '1' : '0'}" class="px-2 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant text-label-sm">${m.enabled ? 'Pause' : 'Enable'}</button>
                <button type="button" data-edit-mem="${escapeHtml(m._id)}" data-fact="${escapeHtml(m.fact)}" class="px-2 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant text-label-sm">Edit</button>
                <button type="button" data-del-mem="${escapeHtml(m._id)}" class="px-2 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant text-label-sm text-light-error dark:text-dark-error">Delete</button>
              </div>
            </div>
          `
        )
        .join('');
    } catch (err) {
      memoryListEl.innerHTML = `<p class="text-body-sm text-rose-500">${escapeHtml(err.message || 'Failed to load memories.')}</p>`;
    }
  }

  memoryForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAlert('memoryAlert');
    const fact = (memoryFactInput?.value || '').trim();
    if (!fact) return showAlert('memoryAlert', 'Please enter a preference or context fact.');
    try {
      await apiFetch('/memory', {
        method: 'POST',
        body: JSON.stringify({ fact, category: memoryCategorySelect?.value || 'preference' }),
      });
      memoryFactInput.value = '';
      await loadMemories();
      showToast('Memory saved!');
    } catch (err) {
      showAlert('memoryAlert', err.message || 'Failed to save memory.');
    }
  });

  memoryListEl?.addEventListener('click', async (e) => {
    const toggleBtn = e.target.closest('[data-toggle-mem]');
    if (toggleBtn) {
      const id = toggleBtn.dataset.toggleMem;
      const nextEnabled = toggleBtn.dataset.enabled !== '1';
      await apiFetch(`/memory/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      await loadMemories();
      return;
    }
    const editBtn = e.target.closest('[data-edit-mem]');
    if (editBtn) {
      const nextFact = prompt('Edit saved memory:', editBtn.dataset.fact || '');
      if (nextFact === null || !nextFact.trim()) return;
      try {
        await apiFetch(`/memory/${encodeURIComponent(editBtn.dataset.editMem)}`, {
          method: 'PUT',
          body: JSON.stringify({ fact: nextFact.trim() }),
        });
        await loadMemories();
        showToast('Memory updated!');
      } catch (err) {
        showAlert('memoryAlert', err.message || 'Failed to update memory.');
      }
      return;
    }
    const delBtn = e.target.closest('[data-del-mem]');
    if (delBtn) {
      await apiFetch(`/memory/${encodeURIComponent(delBtn.dataset.delMem)}`, { method: 'DELETE' });
      await loadMemories();
      showToast('Memory deleted.');
    }
  });

  loadMemories();

  // --- AI Provider & Personal API Key (BYOK in browser localStorage) ---
  const byokForm = document.getElementById('byokForm');
  const byokProviderSelect = document.getElementById('byokProviderSelect');
  const byokApiKeyInput = document.getElementById('byokApiKeyInput');
  const clearByokBtn = document.getElementById('clearByokBtn');
  const byokStatusText = document.getElementById('byokStatusText');

  async function initByokPanel() {
    if (!byokProviderSelect) return;
    byokProviderSelect.value = localStorage.getItem('wizzy_ai_provider') || 'auto';
    const savedKey = localStorage.getItem('wizzy_ai_key') || '';
    if (byokApiKeyInput && savedKey) byokApiKeyInput.value = savedKey;

    try {
      const data = await apiFetch('/ai/providers');
      const readyNames = (data.providers || []).filter((p) => p.configured).map((p) => p.label);
      if (byokStatusText) {
        byokStatusText.textContent = readyNames.length
          ? `Server-ready: ${readyNames.join(', ')}${savedKey ? ' • Personal key saved locally' : ''}`
          : 'No server key configured; paste your free Gemini/Groq/OpenRouter key.';
      }
    } catch {
      // Optional status lookup
    }
  }

  byokForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const provider = byokProviderSelect?.value || 'auto';
    const key = (byokApiKeyInput?.value || '').trim();
    localStorage.setItem('wizzy_ai_provider', provider);
    if (key) localStorage.setItem('wizzy_ai_key', key);
    else localStorage.removeItem('wizzy_ai_key');
    showToast('AI provider preference saved locally!');
    initByokPanel();
  });

  clearByokBtn?.addEventListener('click', () => {
    localStorage.removeItem('wizzy_ai_key');
    localStorage.setItem('wizzy_ai_provider', 'auto');
    if (byokApiKeyInput) byokApiKeyInput.value = '';
    if (byokProviderSelect) byokProviderSelect.value = 'auto';
    showToast('Personal API key cleared.');
    initByokPanel();
  });

  initByokPanel();
});
