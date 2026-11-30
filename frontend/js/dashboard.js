/**
 * Nexora AI - Dashboard Logic
 */
document.addEventListener('DOMContentLoaded', async () => {
  const { requireAuth, apiFetch, getStoredUser, setAuth, getToken, logout, escapeHtml, formatDate } = window.Nexora;

  if (!requireAuth()) return;

  const logoutBtn = document.getElementById('logoutBtn');
  if (logoutBtn) logoutBtn.addEventListener('click', logout);

  // Render cached user immediately, then refresh from /auth/me
  const cachedUser = getStoredUser();
  if (cachedUser) {
    renderWelcome(cachedUser);
  }

  try {
    const meRes = await apiFetch('/auth/me');
    if (meRes.user) {
      setAuth(getToken(), meRes.user);
      renderWelcome(meRes.user);
    }
  } catch (err) {
    console.error('Failed to refresh user details:', err.message);
  }

  // Load recent activity
  const container = document.getElementById('recentActivityContainer');
  try {
    const data = await apiFetch('/history?limit=5');
    const items = data.history || [];

    if (items.length === 0) {
      container.innerHTML = `
        <div class="text-center py-4 text-secondary">
          <i class="bi bi-inbox fs-2 d-block mb-2 opacity-50"></i>
          No AI activity yet. <a href="workspace.html" class="text-info">Try your first prompt!</a>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <div class="table-responsive">
        <table class="table table-dark-custom align-middle mb-0">
          <thead>
            <tr>
              <th>Feature</th>
              <th>Input Preview</th>
              <th>Date</th>
              <th class="text-end">Action</th>
            </tr>
          </thead>
          <tbody>
            ${items
              .map(
                (item) => `
              <tr>
                <td><span class="badge badge-feature">${escapeHtml(item.feature)}</span></td>
                <td class="text-secondary text-truncate" style="max-width: 320px;">${escapeHtml(item.userInput)}</td>
                <td class="small text-secondary text-nowrap">${formatDate(item.createdAt)}</td>
                <td class="text-end">
                  <a href="history.html" class="btn btn-outline-nexora btn-sm">View</a>
                </td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `;
  } catch (err) {
    container.innerHTML = `<div class="alert alert-danger mb-0">${escapeHtml(err.message)}</div>`;
  }

  function renderWelcome(user) {
    const heading = document.getElementById('welcomeHeading');
    const navName = document.getElementById('navUserName');
    if (heading) heading.textContent = `Welcome back, ${user.name}!`;
    if (navName) navName.textContent = user.name;
  }
});
