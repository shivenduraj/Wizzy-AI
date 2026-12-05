/**
 * Wizzy AI - Visual Workflow Builder (Drag-and-Drop DAG) & Workflow Scheduling
 */
document.addEventListener('DOMContentLoaded', () => {
  const { requireAuth, apiFetch, escapeHtml, formatDate, showAlert, clearAlert, showToast } = window.Wizzy;
  if (!requireAuth()) return;

  // Tabs
  const tabBuilder = document.getElementById('tabWfBuilderBtn');
  const tabSchedule = document.getElementById('tabWfScheduleBtn');
  const panelBuilder = document.getElementById('panelWfBuilder');
  const panelSchedule = document.getElementById('panelWfSchedule');

  const ACTIVE_CLS = 'px-3.5 py-1.5 rounded text-label-md bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary';
  const INACTIVE_CLS = 'px-3.5 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant text-label-md text-light-on-surface dark:text-dark-on-surface';

  function switchTab(tab) {
    const isBuilder = tab === 'builder';
    panelBuilder?.classList.toggle('d-none', !isBuilder);
    panelSchedule?.classList.toggle('d-none', isBuilder);
    if (tabBuilder) tabBuilder.className = isBuilder ? ACTIVE_CLS : INACTIVE_CLS;
    if (tabSchedule) tabSchedule.className = !isBuilder ? ACTIVE_CLS : INACTIVE_CLS;
    if (!isBuilder) loadSchedules();
  }

  tabBuilder?.addEventListener('click', () => switchTab('builder'));
  tabSchedule?.addEventListener('click', () => switchTab('schedule'));

  // --- Visual DAG Builder ---
  const wfNameInput = document.getElementById('wfNameInput');
  const addNodeBtn = document.getElementById('addWfNodeBtn');
  const saveWfBtn = document.getElementById('saveWfBtn');
  const runWfBtn = document.getElementById('runWfBtn');
  const svgLayer = document.getElementById('wfSvgLayer');
  const nodesLayer = document.getElementById('wfNodesLayer');
  const savedWfList = document.getElementById('savedWorkflowsList');
  const wfRunStatus = document.getElementById('wfRunStatus');

  const noNodeMsg = document.getElementById('noNodeSelectedMsg');
  const inspectorFields = document.getElementById('nodeInspectorFields');
  const deleteNodeBtn = document.getElementById('deleteNodeBtn');
  const nodeTitleInput = document.getElementById('nodeTitleInput');
  const nodeToolSelect = document.getElementById('nodeToolSelect');
  const nodeRoleSelect = document.getElementById('nodeRoleSelect');
  const nodeInputTextarea = document.getElementById('nodeInputTextarea');
  const connectToSelect = document.getElementById('connectToSelect');
  const addEdgeBtn = document.getElementById('addEdgeBtn');
  const nodeEdgesList = document.getElementById('nodeEdgesList');

  let activeWorkflowId = null;
  let selectedNodeId = null;
  let nodes = [
    { id: 'n1', title: 'Research Topic', tool: 'web_research', agentRole: 'Researcher', input: 'Latest edge AI architectures', x: 40, y: 120 },
    { id: 'n2', title: 'Draft Executive Brief', tool: 'content_generate', agentRole: 'Writer', input: 'Summarize key takeaways cleanly', x: 340, y: 120 },
  ];
  let edges = [{ from: 'n1', to: 'n2' }];

  function renderCanvas() {
    if (!nodesLayer || !svgLayer) return;

    // Draw SVG Bezier edges
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    svgLayer.innerHTML = edges
      .map((edge) => {
        const a = nodeMap.get(edge.from);
        const b = nodeMap.get(edge.to);
        if (!a || !b) return '';
        const x1 = a.x + 190;
        const y1 = a.y + 42;
        const x2 = b.x;
        const y2 = b.y + 42;
        const cx = (x1 + x2) / 2;
        return `<path d="M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}" fill="none" stroke="#3B82F6" stroke-width="2.5" marker-end="url(#arrow)" />`;
      })
      .join('');

    nodesLayer.innerHTML = nodes
      .map((n) => {
        const isSel = n.id === selectedNodeId;
        return `
          <div data-node-id="${escapeHtml(n.id)}" style="left:${n.x}px; top:${n.y}px; width:190px;" class="wf-node absolute rounded-lg border ${isSel ? 'border-light-primary ring-2 ring-light-primary/30' : 'border-light-outline-variant dark:border-dark-outline-variant'} bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest shadow-sm select-none cursor-grab">
            <div class="px-2.5 py-1.5 border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-1 bg-light-surface-container-low/60 dark:bg-dark-surface-container-low/60 rounded-t-lg">
              <span class="font-mono text-[11px] text-light-primary dark:text-dark-primary">${escapeHtml(n.agentRole)}</span>
              <span class="font-mono text-[10px] opacity-60">${escapeHtml(n.tool)}</span>
            </div>
            <div class="p-2.5">
              <p class="text-body-sm font-medium truncate">${escapeHtml(n.title)}</p>
            </div>
          </div>
        `;
      })
      .join('');

    renderInspector();
  }

  function renderInspector() {
    const node = nodes.find((n) => n.id === selectedNodeId);
    if (!node) {
      noNodeMsg?.classList.remove('d-none');
      inspectorFields?.classList.add('d-none');
      deleteNodeBtn?.classList.add('d-none');
      return;
    }
    noNodeMsg?.classList.add('d-none');
    inspectorFields?.classList.remove('d-none');
    deleteNodeBtn?.classList.remove('d-none');

    nodeTitleInput.value = node.title;
    nodeToolSelect.value = node.tool;
    nodeRoleSelect.value = node.agentRole || 'General';
    nodeInputTextarea.value = node.input || '';

    const others = nodes.filter((n) => n.id !== node.id);
    connectToSelect.innerHTML = others.length
      ? others.map((o) => `<option value="${escapeHtml(o.id)}">${escapeHtml(o.title)}</option>`).join('')
      : '<option value="">No other nodes</option>';

    const outgoing = edges.filter((e) => e.from === node.id);
    nodeEdgesList.innerHTML = outgoing
      .map((e) => {
        const target = nodes.find((n) => n.id === e.to);
        return `
          <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
            &rarr; ${escapeHtml(target?.title || e.to)}
            <button type="button" data-del-edge="${escapeHtml(e.from)}:${escapeHtml(e.to)}" class="text-rose-500">&times;</button>
          </span>
        `;
      })
      .join('');
  }

  // Drag-and-drop on canvas
  let dragState = null;
  nodesLayer?.addEventListener('pointerdown', (e) => {
    const card = e.target.closest('[data-node-id]');
    if (!card) return;
    const id = card.dataset.nodeId;
    selectedNodeId = id;
    const node = nodes.find((n) => n.id === id);
    if (node) {
      dragState = { id, startX: e.clientX, startY: e.clientY, origX: node.x, origY: node.y };
    }
    renderCanvas();
  });

  window.addEventListener('pointermove', (e) => {
    if (!dragState) return;
    const node = nodes.find((n) => n.id === dragState.id);
    if (!node) return;
    node.x = Math.max(10, Math.min(610, dragState.origX + (e.clientX - dragState.startX)));
    node.y = Math.max(10, Math.min(340, dragState.origY + (e.clientY - dragState.startY)));
    renderCanvas();
  });

  window.addEventListener('pointerup', () => {
    dragState = null;
  });

  nodeTitleInput?.addEventListener('input', () => {
    const n = nodes.find((x) => x.id === selectedNodeId);
    if (n) { n.title = nodeTitleInput.value; renderCanvas(); }
  });
  nodeToolSelect?.addEventListener('change', () => {
    const n = nodes.find((x) => x.id === selectedNodeId);
    if (n) { n.tool = nodeToolSelect.value; renderCanvas(); }
  });
  nodeRoleSelect?.addEventListener('change', () => {
    const n = nodes.find((x) => x.id === selectedNodeId);
    if (n) { n.agentRole = nodeRoleSelect.value; renderCanvas(); }
  });
  nodeInputTextarea?.addEventListener('input', () => {
    const n = nodes.find((x) => x.id === selectedNodeId);
    if (n) n.input = nodeInputTextarea.value;
  });

  addNodeBtn?.addEventListener('click', () => {
    if (nodes.length >= 8) return showAlert('workflowsAlert', 'Maximum 8 nodes per workflow.');
    const id = `n${Date.now().toString().slice(-4)}`;
    nodes.push({
      id,
      title: `Step ${nodes.length + 1}`,
      tool: 'content_generate',
      agentRole: 'Analyst',
      input: '',
      x: 80 + (nodes.length % 3) * 200,
      y: 40 + Math.floor(nodes.length / 3) * 140,
    });
    selectedNodeId = id;
    renderCanvas();
  });

  deleteNodeBtn?.addEventListener('click', () => {
    if (!selectedNodeId) return;
    nodes = nodes.filter((n) => n.id !== selectedNodeId);
    edges = edges.filter((e) => e.from !== selectedNodeId && e.to !== selectedNodeId);
    selectedNodeId = null;
    renderCanvas();
  });

  addEdgeBtn?.addEventListener('click', () => {
    if (!selectedNodeId || !connectToSelect.value) return;
    const to = connectToSelect.value;
    if (!edges.some((e) => e.from === selectedNodeId && e.to === to)) {
      edges.push({ from: selectedNodeId, to });
      renderCanvas();
    }
  });

  nodeEdgesList?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-del-edge]');
    if (!btn) return;
    const [from, to] = btn.dataset.delEdge.split(':');
    edges = edges.filter((ed) => !(ed.from === from && ed.to === to));
    renderCanvas();
  });

  saveWfBtn?.addEventListener('click', async () => {
    clearAlert('workflowsAlert');
    const name = (wfNameInput?.value || '').trim();
    if (!name) return showAlert('workflowsAlert', 'Workflow name is required.');
    try {
      const data = await apiFetch('/workflows', {
        method: 'POST',
        body: JSON.stringify({ id: activeWorkflowId, name, nodes, edges }),
      });
      activeWorkflowId = data.workflow._id;
      runWfBtn.disabled = false;
      await loadWorkflows();
      showToast('Workflow saved!');
    } catch (err) {
      showAlert('workflowsAlert', err.message || 'Failed to save workflow.');
    }
  });

  runWfBtn?.addEventListener('click', async () => {
    if (!activeWorkflowId) return;
    clearAlert('workflowsAlert');
    try {
      const data = await apiFetch(`/workflows/${encodeURIComponent(activeWorkflowId)}/execute`, { method: 'POST' });
      wfRunStatus?.classList.remove('d-none');
      wfRunStatus.innerHTML = `Compiled into AgentTask (<span class="font-mono">${escapeHtml(data.task._id)}</span>) — Status: <strong>${escapeHtml(data.task.status)}</strong>. <a href="agent.html" class="text-light-primary dark:text-dark-primary underline ml-1">Open in AI Agents &rarr;</a>`;
      showToast('Workflow started!');
    } catch (err) {
      showAlert('workflowsAlert', err.message || 'Failed to execute workflow.');
    }
  });

  async function loadWorkflows() {
    if (!savedWfList) return;
    try {
      const data = await apiFetch('/workflows');
      const list = data.workflows || [];
      if (!list.length) {
        savedWfList.innerHTML = '<p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">No saved workflows yet.</p>';
        return;
      }
      savedWfList.innerHTML = list
        .map(
          (w) => `
            <div class="p-2 rounded border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-2">
              <button type="button" data-load-wf="${escapeHtml(w._id)}" class="flex-1 text-left truncate text-body-sm font-medium">${escapeHtml(w.name)} <span class="font-mono text-[11px] opacity-60">(${(w.nodes || []).length} nodes)</span></button>
              <button type="button" data-del-wf="${escapeHtml(w._id)}" class="text-rose-500 text-label-sm">&times;</button>
            </div>
          `
        )
        .join('');
    } catch {
      savedWfList.innerHTML = '<p class="text-body-sm text-rose-500">Failed to load workflows.</p>';
    }
  }

  savedWfList?.addEventListener('click', async (e) => {
    const loadBtn = e.target.closest('[data-load-wf]');
    if (loadBtn) {
      const data = await apiFetch('/workflows');
      const found = (data.workflows || []).find((w) => w._id === loadBtn.dataset.loadWf);
      if (found) {
        activeWorkflowId = found._id;
        wfNameInput.value = found.name;
        nodes = found.nodes || [];
        edges = found.edges || [];
        selectedNodeId = null;
        runWfBtn.disabled = false;
        renderCanvas();
      }
      return;
    }
    const delBtn = e.target.closest('[data-del-wf]');
    if (delBtn) {
      await apiFetch(`/workflows/${encodeURIComponent(delBtn.dataset.delWf)}`, { method: 'DELETE' });
      if (activeWorkflowId === delBtn.dataset.delWf) {
        activeWorkflowId = null;
        runWfBtn.disabled = true;
      }
      await loadWorkflows();
      showToast('Workflow deleted.');
    }
  });

  // --- Workflow Scheduling ---
  const schedForm = document.getElementById('scheduleForm');
  const schedNameInput = document.getElementById('schedNameInput');
  const schedGoalInput = document.getElementById('schedGoalInput');
  const schedPresetSelect = document.getElementById('schedPresetSelect');
  const schedCronInput = document.getElementById('schedCronInput');
  const schedTimezoneInput = document.getElementById('schedTimezoneInput');
  const schedulesList = document.getElementById('schedulesList');

  if (schedTimezoneInput) {
    try {
      schedTimezoneInput.value = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    } catch {
      schedTimezoneInput.value = 'UTC';
    }
  }

  schedPresetSelect?.addEventListener('change', () => {
    if (schedCronInput) schedCronInput.value = schedPresetSelect.value;
  });

  async function loadSchedules() {
    if (!schedulesList) return;
    try {
      const data = await apiFetch('/schedules');
      const list = data.schedules || [];
      if (!list.length) {
        schedulesList.innerHTML = '<p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">No scheduled automations yet.</p>';
        return;
      }
      schedulesList.innerHTML = list
        .map(
          (s) => `
            <div class="p-3.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface space-y-2">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 class="text-title-sm font-medium">${escapeHtml(s.name)}</h3>
                  <p class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">${escapeHtml(s.cronExpression)} (${escapeHtml(s.timezone)}) • Last: ${escapeHtml(s.lastStatus || 'Never')}</p>
                </div>
                <div class="flex items-center gap-1.5">
                  <button type="button" data-run-sched="${escapeHtml(s._id)}" class="px-2.5 py-1 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-label-sm">Run Now</button>
                  <button type="button" data-toggle-sched="${escapeHtml(s._id)}" data-enabled="${s.enabled ? '1' : '0'}" class="px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant text-label-sm">${s.enabled ? 'Pause' : 'Enable'}</button>
                  <button type="button" data-del-sched="${escapeHtml(s._id)}" class="px-2 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant text-label-sm text-rose-500">Delete</button>
                </div>
              </div>
              <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">${escapeHtml(s.goal)}</p>
              ${s.runHistory?.length ? `<p class="font-mono text-[11px] opacity-75">Last run: ${formatDate(s.runHistory[0].ranAt)} (${escapeHtml(s.runHistory[0].status)})</p>` : ''}
            </div>
          `
        )
        .join('');
    } catch {
      schedulesList.innerHTML = '<p class="text-body-sm text-rose-500">Failed to load schedules.</p>';
    }
  }

  schedForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAlert('workflowsAlert');
    const name = (schedNameInput?.value || '').trim();
    const goal = (schedGoalInput?.value || '').trim();
    const cronExpression = (schedCronInput?.value || '').trim();
    const timezone = (schedTimezoneInput?.value || 'UTC').trim();
    if (!name || !goal) return showAlert('workflowsAlert', 'Schedule name and goal are required.');
    try {
      await apiFetch('/schedules', {
        method: 'POST',
        body: JSON.stringify({ name, goal, cronExpression, timezone }),
      });
      schedNameInput.value = '';
      schedGoalInput.value = '';
      await loadSchedules();
      showToast('Schedule created!');
    } catch (err) {
      showAlert('workflowsAlert', err.message || 'Failed to create schedule.');
    }
  });

  schedulesList?.addEventListener('click', async (e) => {
    const runBtn = e.target.closest('[data-run-sched]');
    if (runBtn) {
      runBtn.disabled = true;
      try {
        await apiFetch(`/schedules/${encodeURIComponent(runBtn.dataset.runSched)}/run-now`, { method: 'POST' });
        await loadSchedules();
        showToast('Scheduled workflow executed!');
      } catch (err) {
        showAlert('workflowsAlert', err.message || 'Failed to execute schedule.');
      } finally {
        runBtn.disabled = false;
      }
      return;
    }
    const togBtn = e.target.closest('[data-toggle-sched]');
    if (togBtn) {
      await apiFetch(`/schedules/${encodeURIComponent(togBtn.dataset.toggleSched)}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled: togBtn.dataset.enabled !== '1' }),
      });
      await loadSchedules();
      return;
    }
    const delBtn = e.target.closest('[data-del-sched]');
    if (delBtn) {
      await apiFetch(`/schedules/${encodeURIComponent(delBtn.dataset.delSched)}`, { method: 'DELETE' });
      await loadSchedules();
      showToast('Schedule deleted.');
    }
  });

  renderCanvas();
  loadWorkflows();
});
