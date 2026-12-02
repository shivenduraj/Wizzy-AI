/**
 * Wizzy AI - Frontend Configuration & Shared Utilities
 * Update PRODUCTION_API_URL with your deployed Render backend URL before deploying to Vercel/Netlify.
 */
(function (window) {
  const PRODUCTION_API_URL = 'https://wizzy-ai-backend.onrender.com/api';

  const isLocal =
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    window.location.protocol === 'file:';

  const API_BASE_URL =
    window.NEXORA_API_URL || (isLocal ? 'http://localhost:5050/api' : PRODUCTION_API_URL);

  const TOKEN_KEY = 'wizzy_token';
  const USER_KEY = 'wizzy_user';
  const THEME_KEY = 'wizzy_theme';

  function applyTheme(theme) {
    const resolved = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-bs-theme', resolved);
    localStorage.setItem(THEME_KEY, resolved);
    const btn = document.getElementById('themeToggleBtn');
    if (btn) {
      btn.innerHTML = resolved === 'light' ? '<i class="bi bi-moon-stars"></i>' : '<i class="bi bi-sun"></i>';
      btn.title = resolved === 'light' ? 'Switch to dark theme' : 'Switch to light theme';
    }
  }

  // Apply saved theme immediately
  applyTheme(localStorage.getItem(THEME_KEY) || 'dark');

  document.addEventListener('DOMContentLoaded', () => {
    const currentTheme = localStorage.getItem(THEME_KEY) || 'dark';
    const logoutBtn = document.getElementById('logoutBtn');
    const navActions = document.getElementById('navAuthActions');
    const targetParent = logoutBtn ? logoutBtn.parentElement : navActions;

    if (targetParent && !document.getElementById('themeToggleBtn')) {
      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.id = 'themeToggleBtn';
      toggleBtn.className = 'btn btn-outline-wizzy btn-sm';
      toggleBtn.innerHTML = currentTheme === 'light' ? '<i class="bi bi-moon-stars"></i>' : '<i class="bi bi-sun"></i>';
      toggleBtn.title = currentTheme === 'light' ? 'Switch to dark theme' : 'Switch to light theme';
      toggleBtn.addEventListener('click', () => {
        const next = document.documentElement.getAttribute('data-bs-theme') === 'light' ? 'dark' : 'light';
        applyTheme(next);
      });
      targetParent.insertBefore(toggleBtn, targetParent.firstChild);
    }

    const storedUser = getStoredUser();
    const navbarNav = document.querySelector('.navbar-nav');
    if (storedUser && storedUser.role === 'admin' && navbarNav && !navbarNav.querySelector('a[href="admin.html"]')) {
      const li = document.createElement('li');
      li.className = 'nav-item';
      li.innerHTML = '<a class="nav-link" href="admin.html"><i class="bi bi-shield-lock me-1"></i>Admin</a>';
      navbarNav.appendChild(li);
    }
  });

  // Delegated click handler for per-code-block Copy buttons
  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('.copy-code-block-btn');
    if (!btn) return;
    const wrapper = btn.closest('.wizzy-code-wrapper');
    const codeEl = wrapper?.querySelector('code');
    if (!codeEl) return;
    try {
      await navigator.clipboard.writeText(codeEl.textContent || '');
      const prevHtml = btn.innerHTML;
      btn.innerHTML = '<i class="bi bi-check2 me-1"></i>Copied!';
      showToast('Code copied to clipboard!');
      setTimeout(() => {
        btn.innerHTML = prevHtml;
      }, 1500);
    } catch {
      showToast('Could not access clipboard.', 'warning');
    }
  });

  function getToken() {
    return localStorage.getItem(TOKEN_KEY);
  }

  function setAuth(token, user) {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  function getStoredUser() {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function clearAuth() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }

  async function logout() {
    const token = getToken();
    if (token) {
      try {
        await fetch(`${API_BASE_URL}/auth/logout`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // Proceed with client-side cleanup even if network fails
      }
    }
    clearAuth();
    window.location.href = 'login.html';
  }

  function requireAuth() {
    const token = getToken();
    if (!token) {
      window.location.href = 'login.html';
      return false;
    }
    return true;
  }

  function redirectIfAuthenticated() {
    if (getToken()) {
      window.location.href = 'dashboard.html';
      return true;
    }
    return false;
  }

  async function apiFetch(endpoint, options = {}) {
    const token = getToken();
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    };

    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
    });

    let data = {};
    try {
      data = await response.json();
    } catch {
      data = {};
    }

    if (response.status === 401 && !endpoint.startsWith('/auth/login') && !endpoint.startsWith('/auth/register')) {
      clearAuth();
      window.location.href = 'login.html?expired=1';
      throw new Error(data.message || 'Session expired. Please log in again.');
    }

    if (!response.ok) {
      const err = new Error(data.message || `Request failed with status ${response.status}`);
      err.status = response.status;
      err.data = data;
      throw err;
    }

    return data;
  }

  function escapeHtml(str) {
    if (typeof str !== 'string') return '';
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  /**
   * Safely converts basic AI Markdown (headings, bold, italic, bullets, inline code)
   * into sanitized HTML after escaping any raw HTML.
   */
  function renderMarkdown(rawText) {
    if (typeof rawText !== 'string' || !rawText.trim()) return '';
    const escaped = escapeHtml(rawText);
    const lines = escaped.split(/\r?\n/);
    const html = [];
    let inList = false;
    let inCode = false;
    let codeLines = [];
    let codeLang = '';

    const buildCodeBlockHtml = (lang, codeArr) => {
      const label = escapeHtml(lang || 'code');
      return `
        <div class="wizzy-code-wrapper mb-3 border border-secondary-subtle rounded-3 overflow-hidden">
          <div class="d-flex justify-content-between align-items-center px-3 py-1 border-bottom border-secondary-subtle bg-dark bg-opacity-50 small">
            <span class="text-secondary text-uppercase fw-semibold" style="font-size: 0.72rem; letter-spacing: 0.04em;">${label}</span>
            <button type="button" class="btn btn-sm btn-outline-wizzy copy-code-block-btn py-0 px-2" style="font-size: 0.75rem;">
              <i class="bi bi-clipboard me-1"></i>Copy
            </button>
          </div>
          <pre class="wizzy-code-block m-0 rounded-0 border-0"><code>${codeArr.join('\n')}</code></pre>
        </div>
      `;
    };

    const formatInline = (text) =>
      text
        .replace(/`([^`]+)`/g, '<code>$1</code>')
        .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
        .replace(/\*([^*\n]+)\*/g, '<em>$1</em>');

    for (const line of lines) {
      const trimmed = line.trim();

      if (trimmed.startsWith('```')) {
        if (inList) { html.push('</ul>'); inList = false; }
        if (!inCode) {
          inCode = true;
          codeLang = trimmed.slice(3).trim();
          codeLines = [];
        } else {
          inCode = false;
          html.push(buildCodeBlockHtml(codeLang, codeLines));
          codeLang = '';
        }
        continue;
      }

      if (inCode) {
        codeLines.push(line);
        continue;
      }

      if (/^###\s+(.+)/.test(trimmed)) {
        if (inList) { html.push('</ul>'); inList = false; }
        html.push(`<h6 class="fw-bold text-info mt-3 mb-2">${formatInline(trimmed.replace(/^###\s+/, ''))}</h6>`);
      } else if (/^##\s+(.+)/.test(trimmed)) {
        if (inList) { html.push('</ul>'); inList = false; }
        html.push(`<h5 class="fw-bold text-info mt-3 mb-2">${formatInline(trimmed.replace(/^##\s+/, ''))}</h5>`);
      } else if (/^#\s+(.+)/.test(trimmed)) {
        if (inList) { html.push('</ul>'); inList = false; }
        html.push(`<h5 class="fw-bold text-body mt-3 mb-2">${formatInline(trimmed.replace(/^#\s+/, ''))}</h5>`);
      } else if (/^[-*]\s+(.+)/.test(trimmed)) {
        if (!inList) { html.push('<ul class="mb-2 ps-3">'); inList = true; }
        html.push(`<li class="mb-1">${formatInline(trimmed.replace(/^[-*]\s+/, ''))}</li>`);
      } else if (trimmed === '') {
        if (inList) { html.push('</ul>'); inList = false; }
      } else {
        if (inList) { html.push('</ul>'); inList = false; }
        html.push(`<p class="mb-2">${formatInline(trimmed)}</p>`);
      }
    }

    if (inList) html.push('</ul>');
    if (inCode && codeLines.length > 0) {
      html.push(buildCodeBlockHtml(codeLang, codeLines));
    }
    return html.join('');
  }

  function formatDate(isoString) {
    if (!isoString) return '';
    const date = new Date(isoString);
    return date.toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function showAlert(containerId, message, type = 'danger') {
    const el = document.getElementById(containerId);
    if (!el) return;
    el.innerHTML = `
      <div class="alert alert-${type} alert-dismissible fade show d-flex align-items-center gap-2" role="alert">
        <i class="bi ${type === 'success' ? 'bi-check-circle-fill' : 'bi-exclamation-triangle-fill'}"></i>
        <div>${escapeHtml(message)}</div>
        <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
      </div>
    `;
  }

  function clearAlert(containerId) {
    const el = document.getElementById(containerId);
    if (el) el.innerHTML = '';
  }

  function showToast(message, type = 'success') {
    let container = document.getElementById('wizzy-toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'wizzy-toast-container';
      container.className = 'toast-container position-fixed bottom-0 end-0 p-3';
      container.style.zIndex = '1080';
      document.body.appendChild(container);
    }

    const bgClass = type === 'success' ? 'text-bg-success' : type === 'warning' ? 'text-bg-warning' : 'text-bg-danger';
    const toastEl = document.createElement('div');
    toastEl.className = `toast align-items-center ${bgClass} border-0`;
    toastEl.setAttribute('role', 'alert');
    toastEl.innerHTML = `
      <div class="d-flex">
        <div class="toast-body">${escapeHtml(message)}</div>
        <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button>
      </div>
    `;
    container.appendChild(toastEl);
    const toast = new bootstrap.Toast(toastEl, { delay: 3000 });
    toast.show();
    toastEl.addEventListener('hidden.bs.toast', () => toastEl.remove());
  }

  window.Wizzy = {
    API_BASE_URL,
    getToken,
    setAuth,
    getStoredUser,
    clearAuth,
    logout,
    requireAuth,
    redirectIfAuthenticated,
    apiFetch,
    escapeHtml,
    renderMarkdown,
    formatDate,
    showAlert,
    clearAlert,
    showToast,
  };

  if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    });
  }
})(window);
