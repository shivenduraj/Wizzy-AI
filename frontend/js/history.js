/**
 * Nexora AI - History Page Logic
 */
document.addEventListener('DOMContentLoaded', () => {
  const { requireAuth, apiFetch, logout, showAlert, showToast, escapeHtml, renderMarkdown, formatDate } = window.Nexora;

  if (!requireAuth()) return;

  const logoutBtn = document.getElementById('logoutBtn');
  if (logoutBtn) logoutBtn.addEventListener('click', logout);

  const historyList = document.getElementById('historyList');
  const featureFilter = document.getElementById('featureFilter');
  const searchInput = document.getElementById('searchInput');
  const favoritesFilterBtn = document.getElementById('favoritesFilterBtn');
  const modalEl = document.getElementById('historyModal');
  const historyModal = new bootstrap.Modal(modalEl);

  let allHistory = [];
  let showFavoritesOnly = false;
  let activeModalRecord = null;

  async function loadHistory() {
    try {
      const data = await apiFetch('/history');
      allHistory = data.history || [];
      renderHistory();
    } catch (err) {
      historyList.innerHTML = '';
      showAlert('historyAlert', err.message || 'Failed to load history.');
    }
  }

  function renderHistory() {
    const selectedFeature = featureFilter.value;
    const query = searchInput.value.trim().toLowerCase();

    const filtered = allHistory.filter((item) => {
      const matchesFav = !showFavoritesOnly || Boolean(item.isFavorite);
      const matchesFeature = selectedFeature === 'all' || item.feature === selectedFeature;
      const matchesQuery =
        !query ||
        item.userInput.toLowerCase().includes(query) ||
        item.aiResponse.toLowerCase().includes(query);
      return matchesFav && matchesFeature && matchesQuery;
    });

    if (filtered.length === 0) {
      historyList.innerHTML = `
        <div class="col-12">
          <div class="nexora-card p-5 text-center text-secondary">
            <i class="bi bi-clock-history fs-1 d-block mb-2 opacity-50"></i>
            <p class="mb-2">No history records match your filter.</p>
            <a href="workspace.html" class="btn btn-nexora btn-sm">Create New Generation</a>
          </div>
        </div>
      `;
      return;
    }

    historyList.innerHTML = filtered
      .map(
        (item) => `
      <div class="col-md-6">
        <div class="nexora-card p-4 h-100 d-flex flex-column">
          <div class="d-flex justify-content-between align-items-start mb-2">
            <span class="badge badge-feature">${escapeHtml(item.feature)}</span>
            <small class="text-secondary">${formatDate(item.createdAt)}</small>
          </div>
          <p class="fw-semibold mb-2 text-truncate" title="${escapeHtml(item.userInput)}">
            ${escapeHtml(item.userInput)}
          </p>
          <p class="text-secondary small flex-grow-1 mb-3" style="display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden;">
            ${escapeHtml(item.aiResponse)}
          </p>
          <div class="d-flex justify-content-end gap-2">
            <button class="btn ${item.isFavorite ? 'btn-warning' : 'btn-outline-warning'} btn-sm fav-btn" data-id="${item._id}" title="${item.isFavorite ? 'Remove from favorites' : 'Add to favorites'}">
              <i class="bi ${item.isFavorite ? 'bi-star-fill' : 'bi-star'}"></i>
            </button>
            <button class="btn btn-outline-nexora btn-sm view-btn" data-id="${item._id}">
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

    document.querySelectorAll('.fav-btn').forEach((btn) => {
      btn.addEventListener('click', () => toggleFavorite(btn.dataset.id));
    });

    document.querySelectorAll('.view-btn').forEach((btn) => {
      btn.addEventListener('click', () => openDetailModal(btn.dataset.id));
    });

    document.querySelectorAll('.delete-btn').forEach((btn) => {
      btn.addEventListener('click', () => deleteRecord(btn.dataset.id));
    });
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
      renderHistory();
      showToast('History record deleted.');
    } catch (err) {
      showAlert('historyAlert', err.message || 'Failed to delete record.');
    }
  }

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
    const blob = new Blob([mdContent], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nexora-${activeModalRecord.feature.toLowerCase().replace(/\s+/g, '-')}-${Date.now()}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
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

  featureFilter.addEventListener('change', renderHistory);
  searchInput.addEventListener('input', renderHistory);

  loadHistory();
});
