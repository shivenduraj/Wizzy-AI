/**
 * Nexora AI - AI Workspace Logic
 */
document.addEventListener('DOMContentLoaded', () => {
  const { requireAuth, apiFetch, logout, showAlert, clearAlert, showToast, escapeHtml } = window.Nexora;

  if (!requireAuth()) return;

  const logoutBtn = document.getElementById('logoutBtn');
  if (logoutBtn) logoutBtn.addEventListener('click', logout);

  const FEATURES = {
    generate: {
      title: 'AI Text Generation',
      endpoint: '/ai/generate',
      label: 'Enter your prompt or instructions',
      placeholder: 'Write a product launch announcement email for a new AI productivity app...',
    },
    summarize: {
      title: 'Text Summarization',
      endpoint: '/ai/summarize',
      label: 'Paste the text you want to summarize',
      placeholder: 'Paste an article, meeting notes, or lengthy paragraph here...',
    },
    rewrite: {
      title: 'Content Rewriting',
      endpoint: '/ai/rewrite',
      label: 'Enter the content to rewrite',
      placeholder: 'Paste your draft text here to rewrite it in your chosen tone...',
    },
    grammar: {
      title: 'Grammar Correction',
      endpoint: '/ai/grammar',
      label: 'Enter text to check and correct',
      placeholder: 'Paste sentences or paragraphs with potential grammar or spelling mistakes...',
    },
    ask: {
      title: 'Question Answering',
      endpoint: '/ai/ask',
      label: 'Ask your question',
      placeholder: 'Explain how JSON Web Tokens (JWT) secure REST APIs...',
    },
    creative: {
      title: 'Creative Content Generation',
      endpoint: '/ai/creative',
      label: 'Describe your creative idea or topic',
      placeholder: 'Generate 5 catchy brand names and taglines for an eco-friendly coffee startup...',
    },
  };

  let currentFeature = 'generate';
  let lastGeneratedText = '';

  const pills = document.querySelectorAll('.feature-pill');
  const titleEl = document.getElementById('selectedFeatureTitle');
  const labelEl = document.getElementById('inputLabel');
  const inputEl = document.getElementById('userInput');
  const charCountEl = document.getElementById('charCount');
  const toneContainer = document.getElementById('toneContainer');
  const toneSelect = document.getElementById('rewriteTone');
  const generateBtn = document.getElementById('generateBtn');
  const clearBtn = document.getElementById('clearBtn');
  const copyBtn = document.getElementById('copyBtn');
  const saveBtn = document.getElementById('saveBtn');
  const outputBox = document.getElementById('outputBox');
  const saveStatusText = document.getElementById('saveStatusText');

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
  }

  // Initialize from URL ?feature=...
  const urlParams = new URLSearchParams(window.location.search);
  const initialFeature = urlParams.get('feature');
  if (initialFeature && FEATURES[initialFeature]) {
    selectFeature(initialFeature);
  }

  pills.forEach((pill) => {
    pill.addEventListener('click', () => selectFeature(pill.dataset.feature));
  });

  inputEl.addEventListener('input', () => {
    charCountEl.textContent = `${inputEl.value.length} / 5000`;
  });

  clearBtn.addEventListener('click', () => {
    inputEl.value = '';
    charCountEl.textContent = '0 / 5000';
    clearAlert('workspaceAlert');
  });

  generateBtn.addEventListener('click', async () => {
    clearAlert('workspaceAlert');
    const text = inputEl.value.trim();

    if (!text) {
      return showAlert('workspaceAlert', 'Please enter some text before generating.');
    }
    if (text.length > 5000) {
      return showAlert('workspaceAlert', 'Input exceeds the 5000 character limit.');
    }

    const cfg = FEATURES[currentFeature];
    const payload = { text };
    if (currentFeature === 'rewrite') {
      payload.tone = toneSelect.value;
    }

    generateBtn.disabled = true;
    generateBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Generating...';
    copyBtn.disabled = true;
    saveBtn.disabled = true;

    outputBox.innerHTML = `
      <div class="ai-loading-pulse">
        <div class="spinner-border text-primary" role="status"></div>
        <span>Nexora AI is processing your request...</span>
      </div>
    `;

    try {
      const data = await apiFetch(cfg.endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      lastGeneratedText = data.response || '';
      outputBox.textContent = lastGeneratedText;
      copyBtn.disabled = false;
      saveBtn.disabled = false;
      saveStatusText.innerHTML = '<i class="bi bi-check-circle-fill text-success me-1"></i>Saved to your history.';
      showToast('Response generated and saved!');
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
      generateBtn.innerHTML = '<i class="bi bi-stars me-2"></i>Generate Response';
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
    a.download = `nexora-${currentFeature}-${Date.now()}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Downloaded response as text file!');
  });
});
