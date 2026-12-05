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

async function runWebResearch(query) {
  const q = String(query || '').trim().slice(0, 200);
  if (!q) throw new Error('Research query is empty.');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  const findings = [];

  try {
    // 1. DuckDuckGo Instant Answer API
    try {
      const ddgRes = await fetch(
        `https://api.duckduckgo.com/?q=${encodeURIComponent(q)}&format=json&no_html=1&skip_disambig=1`,
        { signal: controller.signal }
      );
      if (ddgRes.ok) {
        const ddg = await ddgRes.json();
        if (ddg.AbstractText) {
          findings.push(`Source (${ddg.AbstractSource || 'DuckDuckGo'}): ${ddg.AbstractText}`);
        }
        if (Array.isArray(ddg.RelatedTopics)) {
          const topics = ddg.RelatedTopics.filter((t) => t.Text).slice(0, 3).map((t) => `- ${t.Text}`);
          if (topics.length) findings.push(`Related findings:\n${topics.join('\n')}`);
        }
      }
    } catch {
      // Continue to Wikipedia fallback
    }

    // 2. Wikipedia OpenSearch + Summary
    try {
      const wikiSearch = await fetch(
        `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(q)}&limit=2&format=json`,
        { signal: controller.signal }
      );
      if (wikiSearch.ok) {
        const [, titles, descriptions, urls] = await wikiSearch.json();
        if (Array.isArray(titles) && titles.length > 0) {
          for (let i = 0; i < titles.length; i += 1) {
            findings.push(`Wikipedia (${titles[i]}): ${descriptions?.[i] || ''} (${urls?.[i] || ''})`);
          }
        }
      }
    } catch {
      // Ignore if offline
    }

    if (findings.length > 0) {
      return findings.join('\n\n');
    }

    // Fallback: synthesize research brief via Gemini
    return await generateAIResponse('Question Answering', `Provide a concise, factual research brief on: ${q}`, {
      length: 'medium',
    });
  } finally {
    clearTimeout(timer);
  }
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
};
