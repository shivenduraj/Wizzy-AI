/**
 * Wizzy AI - AI Workspace Logic
 */
document.addEventListener('DOMContentLoaded', () => {
  const { API_BASE_URL, apiFetch, getToken, clearAuth, requireAuth, logout, showAlert, clearAlert, showToast, escapeHtml, renderMarkdown } = window.Wizzy;

  if (!requireAuth()) return;

  const logoutBtn = document.getElementById('logoutBtn');
  if (logoutBtn) logoutBtn.addEventListener('click', logout);

  const FEATURES = {
    generate: {
      title: 'AI Text Generation',
      endpoint: '/ai/generate',
      label: 'Enter your prompt or instructions',
      placeholder: 'Write a product launch announcement email for a new AI productivity app...',
      presets: [
        {
          label: 'Launch Email',
          text: 'Write a concise, engaging product launch announcement email for Wizzy AI, an all-in-one AI writing assistant.',
          transformPrefix: 'Write a concise, engaging product launch announcement email based on the following topic or details:\n\n',
        },
        {
          label: 'Blog Outline',
          text: 'Create a structured blog post outline with 5 sections on how Generative AI improves software developer productivity.',
          transformPrefix: 'Create a structured blog post outline with 5 sections about:\n\n',
        },
        {
          label: 'LinkedIn Post',
          text: 'Write a short LinkedIn post sharing 3 practical tips for writing better AI prompts.',
          transformPrefix: 'Write a short, engaging LinkedIn post about:\n\n',
        },
      ],
    },
    summarize: {
      title: 'Text Summarization',
      endpoint: '/ai/summarize',
      label: 'Paste the text you want to summarize',
      placeholder: 'Paste an article, meeting notes, or lengthy paragraph here...',
      presets: [
        { label: 'Meeting Notes', text: 'Summarize these meeting notes into key decisions and action items:\nTeam synced on Q4 launch. Priya will finalize the UI by Friday, Arjun is setting up MongoDB Atlas backups, and QA testing begins Monday morning. Budget approved for cloud hosting.' },
        { label: 'Tech Article', text: 'Summarize the following in 3 bullet points:\nServerless computing allows developers to build and run applications without managing servers. Cloud providers automatically handle scaling, patching, and capacity planning, charging only for actual compute time used.' },
      ],
    },
    rewrite: {
      title: 'Content Rewriting',
      endpoint: '/ai/rewrite',
      label: 'Enter the content to rewrite',
      placeholder: 'Paste your draft text here to rewrite it in your chosen tone...',
      presets: [
        { label: 'Client Follow-up', text: 'Hey, just checking in on the proposal I sent last week. Let me know if you had a chance to look at it or if you need anything else from us.' },
        { label: 'Project Update', text: 'We finished the backend APIs and fixed a few bugs in the login page. Now we are starting the final deployment.' },
      ],
    },
    grammar: {
      title: 'Grammar Correction',
      endpoint: '/ai/grammar',
      label: 'Enter text to check and correct',
      placeholder: 'Paste sentences or paragraphs with potential grammar or spelling mistakes...',
      presets: [
        { label: 'Sample Fix', text: 'Yesterday I goes to the office and meet with my team, we was discussing about the new project deadline which are next week.' },
        { label: 'Email Polish', text: 'Please find attach the report for your review, let me know if there is any questions or changes you wants me to made.' },
      ],
    },
    ask: {
      title: 'Question Answering',
      endpoint: '/ai/ask',
      label: 'Ask your question',
      placeholder: 'Explain how JSON Web Tokens (JWT) secure REST APIs...',
      presets: [
        { label: 'How JWT Works', text: 'Explain how JSON Web Tokens (JWT) work for authentication in a Node.js and Express REST API.' },
        { label: 'SQL vs NoSQL', text: 'What are the key differences between MongoDB (NoSQL) and PostgreSQL (SQL), and when should I choose each?' },
      ],
    },
    creative: {
      title: 'Creative Content Generation',
      endpoint: '/ai/creative',
      label: 'Describe your creative idea or topic',
      placeholder: 'Generate 5 catchy brand names and taglines for an eco-friendly coffee startup...',
      presets: [
        { label: 'Startup Names', text: 'Generate 5 catchy brand names and taglines for an eco-friendly electric bike delivery startup.' },
        { label: 'Short Story Hook', text: 'Write an intriguing 1-paragraph opening hook for a sci-fi story about an AI that discovers an old radio signal from Mars.' },
      ],
    },
    chat: {
      title: 'Multi-Turn AI Chat',
      endpoint: '/ai/chat/stream',
      label: 'Send a message (keeps conversation context)',
      placeholder: 'Ask anything, then follow up with "Make it shorter" or "Give 2 examples"...',
      presets: [
        { label: 'Brainstorm Ideas', text: 'Give me 3 unique final-year full-stack web project ideas using AI.' },
        { label: 'Explain Concept', text: 'Explain REST APIs vs GraphQL in simple terms.' },
      ],
    },
    image: {
      title: 'Image Analysis (Vision AI)',
      endpoint: '/ai/image-analyze',
      label: 'Ask a question or instruction about your image',
      placeholder: 'Describe this image, extract text (OCR), or explain what is shown...',
      presets: [
        { label: 'Describe Image', text: 'Describe this image in detail, including key objects, colors, and context.' },
        { label: 'Extract Text (OCR)', text: 'Extract and transcribe all visible text from this image accurately.' },
        { label: 'Explain Diagram', text: 'Explain the diagram, chart, or code shown in this image step by step.' },
      ],
    },
    code: {
      title: 'Code Assistant & Debugger',
      endpoint: '/ai/code',
      label: 'Paste code or describe the programming task',
      placeholder: 'Paste buggy code, ask for an explanation, convert between languages, or request unit tests...',
      presets: [
        {
          label: 'Explain Code',
          text: 'Explain what this JavaScript function does line by line:\n\nconst debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };',
          transformPrefix: 'Explain what this code does line by line and note any edge cases:\n\n',
        },
        {
          label: 'Fix Bugs',
          text: 'Find and fix the bugs in this code:\n\nasync function getUser(id) { const res = fetch("/api/users/" + id); return res.json; }',
          transformPrefix: 'Find and fix any bugs or security issues in this code:\n\n',
        },
        {
          label: 'Python → JS',
          text: 'Convert this Python code to modern JavaScript:\n\ndef squares(nums):\n    return [x * x for x in nums if x % 2 == 0]',
          transformPrefix: 'Convert this code to clean modern JavaScript:\n\n',
        },
        {
          label: 'Unit Tests',
          text: 'Write Jest unit tests for a function `isValidEmail(email)` that validates email addresses.',
          transformPrefix: 'Write comprehensive unit tests for the following code:\n\n',
        },
      ],
    },
  };

  let currentFeature = 'generate';
  let lastGeneratedText = '';
  let lastAppliedPresetText = '';
  let chatMessages = [];
  let activeChatThreadId = '';
  let savedChatThreads = [];
  let customPresets = [];
  let selectedImageBase64 = '';
  let selectedImageMime = '';
  let isCompareMode = false;
  let variantAText = '';
  let variantBText = '';
  let draftVersions = [];
  let activeDraftIndex = -1;
  let uploadedDocContext = null;

  const pills = document.querySelectorAll('.feature-pill');
  const titleEl = document.getElementById('selectedFeatureTitle');
  const labelEl = document.getElementById('inputLabel');
  const inputEl = document.getElementById('userInput');
  const charCountEl = document.getElementById('charCount');
  const toneContainer = document.getElementById('toneContainer');
  const toneSelect = document.getElementById('rewriteTone');
  const codeLanguageContainer = document.getElementById('codeLanguageContainer');
  const codeLanguageSelect = document.getElementById('codeLanguage');
  const codeTaskSelect = document.getElementById('codeTask');
  const addCodeFileBtn = document.getElementById('addCodeFileBtn');
  const codeContextFilesInput = document.getElementById('codeContextFilesInput');
  const codeContextList = document.getElementById('codeContextList');
  const toggleDiffBtn = document.getElementById('toggleDiffBtn');
  const toggleSandboxBtn = document.getElementById('toggleSandboxBtn');
  const codeDiffPanel = document.getElementById('codeDiffPanel');
  const codeSandboxPanel = document.getElementById('codeSandboxPanel');
  const codeSandboxFrame = document.getElementById('codeSandboxFrame');
  let codeContextFiles = [];
  const outputOptionsContainer = document.getElementById('outputOptionsContainer');
  const outputLanguageSelect = document.getElementById('outputLanguage');
  const outputLengthSelect = document.getElementById('outputLength');
  const generateBtn = document.getElementById('generateBtn');
  const enhancePromptBtn = document.getElementById('enhancePromptBtn');
  const clearBtn = document.getElementById('clearBtn');
  const copyBtn = document.getElementById('copyBtn');
  const saveBtn = document.getElementById('saveBtn');
  const exportMdBtn = document.getElementById('exportMdBtn');
  const exportPdfBtn = document.getElementById('exportPdfBtn');
  const newChatBtn = document.getElementById('newChatBtn');
  const voiceInputBtn = document.getElementById('voiceInputBtn');
  const readAloudBtn = document.getElementById('readAloudBtn');
  const compareModeBtn = document.getElementById('compareModeBtn');
  const compareControls = document.getElementById('compareControls');
  const compareLengthB = document.getElementById('compareLengthB');
  const compareOutputBox = document.getElementById('compareOutputBox');
  const outputBoxA = document.getElementById('outputBoxA');
  const outputBoxB = document.getElementById('outputBoxB');
  const chatThreadsBar = document.getElementById('chatThreadsBar');
  const chatThreadSelect = document.getElementById('chatThreadSelect');
  const chatThreadSearch = document.getElementById('chatThreadSearch');
  const pinChatThreadBtn = document.getElementById('pinChatThreadBtn');
  const renameChatThreadBtn = document.getElementById('renameChatThreadBtn');
  const deleteChatThreadBtn = document.getElementById('deleteChatThreadBtn');
  const renameChatModalEl = document.getElementById('renameChatModal');
  const renameChatModal = renameChatModalEl ? new bootstrap.Modal(renameChatModalEl) : null;
  const renameChatForm = document.getElementById('renameChatForm');
  const renameChatInput = document.getElementById('renameChatInput');
  const savePresetBtn = document.getElementById('savePresetBtn');
  const savePresetModalEl = document.getElementById('savePresetModal');
  const savePresetModal = savePresetModalEl ? new bootstrap.Modal(savePresetModalEl) : null;
  const savePresetForm = document.getElementById('savePresetForm');
  const presetLabelInput = document.getElementById('presetLabelInput');
  const imageUploadContainer = document.getElementById('imageUploadContainer');
  const imageFileInput = document.getElementById('imageFileInput');
  const chooseImageBtn = document.getElementById('chooseImageBtn');
  const removeImageBtn = document.getElementById('removeImageBtn');
  const imageFileName = document.getElementById('imageFileName');
  const imagePreviewWrap = document.getElementById('imagePreviewWrap');
  const imagePreview = document.getElementById('imagePreview');
  const outputBox = document.getElementById('outputBox');
  const saveStatusText = document.getElementById('saveStatusText');
  const presetChips = document.getElementById('presetChips');
  const uploadDocBtn = document.getElementById('uploadDocBtn');
  const docFileInput = document.getElementById('docFileInput');

  async function loadCustomPresets() {
    try {
      const data = await apiFetch('/presets');
      customPresets = data.presets || [];
      renderPresets(FEATURES[currentFeature]?.presets || []);
    } catch {
      customPresets = [];
    }
  }

  function renderPresets(presets = []) {
    if (!presetChips) return;
    const userForFeature = customPresets.filter((p) => p.feature === currentFeature);

    const builtInHtml = presets
      .map(
        (preset, idx) => `
      <button type="button" class="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-label-md text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary transition-colors preset-chip" data-idx="${idx}">
        <span class="material-symbols-outlined text-[14px] text-light-primary dark:text-dark-primary" aria-hidden="true">bolt</span>${escapeHtml(preset.label)}
      </button>
    `
      )
      .join('');

    const customHtml = userForFeature
      .map(
        (preset) => `
      <div class="inline-flex items-center rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low overflow-hidden">
        <button type="button" class="inline-flex items-center gap-1 px-2.5 py-1 text-label-md text-light-on-surface dark:text-dark-on-surface hover:text-light-primary dark:hover:text-dark-primary custom-preset-chip" data-id="${preset._id}">
          <span class="material-symbols-outlined text-[14px] text-success" aria-hidden="true">bookmark</span>${escapeHtml(preset.label)}
        </button>
        <button type="button" class="px-1.5 py-1 text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error dark:hover:text-dark-error border-l border-light-outline-variant dark:border-dark-outline-variant delete-preset-chip" data-id="${preset._id}" title="Delete preset">&times;</button>
      </div>
    `
      )
      .join('');

    presetChips.innerHTML = builtInHtml + customHtml;

    presetChips.querySelectorAll('.preset-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const chosen = presets[Number(btn.dataset.idx)];
        if (!chosen) return;

        let currentText = inputEl.value.trim();

        // Strip any existing preset transformPrefix so switching presets doesn't stack prefixes
        for (const p of presets) {
          const pPrefix = (p.transformPrefix || `${p.label}:`).trim();
          if (currentText.startsWith(pPrefix)) {
            currentText = currentText.slice(pPrefix.length).trim();
            break;
          }
        }

        let nextValue = chosen.text;
        if (currentText && currentText !== lastAppliedPresetText) {
          const prefix = chosen.transformPrefix || `${chosen.label}:\n\n`;
          nextValue = `${prefix}${currentText}`;
        } else {
          lastAppliedPresetText = chosen.text;
        }

        inputEl.value = nextValue.slice(0, 5000);
        charCountEl.textContent = `${inputEl.value.length} / 5000`;
        inputEl.focus();
      });
    });

    presetChips.querySelectorAll('.custom-preset-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const chosen = customPresets.find((p) => p._id === btn.dataset.id);
        if (!chosen) return;
        inputEl.value = chosen.promptText.slice(0, 5000);
        lastAppliedPresetText = chosen.promptText;
        charCountEl.textContent = `${inputEl.value.length} / 5000`;
        inputEl.focus();
      });
    });

    presetChips.querySelectorAll('.delete-preset-chip').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await apiFetch(`/presets/${btn.dataset.id}`, { method: 'DELETE' });
          customPresets = customPresets.filter((p) => p._id !== btn.dataset.id);
          renderPresets(presets);
          showToast('Custom preset deleted.');
        } catch (err) {
          showAlert('workspaceAlert', err.message || 'Failed to delete preset.');
        }
      });
    });
  }

  function selectFeature(key) {
    if (!FEATURES[key]) key = 'generate';
    currentFeature = key;

    pills.forEach((p) => {
      p.classList.toggle('active', p.dataset.feature === key);
    });

    const cfg = FEATURES[key];
    titleEl.textContent = cfg.title;
    labelEl.textContent = cfg.label;
    inputEl.placeholder = cfg.placeholder;
    toneContainer.classList.toggle('d-none', key !== 'rewrite');
    if (codeLanguageContainer) codeLanguageContainer.classList.toggle('d-none', key !== 'code');
    if (toggleDiffBtn) toggleDiffBtn.classList.toggle('d-none', key !== 'code');
    if (toggleSandboxBtn) toggleSandboxBtn.classList.toggle('d-none', key !== 'code');
    if (key !== 'code') {
      codeDiffPanel?.classList.add('d-none');
      codeSandboxPanel?.classList.add('d-none');
    }
    if (imageUploadContainer) imageUploadContainer.classList.toggle('d-none', key !== 'image');
    if (outputOptionsContainer) outputOptionsContainer.classList.toggle('d-none', key === 'chat' || key === 'image');
    if (newChatBtn) newChatBtn.classList.toggle('d-none', key !== 'chat');
    if (chatThreadsBar) chatThreadsBar.classList.toggle('d-none', key !== 'chat');
    if (compareModeBtn) {
      const supportsCompare = key !== 'chat' && key !== 'image';
      compareModeBtn.classList.toggle('d-none', !supportsCompare);
      if (!supportsCompare && isCompareMode) {
        setCompareMode(false);
      }
    }
    renderPresets(cfg.presets);
    if (key === 'chat') {
      loadChatThreads();
      renderChatThread();
    }
  }

  function renderSourcesHtml(sources) {
    if (!Array.isArray(sources) || sources.length === 0) return '';
    const items = sources
      .filter((s) => s && s.url)
      .map((s) => {
        const idxLabel = `<span class="font-mono text-mono-sm text-light-primary dark:text-dark-primary">[${escapeHtml(String(s.index || ''))}]</span>`;
        if (String(s.url).startsWith('#doc-')) {
          return `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-label-sm max-w-xs truncate" title="${escapeHtml(s.snippet || s.title)}">${idxLabel}<span class="truncate">${escapeHtml(s.title)}</span></span>`;
        }
        return `
          <a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-label-sm hover:border-light-primary dark:hover:border-dark-primary max-w-xs truncate" title="${escapeHtml(s.snippet || s.title)}">
            ${idxLabel}
            <span class="truncate">${escapeHtml(s.title || s.url)}</span>
          </a>
        `;
      })
      .join('');
    if (!items) return '';
    return `<div class="mt-2.5 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant"><p class="text-[11px] font-medium uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1.5">Sources</p><div class="flex flex-wrap gap-1.5">${items}</div></div>`;
  }

  function renderChatThread(streamingText = '', streamingSources = []) {
    if (chatMessages.length === 0 && !streamingText) {
      outputBox.innerHTML = `
        <div class="text-secondary text-center py-5">
          <i class="bi bi-chat-left-text fs-1 d-block mb-2 opacity-50"></i>
          Start a multi-turn conversation below. Follow-ups remember context!
        </div>
      `;
      return;
    }

    const bubbles = chatMessages.map((m) =>
      m.role === 'user'
        ? `<div class="flex justify-end mb-3"><div class="chat-bubble chat-bubble-user">${escapeHtml(m.text)}</div></div>`
        : `<div class="flex justify-start mb-3"><div class="chat-bubble chat-bubble-ai w-full max-w-full">${renderMarkdown(m.text)}${renderSourcesHtml(m.sources)}</div></div>`
    );

    if (streamingText) {
      bubbles.push(
        `<div class="flex justify-start mb-2"><div class="chat-bubble chat-bubble-ai w-full max-w-full">${renderMarkdown(streamingText)}${renderSourcesHtml(streamingSources)}</div></div>`
      );
    }

    outputBox.innerHTML = bubbles.join('');
    outputBox.scrollTop = outputBox.scrollHeight;
  }

  if (newChatBtn) {
    newChatBtn.addEventListener('click', () => {
      chatMessages = [];
      activeChatThreadId = '';
      if (chatThreadSelect) chatThreadSelect.value = '';
      if (deleteChatThreadBtn) deleteChatThreadBtn.disabled = true;
      lastGeneratedText = '';
      copyBtn.disabled = true;
      saveBtn.disabled = true;
      if (exportMdBtn) exportMdBtn.disabled = true;
      renderChatThread();
      showToast('Started a fresh chat.');
    });
  }

  function renderChatThreadOptions() {
    if (!chatThreadSelect) return;
    const query = (chatThreadSearch?.value || '').trim().toLowerCase();
    const visibleThreads = savedChatThreads.filter((t) => !query || (t.title || '').toLowerCase().includes(query));
    chatThreadSelect.innerHTML =
      '<option value="">+ New Conversation</option>' +
      visibleThreads
        .map((t) => `<option value="${t._id}">${t.isPinned ? '📌 ' : ''}${escapeHtml(t.title)}</option>`)
        .join('');
    if (activeChatThreadId && visibleThreads.some((t) => t._id === activeChatThreadId)) {
      chatThreadSelect.value = activeChatThreadId;
    }
    updateThreadActionButtons();
  }

  function updateThreadActionButtons() {
    const activeThread = savedChatThreads.find((t) => t._id === activeChatThreadId);
    const hasActive = Boolean(activeChatThreadId);
    if (deleteChatThreadBtn) deleteChatThreadBtn.disabled = !hasActive;
    if (renameChatThreadBtn) renameChatThreadBtn.disabled = !hasActive;
    if (pinChatThreadBtn) {
      pinChatThreadBtn.disabled = !hasActive;
      const isPinned = Boolean(activeThread?.isPinned);
      const labelSpan = pinChatThreadBtn.querySelector('span:last-child');
      if (labelSpan) labelSpan.textContent = isPinned ? 'Unpin' : 'Pin';
      pinChatThreadBtn.classList.toggle('border-light-primary', isPinned);
      pinChatThreadBtn.classList.toggle('text-light-primary', isPinned);
    }
  }

  async function loadChatThreads() {
    if (!chatThreadSelect) return;
    try {
      const data = await apiFetch('/chats');
      savedChatThreads = data.threads || [];
      renderChatThreadOptions();
    } catch {
      savedChatThreads = [];
    }
  }

  chatThreadSearch?.addEventListener('input', renderChatThreadOptions);

  if (chatThreadSelect) {
    chatThreadSelect.addEventListener('change', async () => {
      const selectedId = chatThreadSelect.value;
      if (!selectedId) {
        chatMessages = [];
        activeChatThreadId = '';
        updateThreadActionButtons();
        renderChatThread();
        return;
      }
      try {
        const data = await apiFetch(`/chats/${selectedId}`);
        activeChatThreadId = data.thread._id;
        chatMessages = (data.thread.messages || []).map((m) => ({
          role: m.role,
          text: m.text,
          sources: Array.isArray(m.sources) ? m.sources : [],
        }));
        updateThreadActionButtons();
        renderChatThread();
      } catch (err) {
        showAlert('workspaceAlert', err.message || 'Failed to load chat thread.');
      }
    });
  }

  if (pinChatThreadBtn) {
    pinChatThreadBtn.addEventListener('click', async () => {
      if (!activeChatThreadId) return;
      const current = savedChatThreads.find((t) => t._id === activeChatThreadId);
      const nextPinned = !current?.isPinned;
      try {
        await apiFetch(`/chats/${activeChatThreadId}`, {
          method: 'PATCH',
          body: JSON.stringify({ isPinned: nextPinned }),
        });
        await loadChatThreads();
        showToast(nextPinned ? 'Pinned conversation.' : 'Unpinned conversation.');
      } catch (err) {
        showAlert('workspaceAlert', err.message || 'Failed to update pin state.');
      }
    });
  }

  if (renameChatThreadBtn && renameChatModal) {
    renameChatThreadBtn.addEventListener('click', () => {
      if (!activeChatThreadId) return;
      const current = savedChatThreads.find((t) => t._id === activeChatThreadId);
      if (renameChatInput) renameChatInput.value = current?.title || '';
      renameChatModal.show();
      setTimeout(() => renameChatInput?.focus(), 50);
    });
  }

  if (renameChatForm && renameChatModal) {
    renameChatForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!activeChatThreadId) return;
      const title = (renameChatInput?.value || '').trim();
      if (!title) return;
      try {
        await apiFetch(`/chats/${activeChatThreadId}`, {
          method: 'PATCH',
          body: JSON.stringify({ title }),
        });
        renameChatModal.hide();
        await loadChatThreads();
        showToast('Conversation renamed.');
      } catch (err) {
        showAlert('workspaceAlert', err.message || 'Failed to rename conversation.');
      }
    });
  }

  if (deleteChatThreadBtn) {
    deleteChatThreadBtn.addEventListener('click', async () => {
      if (!activeChatThreadId) return;
      try {
        await apiFetch(`/chats/${activeChatThreadId}`, { method: 'DELETE' });
        activeChatThreadId = '';
        chatMessages = [];
        await loadChatThreads();
        renderChatThread();
        showToast('Chat thread deleted.');
      } catch (err) {
        showAlert('workspaceAlert', err.message || 'Failed to delete chat thread.');
      }
    });
  }

  // Initialize from URL ?feature=... or sessionStorage rerun payload
  const FEATURE_REVERSE_MAP = {
    'AI Text Generation': 'generate',
    'Text Summarization': 'summarize',
    'Content Rewriting': 'rewrite',
    'Grammar Correction': 'grammar',
    'Question Answering': 'ask',
    'Creative Content Generation': 'creative',
    'AI Chat': 'chat',
    'Image Analysis': 'image',
    'Code Assistant': 'code',
  };

  const urlParams = new URLSearchParams(window.location.search);
  const initialFeature = urlParams.get('feature');
  const rerunRaw = sessionStorage.getItem('wizzy_rerun');

  if (rerunRaw) {
    sessionStorage.removeItem('wizzy_rerun');
    try {
      const rerun = JSON.parse(rerunRaw);
      const mapped = FEATURE_REVERSE_MAP[rerun.feature] || rerun.feature || 'generate';
      selectFeature(FEATURES[mapped] ? mapped : 'generate');
      if (rerun.text) {
        inputEl.value = rerun.text.slice(0, 5000);
        charCountEl.textContent = `${inputEl.value.length} / 5000`;
        inputEl.focus();
      }
    } catch {
      selectFeature('generate');
    }
  } else {
    const fallbackFeature = window.WIZZY_DEFAULT_FEATURE || 'generate';
    selectFeature(initialFeature && FEATURES[initialFeature] ? initialFeature : fallbackFeature);
  }

  loadCustomPresets();

  if (savePresetBtn && savePresetModal) {
    savePresetBtn.addEventListener('click', () => {
      clearAlert('workspaceAlert');
      if (!inputEl.value.trim()) {
        return showAlert('workspaceAlert', 'Enter a prompt first before saving it as a preset.');
      }
      if (presetLabelInput) presetLabelInput.value = '';
      savePresetModal.show();
      setTimeout(() => presetLabelInput?.focus(), 200);
    });
  }

  if (savePresetForm && savePresetModal) {
    savePresetForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const label = presetLabelInput?.value.trim();
      const promptText = inputEl.value.trim();
      if (!label || !promptText) return;

      try {
        const data = await apiFetch('/presets', {
          method: 'POST',
          body: JSON.stringify({ feature: currentFeature, label, promptText }),
        });
        customPresets.unshift(data.preset);
        renderPresets(FEATURES[currentFeature]?.presets || []);
        savePresetModal.hide();
        showToast(`Saved preset "${label}"!`);
      } catch (err) {
        showAlert('workspaceAlert', err.message || 'Failed to save custom preset.');
      }
    });
  }

  pills.forEach((pill) => {
    pill.addEventListener('click', () => selectFeature(pill.dataset.feature));
  });

  inputEl.addEventListener('input', () => {
    charCountEl.textContent = `${inputEl.value.length} / 5000`;
  });

  inputEl.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !generateBtn.disabled) {
      e.preventDefault();
      generateBtn.click();
    }
  });

  const uploadedDocBadge = document.getElementById('uploadedDocBadge');
  const uploadedDocInfo = document.getElementById('uploadedDocInfo');
  const clearUploadedDocBtn = document.getElementById('clearUploadedDocBtn');

  function clearUploadedDoc() {
    uploadedDocContext = null;
    if (uploadedDocBadge) uploadedDocBadge.classList.add('d-none');
    if (uploadedDocInfo) uploadedDocInfo.textContent = '';
  }

  clearUploadedDocBtn?.addEventListener('click', clearUploadedDoc);

  function chunkDocumentText(str, size = 900, overlap = 150) {
    const chunks = [];
    let i = 0;
    while (i < str.length) {
      chunks.push(str.slice(i, i + size));
      if (i + size >= str.length) break;
      i += size - overlap;
    }
    return chunks;
  }

  function buildDocAugmentedPrompt(query, docCtx) {
    const tokens = Array.from(new Set(query.toLowerCase().split(/\W+/).filter((w) => w.length >= 3)));
    const scored = docCtx.chunks.map((chunk, idx) => {
      const lower = chunk.toLowerCase();
      let score = 0;
      for (const tok of tokens) {
        if (lower.includes(tok)) score += 2;
      }
      return { idx, chunk, score };
    });
    scored.sort((a, b) => b.score - a.score || a.idx - b.idx);

    const maxExcerptBudget = Math.max(1200, 4700 - query.length - docCtx.name.length);
    const chosen = [];
    let used = 0;
    for (const item of scored) {
      const block = `[Excerpt ${item.idx + 1}]\n${item.chunk}`;
      if (used + block.length + 2 > maxExcerptBudget) continue;
      chosen.push(block);
      used += block.length + 2;
      if (chosen.length >= 4) break;
    }
    return `Question / Task: ${query}\n\nRelevant excerpts from "${docCtx.name}":\n${chosen.join('\n\n')}`.slice(0, 5000);
  }

  clearBtn.addEventListener('click', () => {
    inputEl.value = '';
    lastAppliedPresetText = '';
    if (docFileInput) docFileInput.value = '';
    clearUploadedDoc();
    charCountEl.textContent = '0 / 5000';
    clearAlert('workspaceAlert');
  });

  if (enhancePromptBtn) {
    enhancePromptBtn.addEventListener('click', async () => {
      clearAlert('workspaceAlert');
      const text = inputEl.value.trim();
      if (!text) {
        return showAlert('workspaceAlert', 'Enter a short prompt first to enhance it.');
      }

      enhancePromptBtn.disabled = true;
      enhancePromptBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>...';

      try {
        const data = await apiFetch('/ai/enhance-prompt', {
          method: 'POST',
          body: JSON.stringify({ text }),
        });
        if (data.enhancedPrompt) {
          inputEl.value = data.enhancedPrompt.slice(0, 5000);
          lastAppliedPresetText = '';
          charCountEl.textContent = `${inputEl.value.length} / 5000`;
          showToast('Prompt enhanced! Ready to generate.');
        }
      } catch (err) {
        showAlert('workspaceAlert', err.message || 'Failed to enhance prompt.');
      } finally {
        enhancePromptBtn.disabled = false;
        enhancePromptBtn.innerHTML = '<i class="bi bi-magic me-1"></i>Enhance';
      }
    });
  }

  if (uploadDocBtn && docFileInput) {
    uploadDocBtn.addEventListener('click', () => docFileInput.click());

    docFileInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      clearAlert('workspaceAlert');

      try {
        let extracted = '';
        if (file.name.toLowerCase().endsWith('.pdf')) {
          if (!window.pdfjsLib) {
            throw new Error('PDF parser is still loading. Please try again in a moment.');
          }
          window.pdfjsLib.GlobalWorkerOptions.workerSrc =
            'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
          const arrayBuffer = await file.arrayBuffer();
          const pdf = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
          const pages = [];
          for (let p = 1; p <= Math.min(pdf.numPages, 15); p += 1) {
            const page = await pdf.getPage(p);
            const content = await page.getTextContent();
            pages.push(content.items.map((item) => item.str).join(' '));
          }
          extracted = pages.join('\n\n').trim();
        } else {
          extracted = (await file.text()).trim();
        }

        if (!extracted) {
          throw new Error('No readable text found in the uploaded file.');
        }

        if (extracted.length > 4500) {
          const chunks = chunkDocumentText(extracted);
          uploadedDocContext = { name: file.name, fullText: extracted, chunks };
          if (uploadedDocBadge) uploadedDocBadge.classList.remove('d-none');
          if (uploadedDocInfo) {
            uploadedDocInfo.textContent = `Indexed "${file.name}" (${extracted.length.toLocaleString()} chars · ${chunks.length} chunks)`;
          }
          if (!inputEl.value.trim()) {
            inputEl.value = currentFeature === 'ask'
              ? `Summarize the key points from ${file.name}.`
              : `Key points from ${file.name}:`;
            charCountEl.textContent = `${inputEl.value.length} / 5000`;
          }
          showToast(`Indexed "${file.name}" into ${chunks.length} searchable chunks!`);
        } else {
          clearUploadedDoc();
          inputEl.value = currentFeature === 'ask'
            ? `Question: Summarize the key points of this document.\n\nDocument (${file.name}):\n${extracted}`.slice(0, 5000)
            : extracted;
          lastAppliedPresetText = '';
          charCountEl.textContent = `${inputEl.value.length} / 5000`;
          showToast(`Loaded "${file.name}" (${inputEl.value.length} chars).`);
        }
      } catch (err) {
        showAlert('workspaceAlert', err.message || 'Failed to read uploaded file.');
      } finally {
        docFileInput.value = '';
      }
    });
  }

  function setCompareMode(enabled) {
    isCompareMode = enabled;
    if (compareModeBtn) {
      compareModeBtn.classList.toggle('btn-info', enabled);
      compareModeBtn.classList.toggle('btn-outline-info', !enabled);
    }
    if (compareControls) compareControls.classList.toggle('d-none', !enabled);
    if (compareOutputBox) compareOutputBox.classList.toggle('d-none', !enabled);
    if (outputBox) outputBox.classList.toggle('d-none', enabled);
  }

  if (compareModeBtn) {
    compareModeBtn.addEventListener('click', () => setCompareMode(!isCompareMode));
  }

  document.querySelectorAll('.copy-variant-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const text = btn.dataset.variant === 'A' ? variantAText : variantBText;
      if (!text) return;
      try {
        await navigator.clipboard.writeText(text);
        showToast(`Copied Variant ${btn.dataset.variant}!`);
      } catch {
        showToast('Could not copy text.', 'warning');
      }
    });
  });

  if (chooseImageBtn && imageFileInput) {
    chooseImageBtn.addEventListener('click', () => imageFileInput.click());

    imageFileInput.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      clearAlert('workspaceAlert');

      if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) {
        return showAlert('workspaceAlert', 'Unsupported image format. Please choose PNG, JPG, WEBP, or GIF.');
      }
      if (file.size > 4 * 1024 * 1024) {
        return showAlert('workspaceAlert', 'Image size must be under 4 MB.');
      }

      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        const commaIdx = dataUrl.indexOf(',');
        selectedImageBase64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
        selectedImageMime = file.type;
        if (imagePreview) imagePreview.src = dataUrl;
        if (imagePreviewWrap) imagePreviewWrap.classList.remove('d-none');
        if (removeImageBtn) removeImageBtn.classList.remove('d-none');
        if (imageFileName) imageFileName.textContent = `${file.name} (${Math.round(file.size / 1024)} KB)`;
      };
      reader.readAsDataURL(file);
    });

    if (removeImageBtn) {
      removeImageBtn.addEventListener('click', () => {
        selectedImageBase64 = '';
        selectedImageMime = '';
        imageFileInput.value = '';
        if (imagePreview) imagePreview.src = '';
        if (imagePreviewWrap) imagePreviewWrap.classList.add('d-none');
        removeImageBtn.classList.add('d-none');
        if (imageFileName) imageFileName.textContent = 'No image selected (PNG, JPG, WEBP)';
      });
    }
  }

  generateBtn.addEventListener('click', async () => {
    clearAlert('workspaceAlert');
    const text = inputEl.value.trim();

    if (currentFeature === 'image') {
      if (!selectedImageBase64 || !selectedImageMime) {
        return showAlert('workspaceAlert', 'Please choose an image to analyze first.');
      }
      generateBtn.disabled = true;
      generateBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Analyzing Image...';
      copyBtn.disabled = true;
      saveBtn.disabled = true;
      if (exportMdBtn) exportMdBtn.disabled = true;
      if (readAloudBtn) readAloudBtn.disabled = true;
      outputBox.innerHTML = `
        <div class="ai-loading-pulse">
          <div class="spinner-border text-primary" role="status"></div>
          <span>Wizzy Vision AI is analyzing your image...</span>
        </div>
      `;
      try {
        const data = await apiFetch('/ai/image-analyze', {
          method: 'POST',
          body: JSON.stringify({
            imageBase64: selectedImageBase64,
            mimeType: selectedImageMime,
            prompt: text,
          }),
        });
        lastGeneratedText = data.response || '';
        outputBox.innerHTML = renderMarkdown(lastGeneratedText);
        copyBtn.disabled = false;
        saveBtn.disabled = false;
        if (exportMdBtn) exportMdBtn.disabled = false;
        if (exportPdfBtn) exportPdfBtn.disabled = false;
        if (readAloudBtn) readAloudBtn.disabled = false;
        saveStatusText.innerHTML = '<i class="bi bi-check-circle-fill text-success me-1"></i>Saved to your history.';
        showToast('Image analyzed and saved!');
      } catch (err) {
        outputBox.innerHTML = `
          <div class="text-danger text-center py-5">
            <i class="bi bi-exclamation-triangle fs-2 d-block mb-2"></i>
            ${escapeHtml(err.message || 'Failed to analyze image.')}
          </div>
        `;
        showAlert('workspaceAlert', err.message || 'Image analysis failed.');
      } finally {
        generateBtn.disabled = false;
        generateBtn.innerHTML = '<i class="bi bi-stars me-2"></i>Generate Response <span class="small opacity-75 ms-1 d-none d-sm-inline">(⌘/Ctrl+↵)</span>';
      }
      return;
    }

    if (!text) {
      return showAlert('workspaceAlert', 'Please enter some text before generating.');
    }
    if (text.length > 5000) {
      return showAlert('workspaceAlert', 'Input exceeds the 5000 character limit.');
    }

    let effectiveText = uploadedDocContext ? buildDocAugmentedPrompt(text, uploadedDocContext) : text;
    if (currentFeature === 'code' && codeContextFiles.length > 0) {
      const filesBlock = codeContextFiles
        .map((f) => `--- File: ${f.name} ---\n${f.content}`)
        .join('\n\n');
      const remaining = Math.max(0, 4800 - text.length);
      effectiveText = `${text}\n\nAttached Context Files:\n${filesBlock.slice(0, remaining)}`.slice(0, 5000);
    }

    const payload = {
      feature: currentFeature,
      text: effectiveText,
      language: outputLanguageSelect?.value || 'Default',
      length: outputLengthSelect?.value || 'medium',
    };
    if (currentFeature === 'rewrite') {
      payload.tone = toneSelect.value;
    }
    if (currentFeature === 'code' && codeLanguageSelect) {
      payload.codeLanguage = codeLanguageSelect.value;
      if (codeTaskSelect) payload.codeTask = codeTaskSelect.value;
    }

    if (isCompareMode && currentFeature !== 'chat' && currentFeature !== 'image') {
      const cfg = FEATURES[currentFeature];
      const lenA = outputLengthSelect?.value || 'medium';
      const lenB = compareLengthB?.value || 'detailed';

      document.getElementById('variantALabel').textContent = `Variant A (${lenA})`;
      document.getElementById('variantBLabel').textContent = `Variant B (${lenB})`;
      document.querySelectorAll('.copy-variant-btn').forEach((b) => { b.disabled = true; });
      outputBoxA.innerHTML = '<div class="text-center py-4 text-secondary"><div class="spinner-border spinner-border-sm"></div></div>';
      outputBoxB.innerHTML = '<div class="text-center py-4 text-secondary"><div class="spinner-border spinner-border-sm"></div></div>';

      generateBtn.disabled = true;
      generateBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Comparing...';

      try {
        const resA = await apiFetch(cfg.endpoint, {
          method: 'POST',
          body: JSON.stringify({ ...payload, length: lenA }),
        });
        variantAText = resA.response || '';
        outputBoxA.innerHTML = renderMarkdown(variantAText);

        const resB = await apiFetch(cfg.endpoint, {
          method: 'POST',
          body: JSON.stringify({ ...payload, length: lenB }),
        });
        variantBText = resB.response || '';
        outputBoxB.innerHTML = renderMarkdown(variantBText);
        lastGeneratedText = variantAText;
        document.querySelectorAll('.copy-variant-btn').forEach((b) => { b.disabled = false; });
        copyBtn.disabled = false;
        saveBtn.disabled = false;
        if (exportMdBtn) exportMdBtn.disabled = false;
        if (exportPdfBtn) exportPdfBtn.disabled = false;
        if (readAloudBtn) readAloudBtn.disabled = false;
        saveStatusText.innerHTML = '<i class="bi bi-check-circle-fill text-success me-1"></i>Both variants saved to history.';
        showToast('A/B comparison ready!');
      } catch (err) {
        showAlert('workspaceAlert', err.message || 'Comparison failed.');
      } finally {
        generateBtn.disabled = false;
        generateBtn.innerHTML = '<i class="bi bi-stars me-2"></i>Generate Response <span class="small opacity-75 ms-1 d-none d-sm-inline">(⌘/Ctrl+↵)</span>';
      }
      return;
    }

    generateBtn.disabled = true;
    generateBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Streaming...';
    copyBtn.disabled = true;
    saveBtn.disabled = true;
    if (exportMdBtn) exportMdBtn.disabled = true;
    if (readAloudBtn) readAloudBtn.disabled = true;
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    lastGeneratedText = '';

    const isChat = currentFeature === 'chat';
    if (isChat) {
      chatMessages.push({ role: 'user', text });
      inputEl.value = '';
      charCountEl.textContent = '0 / 5000';
      renderChatThread('Thinking...');
    } else {
      outputBox.innerHTML = `
        <div class="ai-loading-pulse">
          <div class="spinner-border text-primary" role="status"></div>
          <span>Wizzy AI is connecting...</span>
        </div>
      `;
    }

    const endpoint = isChat ? '/ai/chat/stream' : '/ai/stream';
    const researchMode = Boolean(document.getElementById('researchModeToggle')?.checked);
    const documentIds = Array.from(selectedChatDocIds || []);
    const selectedProvider = document.getElementById('aiProviderSelect')?.value || localStorage.getItem('wizzy_ai_provider') || 'auto';
    const personalAiKey = (localStorage.getItem('wizzy_ai_key') || '').trim();
    if (!isChat && selectedProvider !== 'auto') {
      payload.provider = selectedProvider;
    }
    const requestBody = isChat
      ? {
          messages: chatMessages.slice(-20),
          threadId: activeChatThreadId || undefined,
          researchMode,
          documentIds: documentIds.length ? documentIds : undefined,
          provider: selectedProvider !== 'auto' ? selectedProvider : undefined,
        }
      : payload;

    try {
      const reqHeaders = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${getToken()}`,
      };
      if (personalAiKey) {
        reqHeaders['X-AI-Key'] = personalAiKey;
      }
      const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        method: 'POST',
        headers: reqHeaders,
        body: JSON.stringify(requestBody),
      });

      if (response.status === 401) {
        clearAuth();
        window.location.href = 'login.html?expired=1';
        return;
      }

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.message || `Request failed with status ${response.status}`);
      }

      if (!response.body || typeof response.body.getReader !== 'function') {
        throw new Error('Streaming is not supported in this browser.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let streamCompleted = false;
      let streamedSources = [];

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const events = buffer.split('\n\n');
        buffer = events.pop() || '';

        for (const evt of events) {
          const line = evt.trim();
          if (!line.startsWith('data:')) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;

          const parsed = JSON.parse(jsonStr);
          if (parsed.error) {
            throw new Error(parsed.error);
          }
          if (Array.isArray(parsed.sources)) {
            streamedSources = parsed.sources;
          }
          if (parsed.chunk) {
            lastGeneratedText += parsed.chunk;
            if (isChat) {
              renderChatThread(lastGeneratedText, streamedSources);
            } else {
              outputBox.innerHTML = renderMarkdown(lastGeneratedText);
              outputBox.scrollTop = outputBox.scrollHeight;
            }
          }
          if (parsed.done) {
            streamCompleted = true;
            if (isChat && parsed.threadId) {
              activeChatThreadId = parsed.threadId;
              loadChatThreads();
            }
          }
        }
      }

      if (!lastGeneratedText.trim()) {
        throw new Error('AI returned an empty response.');
      }

      if (isChat) {
        chatMessages.push({ role: 'assistant', text: lastGeneratedText.trim(), sources: streamedSources });
        renderChatThread();
      } else {
        draftVersions.push({ text: lastGeneratedText.trim(), feature: currentFeature });
        if (draftVersions.length > 10) draftVersions.shift();
        activeDraftIndex = draftVersions.length - 1;
        renderDraftVersions();
      }

      copyBtn.disabled = false;
      saveBtn.disabled = false;
      if (exportMdBtn) exportMdBtn.disabled = false;
      if (exportPdfBtn) exportPdfBtn.disabled = false;
      if (readAloudBtn) readAloudBtn.disabled = false;
      if (toggleDiffBtn) toggleDiffBtn.disabled = currentFeature !== 'code';
      if (toggleSandboxBtn) toggleSandboxBtn.disabled = currentFeature !== 'code';
      saveStatusText.innerHTML = '<i class="bi bi-check-circle-fill text-success me-1"></i>Saved to your history.';
      if (streamCompleted) {
        showToast('Response generated and saved!');
      }
    } catch (err) {
      outputBox.innerHTML = `
        <div class="text-danger text-center py-5">
          <i class="bi bi-exclamation-triangle fs-2 d-block mb-2"></i>
          ${escapeHtml(err.message || 'Failed to generate AI response.')}
        </div>
      `;
      showAlert('workspaceAlert', err.message || 'AI generation failed.');
    } finally {
      generateBtn.disabled = false;
      generateBtn.innerHTML = '<span class="material-symbols-outlined text-[18px]" aria-hidden="true">auto_awesome</span><span>Generate Response</span>';
      loadDailyQuota();
    }
  });

  copyBtn.addEventListener('click', async () => {
    if (!lastGeneratedText) return;
    try {
      await navigator.clipboard.writeText(lastGeneratedText);
      showToast('Copied response to clipboard!');
    } catch {
      showToast('Could not access clipboard.', 'warning');
    }
  });

  saveBtn.addEventListener('click', () => {
    if (!lastGeneratedText) return;
    const blob = new Blob([lastGeneratedText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wizzy-${currentFeature}-${Date.now()}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Downloaded response as text file!');
  });

  if (exportMdBtn) {
    exportMdBtn.addEventListener('click', () => {
      if (!lastGeneratedText) return;
      const featureTitle = FEATURES[currentFeature]?.title || 'Wizzy AI';
      const mdContent = `# ${featureTitle}\n\n## Prompt\n${inputEl.value.trim()}\n\n## AI Response\n${lastGeneratedText}\n`;
      const blob = new Blob([mdContent], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `wizzy-${currentFeature}-${Date.now()}.md`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('Exported response as Markdown (.md)!');
    });
  }

  if (exportPdfBtn) {
    exportPdfBtn.addEventListener('click', () => {
      if (!lastGeneratedText) return;
      window.print();
    });
  }

  // Voice Input (Speech-to-Text) & Read Aloud (Text-to-Speech) via shared WizzyVoice
  if (window.WizzyVoice) {
    window.WizzyVoice.attachVoiceInput(voiceInputBtn, inputEl, {
      maxLength: 5000,
      onUpdate: (val) => {
        if (charCountEl) charCountEl.textContent = `${val.length} / 5000`;
      },
    });
    window.WizzyVoice.attachReadAloud(readAloudBtn, () => lastGeneratedText);
  }

  async function loadDailyQuota() {
    const badge = document.getElementById('dailyQuotaBadge');
    if (!badge) return;
    try {
      const q = await apiFetch('/ai/quota');
      badge.textContent = `${q.usedToday} / ${q.dailyLimit} today`;
      badge.title = `${q.remaining} generations remaining today (resets at UTC midnight)`;
      const ratio = q.dailyLimit > 0 ? q.usedToday / q.dailyLimit : 0;
      badge.className = 'badge border ';
      if (q.remaining <= 0) {
        badge.className += 'bg-danger-subtle text-danger border-danger-subtle';
      } else if (ratio >= 0.8) {
        badge.className += 'bg-warning-subtle text-warning border-warning-subtle';
      } else {
        badge.className += 'bg-success-subtle text-success border-success-subtle';
      }
    } catch {
      badge.textContent = '';
    }
  }

  const draftVersionsBar = document.getElementById('draftVersionsBar');

  function renderDraftVersions() {
    if (!draftVersionsBar) return;
    if (draftVersions.length === 0 || currentFeature === 'chat' || isCompareMode) {
      draftVersionsBar.classList.add('d-none');
      draftVersionsBar.innerHTML = '';
      return;
    }
    draftVersionsBar.classList.remove('d-none');
    draftVersionsBar.innerHTML =
      '<span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mr-1">Drafts:</span>' +
      draftVersions
        .map((_, idx) => {
          const isActive = idx === activeDraftIndex;
          const cls = isActive
            ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary dark:border-dark-primary'
            : 'bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant hover:text-light-on-surface dark:hover:text-dark-on-surface';
          return `<button type="button" class="draft-version-btn px-2 py-0.5 rounded border font-mono text-mono-sm transition-colors ${cls}" data-draft-idx="${idx}">v${idx + 1}</button>`;
        })
        .join('');

    draftVersionsBar.querySelectorAll('.draft-version-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.draftIdx);
        const draft = draftVersions[idx];
        if (!draft) return;
        activeDraftIndex = idx;
        lastGeneratedText = draft.text;
        outputBox.innerHTML = renderMarkdown(draft.text);
        copyBtn.disabled = false;
        saveBtn.disabled = false;
        if (exportMdBtn) exportMdBtn.disabled = false;
        if (exportPdfBtn) exportPdfBtn.disabled = false;
        if (readAloudBtn) readAloudBtn.disabled = false;
        if (saveStatusText) saveStatusText.textContent = `Viewing draft v${idx + 1} of ${draftVersions.length}.`;
        renderDraftVersions();
      });
    });
  }

  loadDailyQuota();

  const CURATED_TEMPLATES = [
    {
      id: 'blog-outline',
      title: 'SEO Blog Post Outline',
      category: 'Writing',
      feature: 'generate',
      description: 'Create a structured, reader-friendly blog outline with H2/H3 headings and key takeaways.',
      prompt: 'Create a detailed, SEO-friendly blog post outline on "[Topic]". Include a compelling title, hook intro, 5 H2 sections with bullet points, and a strong conclusion.',
    },
    {
      id: 'cold-email',
      title: 'Cold Outreach Email',
      category: 'Marketing',
      feature: 'rewrite',
      tone: 'Persuasive',
      description: 'Turn rough notes into a crisp, high-converting B2B outreach email.',
      prompt: 'Rewrite this outreach message to be concise, personalized, and persuasive with a clear call-to-action:\n\n[Paste your draft here]',
    },
    {
      id: 'code-review',
      title: 'Code Review & Refactor',
      category: 'Coding',
      feature: 'code',
      codeLanguage: 'JavaScript',
      description: 'Spot bugs, security issues, and performance improvements in any snippet.',
      prompt: 'Review the following code for bugs, edge cases, security issues, and readability improvements. Provide the refactored version with brief explanations:\n\n```js\n// Paste code here\n```',
    },
    {
      id: 'sql-query',
      title: 'SQL Query Builder',
      category: 'Coding',
      feature: 'code',
      codeLanguage: 'SQL',
      description: 'Generate optimized SQL queries with joins, aggregations, and indexes.',
      prompt: 'Write an optimized SQL query to [describe goal, e.g., find top 10 customers by monthly revenue in the last 90 days]. Tables: [list table schemas].',
    },
    {
      id: 'eli5-concept',
      title: 'Explain Like I\'m 12',
      category: 'Learning',
      feature: 'ask',
      description: 'Break down any complex technical or scientific topic using simple analogies.',
      prompt: 'Explain [complex topic, e.g., how transformers in AI work] in simple terms using everyday analogies, followed by 3 key takeaways.',
    },
    {
      id: 'meeting-summary',
      title: 'Meeting Notes -> Action Items',
      category: 'Productivity',
      feature: 'summarize',
      description: 'Extract decisions, owners, and deadlines from raw meeting transcripts.',
      prompt: 'Summarize these meeting notes into: 1) Key Decisions, 2) Action Items (with owner & deadline), and 3) Open Questions:\n\n[Paste meeting notes here]',
    },
    {
      id: 'social-launch',
      title: 'Product Launch Thread',
      category: 'Marketing',
      feature: 'creative',
      description: 'Draft an engaging multi-post launch announcement for LinkedIn or X.',
      prompt: 'Write an engaging product launch announcement post for [Product Name], highlighting its top 3 benefits for [Target Audience] and ending with a clear CTA.',
    },
    {
      id: 'grammar-polish',
      title: 'Executive Proofread',
      category: 'Writing',
      feature: 'grammar',
      description: 'Fix grammar, punctuation, and awkward phrasing while preserving your voice.',
      prompt: 'Correct all grammar, spelling, and punctuation errors in this text and improve clarity without changing the original meaning:\n\n[Paste text here]',
    },
  ];

  const templatesGrid = document.getElementById('templatesGrid');
  const templateSearchInput = document.getElementById('templateSearchInput');
  const templateCatBtns = document.querySelectorAll('.template-cat-btn');
  let activeTemplateCategory = 'All';

  function renderTemplates() {
    if (!templatesGrid) return;
    const query = (templateSearchInput?.value || '').trim().toLowerCase();
    const filtered = CURATED_TEMPLATES.filter((t) => {
      const catOk = activeTemplateCategory === 'All' || t.category === activeTemplateCategory;
      const searchOk =
        !query ||
        t.title.toLowerCase().includes(query) ||
        t.description.toLowerCase().includes(query) ||
        t.category.toLowerCase().includes(query);
      return catOk && searchOk;
    });

    if (filtered.length === 0) {
      templatesGrid.innerHTML = '<div class="col-12 text-center text-secondary py-4">No matching templates found.</div>';
      return;
    }

    templatesGrid.innerHTML = filtered
      .map(
        (t) => `
          <div class="p-4 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface flex flex-col justify-between gap-3">
            <div>
              <div class="flex justify-between items-start gap-2 mb-1.5">
                <h3 class="text-title-md text-light-on-surface dark:text-dark-on-surface">${escapeHtml(t.title)}</h3>
                <span class="px-2 py-0.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">${escapeHtml(t.category)}</span>
              </div>
              <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">${escapeHtml(t.description)}</p>
            </div>
            <div class="flex justify-between items-center pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
              <span class="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">${escapeHtml(FEATURES[t.feature]?.title || t.feature)}</span>
              <button type="button" class="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-label-md use-template-btn" data-template-id="${escapeHtml(t.id)}">
                Use template
              </button>
            </div>
          </div>
        `
      )
      .join('');

    templatesGrid.querySelectorAll('.use-template-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tpl = CURATED_TEMPLATES.find((item) => item.id === btn.dataset.templateId);
        if (!tpl) return;
        selectFeature(tpl.feature);
        const toneSelect = document.getElementById('rewriteTone');
        const codeLangSelect = document.getElementById('codeLanguage');
        if (tpl.tone && toneSelect) toneSelect.value = tpl.tone;
        if (tpl.codeLanguage && codeLangSelect) codeLangSelect.value = tpl.codeLanguage;
        inputEl.value = tpl.prompt;
        lastAppliedPresetText = '';
        charCountEl.textContent = `${inputEl.value.length} / 5000`;
        const modalEl = document.getElementById('templatesModal');
        if (modalEl && window.bootstrap?.Modal) {
          window.bootstrap.Modal.getOrCreateInstance(modalEl).hide();
        }
        inputEl.focus();
        showToast(`Loaded template: ${tpl.title}`);
      });
    });
  }

  templateCatBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTemplateCategory = btn.dataset.category || 'All';
      templateCatBtns.forEach((b) => {
        const isActive = b === btn;
        b.classList.toggle('btn-primary', isActive);
        b.classList.toggle('btn-outline-secondary', !isActive);
      });
      renderTemplates();
    });
  });

  // --- Phase 2: Chat with Documents (PDF, DOCX, TXT) ---
  const chatDocUploadBtn = document.getElementById('chatDocUploadBtn');
  const chatDocFileInput = document.getElementById('chatDocFileInput');
  const chatDocsList = document.getElementById('chatDocsList');
  let indexedChatDocs = [];
  const selectedChatDocIds = new Set();

  async function loadChatDocuments() {
    if (!chatDocsList) return;
    try {
      const data = await apiFetch('/documents');
      indexedChatDocs = data.documents || [];
      renderChatDocuments();
    } catch {
      // Ignore if not on chat page or offline
    }
  }

  function renderChatDocuments() {
    if (!chatDocsList) return;
    if (indexedChatDocs.length === 0) {
      chatDocsList.innerHTML = 'No documents indexed yet.';
      return;
    }
    chatDocsList.innerHTML = indexedChatDocs
      .map((doc) => {
        const active = selectedChatDocIds.has(doc._id);
        return `
          <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded border ${active ? 'border-light-primary dark:border-dark-primary bg-light-primary/10 text-light-primary dark:text-dark-primary' : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest'}">
            <button type="button" data-toggle-chat-doc="${escapeHtml(doc._id)}" class="inline-flex items-center gap-1" title="${doc.pageCount} page(s), ${doc.chunkCount} chunks">
              <span class="material-symbols-outlined text-[13px]" aria-hidden="true">${active ? 'check_box' : 'check_box_outline_blank'}</span>
              <span class="max-w-[140px] truncate">${escapeHtml(doc.filename)}</span>
            </button>
            <button type="button" data-delete-chat-doc="${escapeHtml(doc._id)}" class="text-rose-500 hover:underline ml-0.5" title="Remove document">&times;</button>
          </span>
        `;
      })
      .join('');
  }

  chatDocUploadBtn?.addEventListener('click', () => chatDocFileInput?.click());
  chatDocFileInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const origLabel = chatDocUploadBtn.innerHTML;
    chatDocUploadBtn.disabled = true;
    chatDocUploadBtn.innerHTML = '<span class="spinner-border spinner-border-sm"></span> Indexing...';
    try {
      const ext = (file.name.split('.').pop() || 'txt').toLowerCase();
      let payload = { filename: file.name, fileType: ext };
      if (ext === 'pdf' && window.pdfjsLib) {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc =
          'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        const arrayBuf = await file.arrayBuffer();
        const pdf = await window.pdfjsLib.getDocument({ data: arrayBuf }).promise;
        const pages = [];
        for (let i = 1; i <= Math.min(pdf.numPages, 30); i += 1) {
          const page = await pdf.getPage(i);
          const content = await page.getTextContent();
          const txt = content.items.map((item) => item.str).join(' ').trim();
          if (txt) pages.push({ pageNumber: i, text: txt });
        }
        payload.pages = pages;
      } else if (ext === 'docx' && window.mammoth) {
        const arrayBuf = await file.arrayBuffer();
        const result = await window.mammoth.extractRawText({ arrayBuffer: arrayBuf });
        payload.text = (result.value || '').trim();
      } else {
        payload.text = (await file.text()).trim();
      }

      const res = await apiFetch('/documents', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (res.document?._id) {
        selectedChatDocIds.add(res.document._id);
      }
      await loadChatDocuments();
      showToast(`Indexed ${file.name} (${res.document?.chunkCount || 0} chunks).`);
    } catch (err) {
      showAlert('workspaceAlert', err.message || 'Failed to index document.');
    } finally {
      chatDocUploadBtn.disabled = false;
      chatDocUploadBtn.innerHTML = origLabel;
      chatDocFileInput.value = '';
    }
  });

  chatDocsList?.addEventListener('click', async (e) => {
    const toggleBtn = e.target.closest('[data-toggle-chat-doc]');
    if (toggleBtn) {
      const id = toggleBtn.dataset.toggleChatDoc;
      if (selectedChatDocIds.has(id)) selectedChatDocIds.delete(id);
      else selectedChatDocIds.add(id);
      renderChatDocuments();
      return;
    }
    const delBtn = e.target.closest('[data-delete-chat-doc]');
    if (delBtn) {
      const id = delBtn.dataset.deleteChatDoc;
      try {
        await apiFetch(`/documents/${encodeURIComponent(id)}`, { method: 'DELETE' });
        selectedChatDocIds.delete(id);
        await loadChatDocuments();
        showToast('Document removed.');
      } catch (err) {
        showAlert('workspaceAlert', err.message || 'Failed to delete document.');
      }
    }
  });

  if (chatDocsList) loadChatDocuments();

  // Sync AI Provider dropdown with saved preference & server status
  const aiProviderSelect = document.getElementById('aiProviderSelect');
  if (aiProviderSelect) {
    aiProviderSelect.value = localStorage.getItem('wizzy_ai_provider') || 'auto';
    aiProviderSelect.addEventListener('change', () => {
      localStorage.setItem('wizzy_ai_provider', aiProviderSelect.value);
    });
    apiFetch('/ai/providers')
      .then((data) => {
        const map = new Map((data.providers || []).map((p) => [p.id, p]));
        Array.from(aiProviderSelect.options).forEach((opt) => {
          const info = map.get(opt.value);
          if (info) {
            opt.textContent = `${info.label}${info.configured ? ' ✓' : ''}`;
          }
        });
      })
      .catch(() => {});
  }

  templateSearchInput?.addEventListener('input', renderTemplates);
  renderTemplates();

  // --- Phase 1 Coding Studio Upgrades: Multi-file context, Diff view & Sandboxed Preview ---
  function renderCodeContextList() {
    if (!codeContextList) return;
    if (codeContextFiles.length === 0) {
      codeContextList.innerHTML = 'No extra context files attached.';
      return;
    }
    codeContextList.innerHTML = codeContextFiles
      .map(
        (f, idx) => `
          <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
            <span class="font-mono">${escapeHtml(f.name)}</span>
            <button type="button" data-remove-code-file="${idx}" class="text-rose-500 hover:underline">&times;</button>
          </span>
        `
      )
      .join('');
  }

  addCodeFileBtn?.addEventListener('click', () => codeContextFilesInput?.click());
  codeContextFilesInput?.addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []).slice(0, 5);
    for (const file of files) {
      try {
        const content = (await file.text()).slice(0, 2500);
        if (!codeContextFiles.some((f) => f.name === file.name)) {
          codeContextFiles.push({ name: file.name, content });
        }
      } catch {
        // Skip unreadable file
      }
    }
    codeContextFilesInput.value = '';
    renderCodeContextList();
  });

  codeContextList?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-remove-code-file]');
    if (!btn) return;
    codeContextFiles.splice(Number(btn.dataset.removeCodeFile), 1);
    renderCodeContextList();
  });

  function extractCodeBlocks(md) {
    const blocks = [];
    const regex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
    let m;
    while ((m = regex.exec(String(md || ''))) !== null) {
      blocks.push({ lang: (m[1] || '').toLowerCase(), code: m[2].trim() });
    }
    return blocks;
  }

  toggleDiffBtn?.addEventListener('click', () => {
    if (!codeDiffPanel) return;
    const isHidden = codeDiffPanel.classList.contains('d-none');
    codeSandboxPanel?.classList.add('d-none');
    if (!isHidden) {
      codeDiffPanel.classList.add('d-none');
      return;
    }

    const sourceCode = (codeContextFiles[0]?.content || inputEl.value || '').trim();
    const blocks = extractCodeBlocks(lastGeneratedText);
    const targetCode = blocks[0]?.code || lastGeneratedText.trim();

    const oldLines = sourceCode.split('\n');
    const newLines = targetCode.split('\n');
    const oldSet = new Set(oldLines);
    const newSet = new Set(newLines);

    const diffHtml = [
      '<div class="pb-1 mb-1 border-b border-light-outline-variant dark:border-dark-outline-variant text-[11px] font-sans text-light-on-surface-variant dark:text-dark-on-surface-variant">Line Diff (Input vs Generated Code)</div>',
      ...oldLines
        .filter((l) => !newSet.has(l))
        .slice(0, 60)
        .map((l) => `<div class="px-1.5 bg-rose-500/10 text-rose-700 dark:text-rose-300 whitespace-pre-wrap">- ${escapeHtml(l)}</div>`),
      ...newLines.slice(0, 120).map((l) => {
        const added = !oldSet.has(l);
        return `<div class="px-1.5 ${added ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'opacity-75'} whitespace-pre-wrap">${added ? '+' : ' '} ${escapeHtml(l)}</div>`;
      }),
    ].join('');

    codeDiffPanel.innerHTML = diffHtml;
    codeDiffPanel.classList.remove('d-none');
  });

  toggleSandboxBtn?.addEventListener('click', () => {
    if (!codeSandboxPanel || !codeSandboxFrame) return;
    const isHidden = codeSandboxPanel.classList.contains('d-none');
    codeDiffPanel?.classList.add('d-none');
    if (!isHidden) {
      codeSandboxPanel.classList.add('d-none');
      return;
    }

    const blocks = extractCodeBlocks(lastGeneratedText);
    const htmlBlock = blocks.find((b) => b.lang === 'html' || b.lang === 'htm')?.code || '';
    const cssBlock = blocks.find((b) => b.lang === 'css')?.code || '';
    const jsBlock = blocks.find((b) => ['js', 'javascript'].includes(b.lang))?.code || '';

    let srcdoc = '';
    if (htmlBlock && htmlBlock.toLowerCase().includes('<html')) {
      srcdoc = htmlBlock;
    } else if (htmlBlock || cssBlock || jsBlock) {
      srcdoc = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>body{font-family:system-ui,sans-serif;padding:12px;}${cssBlock}</style></head><body>${htmlBlock}<script>${jsBlock}<\/script></body></html>`;
    } else {
      srcdoc = `<!DOCTYPE html><html><body style="font-family:system-ui,sans-serif;padding:16px;color:#555;">No HTML, CSS, or JavaScript code block was found in the response to preview.</body></html>`;
    }

    codeSandboxFrame.srcdoc = srcdoc;
    codeSandboxPanel.classList.remove('d-none');
  });
});
