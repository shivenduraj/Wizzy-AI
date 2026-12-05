/**
 * Wizzy AI - Shared Voice AI Helper (Browser-native Web Speech API: STT & TTS)
 * Zero external API keys or paid dependencies. Never records automatically.
 */
(function (window) {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition || null;

  function attachVoiceInput(buttonEl, inputEl, opts = {}) {
    if (!buttonEl || !inputEl) return;
    const { maxLength = 5000, onUpdate } = opts;
    const { showToast } = window.Wizzy || {};

    if (!SpeechRecognition) {
      buttonEl.title = 'Voice input is not supported in this browser';
      buttonEl.addEventListener('click', () => {
        showToast?.('Voice input requires Chrome, Edge, or Safari with SpeechRecognition support.', 'warning');
      });
      return;
    }

    let recognition = null;
    let isListening = false;

    const setListeningUi = (active) => {
      isListening = active;
      buttonEl.setAttribute('aria-pressed', active ? 'true' : 'false');
      buttonEl.classList.toggle('border-rose-500', active);
      buttonEl.classList.toggle('text-rose-600', active);
      buttonEl.classList.toggle('dark:text-rose-400', active);
      buttonEl.innerHTML = `<span class="material-symbols-outlined text-[18px]" aria-hidden="true">${active ? 'stop' : 'mic'}</span>`;
    };

    buttonEl.addEventListener('click', () => {
      if (isListening && recognition) {
        recognition.stop();
        return;
      }

      try {
        recognition = new SpeechRecognition();
        recognition.continuous = false;
        recognition.interimResults = true;
        recognition.lang = navigator.language || 'en-US';

        const baseText = (inputEl.value || '').trim();

        recognition.onstart = () => {
          setListeningUi(true);
          showToast?.('Listening... click the microphone again to stop.');
        };

        recognition.onresult = (event) => {
          const transcript = Array.from(event.results)
            .map((r) => r[0]?.transcript || '')
            .join(' ')
            .trim();
          if (transcript) {
            inputEl.value = (baseText ? `${baseText} ${transcript}` : transcript).slice(0, maxLength);
            onUpdate?.(inputEl.value);
          }
        };

        recognition.onerror = (event) => {
          const code = event?.error || 'unknown';
          if (code === 'not-allowed' || code === 'service-not-allowed') {
            showToast?.('Microphone permission denied. Allow microphone access in browser settings.', 'warning');
          } else if (code === 'no-speech') {
            showToast?.('No speech detected. Please try again.', 'warning');
          } else if (code !== 'aborted') {
            showToast?.(`Voice input error: ${code}`, 'warning');
          }
          setListeningUi(false);
        };

        recognition.onend = () => {
          setListeningUi(false);
        };

        recognition.start();
      } catch (err) {
        setListeningUi(false);
        showToast?.(err.message || 'Could not start voice input.', 'warning');
      }
    });
  }

  function attachReadAloud(buttonEl, getTextFn) {
    if (!buttonEl || typeof getTextFn !== 'function') return;
    const { showToast } = window.Wizzy || {};

    if (!window.speechSynthesis) {
      buttonEl.title = 'Text-to-Speech is not supported in this browser';
      buttonEl.addEventListener('click', () => {
        showToast?.('Read-aloud is not supported in this browser.', 'warning');
      });
      return;
    }

    let isSpeaking = false;

    const setSpeakingUi = (active) => {
      isSpeaking = active;
      buttonEl.setAttribute('aria-pressed', active ? 'true' : 'false');
      buttonEl.innerHTML = `<span class="material-symbols-outlined text-[16px]" aria-hidden="true">${active ? 'stop_circle' : 'volume_up'}</span>`;
    };

    buttonEl.addEventListener('click', () => {
      if (isSpeaking) {
        window.speechSynthesis.cancel();
        setSpeakingUi(false);
        return;
      }

      const raw = String(getTextFn() || '').trim();
      if (!raw) return;

      const plainText = raw
        .replace(/```[\s\S]*?```/g, ' Code block omitted. ')
        .replace(/[#*`>_~[\]()]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(plainText);
      utterance.onend = () => setSpeakingUi(false);
      utterance.onerror = () => setSpeakingUi(false);

      setSpeakingUi(true);
      window.speechSynthesis.speak(utterance);
    });

    window.addEventListener('beforeunload', () => {
      if (isSpeaking) window.speechSynthesis.cancel();
    });
  }

  window.WizzyVoice = {
    isSpeechInputSupported: Boolean(SpeechRecognition),
    isSpeechOutputSupported: Boolean(window.speechSynthesis),
    attachVoiceInput,
    attachReadAloud,
  };
})(window);
