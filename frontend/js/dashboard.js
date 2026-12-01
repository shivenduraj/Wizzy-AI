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

  // Load usage analytics & recent activity in parallel
  const container = document.getElementById('recentActivityContainer');
  const rangeSelect = document.getElementById('activityRangeSelect');
  const customRangeInputs = document.getElementById('customRangeInputs');
  const customStartInput = document.getElementById('customStartDate');
  const customEndInput = document.getElementById('customEndDate');
  const applyCustomBtn = document.getElementById('applyCustomRangeBtn');

  async function loadStats(query = '?days=7', labelText = 'Last 7 Days', chartTitle = '7-Day Activity') {
    try {
      const stats = await apiFetch(`/history/stats${query}`);
      renderAnalytics(stats, labelText, chartTitle);
    } catch (err) {
      console.error('Failed to load analytics:', err.message);
    }
  }

  if (rangeSelect) {
    rangeSelect.addEventListener('change', () => {
      const val = rangeSelect.value;
      if (val === 'custom') {
        customRangeInputs?.classList.remove('d-none');
        if (customStartInput && !customStartInput.value) {
          const end = new Date();
          const start = new Date();
          start.setDate(end.getDate() - 14);
          customStartInput.value = start.toISOString().slice(0, 10);
          customEndInput.value = end.toISOString().slice(0, 10);
        }
      } else {
        customRangeInputs?.classList.add('d-none');
        loadStats(`?days=${val}`, `Last ${val} Days`, `${val}-Day Activity`);
      }
    });
  }

  if (applyCustomBtn) {
    applyCustomBtn.addEventListener('click', () => {
      const start = customStartInput?.value;
      const end = customEndInput?.value;
      if (!start || !end || start > end) {
        return;
      }
      loadStats(`?startDate=${start}&endDate=${end}`, `${start} to ${end}`, 'Custom Activity');
    });
  }

  try {
    const [stats, data] = await Promise.all([
      apiFetch('/history/stats?days=7').catch(() => null),
      apiFetch('/history?limit=5'),
    ]);

    if (stats) {
      renderAnalytics(stats, 'Last 7 Days', '7-Day Activity');
    }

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

  function renderAnalytics(stats, rangeLabelText = 'Last 7 Days', chartTitleText = '7-Day Activity') {
    const totalEl = document.getElementById('statTotal');
    const last7El = document.getElementById('statLast7Days');
    const rangeLabelEl = document.getElementById('statRangeLabel');
    const chartTitleEl = document.getElementById('activityChartTitle');
    const topEl = document.getElementById('statTopFeature');
    const chartEl = document.getElementById('dailyActivityChart');
    const breakdownEl = document.getElementById('featureBreakdownList');

    if (totalEl) totalEl.textContent = stats.totalGenerations ?? 0;
    if (last7El) last7El.textContent = stats.rangeCount ?? stats.last7DaysCount ?? 0;
    if (rangeLabelEl) rangeLabelEl.textContent = rangeLabelText;
    if (chartTitleEl) chartTitleEl.textContent = chartTitleText;
    if (topEl) topEl.textContent = stats.topFeature || 'None yet';

    if (chartEl && Array.isArray(stats.dailyActivity)) {
      const maxCount = Math.max(1, ...stats.dailyActivity.map((d) => d.count));
      const compact = stats.dailyActivity.length > 10;
      chartEl.innerHTML = stats.dailyActivity
        .map((day, idx) => {
          const pct = Math.round((day.count / maxCount) * 100);
          const heightPx = day.count === 0 ? 5 : Math.max(12, Math.round((pct / 100) * 48));
          const showLabel = !compact || idx === 0 || idx === stats.dailyActivity.length - 1 || idx % 5 === 0;
          return `
            <div class="d-flex flex-column align-items-center flex-grow-1" style="min-width: ${compact ? '18px' : '32px'};" title="${escapeHtml(day.date)}: ${day.count}">
              <span class="small text-secondary mb-1" style="font-size: 0.7rem;">${day.count > 0 || !compact ? day.count : ''}</span>
              <div style="width: 100%; max-width: ${compact ? '14px' : '34px'}; height: ${heightPx}px; border-radius: 6px; background: var(--nexora-gradient); opacity: ${day.count === 0 ? 0.25 : 0.95};"></div>
              <span class="small text-secondary mt-1 text-nowrap" style="font-size: 0.68rem;">${showLabel ? escapeHtml(day.label) : '&nbsp;'}</span>
            </div>
          `;
        })
        .join('');
    }

    if (breakdownEl && Array.isArray(stats.featureBreakdown)) {
      if (stats.featureBreakdown.length === 0) {
        breakdownEl.innerHTML = '<span class="text-secondary">No usage data yet.</span>';
      } else {
        const total = Math.max(1, stats.totalGenerations);
        breakdownEl.innerHTML = `<div class="row row-cols-1 row-cols-sm-2 g-2">${stats.featureBreakdown
          .map((item) => {
            const pct = stats.totalGenerations > 0 ? Math.round((item.count / total) * 100) : 0;
            return `
              <div class="col">
                <div class="d-flex justify-content-between small mb-1">
                  <span class="${item.count > 0 ? 'text-light' : 'text-secondary'} text-truncate me-2">${escapeHtml(item.feature)}</span>
                  <span class="text-secondary text-nowrap">${item.count} (${pct}%)</span>
                </div>
                <div class="progress" style="height: 5px; background: rgba(148,163,184,0.14);">
                  <div class="progress-bar" style="width: ${pct}%; background: var(--nexora-gradient);"></div>
                </div>
              </div>
            `;
          })
          .join('')}</div>`;
      }
    }
  }
});
