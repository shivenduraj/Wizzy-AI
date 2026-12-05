require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const connectDatabase = require('./config/database');
const authRoutes = require('./routes/authRoutes');
const aiRoutes = require('./routes/aiRoutes');
const historyRoutes = require('./routes/historyRoutes');
const userRoutes = require('./routes/userRoutes');
const presetRoutes = require('./routes/presetRoutes');
const chatRoutes = require('./routes/chatRoutes');
const adminRoutes = require('./routes/adminRoutes');
const imageRoutes = require('./routes/imageRoutes');
const agentRoutes = require('./routes/agentRoutes');
const documentRoutes = require('./routes/documentRoutes');
const dataRoutes = require('./routes/dataRoutes');
const memoryRoutes = require('./routes/memoryRoutes');
const presentationRoutes = require('./routes/presentationRoutes');
const workflowRoutes = require('./routes/workflowRoutes');
const scheduleRoutes = require('./routes/scheduleRoutes');
const { startScheduler } = require('./services/schedulerService');
const { notFoundHandler, errorHandler } = require('./middleware/errorMiddleware');
const { runWithAiContext } = require('./services/aiService');

const app = express();

// Trust first reverse-proxy hop (Render/Vercel) for accurate IP rate limiting
app.set('trust proxy', 1);

// Security HTTP headers
app.use(helmet());

// CORS configuration
const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:5500,http://127.0.0.1:5500')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      // Allow requests with no origin (curl, Postman, mobile, server-to-server)
      if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Not allowed by CORS'));
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-AI-Key', 'X-AI-Provider'],
  })
);

// Body parser with payload size limit (supports base64 images for Vision AI)
app.use(express.json({ limit: '6mb' }));

// Strip MongoDB $-operators, dot keys, and prototype pollution keys recursively
function sanitizePayload(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i += 1) {
      obj[i] = sanitizePayload(obj[i]);
    }
    return obj;
  }
  for (const key of Object.keys(obj)) {
    if (key.startsWith('$') || key.includes('.') || key === '__proto__' || key === 'constructor' || key === 'prototype') {
      delete obj[key];
    } else {
      obj[key] = sanitizePayload(obj[key]);
    }
  }
  return obj;
}

app.use((req, _res, next) => {
  if (req.body) sanitizePayload(req.body);
  if (req.query) sanitizePayload(req.query);
  if (req.params) sanitizePayload(req.params);
  next();
});

// Propagate per-request AI provider & optional user BYOK key across all tools/services
app.use((req, _res, next) => {
  const provider = typeof req.headers['x-ai-provider'] === 'string' ? req.headers['x-ai-provider'].trim() : '';
  const apiKeyOverride = typeof req.headers['x-ai-key'] === 'string' ? req.headers['x-ai-key'].trim() : '';
  return runWithAiContext({ provider, apiKeyOverride }, next);
});

// Health check endpoint
app.get('/api/health', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'Wizzy AI Backend',
    timestamp: new Date().toISOString(),
  });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/history', historyRoutes);
app.use('/api/users', userRoutes);
app.use('/api/presets', presetRoutes);
app.use('/api/chats', chatRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/images', imageRoutes);
app.use('/api/agents', agentRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/data', dataRoutes);
app.use('/api/memory', memoryRoutes);
app.use('/api/presentations', presentationRoutes);
app.use('/api/workflows', workflowRoutes);
app.use('/api/schedules', scheduleRoutes);

// 404 & Centralized Error Handling
app.use(notFoundHandler);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

if (require.main === module) {
  connectDatabase()
    .then(() => {
      startScheduler();
      app.listen(PORT, () => {
        console.log(`Wizzy AI backend running on port ${PORT}`);
      });
    })
    .catch((err) => {
      console.error('Failed to connect to database:', err.message);
      process.exit(1);
    });
}

module.exports = app;
