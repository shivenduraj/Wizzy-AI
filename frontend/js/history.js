/**
 * Wizzy AI - History Page Logic
 */
document.addEventListener('DOMContentLoaded', () => {
  const { requireAuth, apiFetch, logout, showAlert, showToast, escapeHtml, renderMarkdown, formatDate } = window.Wizzy;

  if (!requireAuth()) return;

  const logoutBtn = document.getElementById('logoutBtn');
  if (logoutBtn) logoutBtn.addEventListener('click', logout);

  const historyList = document.getElementById('historyList');
  const featureFilter = document.getElementById('featureFilter');
  const tagFilter = document.getElementById('tagFilter');
  const searchInput = document.getElementById('searchInput');
  const favoritesFilterBtn = document.getElementById('favoritesFilterBtn');
  const selectAllCheckbox = document.getElementById('selectAllCheckbox');
  const deleteSelectedBtn = document.getElementById('deleteSelectedBtn');
  const selectedCountEl = document.getElementById('selectedCount');
  const clearAllBtn = document.getElementById('clearAllBtn');
  const exportJsonBtn = document.getElementById('exportJsonBtn');
  const exportCsvBtn = document.getElementById('exportCsvBtn');
  const modalEl = document.getElementById('historyModal');
  const historyModal = new bootstrap.Modal(modalEl);
  const tagModalEl = document.getElementById('tagModal');
  const tagModal = tagModalEl ? new bootstrap.Modal(tagModalEl) : null;
  const tagForm = document.getElementById('tagForm');
  const tagsInput = document.getElementById('tagsInput');

  let allHistory = [];
  let filteredHistory = [];
  let selectedIds = new Set();
  let showFavoritesOnly = false;
  let activeModalRecord = null;
  let activeTagRecordId = null;

  async function loadHistory() {
    try {
      const data = await apiFetch('/history');
      allHistory = data.history || [];
      refreshTagFilterOptions();
      renderHistory();
    } catch (err) {
      historyList.innerHTML = '';
      showAlert('historyAlert', err.message || 'Failed to load history.');
    }
  }

  function refreshTagFilterOptions() {
    if (!tagFilter) return;
    const current = tagFilter.value;
    const uniqueTags = new Set();
    allHistory.forEach((item) => {
      (item.tags || []).forEach((t) => uniqueTags.add(t));
    });
    const sorted = Array.from(uniqueTags).sort();
    tagFilter.innerHTML =
      '<option value="all">All Tags</option>' +
      sorted.map((t) => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('');
    if (sorted.includes(current)) {
      tagFilter.value = current;
    }
  }

  function updateSelectionUI() {
    if (selectedCountEl) selectedCountEl.textContent = selectedIds.size;
    if (deleteSelectedBtn) deleteSelectedBtn.disabled = selectedIds.size === 0;
    if (clearAllBtn) clearAllBtn.disabled = allHistory.length === 0;
    if (selectAllCheckbox) {
      selectAllCheckbox.checked =
        filteredHistory.length > 0 && filteredHistory.every((item) => selectedIds.has(item._id));
    }
  }

  function renderHistory() {
    const selectedFeature = featureFilter.value;
    const selectedTag = tagFilter ? tagFilter.value : 'all';
    const query = searchInput.value.trim().toLowerCase();

    filteredHistory = allHistory.filter((item) => {
      const matchesFav = !showFavoritesOnly || Boolean(item.isFavorite);
      const matchesFeature = selectedFeature === 'all' || item.feature === selectedFeature;
      const matchesTag = selectedTag === 'all' || (item.tags || []).includes(selectedTag);
      const matchesQuery =
        !query ||
        item.userInput.toLowerCase().includes(query) ||
        item.aiResponse.toLowerCase().includes(query) ||
        (item.tags || []).some((t) => t.toLowerCase().includes(query));
      return matchesFav && matchesFeature && matchesTag && matchesQuery;
    });

    if (filteredHistory.length === 0) {
      historyList.innerHTML = `
        <div class="md:col-span-2 p-10 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-center">
          <span class="material-symbols-outlined text-[32px] text-light-on-surface-variant dark:text-dark-on-surface-variant opacity-60 block mb-2" aria-hidden="true">history</span>
          <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-3">No history records match your filter.</p>
          <a href="workspace.html" class="inline-flex items-center px-3.5 py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-label-md">Create New Generation</a>
        </div>
      `;
      updateSelectionUI();
      return;
    }

    historyList.innerHTML = filteredHistory
      .map(
        (item) => `
      <div class="p-4 sm:p-5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest flex flex-col justify-between gap-3">
        <div>
          <div class="flex items-start justify-between gap-2 mb-2.5">
            <div class="flex items-center gap-2">
              <input type="checkbox" class="rounded border-light-outline-variant dark:border-dark-outline-variant history-select-cb" data-id="${item._id}" ${selectedIds.has(item._id) ? 'checked' : ''} />
              <span class="inline-block px-2 py-0.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-label-sm font-medium text-light-primary dark:text-dark-primary">${escapeHtml(item.feature)}</span>
            </div>
            <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums whitespace-nowrap">${formatDate(item.createdAt)}</span>
          </div>
          <h3 class="text-title-md text-light-on-surface dark:text-dark-on-surface truncate mb-1.5" title="${escapeHtml(item.userInput)}">
            ${escapeHtml(item.userInput)}
          </h3>
          <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant" style="display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden;">
            ${escapeHtml(item.aiResponse)}
          </p>
        </div>

        <div class="space-y-2.5 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
          ${(item.tags || []).length > 0 ? `
            <div class="flex flex-wrap gap-1.5">
              ${(item.tags || [])
                .map((t) => `<span class="px-2 py-0.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">#${escapeHtml(t)}</span>`)
                .join('')}
            </div>
          ` : ''}
          <div class="flex flex-wrap items-center justify-end gap-1.5">
            <button type="button" class="inline-flex items-center justify-center w-8 h-8 rounded border ${item.isFavorite ? 'border-warning bg-warning-container dark:bg-warning/20 text-warning' : 'border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-warning'} fav-btn" data-id="${item._id}" title="${item.isFavorite ? 'Remove from favorites' : 'Add to favorites'}">
              <span class="material-symbols-outlined text-[16px]" ${item.isFavorite ? 'style="font-variation-settings: \'FILL\' 1;"' : ''} aria-hidden="true">star</span>
            </button>
            <button type="button" class="inline-flex items-center justify-center w-8 h-8 rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface tag-btn" data-id="${item._id}" title="Organize with tags">
              <span class="material-symbols-outlined text-[16px]" aria-hidden="true">label</span>
            </button>
            <button type="button" class="inline-flex items-center justify-center w-8 h-8 rounded border ${item.isShared ? 'border-success bg-success-container dark:bg-success/20 text-success' : 'border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-success'} share-btn" data-id="${item._id}" title="${item.isShared ? 'Copy share link (click to toggle)' : 'Create public share link'}">
              <span class="material-symbols-outlined text-[16px]" aria-hidden="true">share</span>
            </button>
            <button type="button" class="inline-flex items-center gap-1 px-2.5 h-8 rounded border border-light-outline-variant dark:border-dark-outline-variant text-label-md text-light-primary dark:text-dark-primary hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low rerun-btn" data-id="${item._id}" title="Re-run in Content Studio">
              <span class="material-symbols-outlined text-[15px]" aria-hidden="true">refresh</span>Re-run
            </button>
            <button type="button" class="inline-flex items-center gap-1 px-2.5 h-8 rounded border border-light-outline-variant dark:border-dark-outline-variant text-label-md text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low view-btn" data-id="${item._id}">
              <span class="material-symbols-outlined text-[15px]" aria-hidden="true">visibility</span>View
            </button>
            <button type="button" class="inline-flex items-center gap-1 px-2.5 h-8 rounded border border-light-outline-variant dark:border-dark-outline-variant text-label-md text-light-error dark:text-dark-error hover:bg-light-error-container dark:hover:bg-dark-error-container delete-btn" data-id="${item._id}">
              <span class="material-symbols-outlined text-[15px]" aria-hidden="true">delete</span>Delete
            </button>
          </div>
        </div>
      </div>
    `
      )
      .join('');

    document.querySelectorAll('.history-select-cb').forEach((cb) => {
      cb.addEventListener('change', () => {
        if (cb.checked) {
          selectedIds.add(cb.dataset.id);
        } else {
          selectedIds.delete(cb.dataset.id);
        }
        updateSelectionUI();
      });
    });

    document.querySelectorAll('.fav-btn').forEach((btn) => {
      btn.addEventListener('click', () => toggleFavorite(btn.dataset.id));
    });

    document.querySelectorAll('.tag-btn').forEach((btn) => {
      btn.addEventListener('click', () => openTagEditor(btn.dataset.id));
    });

    document.querySelectorAll('.share-btn').forEach((btn) => {
      btn.addEventListener('click', () => toggleShareRecord(btn.dataset.id));
    });

    document.querySelectorAll('.rerun-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const record = allHistory.find((item) => item._id === btn.dataset.id);
        if (!record) return;
        sessionStorage.setItem(
          'wizzy_rerun',
          JSON.stringify({ feature: record.feature, text: record.userInput })
        );
        window.location.href = 'workspace.html';
      });
    });

    document.querySelectorAll('.view-btn').forEach((btn) => {
      btn.addEventListener('click', () => openDetailModal(btn.dataset.id));
    });

    document.querySelectorAll('.delete-btn').forEach((btn) => {
      btn.addEventListener('click', () => deleteRecord(btn.dataset.id));
    });

    updateSelectionUI();
  }

  async function toggleFavorite(id) {
    try {
      const data = await apiFetch(`/history/${id}/favorite`, { method: 'PATCH' });
      allHistory = allHistory.map((item) => (item._id === id ? data.record : item));
      renderHistory();
      showToast(data.record.isFavorite ? 'Added to favorites!' : 'Removed from favorites.');
    } catch (err) {
      showAlert('historyAlert', err.message || 'Failed to update favorite status.');
    }
  }

  async function toggleShareRecord(id) {
    try {
      const data = await apiFetch(`/history/${id}/share`, { method: 'PATCH' });
      allHistory = allHistory.map((item) => (item._id === id ? data.record : item));
      if (activeModalRecord && activeModalRecord._id === id) {
        activeModalRecord = data.record;
      }
      renderHistory();
      if (data.record.isShared && data.record.shareId) {
        const shareUrl = new URL(`share.html?id=${data.record.shareId}`, window.location.href).href;
        try {
          await navigator.clipboard.writeText(shareUrl);
          showToast('Public share link copied to clipboard!');
        } catch {
          showToast(`Share enabled: ${shareUrl}`);
        }
      } else {
        showToast('Public share link disabled.');
      }
    } catch (err) {
      showAlert('historyAlert', err.message || 'Failed to update share link.');
    }
  }

  async function openDetailModal(id) {
    try {
      const data = await apiFetch(`/history/${id}`);
      const item = data.record;
      document.getElementById('modalFeature').textContent = item.feature;
      document.getElementById('modalDate').textContent = formatDate(item.createdAt);
      document.getElementById('modalInput').textContent = item.userInput;
      document.getElementById('modalOutput').innerHTML = renderMarkdown(item.aiResponse);
      const sourcesWrap = document.getElementById('modalSourcesWrap');
      const sourcesEl = document.getElementById('modalSources');
      if (sourcesWrap && sourcesEl) {
        const srcs = Array.isArray(item.sources) ? item.sources.filter((s) => s && s.url) : [];
        if (srcs.length > 0) {
          sourcesWrap.classList.remove('d-none');
          sourcesEl.innerHTML = srcs
            .map(
              (s) =>
                `<a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-label-sm hover:border-light-primary"><span class="font-mono text-light-primary">[${escapeHtml(String(s.index || ''))}]</span><span>${escapeHtml(s.title || s.url)}</span></a>`
            )
            .join('');
        } else {
          sourcesWrap.classList.add('d-none');
          sourcesEl.innerHTML = '';
        }
      }
      activeModalRecord = item;
      historyModal.show();
    } catch (err) {
      showAlert('historyAlert', err.message || 'Could not load record details.');
    }
  }

  async function deleteRecord(id) {
    if (!confirm('Are you sure you want to delete this history record?')) return;
    try {
      await apiFetch(`/history/${id}`, { method: 'DELETE' });
      allHistory = allHistory.filter((item) => item._id !== id);
      selectedIds.delete(id);
      renderHistory();
      showToast('History record deleted.');
    } catch (err) {
      showAlert('historyAlert', err.message || 'Failed to delete record.');
    }
  }

  if (selectAllCheckbox) {
    selectAllCheckbox.addEventListener('change', () => {
      if (selectAllCheckbox.checked) {
        filteredHistory.forEach((item) => selectedIds.add(item._id));
      } else {
        filteredHistory.forEach((item) => selectedIds.delete(item._id));
      }
      renderHistory();
    });
  }

  if (deleteSelectedBtn) {
    deleteSelectedBtn.addEventListener('click', async () => {
      if (selectedIds.size === 0) return;
      if (!confirm(`Delete ${selectedIds.size} selected record(s)?`)) return;
      try {
        const ids = Array.from(selectedIds);
        await apiFetch('/history/bulk-delete', {
          method: 'POST',
          body: JSON.stringify({ ids }),
        });
        allHistory = allHistory.filter((item) => !selectedIds.has(item._id));
        selectedIds.clear();
        renderHistory();
        showToast(`Deleted ${ids.length} record(s).`);
      } catch (err) {
        showAlert('historyAlert', err.message || 'Bulk delete failed.');
      }
    });
  }

  if (clearAllBtn) {
    clearAllBtn.addEventListener('click', async () => {
      if (allHistory.length === 0) return;
      if (!confirm('Are you sure you want to delete ALL history records?')) return;
      try {
        await apiFetch('/history', { method: 'DELETE' });
        allHistory = [];
        selectedIds.clear();
        renderHistory();
        showToast('All history records cleared.');
      } catch (err) {
        showAlert('historyAlert', err.message || 'Failed to clear history.');
      }
    });
  }

  function downloadFile(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  if (exportJsonBtn) {
    exportJsonBtn.addEventListener('click', () => {
      if (filteredHistory.length === 0) return showToast('No records to export.', 'warning');
      downloadFile(
        JSON.stringify(filteredHistory, null, 2),
        `wizzy-history-${Date.now()}.json`,
        'application/json;charset=utf-8'
      );
      showToast(`Exported ${filteredHistory.length} record(s) as JSON!`);
    });
  }

  if (exportCsvBtn) {
    exportCsvBtn.addEventListener('click', () => {
      if (filteredHistory.length === 0) return showToast('No records to export.', 'warning');
      const csvEscape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const header = ['Feature', 'Favorite', 'Created At', 'User Input', 'AI Response'].join(',');
      const rows = filteredHistory.map((item) =>
        [
          csvEscape(item.feature),
          csvEscape(Boolean(item.isFavorite)),
          csvEscape(item.createdAt),
          csvEscape(item.userInput),
          csvEscape(item.aiResponse),
        ].join(',')
      );
      downloadFile([header, ...rows].join('\n'), `wizzy-history-${Date.now()}.csv`, 'text/csv;charset=utf-8');
      showToast(`Exported ${filteredHistory.length} record(s) as CSV!`);
    });
  }

  document.getElementById('modalShareBtn')?.addEventListener('click', () => {
    if (!activeModalRecord) return;
    toggleShareRecord(activeModalRecord._id);
  });

  document.getElementById('modalRerunBtn')?.addEventListener('click', () => {
    if (!activeModalRecord) return;
    sessionStorage.setItem(
      'wizzy_rerun',
      JSON.stringify({ feature: activeModalRecord.feature, text: activeModalRecord.userInput })
    );
    window.location.href = 'workspace.html';
  });

  document.getElementById('modalCopyBtn').addEventListener('click', async () => {
    if (!activeModalRecord?.aiResponse) return;
    try {
      await navigator.clipboard.writeText(activeModalRecord.aiResponse);
      showToast('Copied response to clipboard!');
    } catch {
      showToast('Could not access clipboard.', 'warning');
    }
  });

  document.getElementById('modalExportMdBtn').addEventListener('click', () => {
    if (!activeModalRecord) return;
    const mdContent = `# ${activeModalRecord.feature}\n\n**Date:** ${formatDate(activeModalRecord.createdAt)}\n\n## Prompt\n${activeModalRecord.userInput}\n\n## AI Response\n${activeModalRecord.aiResponse}\n`;
    downloadFile(
      mdContent,
      `wizzy-${activeModalRecord.feature.toLowerCase().replace(/\s+/g, '-')}-${Date.now()}.md`,
      'text/markdown;charset=utf-8'
    );
    showToast('Exported as Markdown (.md)!');
  });

  if (favoritesFilterBtn) {
    favoritesFilterBtn.addEventListener('click', () => {
      showFavoritesOnly = !showFavoritesOnly;
      favoritesFilterBtn.classList.toggle('btn-warning', showFavoritesOnly);
      favoritesFilterBtn.classList.toggle('btn-outline-warning', !showFavoritesOnly);
      renderHistory();
    });
  }

  function openTagEditor(id) {
    if (!tagModal) return;
    const record = allHistory.find((item) => item._id === id);
    if (!record) return;
    activeTagRecordId = id;
    if (tagsInput) tagsInput.value = (record.tags || []).join(', ');
    tagModal.show();
  }

  document.querySelectorAll('.quick-tag-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!tagsInput) return;
      const existing = tagsInput.value
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const tag = btn.dataset.tag;
      if (!existing.includes(tag)) {
        existing.push(tag);
        tagsInput.value = existing.join(', ');
      }
    });
  });

  if (tagForm && tagModal) {
    tagForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!activeTagRecordId) return;
      const tags = (tagsInput?.value || '')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      try {
        const data = await apiFetch(`/history/${activeTagRecordId}/tags`, {
          method: 'PATCH',
          body: JSON.stringify({ tags }),
        });
        allHistory = allHistory.map((item) => (item._id === activeTagRecordId ? data.record : item));
        refreshTagFilterOptions();
        renderHistory();
        tagModal.hide();
        showToast('Tags updated!');
      } catch (err) {
        showAlert('historyAlert', err.message || 'Failed to update tags.');
      }
    });
  }

  function refreshActiveHistoryTab() {
    if (activeHistTab === 'text') renderHistory();
    else if (activeHistTab === 'images') renderImageHistory();
    else if (activeHistTab === 'agents') renderAgentHistory();
    else if (activeHistTab === 'data') renderDataHistory();
    else if (activeHistTab === 'slides') renderSlidesHistory();
    else if (activeHistTab === 'workflows') renderWorkflowsHistory();
  }

  featureFilter.addEventListener('change', () => {
    const val = featureFilter.value;
    if (val === 'Image Generation') switchHistoryTab('images');
    else if (val === 'AI Agents') switchHistoryTab('agents');
    else if (val === 'Data Studio') switchHistoryTab('data');
    else if (val === 'Slides Studio') switchHistoryTab('slides');
    else if (val === 'Workflows') switchHistoryTab('workflows');
    else {
      if (activeHistTab !== 'text') switchHistoryTab('text');
      renderHistory();
    }
  });
  tagFilter?.addEventListener('change', renderHistory);
  searchInput.addEventListener('input', refreshActiveHistoryTab);

  // --- Multi-Tab History ---
  const tabHistText = document.getElementById('tabHistText');
  const tabHistImages = document.getElementById('tabHistImages');
  const tabHistAgents = document.getElementById('tabHistAgents');
  const tabHistData = document.getElementById('tabHistData');
  const tabHistSlides = document.getElementById('tabHistSlides');
  const tabHistWorkflows = document.getElementById('tabHistWorkflows');
  const historyToolbar = document.getElementById('historyToolbar');
  const imageHistoryGrid = document.getElementById('imageHistoryGrid');
  const agentHistoryGrid = document.getElementById('agentHistoryGrid');
  const dataHistoryGrid = document.getElementById('dataHistoryGrid');
  const slidesHistoryGrid = document.getElementById('slidesHistoryGrid');
  const workflowsHistoryGrid = document.getElementById('workflowsHistoryGrid');

  let activeHistTab = 'text';
  let imageHistory = [];
  let agentHistory = [];
  let dataHistory = [];
  let slidesHistory = [];
  let workflowsHistory = [];

  const ACTIVE_TAB_CLS = 'px-3.5 py-1.5 rounded text-label-md bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary';
  const INACTIVE_TAB_CLS = 'px-3.5 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant text-label-md text-light-on-surface dark:text-dark-on-surface';

  const TAB_TO_FEATURE = {
    images: 'Image Generation',
    agents: 'AI Agents',
    data: 'Data Studio',
    slides: 'Slides Studio',
    workflows: 'Workflows',
  };

  function switchHistoryTab(tab) {
    activeHistTab = tab;
    if (tabHistText) tabHistText.className = tab === 'text' ? ACTIVE_TAB_CLS : INACTIVE_TAB_CLS;
    if (tabHistImages) tabHistImages.className = tab === 'images' ? ACTIVE_TAB_CLS : INACTIVE_TAB_CLS;
    if (tabHistAgents) tabHistAgents.className = tab === 'agents' ? ACTIVE_TAB_CLS : INACTIVE_TAB_CLS;
    if (tabHistData) tabHistData.className = tab === 'data' ? ACTIVE_TAB_CLS : INACTIVE_TAB_CLS;
    if (tabHistSlides) tabHistSlides.className = tab === 'slides' ? ACTIVE_TAB_CLS : INACTIVE_TAB_CLS;
    if (tabHistWorkflows) tabHistWorkflows.className = tab === 'workflows' ? ACTIVE_TAB_CLS : INACTIVE_TAB_CLS;

    if (TAB_TO_FEATURE[tab]) {
      featureFilter.value = TAB_TO_FEATURE[tab];
    } else if (Object.values(TAB_TO_FEATURE).includes(featureFilter.value)) {
      featureFilter.value = 'all';
    }

    historyToolbar?.classList.toggle('d-none', tab !== 'text');
    historyList?.classList.toggle('d-none', tab !== 'text');
    imageHistoryGrid?.classList.toggle('d-none', tab !== 'images');
    agentHistoryGrid?.classList.toggle('d-none', tab !== 'agents');
    dataHistoryGrid?.classList.toggle('d-none', tab !== 'data');
    slidesHistoryGrid?.classList.toggle('d-none', tab !== 'slides');
    workflowsHistoryGrid?.classList.toggle('d-none', tab !== 'workflows');

    if (tab === 'images') loadImageHistory();
    if (tab === 'agents') loadAgentHistory();
    if (tab === 'data') loadDataHistory();
    if (tab === 'slides') loadSlidesHistory();
    if (tab === 'workflows') loadWorkflowsHistory();
    if (tab === 'text') renderHistory();
  }

  async function loadImageHistory() {
    if (!imageHistoryGrid) return;
    imageHistoryGrid.innerHTML = '<div class="sm:col-span-2 lg:col-span-3 text-center py-8 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Loading generated images...</div>';
    try {
      const data = await apiFetch('/images');
      imageHistory = data.images || [];
      renderImageHistory();
    } catch (err) {
      imageHistoryGrid.innerHTML = '';
      showAlert('historyAlert', err.message || 'Failed to load generated images.');
    }
  }

  function renderImageHistory() {
    if (!imageHistoryGrid) return;
    const q = (searchInput?.value || '').trim().toLowerCase();
    const list = imageHistory.filter((img) => !q || (img.prompt || '').toLowerCase().includes(q) || (img.style || '').toLowerCase().includes(q));
    if (list.length === 0) {
      imageHistoryGrid.innerHTML = `
        <div class="sm:col-span-2 lg:col-span-3 p-10 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-center">
          <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-3">No generated images found.</p>
          <a href="image-studio.html" class="inline-flex items-center px-3.5 py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-label-md">Open Image Studio</a>
        </div>
      `;
      return;
    }
    imageHistoryGrid.innerHTML = list
      .map(
        (img) => `
          <div class="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest overflow-hidden flex flex-col">
            <div class="bg-light-surface dark:bg-dark-surface p-2 border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center">
              <img src="${escapeHtml(img.imageDataUrl)}" alt="${escapeHtml(img.prompt)}" class="w-full max-h-56 object-contain rounded" loading="lazy" />
            </div>
            <div class="p-3.5 flex-1 flex flex-col justify-between gap-2">
              <div>
                <div class="flex flex-wrap gap-1 mb-1.5">
                  <span class="px-2 py-0.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-[11px]">${escapeHtml(img.style)}</span>
                  <span class="px-2 py-0.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[11px]">${escapeHtml(img.aspectRatio)}</span>
                </div>
                <p class="text-body-sm text-light-on-surface dark:text-dark-on-surface line-clamp-2">${escapeHtml(img.prompt)}</p>
                <p class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">${formatDate(img.createdAt)}</p>
              </div>
              <div class="flex items-center justify-between pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
                <a href="${escapeHtml(img.imageDataUrl)}" download="wizzy-image-${escapeHtml(img._id)}.png" class="px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant text-label-sm">Download</a>
                <button type="button" data-del-img-hist="${escapeHtml(img._id)}" class="px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant text-label-sm text-light-error dark:text-dark-error">Delete</button>
              </div>
            </div>
          </div>
        `
      )
      .join('');
  }

  async function loadAgentHistory() {
    if (!agentHistoryGrid) return;
    agentHistoryGrid.innerHTML = '<div class="md:col-span-2 text-center py-8 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Loading agent tasks...</div>';
    try {
      const data = await apiFetch('/agents');
      agentHistory = data.tasks || [];
      renderAgentHistory();
    } catch (err) {
      agentHistoryGrid.innerHTML = '';
      showAlert('historyAlert', err.message || 'Failed to load agent tasks.');
    }
  }

  function renderAgentHistory() {
    if (!agentHistoryGrid) return;
    const q = (searchInput?.value || '').trim().toLowerCase();
    const list = agentHistory.filter((t) => !q || (t.goal || '').toLowerCase().includes(q) || (t.status || '').toLowerCase().includes(q));
    if (list.length === 0) {
      agentHistoryGrid.innerHTML = `
        <div class="md:col-span-2 p-10 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-center">
          <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-3">No agent tasks found.</p>
          <a href="agent.html" class="inline-flex items-center px-3.5 py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-label-md">Open AI Agents</a>
        </div>
      `;
      return;
    }
    agentHistoryGrid.innerHTML = list
      .map(
        (t) => `
          <div class="p-4 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest flex flex-col justify-between gap-3">
            <div>
              <div class="flex items-center justify-between gap-2 mb-1.5">
                <span class="px-2 py-0.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-label-sm">${escapeHtml(t.status)}</span>
                <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">${formatDate(t.updatedAt || t.createdAt)}</span>
              </div>
              <p class="text-body-md font-medium text-light-on-surface dark:text-dark-on-surface">${escapeHtml(t.goal)}</p>
              <p class="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">${(t.steps || []).length} execution steps</p>
            </div>
            <div class="flex items-center justify-between pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
              <a href="agent.html" class="px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant text-label-sm">Open Workspace</a>
              <button type="button" data-del-agent-hist="${escapeHtml(t._id)}" class="px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant text-label-sm text-light-error dark:text-dark-error">Delete</button>
            </div>
          </div>
        `
      )
      .join('');
  }

  tabHistText?.addEventListener('click', () => switchHistoryTab('text'));
  tabHistImages?.addEventListener('click', () => switchHistoryTab('images'));
  tabHistAgents?.addEventListener('click', () => switchHistoryTab('agents'));
  tabHistData?.addEventListener('click', () => switchHistoryTab('data'));
  tabHistSlides?.addEventListener('click', () => switchHistoryTab('slides'));
  tabHistWorkflows?.addEventListener('click', () => switchHistoryTab('workflows'));

  async function loadDataHistory() {
    if (!dataHistoryGrid) return;
    dataHistoryGrid.innerHTML = '<div class="md:col-span-2 text-center py-8 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Loading data analyses...</div>';
    try {
      const data = await apiFetch('/data');
      dataHistory = data.analyses || [];
      renderDataHistory();
    } catch (err) {
      dataHistoryGrid.innerHTML = '';
      showAlert('historyAlert', err.message || 'Failed to load data analyses.');
    }
  }

  function renderDataHistory() {
    if (!dataHistoryGrid) return;
    const q = (searchInput?.value || '').trim().toLowerCase();
    const list = dataHistory.filter((a) => !q || (a.filename || '').toLowerCase().includes(q));
    if (!list.length) {
      dataHistoryGrid.innerHTML = '<div class="md:col-span-2 p-10 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-center"><p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-3">No saved data analyses found.</p><a href="data-studio.html" class="inline-flex items-center px-3.5 py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-label-md">Open Data Studio</a></div>';
      return;
    }
    dataHistoryGrid.innerHTML = list
      .map(
        (a) => `
          <div class="p-4 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest flex flex-col justify-between gap-2">
            <div>
              <div class="flex items-center justify-between gap-2 mb-1">
                <span class="font-mono text-mono-sm text-light-primary dark:text-dark-primary">${a.rowCount} rows • ${a.columnCount} cols</span>
                <span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">${formatDate(a.createdAt)}</span>
              </div>
              <p class="text-body-md font-medium">${escapeHtml(a.filename)}</p>
            </div>
            <div class="flex items-center justify-between pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
              <a href="data-studio.html" class="px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant text-label-sm">Open Studio</a>
              <button type="button" data-del-data-hist="${escapeHtml(a._id)}" class="px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant text-label-sm text-light-error dark:text-dark-error">Delete</button>
            </div>
          </div>
        `
      )
      .join('');
  }

  async function loadSlidesHistory() {
    if (!slidesHistoryGrid) return;
    slidesHistoryGrid.innerHTML = '<div class="md:col-span-2 text-center py-8 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Loading presentations...</div>';
    try {
      const data = await apiFetch('/presentations');
      slidesHistory = data.presentations || [];
      renderSlidesHistory();
    } catch (err) {
      slidesHistoryGrid.innerHTML = '';
      showAlert('historyAlert', err.message || 'Failed to load presentations.');
    }
  }

  function renderSlidesHistory() {
    if (!slidesHistoryGrid) return;
    const q = (searchInput?.value || '').trim().toLowerCase();
    const list = slidesHistory.filter((p) => !q || (p.title || '').toLowerCase().includes(q));
    if (!list.length) {
      slidesHistoryGrid.innerHTML = '<div class="md:col-span-2 p-10 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-center"><p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-3">No saved presentations found.</p><a href="slides.html" class="inline-flex items-center px-3.5 py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-label-md">Open Slides Studio</a></div>';
      return;
    }
    slidesHistoryGrid.innerHTML = list
      .map(
        (p) => `
          <div class="p-4 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest flex flex-col justify-between gap-2">
            <div>
              <div class="flex items-center justify-between gap-2 mb-1">
                <span class="font-mono text-mono-sm text-light-primary dark:text-dark-primary">${(p.slides || []).length} slides • ${escapeHtml(p.theme)}</span>
                <span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">${formatDate(p.updatedAt || p.createdAt)}</span>
              </div>
              <p class="text-body-md font-medium">${escapeHtml(p.title)}</p>
            </div>
            <div class="flex items-center justify-between pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
              <a href="slides.html" class="px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant text-label-sm">Open Studio</a>
              <button type="button" data-del-slides-hist="${escapeHtml(p._id)}" class="px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant text-label-sm text-light-error dark:text-dark-error">Delete</button>
            </div>
          </div>
        `
      )
      .join('');
  }

  async function loadWorkflowsHistory() {
    if (!workflowsHistoryGrid) return;
    workflowsHistoryGrid.innerHTML = '<div class="md:col-span-2 text-center py-8 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Loading workflows...</div>';
    try {
      const data = await apiFetch('/workflows');
      workflowsHistory = data.workflows || [];
      renderWorkflowsHistory();
    } catch (err) {
      workflowsHistoryGrid.innerHTML = '';
      showAlert('historyAlert', err.message || 'Failed to load workflows.');
    }
  }

  function renderWorkflowsHistory() {
    if (!workflowsHistoryGrid) return;
    const q = (searchInput?.value || '').trim().toLowerCase();
    const list = workflowsHistory.filter((w) => !q || (w.name || '').toLowerCase().includes(q));
    if (!list.length) {
      workflowsHistoryGrid.innerHTML = '<div class="md:col-span-2 p-10 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-center"><p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-3">No saved workflows found.</p><a href="workflows.html" class="inline-flex items-center px-3.5 py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-label-md">Open Workflows</a></div>';
      return;
    }
    workflowsHistoryGrid.innerHTML = list
      .map(
        (w) => `
          <div class="p-4 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest flex flex-col justify-between gap-2">
            <div>
              <div class="flex items-center justify-between gap-2 mb-1">
                <span class="font-mono text-mono-sm text-light-primary dark:text-dark-primary">${(w.nodes || []).length} nodes • ${(w.edges || []).length} edges</span>
                <span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">${formatDate(w.updatedAt || w.createdAt)}</span>
              </div>
              <p class="text-body-md font-medium">${escapeHtml(w.name)}</p>
            </div>
            <div class="flex items-center justify-between pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
              <a href="workflows.html" class="px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant text-label-sm">Open Builder</a>
              <button type="button" data-del-wf-hist="${escapeHtml(w._id)}" class="px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant text-label-sm text-light-error dark:text-dark-error">Delete</button>
            </div>
          </div>
        `
      )
      .join('');
  }

  dataHistoryGrid?.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-del-data-hist]');
    if (!btn) return;
    await apiFetch(`/data/${encodeURIComponent(btn.dataset.delDataHist)}`, { method: 'DELETE' });
    dataHistory = dataHistory.filter((a) => a._id !== btn.dataset.delDataHist);
    renderDataHistory();
    showToast('Analysis deleted.');
  });

  slidesHistoryGrid?.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-del-slides-hist]');
    if (!btn) return;
    await apiFetch(`/presentations/${encodeURIComponent(btn.dataset.delSlidesHist)}`, { method: 'DELETE' });
    slidesHistory = slidesHistory.filter((p) => p._id !== btn.dataset.delSlidesHist);
    renderSlidesHistory();
    showToast('Presentation deleted.');
  });

  workflowsHistoryGrid?.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-del-wf-hist]');
    if (!btn) return;
    await apiFetch(`/workflows/${encodeURIComponent(btn.dataset.delWfHist)}`, { method: 'DELETE' });
    workflowsHistory = workflowsHistory.filter((w) => w._id !== btn.dataset.delWfHist);
    renderWorkflowsHistory();
    showToast('Workflow deleted.');
  });

  imageHistoryGrid?.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-del-img-hist]');
    if (!btn) return;
    try {
      await apiFetch(`/images/${encodeURIComponent(btn.dataset.delImgHist)}`, { method: 'DELETE' });
      imageHistory = imageHistory.filter((i) => i._id !== btn.dataset.delImgHist);
      renderImageHistory();
      showToast('Generated image deleted.');
    } catch (err) {
      showAlert('historyAlert', err.message || 'Failed to delete image.');
    }
  });

  agentHistoryGrid?.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-del-agent-hist]');
    if (!btn) return;
    try {
      await apiFetch(`/agents/${encodeURIComponent(btn.dataset.delAgentHist)}`, { method: 'DELETE' });
      agentHistory = agentHistory.filter((t) => t._id !== btn.dataset.delAgentHist);
      renderAgentHistory();
      showToast('Agent task deleted.');
    } catch (err) {
      showAlert('historyAlert', err.message || 'Failed to delete agent task.');
    }
  });

  if (window.WizzyVoice) {
    window.WizzyVoice.attachVoiceInput(document.getElementById('historyVoiceSearchBtn'), searchInput, {
      maxLength: 200,
      onUpdate: refreshActiveHistoryTab,
    });
    window.WizzyVoice.attachReadAloud(
      document.getElementById('modalReadAloudBtn'),
      () => activeModalRecord?.aiResponse || ''
    );
  }

  loadHistory();
});
