/**
 * Wizzy AI - Dashboard Logic
 */
document.addEventListener('DOMContentLoaded', async () => {
  const { requireAuth, apiFetch, getStoredUser, setAuth, getToken, logout, escapeHtml, formatDate } = window.Wizzy;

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
        <div class="text-center py-6 text-light-on-surface-variant dark:text-dark-on-surface-variant">
          <span class="material-symbols-outlined text-[28px] block mb-1 opacity-60" aria-hidden="true">inbox</span>
          <p class="mb-3">No AI activity yet. Start your first session in Content Studio.</p>
          <a href="workspace.html" class="inline-flex items-center px-3.5 py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-label-md">Open Content Studio</a>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr class="border-b border-light-outline-variant dark:border-dark-outline-variant text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <th class="py-2 pr-3 font-medium">Tool</th>
              <th class="py-2 pr-3 font-medium">Prompt</th>
              <th class="py-2 pr-3 font-medium">Created</th>
              <th class="py-2 text-right font-medium">Action</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            ${items
              .map(
                (item) => `
              <tr>
                <td class="py-2.5 pr-3 whitespace-nowrap"><span class="inline-block px-2 py-0.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-label-sm text-light-on-surface dark:text-dark-on-surface">${escapeHtml(item.feature)}</span></td>
                <td class="py-2.5 pr-3 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-xs truncate">${escapeHtml(item.userInput)}</td>
                <td class="py-2.5 pr-3 font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap tabular-nums">${formatDate(item.createdAt)}</td>
                <td class="py-2.5 text-right">
                  <a href="history.html" class="inline-flex items-center px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant text-label-md text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low">View</a>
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
    container.innerHTML = `<div class="text-light-error dark:text-dark-error text-body-sm">${escapeHtml(err.message)}</div>`;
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
            <div class="flex flex-col items-center flex-1" style="min-width: ${compact ? '18px' : '32px'};" title="${escapeHtml(day.date)}: ${day.count}">
              <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1 tabular-nums">${day.count > 0 || !compact ? day.count : ''}</span>
              <div class="w-full rounded-sm bg-light-primary dark:bg-dark-primary" style="max-width: ${compact ? '14px' : '32px'}; height: ${heightPx}px; opacity: ${day.count === 0 ? 0.2 : 0.9};"></div>
              <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1 whitespace-nowrap">${showLabel ? escapeHtml(day.label) : '&nbsp;'}</span>
            </div>
          `;
        })
        .join('');
    }

    if (breakdownEl && Array.isArray(stats.featureBreakdown)) {
      if (stats.featureBreakdown.length === 0) {
        breakdownEl.innerHTML = '<span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">No usage data yet.</span>';
      } else {
        const total = Math.max(1, stats.totalGenerations);
        breakdownEl.innerHTML = `<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">${stats.featureBreakdown
          .map((item) => {
            const pct = stats.totalGenerations > 0 ? Math.round((item.count / total) * 100) : 0;
            return `
              <div>
                <div class="flex justify-between text-body-sm mb-1">
                  <span class="${item.count > 0 ? 'text-light-on-surface dark:text-dark-on-surface font-medium' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'} truncate mr-2">${escapeHtml(item.feature)}</span>
                  <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap tabular-nums">${item.count} (${pct}%)</span>
                </div>
                <div class="h-1.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container overflow-hidden">
                  <div class="h-full rounded-full bg-light-primary dark:bg-dark-primary" style="width: ${pct}%;"></div>
                </div>
              </div>
            `;
          })
          .join('')}</div>`;
      }
    }
  }

  async function loadRecommendations() {
    const sec = document.getElementById('recommendationsSection');
    const grid = document.getElementById('dashboardRecommendations');
    if (!sec || !grid) return;
    try {
      const data = await apiFetch('/memory');
      const recs = data.recommendations || [];
      if (!recs.length) return;
      sec.classList.remove('d-none');
      grid.innerHTML = recs
        .map(
          (r) => `
            <a href="${escapeHtml(r.href)}" class="p-3.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest hover:border-light-primary dark:hover:border-dark-primary transition-colors">
              <h3 class="text-title-sm font-medium text-light-on-surface dark:text-dark-on-surface">${escapeHtml(r.title)}</h3>
              <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">${escapeHtml(r.description)}</p>
            </a>
          `
        )
        .join('');
    } catch {
      // Optional recommendations
    }
  }

  loadRecommendations();
});
