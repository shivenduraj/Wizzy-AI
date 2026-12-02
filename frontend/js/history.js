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
        <div class="col-12">
          <div class="wizzy-card p-5 text-center text-secondary">
            <i class="bi bi-clock-history fs-1 d-block mb-2 opacity-50"></i>
            <p class="mb-2">No history records match your filter.</p>
            <a href="workspace.html" class="btn btn-wizzy btn-sm">Create New Generation</a>
          </div>
        </div>
      `;
      updateSelectionUI();
      return;
    }

    historyList.innerHTML = filteredHistory
      .map(
        (item) => `
      <div class="col-md-6">
        <div class="wizzy-card p-4 h-100 d-flex flex-column">
          <div class="d-flex justify-content-between align-items-start mb-2">
            <div class="d-flex align-items-center gap-2">
              <input type="checkbox" class="form-check-input history-select-cb" data-id="${item._id}" ${selectedIds.has(item._id) ? 'checked' : ''} />
              <span class="badge badge-feature">${escapeHtml(item.feature)}</span>
            </div>
            <small class="text-secondary">${formatDate(item.createdAt)}</small>
          </div>
          <p class="fw-semibold mb-2 text-truncate" title="${escapeHtml(item.userInput)}">
            ${escapeHtml(item.userInput)}
          </p>
          <p class="text-secondary small flex-grow-1 mb-2" style="display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden;">
            ${escapeHtml(item.aiResponse)}
          </p>
          <div class="d-flex flex-wrap gap-1 mb-2">
            ${(item.tags || [])
              .map((t) => `<span class="badge text-bg-secondary bg-opacity-50 fw-normal">#${escapeHtml(t)}</span>`)
              .join('')}
          </div>
          <div class="d-flex flex-wrap justify-content-end gap-2">
            <button class="btn ${item.isFavorite ? 'btn-warning' : 'btn-outline-warning'} btn-sm fav-btn" data-id="${item._id}" title="${item.isFavorite ? 'Remove from favorites' : 'Add to favorites'}">
              <i class="bi ${item.isFavorite ? 'bi-star-fill' : 'bi-star'}"></i>
            </button>
            <button class="btn btn-outline-secondary btn-sm tag-btn" data-id="${item._id}" title="Organize with tags">
              <i class="bi bi-tag"></i>
            </button>
            <button class="btn ${item.isShared ? 'btn-success' : 'btn-outline-success'} btn-sm share-btn" data-id="${item._id}" title="${item.isShared ? 'Copy share link (click to toggle)' : 'Create public share link'}">
              <i class="bi bi-share"></i>
            </button>
            <button class="btn btn-outline-primary btn-sm rerun-btn" data-id="${item._id}" title="Re-run in AI Workspace">
              <i class="bi bi-arrow-clockwise me-1"></i>Re-run
            </button>
            <button class="btn btn-outline-wizzy btn-sm view-btn" data-id="${item._id}">
              <i class="bi bi-eye me-1"></i>View
            </button>
            <button class="btn btn-outline-danger btn-sm delete-btn" data-id="${item._id}">
              <i class="bi bi-trash me-1"></i>Delete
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

  featureFilter.addEventListener('change', renderHistory);
  tagFilter?.addEventListener('change', renderHistory);
  searchInput.addEventListener('input', renderHistory);

  loadHistory();
});
