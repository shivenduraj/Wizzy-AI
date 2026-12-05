const Document = require('../models/Document');
const DocumentChunk = require('../models/DocumentChunk');

const CHUNK_SIZE = 850;
const CHUNK_OVERLAP = 120;

/**
 * Splits extracted document pages or plain text into overlapping chunks with page references.
 * Accepts either `pages: [{ pageNumber, text }]` or raw `text`.
 */
function chunkDocumentContent({ text = '', pages = [] }) {
  const chunks = [];
  const normalizedPages =
    Array.isArray(pages) && pages.length > 0
      ? pages
          .filter((p) => p && typeof p.text === 'string' && p.text.trim())
          .map((p, idx) => ({
            pageNumber: Number(p.pageNumber) > 0 ? Number(p.pageNumber) : idx + 1,
            text: p.text.replace(/\s+/g, ' ').trim(),
          }))
      : [{ pageNumber: 1, text: String(text || '').replace(/\s+/g, ' ').trim() }].filter((p) => p.text);

  let chunkIndex = 0;
  for (const page of normalizedPages) {
    const str = page.text;
    let start = 0;
    while (start < str.length) {
      const end = Math.min(str.length, start + CHUNK_SIZE);
      const slice = str.slice(start, end).trim();
      if (slice) {
        chunks.push({
          chunkIndex,
          pageNumber: page.pageNumber,
          content: slice,
        });
        chunkIndex += 1;
      }
      if (end >= str.length) break;
      start = Math.max(start + 1, end - CHUNK_OVERLAP);
    }
    if (chunks.length >= 120) break;
  }
  return { chunks, pageCount: normalizedPages.length || 1 };
}

/**
 * Generates a free Gemini embedding when available; returns [] gracefully if unavailable/rate-limited.
 */
async function tryGeminiEmbedding(text) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || process.env.NODE_ENV === 'test') return [];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'models/text-embedding-004',
        content: { parts: [{ text: String(text || '').slice(0, 2000) }] },
      }),
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const data = await res.json();
    const values = data?.embedding?.values;
    return Array.isArray(values) ? values : [];
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

function cosineSimilarity(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (!normA || !normB) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function lexicalScore(query, content) {
  const tokenize = (s) =>
    String(s || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length > 2);
  const qTokens = tokenize(query);
  if (!qTokens.length) return 0;
  const cLower = String(content || '').toLowerCase();
  const cTokens = new Set(tokenize(content));
  let hits = 0;
  for (const tok of qTokens) {
    if (cTokens.has(tok)) hits += 1;
    else if (cLower.includes(tok)) hits += 0.5;
  }
  return hits / qTokens.length;
}

/**
 * Indexes a user's uploaded document into MongoDB chunks.
 */
async function indexUserDocument(userId, { filename, fileType, text, pages }) {
  const { chunks, pageCount } = chunkDocumentContent({ text, pages });
  if (chunks.length === 0) {
    throw new Error('Document did not contain any extractable text.');
  }

  const charCount = chunks.reduce((acc, c) => acc + c.content.length, 0);
  const doc = await Document.create({
    userId,
    filename: String(filename || 'document.txt').trim().slice(0, 255),
    fileType: ['pdf', 'docx', 'txt', 'md'].includes(fileType) ? fileType : 'txt',
    charCount,
    pageCount,
    chunkCount: chunks.length,
  });

  // Generate embeddings for up to first 20 chunks when online; rest rely on lexical fallback
  const chunkDocs = [];
  for (let i = 0; i < chunks.length; i += 1) {
    const c = chunks[i];
    const embedding = i < 15 ? await tryGeminiEmbedding(c.content) : [];
    chunkDocs.push({
      userId,
      documentId: doc._id,
      filename: doc.filename,
      chunkIndex: c.chunkIndex,
      pageNumber: c.pageNumber,
      content: c.content,
      embedding,
    });
  }

  await DocumentChunk.insertMany(chunkDocs);
  return doc;
}

/**
 * Retrieves top-k relevant chunks strictly scoped to `userId` and optional `documentIds`.
 */
async function retrieveRelevantChunks(userId, query, documentIds = [], topK = 5) {
  const filter = { userId };
  if (Array.isArray(documentIds) && documentIds.length > 0) {
    filter.documentId = { $in: documentIds };
  }

  const candidates = await DocumentChunk.find(filter).limit(300).lean();
  if (!candidates.length) return [];

  const queryEmbedding = candidates.some((c) => Array.isArray(c.embedding) && c.embedding.length > 0)
    ? await tryGeminiEmbedding(query)
    : [];

  const scored = candidates.map((c) => {
    const vecSim = queryEmbedding.length ? cosineSimilarity(queryEmbedding, c.embedding) : 0;
    const lexSim = lexicalScore(query, c.content);
    const score = queryEmbedding.length && c.embedding?.length ? vecSim * 0.7 + lexSim * 0.3 : lexSim;
    return { ...c, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK);
}

module.exports = {
  chunkDocumentContent,
  indexUserDocument,
  retrieveRelevantChunks,
};
