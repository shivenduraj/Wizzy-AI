/**
 * Generative AI Service
 * Supports Google Gemini API (default) and OpenAI API via native fetch with timeout handling.
 */

const AI_TIMEOUT_MS = 15000;

function buildPrompt(feature, text, options = {}) {
  switch (feature) {
    case 'AI Text Generation':
      return `Generate well-structured, clear, and helpful content based on the following instructions:\n\n${text}`;
    case 'Text Summarization':
      return `Summarize the following text into a concise, accurate summary highlighting the key points:\n\n${text}`;
    case 'Content Rewriting': {
      const tone = options.tone || 'Professional';
      return `Rewrite the following text in a ${tone} tone while preserving its original meaning:\n\n${text}`;
    }
    case 'Grammar Correction':
      return `Correct all grammar, spelling, and punctuation errors in the following text. Return the corrected text clearly:\n\n${text}`;
    case 'Question Answering':
      return `Provide a clear, accurate, and well-explained answer to the following question:\n\n${text}`;
    case 'Creative Content Generation':
      return `Generate creative, engaging, and original content based on the following prompt:\n\n${text}`;
    default:
      return text;
  }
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
          maxOutputTokens: 2048,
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
}

async function callGemini(prompt) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error('GEMINI_API_KEY is not configured on the server.');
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

async function callOpenAI(prompt) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    const err = new Error('OPENAI_API_KEY is not configured on the server.');
    err.statusCode = 503;
    throw err;
  }

  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: 'You are Nexora AI, a helpful and concise assistant.' },
          { role: 'user', content: prompt },
        ],
        temperature: 0.7,
        max_tokens: 1500,
      }),
      signal: controller.signal,
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const apiMsg = data?.error?.message || `OpenAI API returned status ${response.status}`;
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
}

async function generateAIResponse(feature, userInput, options = {}) {
  const prompt = buildPrompt(feature, userInput, options);
  const provider = (process.env.AI_PROVIDER || 'gemini').toLowerCase();

  if (provider === 'openai') {
    return callOpenAI(prompt);
  }
  return callGemini(prompt);
}

async function streamGeminiOnce(prompt, model, apiKey, onChunk) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;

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
          maxOutputTokens: 2048,
        },
      }),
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
  const prompt = buildPrompt(feature, userInput, options);
  const provider = (process.env.AI_PROVIDER || 'gemini').toLowerCase();

  if (provider === 'openai') {
    const fullText = await callOpenAI(prompt);
    if (onChunk) onChunk(fullText);
    return fullText;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error('GEMINI_API_KEY is not configured on the server.');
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

module.exports = { generateAIResponse, streamAIResponse, buildPrompt };
