/**
 * Wizzy AI - Admin Dashboard & System Health Panel
 */
document.addEventListener('DOMContentLoaded', () => {
  const {
    requireAuth,
    getStoredUser,
    apiFetch,
    logout,
    escapeHtml,
    formatDate,
    showAlert,
    clearAlert,
  } = window.Wizzy;

  if (!requireAuth()) return;

  const currentUser = getStoredUser();
  const navUserName = document.getElementById('navUserName');
  if (navUserName && currentUser) {
    navUserName.textContent = currentUser.name;
  }

  document.getElementById('logoutBtn')?.addEventListener('click', logout);

  const adminContent = document.getElementById('adminContent');
  const refreshBtn = document.getElementById('refreshAdminBtn');
  const userSearchInput = document.getElementById('userSearchInput');

  function formatUptime(seconds) {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    if (h > 0) return `${h}h ${m}m ${s}s`;
    if (m > 0) return `${m}m ${s}s`;
    return `${s}s`;
  }

  async function loadHealth() {
    const data = await apiFetch('/admin/health');

    const dbOk = data.database?.status === 'connected';
    document.getElementById('healthDbStatus').innerHTML = dbOk
      ? '<span class="badge bg-success-subtle text-success border border-success-subtle">Connected</span>'
      : '<span class="badge bg-danger-subtle text-danger border border-danger-subtle">Disconnected</span>';
    document.getElementById('healthDbName').textContent = data.database?.name || 'MongoDB';

    document.getElementById('healthUptime').textContent = formatUptime(data.runtime?.uptimeSeconds || 0);
    document.getElementById('healthNode').textContent = `${data.runtime?.nodeVersion || ''} (${data.runtime?.platform || ''})`;

    document.getElementById('healthMemory').textContent = `${data.runtime?.memory?.heapUsedMb ?? 0} / ${data.runtime?.memory?.heapTotalMb ?? 0} MB`;
    document.getElementById('healthRss').textContent = `RSS: ${data.runtime?.memory?.rssMb ?? 0} MB`;

    document.getElementById('healthGemini').innerHTML = data.aiProvider?.geminiConfigured
      ? '<span class="badge bg-success-subtle text-success border border-success-subtle">Configured</span>'
      : '<span class="badge bg-warning-subtle text-warning border border-warning-subtle">Not Configured</span>';
    document.getElementById('healthTimestamp').textContent = `Updated ${formatDate(data.timestamp)}`;

    document.getElementById('countUsers').textContent = data.counts?.users ?? 0;
    document.getElementById('countAdmins').textContent = `${data.counts?.admins ?? 0} admin(s)`;
    document.getElementById('countHistory').textContent = data.counts?.historyRecords ?? 0;
    document.getElementById('countChats').textContent = data.counts?.chatThreads ?? 0;
    document.getElementById('countPresets').textContent = data.counts?.customPresets ?? 0;

    const topFeaturesEl = document.getElementById('topFeaturesList');
    const features = data.topFeatures || [];
    if (features.length === 0) {
      topFeaturesEl.innerHTML = '<div class="text-secondary small">No generations recorded yet.</div>';
    } else {
      const maxCount = Math.max(...features.map((f) => f.count), 1);
      topFeaturesEl.innerHTML = features
        .map((f) => {
          const pct = Math.round((f.count / maxCount) * 100);
          return `
            <div>
              <div class="d-flex justify-content-between mb-1">
                <span class="text-light">${escapeHtml(f.feature || 'unknown')}</span>
                <span class="text-secondary">${f.count}</span>
              </div>
              <div class="progress" style="height: 6px;">
                <div class="progress-bar bg-primary" style="width: ${pct}%"></div>
              </div>
            </div>
          `;
        })
        .join('');
    }

    const activityBody = document.getElementById('recentActivityBody');
    const activity = data.recentActivity || [];
    if (activity.length === 0) {
      activityBody.innerHTML = '<tr><td colspan="4" class="text-secondary small">No recent activity.</td></tr>';
    } else {
      activityBody.innerHTML = activity
        .map(
          (item) => `
            <tr>
              <td class="small">
                <div class="fw-medium">${escapeHtml(item.userName)}</div>
                <div class="text-secondary" style="font-size: 0.75rem;">${escapeHtml(item.userEmail)}</div>
              </td>
              <td><span class="badge badge-feature">${escapeHtml(item.feature)}</span></td>
              <td class="small text-secondary text-truncate" style="max-width: 200px;">${escapeHtml(item.promptPreview)}</td>
              <td class="small text-secondary text-nowrap">${formatDate(item.createdAt)}</td>
            </tr>
          `
        )
        .join('');
    }
  }

  async function loadUsers(search = '') {
    const query = search ? `?search=${encodeURIComponent(search)}` : '';
    const data = await apiFetch(`/admin/users${query}`);
    const tbody = document.getElementById('usersTableBody');
    const users = data.users || [];

    if (users.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="text-secondary small">No matching users found.</td></tr>';
      return;
    }

    tbody.innerHTML = users
      .map((u) => {
        const isSelf = currentUser && (u.id === currentUser.id || u.id === currentUser._id);
        const isAdmin = u.role === 'admin';
        const nextRole = isAdmin ? 'user' : 'admin';
        const btnLabel = isAdmin ? 'Demote to User' : 'Promote to Admin';
        const btnClass = isAdmin ? 'btn-outline-warning' : 'btn-outline-primary';

        return `
          <tr>
            <td class="fw-medium">${escapeHtml(u.name)}</td>
            <td class="small text-secondary">${escapeHtml(u.email)}</td>
            <td>
              <span class="badge ${isAdmin ? 'bg-primary-subtle text-primary border border-primary-subtle' : 'bg-secondary-subtle text-secondary'}">
                ${escapeHtml(u.role)}
              </span>
            </td>
            <td class="small">${u.generationsCount}</td>
            <td class="small text-secondary text-nowrap">${formatDate(u.createdAt)}</td>
            <td class="text-end">
              <button
                type="button"
                class="btn btn-sm ${btnClass} role-toggle-btn"
                data-user-id="${escapeHtml(u.id)}"
                data-next-role="${nextRole}"
                ${isSelf ? 'disabled title="Cannot change your own role"' : ''}
              >
                ${btnLabel}
              </button>
            </td>
          </tr>
        `;
      })
      .join('');

    tbody.querySelectorAll('.role-toggle-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const userId = btn.dataset.userId;
        const nextRole = btn.dataset.nextRole;
        btn.disabled = true;
        clearAlert('adminAlert');
        try {
          const res = await apiFetch(`/admin/users/${userId}/role`, {
            method: 'PATCH',
            body: JSON.stringify({ role: nextRole }),
          });
          showAlert('adminAlert', res.message || 'User role updated.', 'success');
          await Promise.all([loadHealth(), loadUsers(userSearchInput.value.trim())]);
        } catch (err) {
          showAlert('adminAlert', err.message || 'Failed to update user role.');
          btn.disabled = false;
        }
      });
    });
  }

  async function initAdminDashboard() {
    clearAlert('adminAlert');
    try {
      await Promise.all([loadHealth(), loadUsers(userSearchInput?.value.trim() || '')]);
    } catch (err) {
      if (err.status === 403) {
        if (adminContent) adminContent.classList.add('d-none');
        showAlert(
          'adminAlert',
          'Access denied: Admin privileges are required to view this page.',
          'danger'
        );
      } else {
        showAlert('adminAlert', err.message || 'Failed to load admin metrics.');
      }
    }
  }

  refreshBtn?.addEventListener('click', initAdminDashboard);

  let searchTimer = null;
  userSearchInput?.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      loadUsers(userSearchInput.value.trim()).catch((err) => {
        showAlert('adminAlert', err.message || 'Failed to search users.');
      });
    }, 250);
  });

  initAdminDashboard();
});
