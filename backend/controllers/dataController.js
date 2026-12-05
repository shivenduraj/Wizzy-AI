const DataAnalysis = require('../models/DataAnalysis');
const { generateAIResponse } = require('../services/aiService');

function sanitizeCellValue(val) {
  const s = String(val ?? '').slice(0, 200);
  if (/^[=+\-@]/.test(s)) return `'${s}`;
  return s;
}

/**
 * POST /api/data/analyze
 * Generates natural-language insights from computed CSV/Excel statistics & sample rows.
 */
async function analyzeDataset(req, res, next) {
  try {
    const { filename, rowCount = 0, columnCount = 0, columns = [], sampleRows = [], question = '' } = req.body || {};
    if (!filename || typeof filename !== 'string' || !filename.trim()) {
      return res.status(400).json({ message: 'Dataset filename is required.' });
    }
    if (!Array.isArray(columns) || columns.length === 0) {
      return res.status(400).json({ message: 'Dataset columns summary is required.' });
    }

    const cleanCols = columns.slice(0, 60).map((c) => ({
      name: String(c.name || 'Column').slice(0, 120),
      type: ['number', 'string', 'date', 'boolean', 'mixed'].includes(c.type) ? c.type : 'string',
      missingCount: Number(c.missingCount) || 0,
      uniqueCount: Number(c.uniqueCount) || 0,
      min: typeof c.min === 'number' && Number.isFinite(c.min) ? c.min : undefined,
      max: typeof c.max === 'number' && Number.isFinite(c.max) ? c.max : undefined,
      mean: typeof c.mean === 'number' && Number.isFinite(c.mean) ? c.mean : undefined,
    }));

    const cleanSamples = Array.isArray(sampleRows)
      ? sampleRows.slice(0, 8).map((row) =>
          Object.fromEntries(
            Object.entries(row || {})
              .slice(0, 20)
              .map(([k, v]) => [String(k).slice(0, 60), sanitizeCellValue(v)])
          )
        )
      : [];

    const statsSummary = cleanCols
      .map((c) => {
        const numPart =
          c.type === 'number' && c.mean !== undefined
            ? `, min=${c.min}, max=${c.max}, mean=${c.mean.toFixed(2)}`
            : '';
        return `- ${c.name} (${c.type}): missing=${c.missingCount}, unique=${c.uniqueCount}${numPart}`;
      })
      .join('\n');

    const userQuestion = typeof question === 'string' && question.trim()
      ? `\nUser's focus question: ${question.trim().slice(0, 500)}`
      : '';

    const prompt = `Analyze this dataset summary and provide clear, actionable data insights, data quality observations (including missing values), key trends, and recommended visualizations.

Dataset: ${filename.trim()} (${Number(rowCount) || 0} rows, ${Number(columnCount) || cleanCols.length} columns)

Column Statistics:
${statsSummary}

Sample Rows (JSON):
${JSON.stringify(cleanSamples)}
${userQuestion}`;

    const insights = await generateAIResponse('AI Text Generation', prompt, {
      length: 'detailed',
      customInstructions: req.user?.customInstructions,
    });

    const analysis = await DataAnalysis.create({
      userId: req.user._id,
      filename: filename.trim().slice(0, 255),
      rowCount: Number(rowCount) || 0,
      columnCount: Number(columnCount) || cleanCols.length,
      columns: cleanCols,
      question: typeof question === 'string' ? question.trim().slice(0, 1000) : '',
      insights,
    });

    return res.status(201).json({ analysis });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/data
 */
async function listAnalyses(req, res, next) {
  try {
    const analyses = await DataAnalysis.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .limit(25)
      .lean();
    return res.status(200).json({ analyses });
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/data/:id
 */
async function deleteAnalysis(req, res, next) {
  try {
    const deleted = await DataAnalysis.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (!deleted) {
      return res.status(404).json({ message: 'Saved analysis not found.' });
    }
    return res.status(200).json({ message: 'Analysis deleted successfully.' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  analyzeDataset,
  listAnalyses,
  deleteAnalysis,
};
