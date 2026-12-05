/**
 * Wizzy AI - Slides Studio (AI Presentation Generator + Editable Preview + PPTX & PDF Export)
 */
document.addEventListener('DOMContentLoaded', () => {
  const { requireAuth, apiFetch, escapeHtml, formatDate, showAlert, clearAlert, showToast } = window.Wizzy;
  if (!requireAuth()) return;

  const form = document.getElementById('slidesGenForm');
  const topicInput = document.getElementById('slideTopicInput');
  const countSelect = document.getElementById('slideCountSelect');
  const themeSelect = document.getElementById('slideThemeSelect');
  const docInput = document.getElementById('slideDocInput');
  const genBtn = document.getElementById('generateSlidesBtn');

  const saveBtn = document.getElementById('saveSlidesBtn');
  const exportPptxBtn = document.getElementById('exportPptxBtn');
  const exportPdfBtn = document.getElementById('exportSlidesPdfBtn');

  const emptyState = document.getElementById('slidesEmptyState');
  const deckHeader = document.getElementById('slidesDeckHeader');
  const deckTitleInput = document.getElementById('deckTitleInput');
  const previewGrid = document.getElementById('slidesPreviewGrid');
  const savedList = document.getElementById('savedDecksList');

  let documentContext = '';
  let activeDeck = null;

  const THEMES = {
    'clean-blue': { bg: 'F8FAFC', cardCls: 'bg-white text-slate-900 border-blue-200', accent: '1D4ED8', text: '0F172A' },
    'slate-dark': { bg: '0F172A', cardCls: 'bg-slate-900 text-slate-100 border-slate-700', accent: '60A5FA', text: 'F1F5F9' },
    'emerald-minimal': { bg: 'ECFDF5', cardCls: 'bg-emerald-50 text-slate-900 border-emerald-200', accent: '059669', text: '064E3B' },
  };

  docInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) { documentContext = ''; return; }
    try {
      if (file.name.toLowerCase().endsWith('.pdf') && window.pdfjsLib) {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc =
          'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        const buf = await file.arrayBuffer();
        const pdf = await window.pdfjsLib.getDocument({ data: buf }).promise;
        let txt = '';
        for (let i = 1; i <= Math.min(pdf.numPages, 12); i += 1) {
          const page = await pdf.getPage(i);
          const content = await page.getTextContent();
          txt += content.items.map((it) => it.str).join(' ') + '\n';
        }
        documentContext = txt.trim().slice(0, 5000);
      } else {
        documentContext = (await file.text()).trim().slice(0, 5000);
      }
      showToast(`Attached ${file.name}`);
    } catch (err) {
      showAlert('slidesAlert', err.message || 'Failed to read document.');
    }
  });

  function renderActiveDeck() {
    if (!activeDeck) {
      emptyState?.classList.remove('d-none');
      deckHeader?.classList.add('d-none');
      previewGrid.innerHTML = '';
      saveBtn.disabled = true;
      exportPptxBtn.disabled = true;
      exportPdfBtn.disabled = true;
      return;
    }

    emptyState?.classList.add('d-none');
    deckHeader?.classList.remove('d-none');
    deckTitleInput.value = activeDeck.title || '';
    themeSelect.value = activeDeck.theme || 'clean-blue';
    saveBtn.disabled = false;
    exportPptxBtn.disabled = false;
    exportPdfBtn.disabled = false;

    const themeCfg = THEMES[activeDeck.theme] || THEMES['clean-blue'];
    previewGrid.innerHTML = (activeDeck.slides || [])
      .map(
        (slide, idx) => `
          <div class="slide-card p-5 rounded-lg border ${themeCfg.cardCls} space-y-3 shadow-sm" data-slide-idx="${idx}">
            <div class="flex items-center justify-between gap-2">
              <span class="font-mono text-mono-sm opacity-70">SLIDE ${idx + 1}</span>
            </div>
            <input type="text" data-slide-title="${idx}" value="${escapeHtml(slide.title)}" class="w-full px-2.5 py-1.5 rounded border border-current/20 bg-transparent font-headline text-title-lg" />
            <div>
              <label class="block text-[11px] uppercase tracking-wider opacity-70 mb-1">Bullet points (one per line)</label>
              <textarea data-slide-bullets="${idx}" rows="4" class="w-full p-2.5 rounded border border-current/20 bg-transparent text-body-sm">${escapeHtml((slide.bullets || []).join('\n'))}</textarea>
            </div>
            <div>
              <label class="block text-[11px] uppercase tracking-wider opacity-70 mb-1">Speaker notes</label>
              <textarea data-slide-notes="${idx}" rows="2" class="w-full p-2 rounded border border-current/20 bg-transparent text-label-sm opacity-90">${escapeHtml(slide.speakerNotes || '')}</textarea>
            </div>
          </div>
        `
      )
      .join('');
  }

  function collectEditedSlides() {
    if (!activeDeck) return null;
    const slides = (activeDeck.slides || []).map((_, idx) => {
      const title = document.querySelector(`[data-slide-title="${idx}"]`)?.value?.trim() || `Slide ${idx + 1}`;
      const rawBullets = document.querySelector(`[data-slide-bullets="${idx}"]`)?.value || '';
      const bullets = rawBullets.split('\n').map((b) => b.trim()).filter(Boolean);
      const speakerNotes = document.querySelector(`[data-slide-notes="${idx}"]`)?.value?.trim() || '';
      return { title, bullets, speakerNotes };
    });
    return {
      title: (deckTitleInput?.value || activeDeck.title || 'Presentation').trim(),
      theme: themeSelect?.value || activeDeck.theme || 'clean-blue',
      slides,
    };
  }

  themeSelect?.addEventListener('change', () => {
    if (!activeDeck) return;
    const edited = collectEditedSlides();
    activeDeck = { ...activeDeck, ...edited, theme: themeSelect.value };
    renderActiveDeck();
  });

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAlert('slidesAlert');
    const topic = (topicInput?.value || '').trim();
    if (!topic) return showAlert('slidesAlert', 'Please enter a presentation topic.');

    genBtn.disabled = true;
    const orig = genBtn.innerHTML;
    genBtn.innerHTML = '<span class="spinner-border spinner-border-sm"></span> Generating Slides...';
    try {
      const data = await apiFetch('/presentations/generate', {
        method: 'POST',
        body: JSON.stringify({
          topic,
          slideCount: Number(countSelect?.value) || 6,
          theme: themeSelect?.value || 'clean-blue',
          documentContext,
        }),
      });
      activeDeck = data.presentation;
      renderActiveDeck();
      await loadSavedDecks();
      showToast('Presentation generated!');
    } catch (err) {
      showAlert('slidesAlert', err.message || 'Failed to generate presentation.');
    } finally {
      genBtn.disabled = false;
      genBtn.innerHTML = orig;
    }
  });

  saveBtn?.addEventListener('click', async () => {
    if (!activeDeck) return;
    const payload = collectEditedSlides();
    try {
      const data = await apiFetch(`/presentations/${encodeURIComponent(activeDeck._id)}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      activeDeck = data.presentation;
      await loadSavedDecks();
      showToast('Presentation saved!');
    } catch (err) {
      showAlert('slidesAlert', err.message || 'Failed to save edits.');
    }
  });

  exportPptxBtn?.addEventListener('click', async () => {
    if (!activeDeck) return;
    if (typeof window.PptxGenJS === 'undefined') {
      return showAlert('slidesAlert', 'PPTX library failed to load.');
    }
    const edited = collectEditedSlides();
    const themeCfg = THEMES[edited.theme] || THEMES['clean-blue'];
    const pptx = new window.PptxGenJS();
    pptx.title = edited.title;

    // Cover slide
    const cover = pptx.addSlide();
    cover.background = { color: themeCfg.bg };
    cover.addText(edited.title, {
      x: 0.8, y: 2.0, w: 8.4, h: 1.4,
      fontSize: 32, bold: true, color: themeCfg.accent,
    });
    cover.addText('Generated by Wizzy AI Slides Studio', {
      x: 0.8, y: 3.5, w: 8.4, h: 0.5,
      fontSize: 14, color: themeCfg.text,
    });

    for (const s of edited.slides) {
      const slide = pptx.addSlide();
      slide.background = { color: themeCfg.bg };
      slide.addText(s.title, {
        x: 0.7, y: 0.5, w: 8.6, h: 0.8,
        fontSize: 24, bold: true, color: themeCfg.accent,
      });
      if (s.bullets.length) {
        slide.addText(
          s.bullets.map((b) => ({ text: b, options: { bullet: true, breakLine: true } })),
          { x: 0.7, y: 1.5, w: 8.6, h: 3.6, fontSize: 16, color: themeCfg.text, valign: 'top' }
        );
      }
      if (s.speakerNotes) slide.addNotes(s.speakerNotes);
    }

    const filename = `${edited.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'wizzy-deck'}.pptx`;
    await pptx.writeFile({ fileName: filename });
    showToast('PPTX exported!');
  });

  exportPdfBtn?.addEventListener('click', () => {
    if (!activeDeck) return;
    window.print();
  });

  async function loadSavedDecks() {
    if (!savedList) return;
    try {
      const data = await apiFetch('/presentations');
      const list = data.presentations || [];
      if (!list.length) {
        savedList.innerHTML = '<p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">No saved decks yet.</p>';
        return;
      }
      savedList.innerHTML = list
        .map(
          (d) => `
            <div class="p-2.5 rounded border border-light-outline-variant dark:border-dark-outline-variant flex items-start justify-between gap-2">
              <button type="button" data-load-deck="${escapeHtml(d._id)}" class="flex-1 text-left min-w-0">
                <p class="text-body-sm font-medium truncate">${escapeHtml(d.title)}</p>
                <p class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">${(d.slides || []).length} slides • ${formatDate(d.updatedAt || d.createdAt)}</p>
              </button>
              <button type="button" data-del-deck="${escapeHtml(d._id)}" class="p-1 text-light-on-surface-variant hover:text-rose-500" title="Delete">
                <span class="material-symbols-outlined text-[16px]" aria-hidden="true">delete</span>
              </button>
            </div>
          `
        )
        .join('');
    } catch (err) {
      savedList.innerHTML = `<p class="text-body-sm text-rose-500">${escapeHtml(err.message || 'Failed to load.')}</p>`;
    }
  }

  savedList?.addEventListener('click', async (e) => {
    const loadBtn = e.target.closest('[data-load-deck]');
    if (loadBtn) {
      const data = await apiFetch('/presentations');
      const found = (data.presentations || []).find((d) => d._id === loadBtn.dataset.loadDeck);
      if (found) {
        activeDeck = found;
        renderActiveDeck();
      }
      return;
    }
    const delBtn = e.target.closest('[data-del-deck]');
    if (delBtn) {
      const id = delBtn.dataset.delDeck;
      await apiFetch(`/presentations/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (activeDeck && activeDeck._id === id) {
        activeDeck = null;
        renderActiveDeck();
      }
      await loadSavedDecks();
      showToast('Presentation deleted.');
    }
  });

  loadSavedDecks();
});
