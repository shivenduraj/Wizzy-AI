const Document = require('../models/Document');
const DocumentChunk = require('../models/DocumentChunk');
const { indexUserDocument } = require('../services/ragService');

/**
 * POST /api/documents
 * Indexes extracted text or pages from PDF/DOCX/TXT into user-scoped RAG chunks.
 */
async function uploadDocument(req, res, next) {
  try {
    const { filename, fileType = 'txt', text = '', pages = [] } = req.body || {};
    if (!filename || typeof filename !== 'string' || !filename.trim()) {
      return res.status(400).json({ message: 'Document filename is required.' });
    }
    const hasPages = Array.isArray(pages) && pages.some((p) => p && typeof p.text === 'string' && p.text.trim());
    const hasText = typeof text === 'string' && text.trim().length > 0;
    if (!hasPages && !hasText) {
      return res.status(400).json({ message: 'Document text or pages cannot be empty.' });
    }

    const doc = await indexUserDocument(req.user._id, {
      filename: filename.trim(),
      fileType: String(fileType || 'txt').toLowerCase(),
      text,
      pages,
    });

    return res.status(201).json({ document: doc });
  } catch (err) {
    if (err.message && err.message.includes('extractable text')) {
      return res.status(400).json({ message: err.message });
    }
    return next(err);
  }
}

/**
 * GET /api/documents
 * Lists documents owned by the logged-in user.
 */
async function listDocuments(req, res, next) {
  try {
    const documents = await Document.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();
    return res.status(200).json({ documents });
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/documents/:id
 * Deletes a document and all of its chunks, strictly scoped to the owner.
 */
async function deleteDocument(req, res, next) {
  try {
    const doc = await Document.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (!doc) {
      return res.status(404).json({ message: 'Document not found.' });
    }
    await DocumentChunk.deleteMany({ documentId: doc._id, userId: req.user._id });
    return res.status(200).json({ message: 'Document deleted successfully.' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  uploadDocument,
  listDocuments,
  deleteDocument,
};
