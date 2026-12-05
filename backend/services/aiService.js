/**
 * Generative AI Service
 * Supports Google Gemini API (default) and OpenAI API via native fetch with timeout handling.
 */

const { AsyncLocalStorage } = require('async_hooks');

const AI_TIMEOUT_MS = 15000;
const aiRequestContext = new AsyncLocalStorage();

function runWithAiContext(ctx, fn) {
  return aiRequestContext.run(ctx || {}, fn);
}

function redactSecrets(text) {
  return String(text || '').replace(
    /\b(AIza[0-9A-Za-z\-_]{20,}|sk-[0-9A-Za-z\-_]{20,}|gsk_[0-9A-Za-z\-_]{20,}|ghp_[0-9A-Za-z]{20,})\b/g,
    '[REDACTED_KEY]'
  );
}

function getEffectiveOptions(options = {}) {
  const store = aiRequestContext.getStore() || {};
  return {
    ...options,
    provider: options.provider || store.provider || '',
    apiKeyOverride: options.apiKeyOverride || store.apiKeyOverride || '',
  };
}

function getFreeFallbackProviders(excludeProvider) {
  const fallbacks = [];
  if (excludeProvider !== 'groq' && process.env.GROQ_API_KEY) fallbacks.push('groq');
  if (excludeProvider !== 'openrouter' && process.env.OPENROUTER_API_KEY) fallbacks.push('openrouter');
  if (excludeProvider !== 'ollama' && process.env.OLLAMA_BASE_URL) fallbacks.push('ollama');
  return fallbacks;
}

function buildPrompt(feature, text, options = {}) {
  let basePrompt;
  switch (feature) {
    case 'AI Text Generation':
      basePrompt = `Generate well-structured, clear, and helpful content based on the following instructions:\n\n${text}`;
      break;
    case 'Text Summarization':
      basePrompt = `Summarize the following text into a concise, accurate summary highlighting the key points:\n\n${text}`;
      break;
    case 'Content Rewriting': {
      const tone = options.tone || 'Professional';
      basePrompt = `Rewrite the following text in a ${tone} tone while preserving its original meaning:\n\n${text}`;
      break;
    }
    case 'Grammar Correction':
      basePrompt = `Correct all grammar, spelling, and punctuation errors in the following text. Return the corrected text clearly:\n\n${text}`;
      break;
    case 'Question Answering':
      basePrompt = `Provide a clear, accurate, and well-explained answer to the following question:\n\n${text}`;
      break;
    case 'Creative Content Generation':
      basePrompt = `Generate creative, engaging, and original content based on the following prompt:\n\n${text}`;
      break;
    case 'Code Assistant': {
      const langNote =
        options.codeLanguage && options.codeLanguage !== 'Auto'
          ? ` Use ${options.codeLanguage} as the target programming language.`
          : '';
      const taskMap = {
        generate: 'Write clean, well-structured, production-ready code.',
        explain: 'Explain how the code works step by step, including time/space complexity and key edge cases.',
        debug: 'Identify the root cause of any bugs, explain why they happen, and provide the complete fixed code.',
        review: 'Perform a senior-engineer code review covering correctness, security, edge cases, and maintainability, then suggest improvements.',
        tests: 'Write comprehensive unit tests covering normal cases, edge cases, and error paths.',
      };
      const taskNote = taskMap[options.codeTask] || taskMap.generate;
      basePrompt = `You are an expert software engineer. ${taskNote} Use fenced code blocks (\`\`\`) for any code.${langNote}\n\n${text}`;
      break;
    }
    default:
      basePrompt = text;
  }

  const extras = [];
  if (options.length === 'short') {
    extras.push('Keep the response brief and concise (around 2-4 sentences or a few short bullet points).');
  } else if (options.length === 'detailed') {
    extras.push('Provide a thorough, well-structured response (around 4-6 clear, complete sections).');
  }

  if (options.language && options.language !== 'Default' && options.language !== 'English') {
    extras.push(`Write the entire response in ${options.language}.`);
  }

  const withExtras = extras.length > 0 ? `${basePrompt}\n\nAdditional requirements: ${extras.join(' ')}` : basePrompt;
  if (options.customInstructions && typeof options.customInstructions === 'string' && options.customInstructions.trim()) {
    return `User's custom AI persona / instructions: ${options.customInstructions.trim()}\n\n${withExtras}`;
  }
  return withExtras;
}

async function callGeminiOnce(prompt, model, apiKey) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 4096,
        },
      }),
      signal: controller.signal,
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const apiMsg = data?.error?.message || `Gemini API returned status ${response.status}`;
      const err = new Error(`AI provider error: ${apiMsg}`);
      err.statusCode = response.status >= 500 ? 502 : 400;
      err.upstreamStatus = response.status;
      throw err;
    }

    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text || typeof text !== 'string') {
      const err = new Error('AI provider returned an empty or invalid response.');
      err.statusCode = 502;
      throw err;
    }

    return redactSecrets(text.trim());
  } catch (err) {
    if (err.name === 'AbortError') {
      const timeoutErr = new Error('AI request timed out. Please try again.');
      timeoutErr.statusCode = 504;
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

async function callGemini(prompt, apiKeyOverride = '') {
  const apiKey = apiKeyOverride || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error('GEMINI_API_KEY is not configured. Add it in .env or Settings → AI Provider.');
    err.statusCode = 503;
    throw err;
  }

  const primaryModel = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const candidates =
    process.env.NODE_ENV === 'test'
      ? [primaryModel]
      : [...new Set([primaryModel, 'gemini-flash-lite-latest', 'gemini-3.8-flash', 'gemini-3.7-flash'])];

  let lastError;
  for (let i = 0; i < candidates.length; i += 1) {
    try {
      return await callGeminiOnce(prompt, candidates[i], apiKey);
    } catch (err) {
      lastError = err;
      const isRetryable =
        err.upstreamStatus === 503 ||
        err.upstreamStatus === 429 ||
        err.upstreamStatus === 404 ||
        err.statusCode === 504;
      if (!isRetryable || i === candidates.length - 1) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
  }
  throw lastError;
}

function getConfiguredProviders() {
  return [
    {
      id: 'gemini',
      label: 'Google Gemini (Free)',
      configured: Boolean(process.env.GEMINI_API_KEY),
      model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
      requiresKey: true,
    },
    {
      id: 'groq',
      label: 'Groq (Free Llama 3.3)',
      configured: Boolean(process.env.GROQ_API_KEY),
      model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
      requiresKey: true,
    },
    {
      id: 'openrouter',
      label: 'OpenRouter (Free Models)',
      configured: Boolean(process.env.OPENROUTER_API_KEY),
      model: process.env.OPENROUTER_MODEL || 'meta-llama/llama-3.3-70b-instruct:free',
      requiresKey: true,
    },
    {
      id: 'ollama',
      label: 'Ollama (Local Free)',
      configured: Boolean(process.env.OLLAMA_BASE_URL),
      model: process.env.OLLAMA_MODEL || 'llama3.2',
      requiresKey: false,
    },
    {
      id: 'openai',
      label: 'OpenAI',
      configured: Boolean(process.env.OPENAI_API_KEY),
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      requiresKey: true,
    },
  ];
}

function resolveProvider(requested) {
  const valid = ['gemini', 'groq', 'openrouter', 'ollama', 'openai'];
  const clean = String(requested || '').trim().toLowerCase();
  if (valid.includes(clean)) return clean;
  return (process.env.AI_PROVIDER || 'gemini').toLowerCase();
}

function getProviderConfig(provider, apiKeyOverride = '') {
  const cleanKey = typeof apiKeyOverride === 'string' ? apiKeyOverride.trim() : '';
  switch (provider) {
    case 'groq':
      return {
        endpoint: 'https://api.groq.com/openai/v1/chat/completions',
        apiKey: cleanKey || process.env.GROQ_API_KEY,
        model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
        label: 'Groq',
        requiresKey: true,
      };
    case 'openrouter':
      return {
        endpoint: 'https://openrouter.ai/api/v1/chat/completions',
        apiKey: cleanKey || process.env.OPENROUTER_API_KEY,
        model: process.env.OPENROUTER_MODEL || 'meta-llama/llama-3.3-70b-instruct:free',
        label: 'OpenRouter',
        requiresKey: true,
        extraHeaders: { 'HTTP-Referer': process.env.FRONTEND_URL || 'http://localhost:5501', 'X-Title': 'Wizzy AI' },
      };
    case 'ollama':
      return {
        endpoint: `${(process.env.OLLAMA_BASE_URL || 'http://localhost:11434').replace(/\/+$/, '')}/v1/chat/completions`,
        apiKey: cleanKey || 'ollama',
        model: process.env.OLLAMA_MODEL || 'llama3.2',
        label: 'Ollama',
        requiresKey: false,
      };
    case 'openai':
    default:
      return {
        endpoint: 'https://api.openai.com/v1/chat/completions',
        apiKey: cleanKey || process.env.OPENAI_API_KEY,
        model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
        label: 'OpenAI',
        requiresKey: true,
      };
  }
}

async function callOpenAICompatible(messages, provider, apiKeyOverride = '') {
  const cfg = getProviderConfig(provider, apiKeyOverride);
  if (cfg.requiresKey && !cfg.apiKey) {
    const err = new Error(`${cfg.label} API key is not configured. Add it in .env or Settings → AI Provider.`);
    err.statusCode = 503;
    throw err;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

  try {
    const response = await fetch(cfg.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
        ...(cfg.extraHeaders || {}),
      },
      body: JSON.stringify({
        model: cfg.model,
        messages,
        temperature: 0.7,
        max_tokens: 2048,
      }),
      signal: controller.signal,
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const apiMsg = data?.error?.message || `${cfg.label} returned status ${response.status}`;
      const err = new Error(`AI provider error: ${apiMsg}`);
      err.statusCode = response.status >= 500 ? 502 : 400;
      throw err;
    }

    const text = data?.choices?.[0]?.message?.content;
    if (!text || typeof text !== 'string') {
      const err = new Error('AI provider returned an empty or invalid response.');
      err.statusCode = 502;
      throw err;
    }
    return redactSecrets(text.trim());
  } catch (err) {
    if (err.name === 'AbortError') {
      const timeoutErr = new Error('AI request timed out. Please try again.');
      timeoutErr.statusCode = 504;
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

async function callOpenAI(prompt, apiKeyOverride = '') {
  return callOpenAICompatible(
    [
      { role: 'system', content: 'You are Wizzy AI, a helpful and concise assistant.' },
      { role: 'user', content: prompt },
    ],
    'openai',
    apiKeyOverride
  );
}

async function generateAIResponse(feature, userInput, options = {}) {
  const eff = getEffectiveOptions(options);
  const prompt = buildPrompt(feature, userInput, eff);
  const provider = resolveProvider(eff.provider);

  if (provider !== 'gemini') {
    return callOpenAICompatible(
      [
        { role: 'system', content: 'You are Wizzy AI, a helpful and concise assistant.' },
        { role: 'user', content: prompt },
      ],
      provider,
      eff.apiKeyOverride
    );
  }

  try {
    return await callGemini(prompt, eff.apiKeyOverride);
  } catch (err) {
    const isExplicitGemini = String(eff.provider || '').toLowerCase() === 'gemini';
    const isRetryable = err.upstreamStatus === 429 || err.upstreamStatus === 503 || err.statusCode === 503 || err.statusCode === 504;
    if (!isExplicitGemini && isRetryable) {
      for (const fb of getFreeFallbackProviders('gemini')) {
        try {
          return await callOpenAICompatible(
            [
              { role: 'system', content: 'You are Wizzy AI, a helpful and concise assistant.' },
              { role: 'user', content: prompt },
            ],
            fb,
            ''
          );
        } catch {
          // Try next configured free provider
        }
      }
    }
    throw err;
  }
}

async function streamGeminiOnce(contentsOrPrompt, model, apiKey, onChunk, systemInstruction = null) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

  const contents = Array.isArray(contentsOrPrompt)
    ? contentsOrPrompt
    : [{ parts: [{ text: contentsOrPrompt }] }];

  const body = {
    contents,
    generationConfig: {
      temperature: 0.7,
      maxOutputTokens: 2048,
    },
  };
  if (systemInstruction) {
    body.systemInstruction = { parts: [{ text: systemInstruction }] };
  }

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      const apiMsg = data?.error?.message || `Gemini API returned status ${response.status}`;
      const err = new Error(`AI provider error: ${apiMsg}`);
      err.statusCode = response.status >= 500 ? 502 : 400;
      err.upstreamStatus = response.status;
      throw err;
    }

    if (!response.body || typeof response.body.getReader !== 'function') {
      const err = new Error('Streaming response body not available.');
      err.statusCode = 502;
      throw err;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let fullText = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const jsonStr = trimmed.slice(5).trim();
        if (!jsonStr || jsonStr === '[DONE]') continue;

        try {
          const parsed = JSON.parse(jsonStr);
          const chunk = parsed?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (chunk) {
            fullText += chunk;
            if (onChunk) onChunk(chunk);
          }
        } catch {
          // Ignore partial or malformed SSE JSON frames
        }
      }
    }

    if (!fullText.trim()) {
      const err = new Error('AI provider returned an empty or invalid response.');
      err.statusCode = 502;
      throw err;
    }

    return fullText.trim();
  } catch (err) {
    if (err.name === 'AbortError') {
      const timeoutErr = new Error('AI request timed out. Please try again.');
      timeoutErr.statusCode = 504;
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

async function streamAIResponse(feature, userInput, options = {}, onChunk) {
  const eff = getEffectiveOptions(options);
  const prompt = buildPrompt(feature, userInput, eff);
  const provider = resolveProvider(eff.provider);

  if (provider !== 'gemini') {
    const fullText = await callOpenAICompatible(
      [
        { role: 'system', content: 'You are Wizzy AI, a helpful and concise assistant.' },
        { role: 'user', content: prompt },
      ],
      provider,
      eff.apiKeyOverride
    );
    if (onChunk) onChunk(fullText);
    return fullText;
  }

  const apiKey = eff.apiKeyOverride || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error('GEMINI_API_KEY is not configured. Add it in .env or Settings → AI Provider.');
    err.statusCode = 503;
    throw err;
  }

  const primaryModel = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const candidates =
    process.env.NODE_ENV === 'test'
      ? [primaryModel]
      : [...new Set([primaryModel, 'gemini-flash-lite-latest', 'gemini-3.8-flash', 'gemini-3.7-flash'])];

  let lastError;
  for (let i = 0; i < candidates.length; i += 1) {
    try {
      return await streamGeminiOnce(prompt, candidates[i], apiKey, onChunk);
    } catch (err) {
      lastError = err;
      const isRetryable =
        err.upstreamStatus === 503 ||
        err.upstreamStatus === 429 ||
        err.upstreamStatus === 404 ||
        err.statusCode === 504;
      if (!isRetryable || i === candidates.length - 1) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
  }
  throw lastError;
}

async function streamChatResponse(messages, onChunk, systemInstruction, options = {}) {
  const eff = getEffectiveOptions(options);
  const provider = resolveProvider(eff.provider);
  if (provider !== 'gemini') {
    const openAiMessages = [
      { role: 'system', content: systemInstruction || 'You are Wizzy AI, a helpful, concise, and accurate assistant.' },
      ...messages.map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.text })),
    ];
    const fullText = await callOpenAICompatible(openAiMessages, provider, eff.apiKeyOverride);
    if (onChunk) onChunk(fullText);
    return fullText;
  }

  const apiKey = eff.apiKeyOverride || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error('GEMINI_API_KEY is not configured. Add it in .env or Settings → AI Provider.');
    err.statusCode = 503;
    throw err;
  }

  const contents = messages.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.text }],
  }));

  const primaryModel = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const candidates =
    process.env.NODE_ENV === 'test'
      ? [primaryModel]
      : [...new Set([primaryModel, 'gemini-flash-lite-latest', 'gemini-3.8-flash', 'gemini-3.7-flash'])];

  let lastError;
  for (let i = 0; i < candidates.length; i += 1) {
    try {
      return await streamGeminiOnce(
        contents,
        candidates[i],
        apiKey,
        onChunk,
        systemInstruction || 'You are Wizzy AI, a helpful, concise, and accurate assistant.'
      );
    } catch (err) {
      lastError = err;
      const isRetryable =
        err.upstreamStatus === 503 ||
        err.upstreamStatus === 429 ||
        err.upstreamStatus === 404 ||
        err.statusCode === 504;
      if (!isRetryable || i === candidates.length - 1) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
  }
  throw lastError;
}

async function analyzeImageWithAI(imageBase64, mimeType, promptText) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error('GEMINI_API_KEY is not configured on the server.');
    err.statusCode = 503;
    throw err;
  }

  const contents = [
    {
      parts: [
        { inlineData: { mimeType, data: imageBase64 } },
        { text: promptText },
      ],
    },
  ];

  const primaryModel = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const candidates =
    process.env.NODE_ENV === 'test'
      ? [primaryModel]
      : [...new Set([primaryModel, 'gemini-flash-lite-latest', 'gemini-3.8-flash'])];

  let lastError;
  for (let i = 0; i < candidates.length; i += 1) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(candidates[i])}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);
      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents,
            generationConfig: { temperature: 0.4, maxOutputTokens: 2048 },
          }),
          signal: controller.signal,
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          const apiMsg = data?.error?.message || `Gemini API returned status ${response.status}`;
          const err = new Error(`AI provider error: ${apiMsg}`);
          err.statusCode = response.status >= 500 ? 502 : 400;
          err.upstreamStatus = response.status;
          throw err;
        }
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!text || typeof text !== 'string') {
          const err = new Error('AI provider returned an empty or invalid response.');
          err.statusCode = 502;
          throw err;
        }
        return text.trim();
      } catch (err) {
        if (err.name === 'AbortError') {
          const timeoutErr = new Error('AI request timed out. Please try again.');
          timeoutErr.statusCode = 504;
          throw timeoutErr;
        }
        throw err;
      } finally {
        clearTimeout(timeout);
      }
    } catch (err) {
      lastError = err;
      const isRetryable =
        err.upstreamStatus === 503 ||
        err.upstreamStatus === 429 ||
        err.upstreamStatus === 404 ||
        err.statusCode === 504;
      if (!isRetryable || i === candidates.length - 1) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
  }
  throw lastError;
}

async function enhancePromptWithAI(rawPrompt) {
  return generateAIResponse(
    'Question Answering',
    'Rewrite and enhance the following user prompt so it is clear, specific, and well-structured for an AI assistant. Return ONLY the improved prompt text with no extra commentary or quotes:\n\n' +
      rawPrompt
  );
}

module.exports = {
  generateAIResponse,
  streamAIResponse,
  streamChatResponse,
  analyzeImageWithAI,
  enhancePromptWithAI,
  buildPrompt,
  getConfiguredProviders,
  redactSecrets,
  runWithAiContext,
};
