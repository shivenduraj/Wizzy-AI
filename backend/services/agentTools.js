const AIHistory = require('../models/AIHistory');
const GeneratedImage = require('../models/GeneratedImage');
const { generateAIResponse } = require('./aiService');
const { generateImages } = require('./imageService');

const TOOL_DEFINITIONS = [
  { name: 'web_research', description: 'Search public knowledge sources (Wikipedia & DuckDuckGo) for factual research.' },
  { name: 'document_summarize', description: 'Analyze and summarize uploaded document context or provided text.' },
  { name: 'content_generate', description: 'Draft structured reports, blogs, outlines, comparisons, or action plans.' },
  { name: 'image_generate', description: 'Generate an illustration or visual asset from a prompt and save it to Image Studio.' },
  { name: 'calculate', description: 'Evaluate mathematical expressions and numerical calculations safely.' },
  { name: 'save_to_workspace', description: 'Save the compiled output into the user\'s Wizzy AI History workspace.' },
];

function stripHtml(text) {
  return String(text || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeHttpUrl(rawUrl) {
  try {
    let target = String(rawUrl || '').trim();
    if (!target) return '';
    if (target.startsWith('//')) target = `https:${target}`;
    const parsed = new URL(target);
    if (parsed.hostname.includes('duckduckgo.com') && parsed.searchParams.has('uddg')) {
      const unwrapped = parsed.searchParams.get('uddg');
      if (unwrapped) {
        const inner = new URL(unwrapped);
        if (inner.protocol === 'http:' || inner.protocol === 'https:') return inner.toString();
      }
    }
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

async function searchWebWithCitations(query) {
  const q = String(query || '').trim().slice(0, 200);
  if (!q) throw new Error('Research query is empty.');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  const rawSources = [];

  try {
    const [ddgApiRes, wikiRes, ddgHtmlRes] = await Promise.allSettled([
      fetch(`https://api.duckduckgo.com/?q=${encodeURIComponent(q)}&format=json&no_html=1&skip_disambig=1`, {
        signal: controller.signal,
      }),
      fetch(`https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(q)}&limit=3&format=json`, {
        signal: controller.signal,
      }),
      fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; WizzyAI/1.0)' },
        signal: controller.signal,
      }),
    ]);

    // 1. Wikipedia OpenSearch
    if (wikiRes.status === 'fulfilled' && wikiRes.value.ok) {
      try {
        const [, titles, descriptions, urls] = await wikiRes.value.json();
        if (Array.isArray(titles)) {
          for (let i = 0; i < titles.length; i += 1) {
            const url = sanitizeHttpUrl(urls?.[i]);
            if (url) {
              rawSources.push({
                title: stripHtml(titles[i]) || 'Wikipedia',
                url,
                snippet: stripHtml(descriptions?.[i]) || `Wikipedia article on ${titles[i]}`,
              });
            }
          }
        }
      } catch {
        // Ignore parse failure
      }
    }

    // 2. DuckDuckGo Instant Answer
    if (ddgApiRes.status === 'fulfilled' && ddgApiRes.value.ok) {
      try {
        const ddg = await ddgApiRes.value.json();
        if (ddg.AbstractText && ddg.AbstractURL) {
          const url = sanitizeHttpUrl(ddg.AbstractURL);
          if (url) {
            rawSources.push({
              title: stripHtml(ddg.Heading || ddg.AbstractSource || 'DuckDuckGo Summary'),
              url,
              snippet: stripHtml(ddg.AbstractText),
            });
          }
        }
        if (Array.isArray(ddg.RelatedTopics)) {
          for (const t of ddg.RelatedTopics.slice(0, 3)) {
            const url = sanitizeHttpUrl(t?.FirstURL);
            if (url && t?.Text) {
              rawSources.push({
                title: stripHtml(t.Text).slice(0, 70),
                url,
                snippet: stripHtml(t.Text),
              });
            }
          }
        }
      } catch {
        // Ignore parse failure
      }
    }

    // 3. DuckDuckGo HTML Search
    if (ddgHtmlRes.status === 'fulfilled' && ddgHtmlRes.value.ok) {
      try {
        const html = await ddgHtmlRes.value.text();
        const linkRegex = /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
        const snipRegex = /<a[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>/gi;
        const links = [];
        let m;
        while ((m = linkRegex.exec(html)) !== null && links.length < 4) {
          const url = sanitizeHttpUrl(m[1]);
          const title = stripHtml(m[2]);
          if (url && title) links.push({ url, title });
        }
        const snips = [];
        while ((m = snipRegex.exec(html)) !== null && snips.length < 4) {
          snips.push(stripHtml(m[1]));
        }
        links.forEach((l, idx) => {
          rawSources.push({
            title: l.title,
            url: l.url,
            snippet: snips[idx] || l.title,
          });
        });
      } catch {
        // Ignore HTML parse failure
      }
    }

    const seen = new Set();
    const sources = [];
    for (const s of rawSources) {
      if (!s.url || seen.has(s.url)) continue;
      seen.add(s.url);
      sources.push({
        index: sources.length + 1,
        title: s.title.slice(0, 140),
        url: s.url,
        snippet: s.snippet.slice(0, 360),
      });
      if (sources.length >= 6) break;
    }

    if (sources.length > 0) {
      const lines = sources.map((s) => `[${s.index}] **${s.title}** — ${s.snippet}`);
      const refs = sources.map((s) => `[${s.index}] [${s.title}](${s.url})`);
      return {
        sources,
        summaryText: `${lines.join('\n\n')}\n\n### Sources\n${refs.join('\n')}`,
      };
    }

    const fallback = await generateAIResponse('Question Answering', `Provide a concise, factual research brief on: ${q}`, {
      length: 'medium',
    });
    return { sources: [], summaryText: fallback };
  } finally {
    clearTimeout(timer);
  }
}

async function runWebResearch(query) {
  const { summaryText } = await searchWebWithCitations(query);
  return summaryText;
}

function runSafeCalculation(expr) {
  const cleaned = String(expr || '').trim();
  if (!cleaned || !/^[0-9+\-*/().%\s]+$/.test(cleaned)) {
    throw new Error('Calculation expression may only contain numbers and + - * / % ( ) operators.');
  }
  const fn = new Function(`"use strict"; return (${cleaned});`);
  const result = fn();
  if (typeof result !== 'number' || !Number.isFinite(result)) {
    throw new Error('Calculation did not produce a finite number.');
  }
  return `${cleaned} = ${result}`;
}

async function executeTool(toolName, input, context) {
  const { user, task, previousOutputs } = context;
  const combinedContext = previousOutputs.length
    ? `${input}\n\nPrior step findings:\n${previousOutputs.slice(-2).join('\n---\n').slice(0, 2500)}`
    : input;

  switch (toolName) {
    case 'web_research':
      return runWebResearch(input || task.goal);

    case 'document_summarize': {
      const docText = task.documentContext ? `${input}\n\nDocument:\n${task.documentContext.slice(0, 4000)}` : combinedContext;
      return generateAIResponse('Text Summarization', docText.slice(0, 5000), { length: 'medium' });
    }

    case 'content_generate':
      return generateAIResponse('AI Text Generation', combinedContext.slice(0, 5000), {
        length: 'medium',
        customInstructions: user?.customInstructions,
      });

    case 'image_generate': {
      const { styledPrompt, results } = await generateImages({
        prompt: (input || task.goal).slice(0, 500),
        style: 'minimal',
        aspectRatio: '16:9',
        quality: 'standard',
        count: 1,
      });
      const saved = await GeneratedImage.create({
        userId: user._id,
        prompt: (input || task.goal).slice(0, 500),
        styledPrompt,
        style: 'minimal',
        aspectRatio: '16:9',
        quality: 'standard',
        provider: results[0].provider,
        seed: results[0].seed,
        imageDataUrl: results[0].imageDataUrl,
      });
      return `Generated and saved image to Image Studio (ID: ${saved._id}).`;
    }

    case 'calculate':
      return runSafeCalculation(input);

    case 'save_to_workspace': {
      const contentToSave = previousOutputs.length ? previousOutputs.join('\n\n') : input || task.goal;
      const record = await AIHistory.create({
        userId: user._id,
        feature: 'AI Text Generation',
        userInput: `[Agent Goal] ${task.goal}`.slice(0, 5000),
        aiResponse: contentToSave.slice(0, 20000),
      });
      return `Saved output to Workspace History (Record ID: ${record._id}).`;
    }

    default:
      return generateAIResponse('AI Text Generation', combinedContext.slice(0, 5000), { length: 'medium' });
  }
}

module.exports = {
  TOOL_DEFINITIONS,
  executeTool,
  searchWebWithCitations,
};
