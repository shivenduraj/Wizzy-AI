/**
 * Wizzy AI - Image Studio (Text-to-Image Generation & Gallery)
 */
document.addEventListener('DOMContentLoaded', () => {
  const { requireAuth, apiFetch, escapeHtml, formatDate, showAlert, clearAlert, showToast } = window.Wizzy;
  if (!requireAuth()) return;

  // Tab switching (Generate vs Vision Analyze)
  const tabGenerate = document.getElementById('tabGenerateBtn');
  const tabAnalyze = document.getElementById('tabAnalyzeBtn');
  const panelGenerate = document.getElementById('panelGenerate');
  const panelAnalyze = document.getElementById('panelAnalyze');

  function switchStudioTab(mode) {
    const isGen = mode === 'generate';
    panelGenerate?.classList.toggle('d-none', !isGen);
    panelAnalyze?.classList.toggle('d-none', isGen);
    if (tabGenerate && tabAnalyze) {
      tabGenerate.className = isGen
        ? 'px-3.5 py-1.5 rounded text-label-md bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
        : 'px-3.5 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant text-label-md text-light-on-surface dark:text-dark-on-surface';
      tabAnalyze.className = !isGen
        ? 'px-3.5 py-1.5 rounded text-label-md bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
        : 'px-3.5 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant text-label-md text-light-on-surface dark:text-dark-on-surface';
    }
  }

  tabGenerate?.addEventListener('click', () => switchStudioTab('generate'));
  tabAnalyze?.addEventListener('click', () => switchStudioTab('analyze'));

  const form = document.getElementById('imageGenForm');
  const promptEl = document.getElementById('imgPrompt');
  const enhanceBtn = document.getElementById('imgEnhanceBtn');
  const styleEl = document.getElementById('imgStyle');
  const ratioEl = document.getElementById('imgAspectRatio');
  const qualityEl = document.getElementById('imgQuality');
  const countEl = document.getElementById('imgCount');
  const generateBtn = document.getElementById('generateImagesBtn');
  const galleryEl = document.getElementById('imageGallery');
  const statusEl = document.getElementById('imageGenStatus');

  let galleryImages = [];

  async function loadGallery() {
    if (!galleryEl) return;
    try {
      const data = await apiFetch('/images');
      galleryImages = data.images || [];
      renderGallery();
    } catch (err) {
      showAlert('imageStudioAlert', err.message || 'Failed to load image gallery.');
    }
  }

  function renderGallery() {
    if (!galleryEl) return;
    if (galleryImages.length === 0) {
      galleryEl.innerHTML = `
        <div class="sm:col-span-2 p-10 rounded-lg border border-dashed border-light-outline-variant dark:border-dark-outline-variant text-center text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          <span class="material-symbols-outlined text-[32px] block mb-2 opacity-50" aria-hidden="true">image</span>
          No generated images yet. Enter a prompt and click Generate Images.
        </div>
      `;
      return;
    }

    galleryEl.innerHTML = galleryImages
      .map(
        (img) => `
        <div class="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest overflow-hidden flex flex-col">
          <div class="bg-light-surface dark:bg-dark-surface flex items-center justify-center p-2 border-b border-light-outline-variant dark:border-dark-outline-variant">
            <img src="${escapeHtml(img.imageDataUrl)}" alt="${escapeHtml(img.prompt)}" class="w-full max-h-72 object-contain rounded" loading="lazy" />
          </div>
          <div class="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
            <div>
              <div class="flex flex-wrap items-center justify-between gap-1.5 mb-1.5">
                <div class="flex flex-wrap gap-1">
                  <span class="px-2 py-0.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-label-sm">${escapeHtml(img.style)}</span>
                  <span class="px-2 py-0.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-sm">${escapeHtml(img.aspectRatio)}</span>
                  <span class="px-2 py-0.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-sm uppercase">${escapeHtml(img.quality)}</span>
                </div>
                <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">${formatDate(img.createdAt)}</span>
              </div>
              <p class="text-body-sm text-light-on-surface dark:text-dark-on-surface line-clamp-2" title="${escapeHtml(img.prompt)}">${escapeHtml(img.prompt)}</p>
            </div>
            <div class="flex flex-wrap items-center justify-end gap-1.5 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
              <a href="${escapeHtml(img.imageDataUrl)}" download="wizzy-image-${escapeHtml(img._id)}.jpg" class="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant text-label-md hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low">
                <span class="material-symbols-outlined text-[15px]" aria-hidden="true">download</span>Download
              </a>
              <button type="button" class="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant text-label-md text-light-primary dark:text-dark-primary hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low img-variation-btn" data-id="${escapeHtml(img._id)}">
                <span class="material-symbols-outlined text-[15px]" aria-hidden="true">auto_awesome</span>Variation
              </button>
              <button type="button" class="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant text-label-md text-light-error dark:text-dark-error hover:bg-light-error-container dark:hover:bg-dark-error-container img-delete-btn" data-id="${escapeHtml(img._id)}">
                <span class="material-symbols-outlined text-[15px]" aria-hidden="true">delete</span>
              </button>
            </div>
          </div>
        </div>
      `
      )
      .join('');

    galleryEl.querySelectorAll('.img-variation-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = galleryImages.find((g) => g._id === btn.dataset.id);
        if (!item) return;
        if (promptEl) promptEl.value = item.prompt;
        if (styleEl) styleEl.value = item.style;
        if (ratioEl) ratioEl.value = item.aspectRatio;
        if (qualityEl) qualityEl.value = item.quality;
        form?.dispatchEvent(new Event('submit', { cancelable: true }));
      });
    });

    galleryEl.querySelectorAll('.img-delete-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await apiFetch(`/images/${btn.dataset.id}`, { method: 'DELETE' });
          galleryImages = galleryImages.filter((g) => g._id !== btn.dataset.id);
          renderGallery();
          showToast('Image deleted from gallery.');
        } catch (err) {
          showAlert('imageStudioAlert', err.message || 'Failed to delete image.');
        }
      });
    });
  }

  enhanceBtn?.addEventListener('click', async () => {
    clearAlert('imageStudioAlert');
    const text = (promptEl?.value || '').trim();
    if (!text) return showAlert('imageStudioAlert', 'Enter a short prompt first to enhance it.');
    enhanceBtn.disabled = true;
    try {
      const data = await apiFetch('/ai/enhance-prompt', {
        method: 'POST',
        body: JSON.stringify({ text: `Image generation prompt: ${text}` }),
      });
      if (data.enhancedPrompt && promptEl) {
        promptEl.value = data.enhancedPrompt.slice(0, 2000);
        showToast('Image prompt enhanced!');
      }
    } catch (err) {
      showAlert('imageStudioAlert', err.message || 'Failed to enhance prompt.');
    } finally {
      enhanceBtn.disabled = false;
    }
  });

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAlert('imageStudioAlert');
    const prompt = (promptEl?.value || '').trim();
    if (!prompt) return showAlert('imageStudioAlert', 'Please describe the image you want to generate.');

    if (generateBtn) {
      generateBtn.disabled = true;
      generateBtn.innerHTML = '<span class="material-symbols-outlined text-[18px] animate-spin" aria-hidden="true">progress_activity</span>Generating...';
    }
    if (statusEl) statusEl.textContent = 'Generating AI image(s)... this may take a few seconds.';

    try {
      const data = await apiFetch('/images/generate', {
        method: 'POST',
        body: JSON.stringify({
          prompt,
          style: styleEl?.value || 'realistic',
          aspectRatio: ratioEl?.value || '1:1',
          quality: qualityEl?.value || 'standard',
          count: Number(countEl?.value || 1),
        }),
      });
      const created = data.images || [];
      galleryImages = [...created, ...galleryImages];
      renderGallery();
      if (statusEl) statusEl.textContent = `Generated ${created.length} image(s) and saved to your gallery.`;
      showToast(data.message || 'Image generated!');
    } catch (err) {
      if (statusEl) statusEl.textContent = 'Generation failed. Adjust prompt or retry.';
      showAlert('imageStudioAlert', err.message || 'Image generation failed.');
    } finally {
      if (generateBtn) {
        generateBtn.disabled = false;
        generateBtn.innerHTML = '<span class="material-symbols-outlined text-[18px]" aria-hidden="true">auto_awesome</span>Generate Images';
      }
    }
  });

  loadGallery();
});
