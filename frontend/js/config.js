/**
 * Wizzy AI - Frontend Configuration, Theme, Markdown & App Shell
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
  const SIDEBAR_KEY = 'wizzy_sidebar_collapsed';

  function applyTheme(theme) {
    const resolved = theme === 'light' ? 'light' : 'dark';
    document.documentElement.classList.toggle('dark', resolved === 'dark');
    document.documentElement.setAttribute('data-bs-theme', resolved);
    localStorage.setItem(THEME_KEY, resolved);

    document.querySelectorAll('[data-theme-icon]').forEach((icon) => {
      icon.textContent = resolved === 'light' ? 'dark_mode' : 'light_mode';
    });
    document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
      btn.title = resolved === 'light' ? 'Switch to dark theme' : 'Switch to light theme';
    });
  }

  // Apply saved theme immediately to prevent flash
  applyTheme(localStorage.getItem(THEME_KEY) || 'light');

  function getToken() {
    return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
  }

  function setAuth(token, user, remember) {
    const useLocal = remember === undefined ? !sessionStorage.getItem(TOKEN_KEY) : Boolean(remember);
    const target = useLocal ? localStorage : sessionStorage;
    const other = useLocal ? sessionStorage : localStorage;
    if (token) {
      target.setItem(TOKEN_KEY, token);
      other.removeItem(TOKEN_KEY);
    }
    if (user) {
      target.setItem(USER_KEY, JSON.stringify(user));
      other.removeItem(USER_KEY);
    }
  }

  function getStoredUser() {
    try {
      const raw = localStorage.getItem(USER_KEY) || sessionStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function clearAuth() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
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
    const savedProvider = localStorage.getItem('wizzy_ai_provider');
    if (savedProvider && savedProvider !== 'auto' && !headers['X-AI-Provider']) {
      headers['X-AI-Provider'] = savedProvider;
    }
    const savedAiKey = (localStorage.getItem('wizzy_ai_key') || '').trim();
    if (savedAiKey && !headers['X-AI-Key']) {
      headers['X-AI-Key'] = savedAiKey;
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
    if (str == null) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function renderMarkdown(rawText) {
    if (!rawText) return '';
    const escaped = escapeHtml(rawText);
    const lines = escaped.split('\n');
    const html = [];
    let inList = false;
    let inCode = false;
    let codeLines = [];
    let codeLang = '';

    const buildCodeBlockHtml = (lang, codeArr) => {
      const label = escapeHtml(lang || 'code');
      return `
        <div class="wizzy-code-wrapper">
          <div class="wizzy-code-header">
            <span>${label}</span>
            <button type="button" class="copy-code-block-btn inline-flex items-center gap-1 px-2 py-0.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low text-[11px] font-sans font-medium transition-colors">
              <span class="material-symbols-outlined text-[13px]" aria-hidden="true">content_copy</span>Copy
            </button>
          </div>
          <pre class="wizzy-code-block"><code>${codeArr.join('\n')}</code></pre>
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
        html.push(`<h4 class="font-headline text-[15px] font-semibold text-light-on-surface dark:text-dark-on-surface mt-4 mb-1.5">${formatInline(trimmed.replace(/^###\s+/, ''))}</h4>`);
      } else if (/^##\s+(.+)/.test(trimmed)) {
        if (inList) { html.push('</ul>'); inList = false; }
        html.push(`<h3 class="font-headline text-[16px] font-semibold text-light-on-surface dark:text-dark-on-surface mt-4 mb-1.5">${formatInline(trimmed.replace(/^##\s+/, ''))}</h3>`);
      } else if (/^#\s+(.+)/.test(trimmed)) {
        if (inList) { html.push('</ul>'); inList = false; }
        html.push(`<h2 class="font-headline text-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface mt-4 mb-2">${formatInline(trimmed.replace(/^#\s+/, ''))}</h2>`);
      } else if (/^[-*]\s+(.+)/.test(trimmed)) {
        if (!inList) { html.push('<ul class="list-disc pl-5 mb-2.5 space-y-1">'); inList = true; }
        html.push(`<li>${formatInline(trimmed.replace(/^[-*]\s+/, ''))}</li>`);
      } else if (trimmed === '') {
        if (inList) { html.push('</ul>'); inList = false; }
      } else {
        if (inList) { html.push('</ul>'); inList = false; }
        html.push(`<p>${formatInline(trimmed)}</p>`);
      }
    }

    if (inList) html.push('</ul>');
    if (inCode && codeLines.length > 0) {
      html.push(buildCodeBlockHtml(codeLang, codeLines));
    }
    return `<div class="wizzy-markdown">${html.join('')}</div>`;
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
    const styles =
      type === 'success'
        ? 'border-success/40 bg-success-container dark:bg-success/15 text-on-success-container dark:text-green-300'
        : type === 'warning'
        ? 'border-warning/40 bg-warning-container dark:bg-warning/15 text-on-warning-container dark:text-amber-300'
        : 'border-light-error/40 bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container';
    const iconName = type === 'success' ? 'check_circle' : type === 'warning' ? 'warning' : 'error';

    el.innerHTML = `
      <div class="flex items-start justify-between gap-3 px-3.5 py-2.5 rounded-md border text-body-sm ${styles}" role="alert">
        <div class="flex items-center gap-2">
          <span class="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">${iconName}</span>
          <span>${escapeHtml(message)}</span>
        </div>
        <button type="button" class="shrink-0 opacity-70 hover:opacity-100" aria-label="Dismiss alert" onclick="this.closest('[role=alert]').remove()">
          <span class="material-symbols-outlined text-[16px]" aria-hidden="true">close</span>
        </button>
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
      container.className = 'fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm';
      document.body.appendChild(container);
    }

    const styles =
      type === 'success'
        ? 'border-success/40 bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface'
        : type === 'warning'
        ? 'border-warning/50 bg-warning-container dark:bg-dark-surface-container-lowest text-on-warning-container dark:text-amber-300'
        : 'border-light-error/50 bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container';
    const iconName = type === 'success' ? 'check_circle' : type === 'warning' ? 'warning' : 'error';
    const iconColor = type === 'success' ? 'text-success' : type === 'warning' ? 'text-warning' : 'text-light-error dark:text-dark-error';

    const toastEl = document.createElement('div');
    toastEl.className = `flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-md border shadow-md text-body-sm ${styles}`;
    toastEl.setAttribute('role', 'status');
    toastEl.innerHTML = `
      <div class="flex items-center gap-2">
        <span class="material-symbols-outlined text-[18px] ${iconColor}" aria-hidden="true">${iconName}</span>
        <span>${escapeHtml(message)}</span>
      </div>
      <button type="button" class="opacity-60 hover:opacity-100" aria-label="Close">
        <span class="material-symbols-outlined text-[16px]" aria-hidden="true">close</span>
      </button>
    `;
    toastEl.querySelector('button').addEventListener('click', () => toastEl.remove());
    container.appendChild(toastEl);
    setTimeout(() => {
      if (toastEl.parentNode) toastEl.remove();
    }, 3200);
  }

  function openModal(id) {
    const el = typeof id === 'string' ? document.getElementById(id) : id;
    if (!el) return;
    el.classList.remove('hidden');
    el.classList.add('flex');
    el.setAttribute('aria-hidden', 'false');
  }

  function closeModal(id) {
    const el = typeof id === 'string' ? document.getElementById(id) : id;
    if (!el) return;
    el.classList.add('hidden');
    el.classList.remove('flex');
    el.setAttribute('aria-hidden', 'true');
  }

  // Lightweight compatibility shim so existing JS modules using bootstrap.Modal work seamlessly
  class WizzyModal {
    constructor(el) {
      this.el = typeof el === 'string' ? document.getElementById(el) : el;
    }
    show() { openModal(this.el); }
    hide() { closeModal(this.el); }
    static getOrCreateInstance(el) { return new WizzyModal(el); }
  }
  window.bootstrap = window.bootstrap || { Modal: WizzyModal };

  document.addEventListener('click', (e) => {
    const openTrigger = e.target.closest('[data-bs-toggle="modal"]');
    if (openTrigger) {
      const targetSel = openTrigger.getAttribute('data-bs-target');
      if (targetSel) openModal(targetSel.replace(/^#/, ''));
    }
    const closeTrigger = e.target.closest('[data-bs-dismiss="modal"]');
    if (closeTrigger) {
      const modal = closeTrigger.closest('[role="dialog"], .wizzy-modal-backdrop');
      if (modal) closeModal(modal);
    }
    if (e.target.classList?.contains('wizzy-modal-backdrop')) {
      closeModal(e.target);
    }
  });

  function getInitials(name) {
    if (!name) return 'W';
    const parts = String(name).trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  /**
   * Renders the shared Stitch collapsible sidebar & mobile slide-over drawer
   * into #wizzy-shell-mount (or at the start of #wizzy-app-root).
   */
  function initAppShell(activeKey) {
    const root = document.getElementById('wizzy-app-root');
    if (!root) return;

    const user = getStoredUser() || {};
    const isAdmin = user.role === 'admin';
    const initials = getInitials(user.name);
    const displayName = escapeHtml(user.name || 'Workspace User');
    const displayRole = isAdmin ? 'Admin' : 'Standard';
    const avatarHtml = user.avatar
      ? `<img src="${escapeHtml(user.avatar)}" alt="${displayName}" class="w-8 h-8 rounded-full object-cover border border-light-outline-variant dark:border-dark-outline-variant shrink-0" />`
      : `<span class="w-8 h-8 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center text-label-md text-light-primary dark:text-dark-primary font-medium shrink-0">${initials}</span>`;

    const navItems = [
      { key: 'dashboard', href: 'dashboard.html', icon: 'space_dashboard', label: 'Dashboard' },
      { key: 'chat', href: 'chat.html', icon: 'chat_bubble_outline', label: 'AI Chat' },
      { key: 'content', href: 'workspace.html', icon: 'edit_note', label: 'Content Studio' },
      { key: 'image', href: 'image-studio.html', icon: 'image', label: 'Image Studio' },
      { key: 'agent', href: 'agent.html', icon: 'smart_toy', label: 'AI Agents' },
      { key: 'data', href: 'data-studio.html', icon: 'analytics', label: 'Data Studio' },
      { key: 'slides', href: 'slides.html', icon: 'slideshow', label: 'Slides Studio' },
      { key: 'workflows', href: 'workflows.html', icon: 'account_tree', label: 'Workflows' },
      { key: 'tools', href: 'tools.html', icon: 'apps', label: 'Explore Tools' },
      { key: 'history', href: 'history.html', icon: 'history', label: 'History' },
      { key: 'settings', href: 'profile.html', icon: 'settings', label: 'Settings' },
    ];
    if (isAdmin) {
      navItems.push({ key: 'admin', href: 'admin.html', icon: 'admin_panel_settings', label: 'Admin' });
    }

    const renderNavLinks = (isMobile = false) =>
      navItems
        .map((item) => {
          const active = item.key === activeKey;
          const base = active
            ? 'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant text-light-primary dark:text-dark-primary font-medium'
            : 'border-transparent text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low hover:text-light-on-surface dark:hover:text-dark-on-surface';
          const fillStyle = active ? 'style="font-variation-settings: \'FILL\' 1;"' : '';
          const labelAttr = isMobile ? '' : 'data-sidebar-label';
          return `
            <a href="${item.href}" ${active ? 'aria-current="page"' : ''} class="flex items-center gap-3 px-3 py-2 rounded border text-label-lg transition-colors duration-state-change ${base}">
              <span class="material-symbols-outlined text-[18px] shrink-0" ${fillStyle} aria-hidden="true">${item.icon}</span>
              <span ${labelAttr} class="whitespace-nowrap">${item.label}</span>
            </a>
          `;
        })
        .join('');

    const shellHtml = `
      <!-- Mobile Top Bar -->
      <header class="lg:hidden sticky top-0 z-30 h-14 safe-px border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest flex items-center justify-between">
        <div class="flex items-center gap-3">
          <button id="mobile-drawer-open" type="button" aria-label="Open navigation" class="inline-flex items-center justify-center w-10 h-10 rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface">
            <span class="material-symbols-outlined text-[20px]" aria-hidden="true">menu</span>
          </button>
          <a href="dashboard.html" class="flex items-center gap-2">
            <img src="assets/logo-mark.png" alt="Wizzy AI" class="wizzy-brand-mark" />
            <span class="wizzy-wordmark">Wizzy <span class="wizzy-wordmark-ai">AI</span></span>
          </a>
        </div>
        <div class="flex items-center gap-2">
          <button type="button" data-theme-toggle aria-label="Toggle dark mode" class="inline-flex items-center justify-center w-9 h-9 rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <span data-theme-icon class="material-symbols-outlined text-[18px]" aria-hidden="true">dark_mode</span>
          </button>
          <a href="profile.html" title="${displayName}">${avatarHtml}</a>
        </div>
      </header>

      <!-- Mobile Slide-Over Drawer -->
      <div id="mobile-drawer" class="hidden fixed inset-0 z-40 lg:hidden">
        <div id="mobile-drawer-backdrop" class="fixed inset-0 bg-black/30"></div>
        <aside class="relative w-64 min-h-screen bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border-r border-light-outline-variant dark:border-dark-outline-variant flex flex-col justify-between p-4 z-10">
          <div>
            <div class="flex items-center justify-between pb-4 mb-3 border-b border-light-outline-variant dark:border-dark-outline-variant">
              <a href="dashboard.html" class="flex items-center gap-2">
                <img src="assets/logo-mark.png" alt="Wizzy AI" class="wizzy-brand-mark" />
                <span class="wizzy-wordmark">Wizzy <span class="wizzy-wordmark-ai">AI</span></span>
              </a>
              <button id="mobile-drawer-close" type="button" aria-label="Close navigation" class="w-8 h-8 rounded flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <span class="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>
              </button>
            </div>
            <nav class="flex flex-col gap-1">${renderNavLinks(true)}</nav>
          </div>
          <div class="pt-3 border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-2">
            <div class="min-w-0">
              <p class="text-label-md text-light-on-surface dark:text-dark-on-surface truncate">${displayName}</p>
              <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">${displayRole}</p>
            </div>
            <button type="button" data-logout-btn aria-label="Log out" class="px-2.5 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error dark:hover:text-dark-error">
              Logout
            </button>
          </div>
        </aside>
      </div>

      <!-- Desktop Collapsible Left Sidebar -->
      <aside id="app-sidebar" class="hidden lg:flex flex-col w-60 shrink-0 border-r border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest lg:sticky lg:top-0 lg:h-screen justify-between transition-all duration-surface-enter">
        <div>
          <div class="h-14 px-4 border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-2">
            <a href="dashboard.html" class="flex items-center gap-2.5 overflow-hidden">
              <img src="assets/logo-mark.png" alt="Wizzy AI" class="wizzy-brand-mark" />
              <span data-sidebar-label class="wizzy-wordmark whitespace-nowrap">Wizzy <span class="wizzy-wordmark-ai">AI</span></span>
            </a>
            <button id="sidebar-collapse-btn" type="button" aria-label="Toggle sidebar" class="w-7 h-7 rounded flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors">
              <span class="material-symbols-outlined text-[18px]" aria-hidden="true">dock_to_left</span>
            </button>
          </div>
          <div data-sidebar-label class="px-3 pt-3">
            <button type="button" id="openCmdPaletteBtn" class="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-primary dark:hover:border-dark-primary transition-colors">
              <span class="inline-flex items-center gap-1.5">
                <span class="material-symbols-outlined text-[16px]" aria-hidden="true">search</span>
                <span>Quick jump...</span>
              </span>
              <kbd class="font-mono text-mono-sm px-1.5 py-0.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">⌘K</kbd>
            </button>
          </div>
          <nav aria-label="Workspace navigation" class="p-3 flex flex-col gap-1">${renderNavLinks(false)}</nav>
        </div>

        <div class="p-3 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-3">
          <div data-sidebar-label class="p-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
            <div class="flex items-center justify-between text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1.5">
              <span>Daily Quota</span>
              <span id="sidebarQuotaText" class="font-mono text-mono-sm tabular-nums">— / —</span>
            </div>
            <div class="h-1.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container overflow-hidden">
              <div id="sidebarQuotaBar" class="h-full w-0 bg-light-primary dark:bg-dark-primary rounded-full transition-all duration-surface-enter"></div>
            </div>
          </div>
          <div class="flex items-center justify-between gap-2 px-1">
            <a href="profile.html" class="flex items-center gap-2.5 overflow-hidden min-w-0">
              ${avatarHtml}
              <div data-sidebar-label class="min-w-0">
                <p class="text-label-md text-light-on-surface dark:text-dark-on-surface truncate">${displayName}</p>
                <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">${displayRole}</p>
              </div>
            </a>
            <div data-sidebar-label class="flex items-center gap-1 shrink-0">
              <button type="button" data-theme-toggle aria-label="Toggle dark mode" class="w-7 h-7 rounded flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low hover:text-light-on-surface dark:hover:text-dark-on-surface">
                <span data-theme-icon class="material-symbols-outlined text-[18px]" aria-hidden="true">dark_mode</span>
              </button>
              <button type="button" data-logout-btn aria-label="Log out" title="Log out" class="w-7 h-7 rounded flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low hover:text-light-error dark:hover:text-dark-error">
                <span class="material-symbols-outlined text-[18px]" aria-hidden="true">logout</span>
              </button>
            </div>
          </div>
        </div>
      </aside>
    `;

    root.insertAdjacentHTML('afterbegin', shellHtml);

    // Append clean workspace footer to <main>
    const mainEl = root.querySelector('main');
    if (mainEl && !mainEl.querySelector('.wizzy-app-footer')) {
      mainEl.classList.add('flex', 'flex-col');
      mainEl.insertAdjacentHTML(
        'beforeend',
        `
          <footer class="wizzy-app-footer mt-auto pt-8">
            <div class="max-w-[1320px] mx-auto pt-4 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col sm:flex-row items-center justify-between gap-2 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <div class="flex items-center gap-2">
                <img src="assets/logo-mark.png" alt="Wizzy AI" class="h-4 w-auto" />
                <span>Wizzy AI · Full-Stack Generative AI Platform</span>
              </div>
              <div class="flex items-center gap-4">
                <a href="tools.html" class="hover:text-light-on-surface dark:hover:text-dark-on-surface">Explore Tools</a>
                <a href="history.html" class="hover:text-light-on-surface dark:hover:text-dark-on-surface">History</a>
                <a href="profile.html" class="hover:text-light-on-surface dark:hover:text-dark-on-surface">Settings</a>
              </div>
            </div>
          </footer>
        `
      );
    }

    // Wire theme toggles & logout buttons inside shell
    applyTheme(localStorage.getItem(THEME_KEY) || 'light');
    root.querySelectorAll('[data-logout-btn]').forEach((btn) => btn.addEventListener('click', logout));

    // Mobile drawer
    const drawer = document.getElementById('mobile-drawer');
    document.getElementById('mobile-drawer-open')?.addEventListener('click', () => drawer?.classList.remove('hidden'));
    document.getElementById('mobile-drawer-close')?.addEventListener('click', () => drawer?.classList.add('hidden'));
    document.getElementById('mobile-drawer-backdrop')?.addEventListener('click', () => drawer?.classList.add('hidden'));

    // Desktop sidebar collapse
    const sidebar = document.getElementById('app-sidebar');
    const collapseBtn = document.getElementById('sidebar-collapse-btn');
    const setCollapsed = (collapsed) => {
      if (!sidebar) return;
      sidebar.classList.toggle('w-60', !collapsed);
      sidebar.classList.toggle('w-16', collapsed);
      sidebar.querySelectorAll('[data-sidebar-label]').forEach((el) => {
        el.classList.toggle('hidden', collapsed);
      });
      localStorage.setItem(SIDEBAR_KEY, collapsed ? '1' : '0');
    };
    if (localStorage.getItem(SIDEBAR_KEY) === '1') setCollapsed(true);
    collapseBtn?.addEventListener('click', () => {
      setCollapsed(!sidebar.classList.contains('w-16'));
    });

    // Live Daily Quota in sidebar
    if (getToken()) {
      apiFetch('/ai/quota')
        .then((q) => {
          const textEl = document.getElementById('sidebarQuotaText');
          const barEl = document.getElementById('sidebarQuotaBar');
          if (textEl) textEl.textContent = `${q.usedToday} / ${q.dailyLimit}`;
          if (barEl) {
            const pct = q.dailyLimit > 0 ? Math.min(100, Math.round((q.usedToday / q.dailyLimit) * 100)) : 0;
            barEl.style.width = `${pct}%`;
          }
        })
        .catch(() => {});
    }

    initCommandPalette(isAdmin);
    initAiProviderSelect(document.getElementById('aiProviderSelect'));
  }

  function initCommandPalette(isAdmin) {
    if (document.getElementById('wizzyCommandPalette')) return;

    const actions = [
      { label: 'Dashboard', group: 'Navigate', icon: 'space_dashboard', run: () => { window.location.href = 'dashboard.html'; } },
      { label: 'AI Chat', group: 'Navigate', icon: 'chat_bubble_outline', run: () => { window.location.href = 'chat.html'; } },
      { label: 'Content Studio (Text Generation)', group: 'Navigate', icon: 'edit_note', run: () => { window.location.href = 'workspace.html?feature=generate'; } },
      { label: 'Code Assistant & Debugger', group: 'Navigate', icon: 'code', run: () => { window.location.href = 'workspace.html?feature=code'; } },
      { label: 'Image Studio (Generate & Vision)', group: 'Navigate', icon: 'image', run: () => { window.location.href = 'image-studio.html'; } },
      { label: 'AI Agents (Workflow Engine)', group: 'Navigate', icon: 'smart_toy', run: () => { window.location.href = 'agent.html'; } },
      { label: 'Data Studio (CSV & Excel Analytics)', group: 'Navigate', icon: 'analytics', run: () => { window.location.href = 'data-studio.html'; } },
      { label: 'Slides Studio (PPTX & PDF Presentations)', group: 'Navigate', icon: 'slideshow', run: () => { window.location.href = 'slides.html'; } },
      { label: 'Workflows & Scheduling (DAG Builder)', group: 'Navigate', icon: 'account_tree', run: () => { window.location.href = 'workflows.html'; } },
      { label: 'Explore AI Tools', group: 'Navigate', icon: 'apps', run: () => { window.location.href = 'tools.html'; } },
      { label: 'Activity History', group: 'Navigate', icon: 'history', run: () => { window.location.href = 'history.html'; } },
      { label: 'Settings & AI Persona', group: 'Navigate', icon: 'settings', run: () => { window.location.href = 'profile.html'; } },
      ...(isAdmin ? [{ label: 'Admin & System Health', group: 'Navigate', icon: 'admin_panel_settings', run: () => { window.location.href = 'admin.html'; } }] : []),
      { label: 'Text Summarization', group: 'Tools', icon: 'summarize', run: () => { window.location.href = 'workspace.html?feature=summarize'; } },
      { label: 'Content Rewriting', group: 'Tools', icon: 'tune', run: () => { window.location.href = 'workspace.html?feature=rewrite'; } },
      { label: 'Grammar Correction', group: 'Tools', icon: 'spellcheck', run: () => { window.location.href = 'workspace.html?feature=grammar'; } },
      { label: 'Question Answering', group: 'Tools', icon: 'help_outline', run: () => { window.location.href = 'workspace.html?feature=ask'; } },
      { label: 'Creative Content', group: 'Tools', icon: 'auto_awesome', run: () => { window.location.href = 'workspace.html?feature=creative'; } },
      {
        label: 'Toggle Dark / Light Theme',
        group: 'Actions',
        icon: 'contrast',
        run: () => {
          const next = document.documentElement.classList.contains('dark') ? 'light' : 'dark';
          applyTheme(next);
          closeCommandPalette();
        },
      },
      { label: 'Log Out', group: 'Actions', icon: 'logout', run: logout },
    ];

    const paletteHtml = `
      <div id="wizzyCommandPalette" role="dialog" aria-modal="true" aria-label="Command Palette" class="hidden fixed inset-0 z-50 bg-black/40 items-start justify-center pt-[12vh] p-4">
        <div class="w-full max-w-lg rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest shadow-lg overflow-hidden">
          <div class="flex items-center gap-2.5 px-3.5 py-2.5 border-b border-light-outline-variant dark:border-dark-outline-variant">
            <span class="material-symbols-outlined text-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant" aria-hidden="true">search</span>
            <input type="text" id="cmdPaletteInput" placeholder="Type a command or studio name..." class="flex-1 bg-transparent border-0 p-0 text-body-md text-light-on-surface dark:text-dark-on-surface focus:ring-0" />
            <kbd class="font-mono text-mono-sm px-1.5 py-0.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant">ESC</kbd>
          </div>
          <div id="cmdPaletteList" class="max-h-80 overflow-y-auto p-1.5 space-y-0.5"></div>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML('beforeend', paletteHtml);

    const overlay = document.getElementById('wizzyCommandPalette');
    const input = document.getElementById('cmdPaletteInput');
    const listEl = document.getElementById('cmdPaletteList');
    let filtered = actions;
    let activeIdx = 0;

    function renderList() {
      const q = (input?.value || '').trim().toLowerCase();
      filtered = actions.filter((a) => !q || a.label.toLowerCase().includes(q) || a.group.toLowerCase().includes(q));
      if (activeIdx >= filtered.length) activeIdx = 0;
      if (filtered.length === 0) {
        listEl.innerHTML = '<div class="px-3 py-6 text-center text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">No matching commands.</div>';
        return;
      }
      listEl.innerHTML = filtered
        .map((a, idx) => {
          const isSel = idx === activeIdx;
          const cls = isSel
            ? 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-primary dark:text-dark-primary'
            : 'text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low';
          return `
            <button type="button" data-cmd-idx="${idx}" class="w-full flex items-center justify-between gap-2 px-3 py-2 rounded text-left text-body-sm transition-colors ${cls}">
              <span class="flex items-center gap-2.5">
                <span class="material-symbols-outlined text-[18px]" aria-hidden="true">${a.icon}</span>
                <span>${escapeHtml(a.label)}</span>
              </span>
              <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">${escapeHtml(a.group)}</span>
            </button>
          `;
        })
        .join('');

      listEl.querySelectorAll('[data-cmd-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const item = filtered[Number(btn.dataset.cmdIdx)];
          if (item) item.run();
        });
      });
    }

    function openCommandPalette() {
      if (!overlay) return;
      overlay.classList.remove('hidden');
      overlay.classList.add('flex');
      if (input) input.value = '';
      activeIdx = 0;
      renderList();
      setTimeout(() => input?.focus(), 20);
    }

    function closeCommandPalette() {
      if (!overlay) return;
      overlay.classList.add('hidden');
      overlay.classList.remove('flex');
    }

    document.getElementById('openCmdPaletteBtn')?.addEventListener('click', openCommandPalette);
    overlay?.addEventListener('click', (e) => {
      if (e.target === overlay) closeCommandPalette();
    });
    input?.addEventListener('input', () => {
      activeIdx = 0;
      renderList();
    });
    input?.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        activeIdx = filtered.length ? (activeIdx + 1) % filtered.length : 0;
        renderList();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        activeIdx = filtered.length ? (activeIdx - 1 + filtered.length) % filtered.length : 0;
        renderList();
      } else if (e.key === 'Enter' && filtered[activeIdx]) {
        e.preventDefault();
        filtered[activeIdx].run();
      } else if (e.key === 'Escape') {
        closeCommandPalette();
      }
    });

    document.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (overlay.classList.contains('hidden')) openCommandPalette();
        else closeCommandPalette();
      } else if (e.key === 'Escape' && !overlay.classList.contains('hidden')) {
        closeCommandPalette();
      }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    applyTheme(localStorage.getItem(THEME_KEY) || 'light');

    // Global theme toggle delegation
    document.addEventListener('click', (e) => {
      const toggleBtn = e.target.closest('[data-theme-toggle]');
      if (toggleBtn) {
        const next = document.documentElement.classList.contains('dark') ? 'light' : 'dark';
        applyTheme(next);
      }
    });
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
      btn.innerHTML = '<span class="material-symbols-outlined text-[13px]" aria-hidden="true">check</span>Copied';
      showToast('Code copied to clipboard!');
      setTimeout(() => {
        btn.innerHTML = prevHtml;
      }, 1500);
    } catch {
      showToast('Could not access clipboard.', 'warning');
    }
  });

  function initAiProviderSelect(selectEl) {
    if (!selectEl) return;
    if (!selectEl.options.length) {
      selectEl.innerHTML = `
        <option value="auto">Auto (Default)</option>
        <option value="gemini">Google Gemini (Free)</option>
        <option value="groq">Groq (Free Llama 3.3)</option>
        <option value="openrouter">OpenRouter (Free Models)</option>
        <option value="ollama">Ollama (Local Free)</option>
      `;
    }
    selectEl.value = localStorage.getItem('wizzy_ai_provider') || 'auto';
    selectEl.addEventListener('change', () => {
      localStorage.setItem('wizzy_ai_provider', selectEl.value);
    });
    apiFetch('/ai/providers')
      .then((data) => {
        const map = new Map((data.providers || []).map((p) => [p.id, p]));
        Array.from(selectEl.options).forEach((opt) => {
          const info = map.get(opt.value);
          if (info) opt.textContent = `${info.label}${info.configured ? ' ✓' : ''}`;
        });
      })
      .catch(() => {});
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
    initAiProviderSelect,
    escapeHtml,
    renderMarkdown,
    formatDate,
    showAlert,
    clearAlert,
    showToast,
    openModal,
    closeModal,
    applyTheme,
    initAppShell,
  };
})(window);
