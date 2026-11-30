const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.JWT_SECRET = 'test_jwt_secret_key_for_nexora';
process.env.JWT_EXPIRES_IN = '1h';
process.env.AI_PROVIDER = 'gemini';
process.env.GEMINI_API_KEY = 'test_gemini_key';

const app = require('../server');
const User = require('../models/User');
const AIHistory = require('../models/AIHistory');

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

beforeEach(async () => {
  await User.deleteMany({});
  await AIHistory.deleteMany({});
  jest.restoreAllMocks();
});

describe('Nexora AI – Full Stack API Test Suite', () => {
  const sampleUser = {
    name: 'Alice Johnson',
    email: 'alice@example.com',
    password: 'password123',
  };

  async function registerAndGetToken(userData = sampleUser) {
    const res = await request(app).post('/api/auth/register').send(userData);
    return { token: res.body.token, user: res.body.user, res };
  }

  test('1. Health check endpoint returns 200 OK', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  test('2. User registration with valid data succeeds and hashes password', async () => {
    const { res } = await registerAndGetToken();
    expect(res.status).toBe(201);
    expect(res.body.token).toBeDefined();
    expect(res.body.user.email).toBe('alice@example.com');

    const dbUser = await User.findOne({ email: 'alice@example.com' }).select('+password');
    expect(dbUser.password).not.toBe('password123');
  });

  test('3. User registration rejects invalid input and duplicate emails', async () => {
    const invalidRes = await request(app).post('/api/auth/register').send({
      name: 'A',
      email: 'not-an-email',
      password: '123',
    });
    expect(invalidRes.status).toBe(400);

    await registerAndGetToken();
    const dupRes = await request(app).post('/api/auth/register').send(sampleUser);
    expect(dupRes.status).toBe(409);
  });

  test('4. Login succeeds with valid credentials and fails with wrong password', async () => {
    await registerAndGetToken();

    const goodLogin = await request(app).post('/api/auth/login').send({
      email: sampleUser.email,
      password: sampleUser.password,
    });
    expect(goodLogin.status).toBe(200);
    expect(goodLogin.body.token).toBeDefined();

    const badLogin = await request(app).post('/api/auth/login').send({
      email: sampleUser.email,
      password: 'wrongpassword',
    });
    expect(badLogin.status).toBe(401);
  });

  test('5. Protected routes reject unauthenticated or expired/invalid JWT tokens', async () => {
    const noToken = await request(app).get('/api/auth/me');
    expect(noToken.status).toBe(401);

    const badToken = await request(app)
      .get('/api/history')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(badToken.status).toBe(401);

    const expiredToken = jwt.sign({ id: new mongoose.Types.ObjectId() }, process.env.JWT_SECRET, {
      expiresIn: '-10s',
    });
    const expRes = await request(app)
      .get('/api/users/profile')
      .set('Authorization', `Bearer ${expiredToken}`);
    expect(expRes.status).toBe(401);
  });

  test('6. AI endpoints validate empty and excessively long inputs', async () => {
    const { token } = await registerAndGetToken();

    const emptyRes = await request(app)
      .post('/api/ai/generate')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: '   ' });
    expect(emptyRes.status).toBe(400);

    const longText = 'a'.repeat(5001);
    const longRes = await request(app)
      .post('/api/ai/summarize')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: longText });
    expect(longRes.status).toBe(400);
  });

  test('7. AI generation succeeds, stores record in MongoDB, and returns response', async () => {
    const { token } = await registerAndGetToken();

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'Generated AI output from Gemini.' }] } }],
      }),
    });

    const res = await request(app)
      .post('/api/ai/generate')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'Write a short greeting.' });

    expect(res.status).toBe(200);
    expect(res.body.response).toBe('Generated AI output from Gemini.');
    expect(res.body.historyId).toBeDefined();

    const historyRes = await request(app)
      .get('/api/history')
      .set('Authorization', `Bearer ${token}`);
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.history).toHaveLength(1);
    expect(historyRes.body.history[0].feature).toBe('AI Text Generation');
  });

  test('8. AI API failure is handled gracefully without crashing', async () => {
    const { token } = await registerAndGetToken();

    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 503,
      json: async () => ({ error: { message: 'Service unavailable' } }),
    });

    const res = await request(app)
      .post('/api/ai/ask')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'What is Node.js?' });

    expect(res.status).toBe(502);
    expect(res.body.message).toMatch(/AI provider error/i);
  });

  test('9. Users cannot view or delete another user’s history records', async () => {
    const userA = await registerAndGetToken({
      name: 'User A',
      email: 'usera@example.com',
      password: 'password123',
    });
    const userB = await registerAndGetToken({
      name: 'User B',
      email: 'userb@example.com',
      password: 'password123',
    });

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'Private summary.' }] } }],
      }),
    });

    const aiRes = await request(app)
      .post('/api/ai/summarize')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ text: 'Confidential notes.' });

    const recordId = aiRes.body.historyId;

    const getByB = await request(app)
      .get(`/api/history/${recordId}`)
      .set('Authorization', `Bearer ${userB.token}`);
    expect(getByB.status).toBe(404);

    const delByB = await request(app)
      .delete(`/api/history/${recordId}`)
      .set('Authorization', `Bearer ${userB.token}`);
    expect(delByB.status).toBe(404);

    const delByA = await request(app)
      .delete(`/api/history/${recordId}`)
      .set('Authorization', `Bearer ${userA.token}`);
    expect(delByA.status).toBe(200);
  });

  test('10. User profile retrieval and update work properly', async () => {
    const { token } = await registerAndGetToken();

    const getRes = await request(app)
      .get('/api/users/profile')
      .set('Authorization', `Bearer ${token}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.user.name).toBe('Alice Johnson');

    const putRes = await request(app)
      .put('/api/users/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Alice Updated' });
    expect(putRes.status).toBe(200);
    expect(putRes.body.user.name).toBe('Alice Updated');
  });
});
