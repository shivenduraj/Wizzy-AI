/**
 * Nexora AI - Profile Page Logic
 */
document.addEventListener('DOMContentLoaded', async () => {
  const { requireAuth, apiFetch, setAuth, getToken, logout, showAlert, clearAlert, showToast, formatDate } = window.Nexora;

  if (!requireAuth()) return;

  document.getElementById('logoutBtn')?.addEventListener('click', logout);
  document.getElementById('profileLogoutBtn')?.addEventListener('click', logout);

  const nameInput = document.getElementById('profileName');
  const emailInput = document.getElementById('profileEmail');
  const displayNameEl = document.getElementById('profileDisplayName');
  const memberSinceEl = document.getElementById('profileMemberSince');
  const profileForm = document.getElementById('profileForm');
  const saveBtn = document.getElementById('saveProfileBtn');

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

    if (name.length < 2) {
      return showAlert('profileAlert', 'Name must be at least 2 characters.');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return showAlert('profileAlert', 'Please enter a valid email address.');
    }

    saveBtn.disabled = true;
    saveBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Saving...';

    try {
      const data = await apiFetch('/users/profile', {
        method: 'PUT',
        body: JSON.stringify({ name, email }),
      });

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

  function populateProfile(user) {
    nameInput.value = user.name || '';
    emailInput.value = user.email || '';
    displayNameEl.textContent = user.name || 'User';
    memberSinceEl.textContent = user.createdAt ? `Member since ${formatDate(user.createdAt)}` : '';
  }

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
});
