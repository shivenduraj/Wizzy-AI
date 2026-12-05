/**
 * Wizzy AI - AI Agent Workspace (Planning, Approval, Live SSE Execution & History)
 */
document.addEventListener('DOMContentLoaded', () => {
  const {
    API_BASE_URL,
    getToken,
    requireAuth,
    apiFetch,
    escapeHtml,
    formatDate,
    renderMarkdown,
    showAlert,
    clearAlert,
    showToast,
  } = window.Wizzy;

  if (!requireAuth()) return;

  const goalForm = document.getElementById('agentGoalForm');
  const goalInput = document.getElementById('agentGoalInput');
  const docFileInput = document.getElementById('agentDocFile');
  const docStatusEl = document.getElementById('agentDocStatus');
  const clearDocBtn = document.getElementById('clearAgentDocBtn');
  const createPlanBtn = document.getElementById('createPlanBtn');

  const emptyStateEl = document.getElementById('agentEmptyState');
  const workspaceCard = document.getElementById('agentWorkspaceCard');
  const statusBadgeEl = document.getElementById('agentStatusBadge');
  const taskMetaEl = document.getElementById('agentTaskMeta');
  const activeGoalEl = document.getElementById('agentActiveGoal');
  const stepsListEl = document.getElementById('agentStepsList');
  const finalOutputCard = document.getElementById('agentFinalOutputCard');
  const finalOutputEl = document.getElementById('agentFinalOutput');
  const copyFinalOutputBtn = document.getElementById('copyFinalOutputBtn');
  const logsListEl = document.getElementById('agentLogsList');
  const historyListEl = document.getElementById('agentHistoryList');
  const refreshHistoryBtn = document.getElementById('refreshAgentHistoryBtn');

  const approveRunBtn = document.getElementById('approveRunBtn');
  const pauseBtn = document.getElementById('pauseAgentBtn');
  const resumeBtn = document.getElementById('resumeAgentBtn');
  const stopBtn = document.getElementById('stopAgentBtn');
  const retryBtn = document.getElementById('retryAgentBtn');

  let documentContext = '';
  let activeTask = null;
  let eventSource = null;
  let pollTimer = null;

  const STATUS_CLASSES = {
    'Awaiting Approval': 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30',
    Running: 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/30',
    Paused: 'bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/30',
    Completed: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    Failed: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30',
    Stopped: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30',
    Pending: 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant',
    Skipped: 'bg-slate-500/10 text-slate-500 border-slate-500/20',
  };

  function closeLiveStream() {
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function startLiveStream(taskId) {
    closeLiveStream();
    const token = getToken();
    if (typeof EventSource !== 'undefined' && token) {
      try {
        const url = `${API_BASE_URL}/agents/${encodeURIComponent(taskId)}/stream?token=${encodeURIComponent(token)}`;
        eventSource = new EventSource(url);
        eventSource.onmessage = (evt) => {
          try {
            const updated = JSON.parse(evt.data);
            renderActiveTask(updated, { keepStream: true });
            if (['Completed', 'Failed', 'Stopped', 'Paused'].includes(updated.status)) {
              closeLiveStream();
              loadTaskHistory();
            }
          } catch {
            // Ignore malformed SSE event
          }
        };
        eventSource.onerror = () => {
          if (eventSource) {
            eventSource.close();
            eventSource = null;
          }
          startPolling(taskId);
        };
        return;
      } catch {
        // Fallback to polling
      }
    }
    startPolling(taskId);
  }

  function startPolling(taskId) {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(async () => {
      try {
        const data = await apiFetch(`/agents/${encodeURIComponent(taskId)}`);
        renderActiveTask(data.task, { keepStream: true });
        if (['Completed', 'Failed', 'Stopped', 'Paused'].includes(data.task.status)) {
          closeLiveStream();
          loadTaskHistory();
        }
      } catch {
        closeLiveStream();
      }
    }, 1800);
  }

  function renderActiveTask(task, opts = {}) {
    if (!task) return;
    activeTask = task;

    emptyStateEl?.classList.add('d-none');
    workspaceCard?.classList.remove('d-none');

    if (statusBadgeEl) {
      statusBadgeEl.textContent = task.status;
      statusBadgeEl.className = `px-2.5 py-0.5 rounded text-label-sm font-medium border ${STATUS_CLASSES[task.status] || STATUS_CLASSES.Pending}`;
    }
    if (taskMetaEl) {
      const doneCount = (task.steps || []).filter((s) => s.status === 'Completed').length;
      taskMetaEl.textContent = `${doneCount}/${(task.steps || []).length} steps • ${formatDate(task.updatedAt || task.createdAt)}`;
    }
    if (activeGoalEl) {
      activeGoalEl.textContent = task.goal;
    }

    // Action button visibility
    approveRunBtn?.classList.toggle('d-none', task.status !== 'Awaiting Approval');
    pauseBtn?.classList.toggle('d-none', task.status !== 'Running');
    resumeBtn?.classList.toggle('d-none', task.status !== 'Paused');
    stopBtn?.classList.toggle('d-none', !['Running', 'Paused', 'Awaiting Approval'].includes(task.status));
    retryBtn?.classList.toggle('d-none', !['Failed', 'Stopped'].includes(task.status));

    // Render steps
    if (stepsListEl) {
      stepsListEl.innerHTML = (task.steps || [])
        .map((step, idx) => {
          const badgeClass = STATUS_CLASSES[step.status] || STATUS_CLASSES.Pending;
          const outputHtml = step.output
            ? `<div class="mt-2 p-2.5 rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-body-sm max-h-48 overflow-y-auto markdown-body">${renderMarkdown(step.output)}</div>`
            : '';
          const errorHtml = step.error
            ? `<p class="mt-2 text-label-sm text-rose-600 dark:text-rose-400">Error: ${escapeHtml(step.error)}</p>`
            : '';
          return `
            <div class="p-3.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low/40 dark:bg-dark-surface-container-low/40">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2 min-w-0">
                  <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">#${idx + 1}</span>
                  ${step.agentRole && step.agentRole !== 'General' ? `<span class="px-2 py-0.5 rounded bg-light-primary/10 text-light-primary dark:text-dark-primary text-[11px] font-medium">${escapeHtml(step.agentRole)}</span>` : ''}
                  <span class="text-title-sm font-medium text-light-on-surface dark:text-dark-on-surface">${escapeHtml(step.title)}</span>
                </div>
                <div class="flex items-center gap-1.5">
                  <span class="px-2 py-0.5 rounded font-mono text-mono-sm border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface">${escapeHtml(step.tool)}</span>
                  <span class="px-2 py-0.5 rounded text-label-sm border ${badgeClass}">${escapeHtml(step.status)}</span>
                </div>
              </div>
              ${step.input ? `<p class="mt-1.5 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">${escapeHtml(step.input)}</p>` : ''}
              ${outputHtml}
              ${errorHtml}
            </div>
          `;
        })
        .join('');
    }

    // Final Output
    if (finalOutputCard && finalOutputEl) {
      if (task.finalOutput && task.finalOutput.trim()) {
        finalOutputCard.classList.remove('d-none');
        finalOutputEl.innerHTML = renderMarkdown(task.finalOutput);
      } else {
        finalOutputCard.classList.add('d-none');
        finalOutputEl.innerHTML = '';
      }
    }

    // Logs
    if (logsListEl) {
      const logs = task.logs || [];
      logsListEl.innerHTML = logs.length
        ? logs
            .slice(-30)
            .map((log) => {
              const time = log.timestamp ? new Date(log.timestamp).toLocaleTimeString() : '';
              return `<div><span class="opacity-60">[${escapeHtml(time)}]</span> <span class="uppercase">${escapeHtml(log.level || 'info')}</span>: ${escapeHtml(log.message)}</div>`;
            })
            .join('')
        : '<p>No activity recorded yet.</p>';
    }

    if (!opts.keepStream) {
      if (task.status === 'Running') {
        startLiveStream(task._id);
      } else {
        closeLiveStream();
      }
    }
  }

  async function loadTaskHistory() {
    if (!historyListEl) return;
    try {
      const data = await apiFetch('/agents');
      const tasks = data.tasks || [];
      if (tasks.length === 0) {
        historyListEl.innerHTML = '<p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">No agent tasks yet.</p>';
        return;
      }
      historyListEl.innerHTML = tasks
        .map((t) => {
          const isSelected = activeTask && String(activeTask._id) === String(t._id);
          const badgeClass = STATUS_CLASSES[t.status] || STATUS_CLASSES.Pending;
          return `
            <div class="p-2.5 rounded border ${isSelected ? 'border-light-primary dark:border-dark-primary bg-light-primary/5' : 'border-light-outline-variant dark:border-dark-outline-variant'} flex items-start justify-between gap-2">
              <button type="button" data-load-task="${escapeHtml(t._id)}" class="flex-1 text-left min-w-0">
                <p class="text-body-sm font-medium text-light-on-surface dark:text-dark-on-surface truncate">${escapeHtml(t.goal)}</p>
                <div class="flex items-center gap-2 mt-1">
                  <span class="px-1.5 py-0.5 rounded text-[11px] border ${badgeClass}">${escapeHtml(t.status)}</span>
                  <span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">${formatDate(t.updatedAt || t.createdAt)}</span>
                </div>
              </button>
              <button type="button" data-delete-task="${escapeHtml(t._id)}" class="p-1 text-light-on-surface-variant hover:text-rose-500" title="Delete task">
                <span class="material-symbols-outlined text-[16px]" aria-hidden="true">delete</span>
              </button>
            </div>
          `;
        })
        .join('');
    } catch (err) {
      historyListEl.innerHTML = `<p class="text-body-sm text-rose-500">${escapeHtml(err.message || 'Failed to load history.')}</p>`;
    }
  }

  async function selectTask(taskId) {
    clearAlert('agentAlert');
    try {
      const data = await apiFetch(`/agents/${encodeURIComponent(taskId)}`);
      renderActiveTask(data.task);
      loadTaskHistory();
    } catch (err) {
      showAlert('agentAlert', err.message || 'Could not load agent task.');
    }
  }

  async function runLifecycleAction(action) {
    if (!activeTask) return;
    clearAlert('agentAlert');
    try {
      const data = await apiFetch(`/agents/${encodeURIComponent(activeTask._id)}/${action}`, {
        method: 'POST',
      });
      renderActiveTask(data.task);
      if (['approve', 'resume', 'retry'].includes(action)) {
        startLiveStream(data.task._id);
      } else {
        closeLiveStream();
      }
      loadTaskHistory();
    } catch (err) {
      showAlert('agentAlert', err.message || `Failed to ${action} task.`);
    }
  }

  // Example goal chips
  document.querySelectorAll('[data-example-goal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (goalInput) {
        goalInput.value = btn.dataset.exampleGoal || '';
        goalInput.focus();
      }
    });
  });

  // Document file extraction
  docFileInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (docStatusEl) docStatusEl.textContent = `Reading ${file.name}...`;
    try {
      if (file.name.toLowerCase().endsWith('.pdf') && window.pdfjsLib) {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc =
          'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        const arrayBuf = await file.arrayBuffer();
        const pdf = await window.pdfjsLib.getDocument({ data: arrayBuf }).promise;
        let extracted = '';
        for (let i = 1; i <= Math.min(pdf.numPages, 15); i++) {
          const page = await pdf.getPage(i);
          const content = await page.getTextContent();
          extracted += content.items.map((item) => item.str).join(' ') + '\n';
        }
        documentContext = extracted.trim().slice(0, 14000);
      } else {
        const text = await file.text();
        documentContext = text.trim().slice(0, 14000);
      }
      if (docStatusEl) docStatusEl.textContent = `Attached ${file.name} (${documentContext.length.toLocaleString()} chars)`;
      clearDocBtn?.classList.remove('d-none');
    } catch (err) {
      documentContext = '';
      if (docStatusEl) docStatusEl.textContent = `Failed to read ${file.name}: ${err.message}`;
    }
  });

  clearDocBtn?.addEventListener('click', () => {
    documentContext = '';
    if (docFileInput) docFileInput.value = '';
    if (docStatusEl) docStatusEl.textContent = 'Supports .txt, .md, .csv, .json, .pdf';
    clearDocBtn.classList.add('d-none');
  });

  // Create Plan submit
  goalForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAlert('agentAlert');
    const goal = (goalInput?.value || '').trim();
    if (!goal) {
      showAlert('agentAlert', 'Please enter a goal for the AI Agent.');
      return;
    }
    createPlanBtn.disabled = true;
    const origHtml = createPlanBtn.innerHTML;
    createPlanBtn.innerHTML = '<span class="spinner-border spinner-border-sm"></span> Planning...';
    try {
      const collaborationMode = document.getElementById('agentModeSelect')?.value || 'single';
      const data = await apiFetch('/agents/plan', {
        method: 'POST',
        body: JSON.stringify({ goal, documentContext, collaborationMode }),
      });
      renderActiveTask(data.task);
      loadTaskHistory();
      showToast('Execution plan created. Review and click Approve & Run.');
    } catch (err) {
      showAlert('agentAlert', err.message || 'Failed to create agent plan.');
    } finally {
      createPlanBtn.disabled = false;
      createPlanBtn.innerHTML = origHtml;
    }
  });

  // Controls
  approveRunBtn?.addEventListener('click', () => runLifecycleAction('approve'));
  pauseBtn?.addEventListener('click', () => runLifecycleAction('pause'));
  resumeBtn?.addEventListener('click', () => runLifecycleAction('resume'));
  stopBtn?.addEventListener('click', () => runLifecycleAction('stop'));
  retryBtn?.addEventListener('click', () => runLifecycleAction('retry'));

  copyFinalOutputBtn?.addEventListener('click', async () => {
    if (!activeTask?.finalOutput) return;
    try {
      await navigator.clipboard.writeText(activeTask.finalOutput);
      showToast('Deliverable copied to clipboard.');
    } catch {
      showToast('Copy failed.');
    }
  });

  historyListEl?.addEventListener('click', async (e) => {
    const loadBtn = e.target.closest('[data-load-task]');
    if (loadBtn) {
      selectTask(loadBtn.dataset.loadTask);
      return;
    }
    const delBtn = e.target.closest('[data-delete-task]');
    if (delBtn) {
      const id = delBtn.dataset.deleteTask;
      try {
        await apiFetch(`/agents/${encodeURIComponent(id)}`, { method: 'DELETE' });
        if (activeTask && String(activeTask._id) === String(id)) {
          closeLiveStream();
          activeTask = null;
          workspaceCard?.classList.add('d-none');
          emptyStateEl?.classList.remove('d-none');
        }
        loadTaskHistory();
        showToast('Agent task deleted.');
      } catch (err) {
        showAlert('agentAlert', err.message || 'Failed to delete task.');
      }
    }
  });

  refreshHistoryBtn?.addEventListener('click', loadTaskHistory);
  window.addEventListener('beforeunload', closeLiveStream);

  if (window.WizzyVoice) {
    window.WizzyVoice.attachVoiceInput(document.getElementById('agentVoiceBtn'), goalInput, { maxLength: 3000 });
    window.WizzyVoice.attachReadAloud(document.getElementById('agentReadAloudBtn'), () => activeTask?.finalOutput || '');
  }

  loadTaskHistory();
});
