/**
 * Wizzy AI - Data Analysis Studio (CSV & Excel via SheetJS + Chart.js + Gemini Insights)
 */
document.addEventListener('DOMContentLoaded', () => {
  const { requireAuth, apiFetch, escapeHtml, formatDate, renderMarkdown, showAlert, clearAlert, showToast } = window.Wizzy;
  if (!requireAuth()) return;

  const fileInput = document.getElementById('dataFileInput');
  const fileMetaEl = document.getElementById('dataFileMeta');
  const questionInput = document.getElementById('dataQuestionInput');
  const runInsightsBtn = document.getElementById('runDataInsightsBtn');
  const exportMdBtn = document.getElementById('exportDataMdBtn');
  const exportJsonBtn = document.getElementById('exportDataJsonBtn');
  const savedListEl = document.getElementById('savedAnalysesList');

  const emptyStateEl = document.getElementById('dataEmptyState');
  const resultsPanel = document.getElementById('dataResultsPanel');
  const statRows = document.getElementById('statRows');
  const statCols = document.getElementById('statCols');
  const statMissing = document.getElementById('statMissing');
  const statNumeric = document.getElementById('statNumeric');
  const statsTableBody = document.getElementById('dataStatsTableBody');

  const chartCard = document.getElementById('dataChartCard');
  const chartTypeSelect = document.getElementById('chartTypeSelect');
  const chartXSelect = document.getElementById('chartXSelect');
  const chartYSelect = document.getElementById('chartYSelect');
  const chartCanvas = document.getElementById('dataChartCanvas');

  const insightsCard = document.getElementById('dataInsightsCard');
  const insightsOutput = document.getElementById('dataInsightsOutput');

  let currentDataset = null;
  let currentInsights = '';
  let chartInstance = null;

  function computeColumnStats(rows) {
    const headers = rows.length ? Object.keys(rows[0]) : [];
    return headers.map((name) => {
      let missingCount = 0;
      const uniques = new Set();
      const nums = [];
      for (const r of rows) {
        const raw = r[name];
        const str = raw === null || raw === undefined ? '' : String(raw).trim();
        if (!str) {
          missingCount += 1;
          continue;
        }
        uniques.add(str);
        const num = Number(str.replace(/,/g, ''));
        if (Number.isFinite(num) && str !== '') nums.push(num);
      }
      const nonMissing = rows.length - missingCount;
      const isNum = nonMissing > 0 && nums.length / nonMissing >= 0.8;
      let min;
      let max;
      let mean;
      if (isNum && nums.length > 0) {
        min = Math.min(...nums);
        max = Math.max(...nums);
        mean = nums.reduce((a, b) => a + b, 0) / nums.length;
      }
      return {
        name,
        type: isNum ? 'number' : 'string',
        missingCount,
        uniqueCount: uniques.size,
        min,
        max,
        mean,
      };
    });
  }

  function renderDatasetSummary(dataset, insightsText = '') {
    emptyStateEl?.classList.add('d-none');
    resultsPanel?.classList.remove('d-none');

    const totalMissing = (dataset.columns || []).reduce((a, c) => a + (c.missingCount || 0), 0);
    const numCols = (dataset.columns || []).filter((c) => c.type === 'number');

    statRows.textContent = (dataset.rowCount || 0).toLocaleString();
    statCols.textContent = (dataset.columnCount || 0).toLocaleString();
    statMissing.textContent = totalMissing.toLocaleString();
    statNumeric.textContent = numCols.length.toLocaleString();

    statsTableBody.innerHTML = (dataset.columns || [])
      .map(
        (c) => `
          <tr class="border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60">
            <td class="py-2 pr-3 font-medium">${escapeHtml(c.name)}</td>
            <td class="py-2 pr-3 font-mono text-mono-sm">${escapeHtml(c.type)}</td>
            <td class="py-2 pr-3 font-mono text-mono-sm">${c.missingCount}</td>
            <td class="py-2 pr-3 font-mono text-mono-sm">${c.uniqueCount}</td>
            <td class="py-2 pr-3 font-mono text-mono-sm">${c.min !== undefined ? c.min.toFixed(2) : '—'}</td>
            <td class="py-2 pr-3 font-mono text-mono-sm">${c.max !== undefined ? c.max.toFixed(2) : '—'}</td>
            <td class="py-2 font-mono text-mono-sm">${c.mean !== undefined ? c.mean.toFixed(2) : '—'}</td>
          </tr>
        `
      )
      .join('');

    if (dataset.rows && dataset.rows.length > 0 && numCols.length > 0) {
      chartCard?.classList.remove('d-none');
      const allCols = dataset.columns.map((c) => c.name);
      chartXSelect.innerHTML = allCols.map((n) => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join('');
      chartYSelect.innerHTML = numCols.map((c) => `<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)}</option>`).join('');
      renderChart();
    } else {
      chartCard?.classList.add('d-none');
    }

    if (insightsText) {
      currentInsights = insightsText;
      insightsCard?.classList.remove('d-none');
      insightsOutput.innerHTML = renderMarkdown(insightsText);
      exportMdBtn.disabled = false;
    } else {
      currentInsights = '';
      insightsCard?.classList.add('d-none');
      insightsOutput.innerHTML = '';
    }
    exportJsonBtn.disabled = false;
  }

  function renderChart() {
    if (!currentDataset?.rows?.length || !window.Chart || !chartCanvas) return;
    const xCol = chartXSelect.value;
    const yCol = chartYSelect.value;
    const type = chartTypeSelect.value || 'bar';
    const slice = currentDataset.rows.slice(0, 25);

    const labels = slice.map((r) => String(r[xCol] ?? '').slice(0, 24));
    const values = slice.map((r) => {
      const n = Number(String(r[yCol] ?? '').replace(/,/g, ''));
      return Number.isFinite(n) ? n : 0;
    });

    if (chartInstance) chartInstance.destroy();
    chartInstance = new window.Chart(chartCanvas, {
      type,
      data: {
        labels,
        datasets: [
          {
            label: yCol,
            data: values,
            backgroundColor: 'rgba(29, 78, 216, 0.65)',
            borderColor: 'rgb(29, 78, 216)',
            borderWidth: 1.5,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
      },
    });
  }

  chartTypeSelect?.addEventListener('change', renderChart);
  chartXSelect?.addEventListener('change', renderChart);
  chartYSelect?.addEventListener('change', renderChart);

  fileInput?.addEventListener('change', async (e) => {
    clearAlert('dataStudioAlert');
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      showAlert('dataStudioAlert', 'File exceeds 5 MB limit.');
      return;
    }
    if (!window.XLSX) {
      showAlert('dataStudioAlert', 'Spreadsheet parser failed to load.');
      return;
    }

    try {
      const buf = await file.arrayBuffer();
      const wb = window.XLSX.read(buf, { type: 'array' });
      const firstSheet = wb.SheetNames[0];
      const rows = window.XLSX.utils.sheet_to_json(wb.Sheets[firstSheet], { defval: '' }).slice(0, 50000);
      if (!rows.length) {
        showAlert('dataStudioAlert', 'The uploaded file has no data rows.');
        return;
      }

      const columns = computeColumnStats(rows);
      currentDataset = {
        filename: file.name,
        rowCount: rows.length,
        columnCount: columns.length,
        columns,
        rows,
      };
      if (fileMetaEl) fileMetaEl.textContent = `Loaded ${file.name} (${rows.length.toLocaleString()} rows, ${columns.length} cols)`;
      runInsightsBtn.disabled = false;
      renderDatasetSummary(currentDataset);
    } catch (err) {
      showAlert('dataStudioAlert', err.message || 'Failed to parse CSV/Excel file.');
    }
  });

  runInsightsBtn?.addEventListener('click', async () => {
    if (!currentDataset) return;
    clearAlert('dataStudioAlert');
    runInsightsBtn.disabled = true;
    const orig = runInsightsBtn.innerHTML;
    runInsightsBtn.innerHTML = '<span class="spinner-border spinner-border-sm"></span> Analyzing...';
    try {
      const data = await apiFetch('/data/analyze', {
        method: 'POST',
        body: JSON.stringify({
          filename: currentDataset.filename,
          rowCount: currentDataset.rowCount,
          columnCount: currentDataset.columnCount,
          columns: currentDataset.columns,
          sampleRows: (currentDataset.rows || []).slice(0, 6),
          question: (questionInput?.value || '').trim(),
        }),
      });
      renderDatasetSummary(currentDataset, data.analysis?.insights || '');
      await loadSavedAnalyses();
      showToast('AI analysis generated and saved!');
    } catch (err) {
      showAlert('dataStudioAlert', err.message || 'Failed to analyze dataset.');
    } finally {
      runInsightsBtn.disabled = false;
      runInsightsBtn.innerHTML = orig;
    }
  });

  async function loadSavedAnalyses() {
    if (!savedListEl) return;
    try {
      const data = await apiFetch('/data');
      const list = data.analyses || [];
      if (!list.length) {
        savedListEl.innerHTML = '<p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">No saved analyses yet.</p>';
        return;
      }
      savedListEl.innerHTML = list
        .map(
          (a) => `
            <div class="p-2.5 rounded border border-light-outline-variant dark:border-dark-outline-variant flex items-start justify-between gap-2">
              <button type="button" data-load-analysis="${escapeHtml(a._id)}" class="flex-1 text-left min-w-0">
                <p class="text-body-sm font-medium truncate">${escapeHtml(a.filename)}</p>
                <p class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">${a.rowCount} rows • ${formatDate(a.createdAt)}</p>
              </button>
              <button type="button" data-del-analysis="${escapeHtml(a._id)}" class="p-1 text-light-on-surface-variant hover:text-rose-500" title="Delete">
                <span class="material-symbols-outlined text-[16px]" aria-hidden="true">delete</span>
              </button>
            </div>
          `
        )
        .join('');
    } catch (err) {
      savedListEl.innerHTML = `<p class="text-body-sm text-rose-500">${escapeHtml(err.message || 'Failed to load.')}</p>`;
    }
  }

  savedListEl?.addEventListener('click', async (e) => {
    const loadBtn = e.target.closest('[data-load-analysis]');
    if (loadBtn) {
      const data = await apiFetch('/data');
      const found = (data.analyses || []).find((a) => a._id === loadBtn.dataset.loadAnalysis);
      if (found) {
        currentDataset = {
          filename: found.filename,
          rowCount: found.rowCount,
          columnCount: found.columnCount,
          columns: found.columns,
          rows: [],
        };
        renderDatasetSummary(currentDataset, found.insights);
      }
      return;
    }
    const delBtn = e.target.closest('[data-del-analysis]');
    if (delBtn) {
      await apiFetch(`/data/${encodeURIComponent(delBtn.dataset.delAnalysis)}`, { method: 'DELETE' });
      await loadSavedAnalyses();
      showToast('Saved analysis deleted.');
    }
  });

  exportMdBtn?.addEventListener('click', () => {
    if (!currentInsights) return;
    const blob = new Blob([`# Data Analysis: ${currentDataset?.filename || 'Dataset'}\n\n${currentInsights}`], { type: 'text/markdown' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${(currentDataset?.filename || 'analysis').replace(/\.[^.]+$/, '')}-insights.md`;
    a.click();
  });

  exportJsonBtn?.addEventListener('click', () => {
    if (!currentDataset) return;
    const payload = {
      filename: currentDataset.filename,
      rowCount: currentDataset.rowCount,
      columnCount: currentDataset.columnCount,
      columns: currentDataset.columns,
      insights: currentInsights,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${(currentDataset.filename || 'analysis').replace(/\.[^.]+$/, '')}-summary.json`;
    a.click();
  });

  loadSavedAnalyses();
});
