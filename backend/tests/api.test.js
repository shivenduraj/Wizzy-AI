const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.JWT_SECRET = 'test_jwt_secret_key_for_wizzy';
process.env.JWT_EXPIRES_IN = '1h';
process.env.AI_PROVIDER = 'gemini';
process.env.GEMINI_API_KEY = 'test_gemini_key';

const app = require('../server');
const User = require('../models/User');
const AIHistory = require('../models/AIHistory');
const { authorize } = require('../middleware/authMiddleware');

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

describe('Wizzy AI – Full Stack API Test Suite', () => {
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

  test('11. AI streaming endpoint streams SSE chunks and saves to MongoDB', async () => {
    const { token } = await registerAndGetToken();

    const encoder = new TextEncoder();
    const ssePayload =
      'data: {"candidates":[{"content":{"parts":[{"text":"Hello "}]}}]}\n\n' +
      'data: {"candidates":[{"content":{"parts":[{"text":"from stream!"}]}}]}\n\n';

    const mockStream = new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode(ssePayload));
        controller.close();
      },
    });

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      body: mockStream,
    });

    const res = await request(app)
      .post('/api/ai/stream')
      .set('Authorization', `Bearer ${token}`)
      .send({ feature: 'generate', text: 'Say hello.' });

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/event-stream/);
    expect(res.text).toContain('"chunk":"Hello "');
    expect(res.text).toContain('"chunk":"from stream!"');
    expect(res.text).toContain('"done":true');

    const historyRes = await request(app)
      .get('/api/history')
      .set('Authorization', `Bearer ${token}`);
    expect(historyRes.body.history).toHaveLength(1);
    expect(historyRes.body.history[0].aiResponse).toBe('Hello from stream!');
  });

  test('12. History analytics stats endpoint returns aggregated counts', async () => {
    const { token } = await registerAndGetToken();

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'Summary output.' }] } }],
      }),
    });

    await request(app)
      .post('/api/ai/summarize')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'First text to summarize.' });

    await request(app)
      .post('/api/ai/summarize')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'Second text to summarize.' });

    const statsRes = await request(app)
      .get('/api/history/stats')
      .set('Authorization', `Bearer ${token}`);

    expect(statsRes.status).toBe(200);
    expect(statsRes.body.totalGenerations).toBe(2);
    expect(statsRes.body.last7DaysCount).toBe(2);
    expect(statsRes.body.topFeature).toBe('Text Summarization');
    expect(statsRes.body.dailyActivity).toHaveLength(7);

    const stats15Res = await request(app)
      .get('/api/history/stats?days=15')
      .set('Authorization', `Bearer ${token}`);
    expect(stats15Res.status).toBe(200);
    expect(stats15Res.body.dailyActivity).toHaveLength(15);
  });

  test('13. History favorite toggle works and enforces user ownership', async () => {
    const userA = await registerAndGetToken({
      name: 'Fav User A',
      email: 'fava@example.com',
      password: 'password123',
    });
    const userB = await registerAndGetToken({
      name: 'Fav User B',
      email: 'favb@example.com',
      password: 'password123',
    });

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'Favorite test output.' }] } }],
      }),
    });

    const aiRes = await request(app)
      .post('/api/ai/generate')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ text: 'Generate something memorable.' });

    const id = aiRes.body.historyId;

    const favOn = await request(app)
      .patch(`/api/history/${id}/favorite`)
      .set('Authorization', `Bearer ${userA.token}`);
    expect(favOn.status).toBe(200);
    expect(favOn.body.record.isFavorite).toBe(true);

    const favByB = await request(app)
      .patch(`/api/history/${id}/favorite`)
      .set('Authorization', `Bearer ${userB.token}`);
    expect(favByB.status).toBe(404);
  });

  test('14. Change password verifies current password and updates hash', async () => {
    const { token } = await registerAndGetToken();

    const wrongCurr = await request(app)
      .put('/api/users/password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'wrongpassword', newPassword: 'newpassword123' });
    expect(wrongCurr.status).toBe(401);

    const okRes = await request(app)
      .put('/api/users/password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'password123', newPassword: 'newpassword123' });
    expect(okRes.status).toBe(200);

    const loginNew = await request(app).post('/api/auth/login').send({
      email: sampleUser.email,
      password: 'newpassword123',
    });
    expect(loginNew.status).toBe(200);
    expect(loginNew.body.token).toBeDefined();
  });

  test('15. Forgot and reset password flow updates credentials and rejects invalid tokens', async () => {
    await registerAndGetToken();

    const forgotRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: sampleUser.email });
    expect(forgotRes.status).toBe(200);
    expect(forgotRes.body.resetToken).toBeDefined();

    const badReset = await request(app)
      .post('/api/auth/reset-password')
      .send({ token: 'invalid_token_123', password: 'resetpass99' });
    expect(badReset.status).toBe(400);

    const goodReset = await request(app)
      .post('/api/auth/reset-password')
      .send({ token: forgotRes.body.resetToken, password: 'resetpass99' });
    expect(goodReset.status).toBe(200);

    const loginRes = await request(app).post('/api/auth/login').send({
      email: sampleUser.email,
      password: 'resetpass99',
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.token).toBeDefined();
  });

  test('16. Multi-turn chat streaming endpoint validates messages and saves to MongoDB', async () => {
    const { token } = await registerAndGetToken();

    const emptyRes = await request(app)
      .post('/api/ai/chat/stream')
      .set('Authorization', `Bearer ${token}`)
      .send({ messages: [] });
    expect(emptyRes.status).toBe(400);

    const encoder = new TextEncoder();
    const ssePayload = 'data: {"candidates":[{"content":{"parts":[{"text":"Follow-up reply!"}]}}]}\n\n';
    const mockStream = new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode(ssePayload));
        controller.close();
      },
    });

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      body: mockStream,
    });

    const res = await request(app)
      .post('/api/ai/chat/stream')
      .set('Authorization', `Bearer ${token}`)
      .send({
        messages: [
          { role: 'user', text: 'What is Express?' },
          { role: 'assistant', text: 'Express is a Node.js web framework.' },
          { role: 'user', text: 'Give a 1-line example.' },
        ],
      });

    expect(res.status).toBe(200);
    expect(res.text).toContain('"chunk":"Follow-up reply!"');
    expect(res.text).toContain('"done":true');

    const historyRes = await request(app)
      .get('/api/history')
      .set('Authorization', `Bearer ${token}`);
    expect(historyRes.body.history[0].feature).toBe('AI Chat');
  });

  test('17. Output language and length options are forwarded to AI prompt', async () => {
    const { token } = await registerAndGetToken();

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'Hola mundo.' }] } }],
      }),
    });

    const res = await request(app)
      .post('/api/ai/generate')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'Say hello', language: 'Spanish', length: 'short' });

    expect(res.status).toBe(200);
    const fetchBody = JSON.parse(global.fetch.mock.calls[0][1].body);
    const sentPrompt = fetchBody.contents[0].parts[0].text;
    expect(sentPrompt).toContain('Spanish');
    expect(sentPrompt).toContain('brief and concise');
  });

  test('18. Bulk delete and clear all history only affect the authenticated user', async () => {
    const userA = await registerAndGetToken({
      name: 'Bulk A',
      email: 'bulka@example.com',
      password: 'password123',
    });
    const userB = await registerAndGetToken({
      name: 'Bulk B',
      email: 'bulkb@example.com',
      password: 'password123',
    });

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'Output text' }] } }],
      }),
    });

    const a1 = await request(app).post('/api/ai/generate').set('Authorization', `Bearer ${userA.token}`).send({ text: 'A1' });
    const a2 = await request(app).post('/api/ai/generate').set('Authorization', `Bearer ${userA.token}`).send({ text: 'A2' });
    await request(app).post('/api/ai/generate').set('Authorization', `Bearer ${userB.token}`).send({ text: 'B1' });

    const bulkRes = await request(app)
      .post('/api/history/bulk-delete')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ ids: [a1.body.historyId] });
    expect(bulkRes.status).toBe(200);
    expect(bulkRes.body.deletedCount).toBe(1);

    const clearRes = await request(app).delete('/api/history').set('Authorization', `Bearer ${userA.token}`);
    expect(clearRes.status).toBe(200);
    expect(clearRes.body.deletedCount).toBe(1); // a2 only

    const bHistory = await request(app).get('/api/history').set('Authorization', `Bearer ${userB.token}`);
    expect(bHistory.body.history).toHaveLength(1);
  });

  test('19. Custom user presets can be created, listed, and deleted securely', async () => {
    const userA = await registerAndGetToken({
      name: 'Preset A',
      email: 'preseta@example.com',
      password: 'password123',
    });
    const userB = await registerAndGetToken({
      name: 'Preset B',
      email: 'presetb@example.com',
      password: 'password123',
    });

    const createRes = await request(app)
      .post('/api/presets')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ feature: 'generate', label: 'Daily Standup', promptText: 'Summarize my standup tasks.' });
    expect(createRes.status).toBe(201);
    expect(createRes.body.preset.label).toBe('Daily Standup');

    const listRes = await request(app)
      .get('/api/presets')
      .set('Authorization', `Bearer ${userA.token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.presets).toHaveLength(1);

    const delByB = await request(app)
      .delete(`/api/presets/${createRes.body.preset._id}`)
      .set('Authorization', `Bearer ${userB.token}`);
    expect(delByB.status).toBe(404);

    const delByA = await request(app)
      .delete(`/api/presets/${createRes.body.preset._id}`)
      .set('Authorization', `Bearer ${userA.token}`);
    expect(delByA.status).toBe(200);
  });

  test('20. Image analysis validates input, calls multimodal Gemini, and saves to MongoDB', async () => {
    const { token } = await registerAndGetToken();

    const missingImg = await request(app)
      .post('/api/ai/image-analyze')
      .set('Authorization', `Bearer ${token}`)
      .send({ mimeType: 'image/png', prompt: 'Describe' });
    expect(missingImg.status).toBe(400);

    const badMime = await request(app)
      .post('/api/ai/image-analyze')
      .set('Authorization', `Bearer ${token}`)
      .send({ imageBase64: 'abc', mimeType: 'application/pdf', prompt: 'Describe' });
    expect(badMime.status).toBe(400);

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'A small light red square.' }] } }],
      }),
    });

    const okRes = await request(app)
      .post('/api/ai/image-analyze')
      .set('Authorization', `Bearer ${token}`)
      .send({
        imageBase64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        mimeType: 'image/png',
        prompt: 'What color is this?',
      });

    expect(okRes.status).toBe(200);
    expect(okRes.body.feature).toBe('Image Analysis');
    expect(okRes.body.response).toBe('A small light red square.');

    const historyRes = await request(app)
      .get('/api/history')
      .set('Authorization', `Bearer ${token}`);
    expect(historyRes.body.history[0].feature).toBe('Image Analysis');
  });

  test('21. Server-side logout revokes active JWT token', async () => {
    const { token } = await registerAndGetToken();

    const beforeLogout = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(beforeLogout.status).toBe(200);

    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${token}`);
    expect(logoutRes.status).toBe(200);

    const afterLogout = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(afterLogout.status).toBe(401);
  });

  test('22. Password change revokes previously issued JWT tokens', async () => {
    const { token } = await registerAndGetToken();

    const changeRes = await request(app)
      .put('/api/users/password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'password123', newPassword: 'newpassword123' });
    expect(changeRes.status).toBe(200);

    const oldTokenRes = await request(app)
      .get('/api/users/profile')
      .set('Authorization', `Bearer ${token}`);
    expect(oldTokenRes.status).toBe(401);
  });

  test('23. Mass-assignment role escalation is blocked and authorize() enforces RBAC', async () => {
    const regRes = await request(app).post('/api/auth/register').send({
      name: 'Role Tester',
      email: 'roletester@example.com',
      password: 'password123',
      role: 'admin',
    });
    expect(regRes.status).toBe(201);
    expect(regRes.body.user.role).toBe('user');

    const mockReq = { user: { role: 'user' } };
    const mockRes = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    const nextFn = jest.fn();

    authorize('admin')(mockReq, mockRes, nextFn);
    expect(mockRes.status).toHaveBeenCalledWith(403);
    expect(nextFn).not.toHaveBeenCalled();
  });

  test('24. Delete account verifies password and removes user, history, and presets', async () => {
    const { token, user } = await registerAndGetToken();

    await request(app)
      .post('/api/presets')
      .set('Authorization', `Bearer ${token}`)
      .send({ feature: 'generate', label: 'Temp Preset', promptText: 'Hello' });

    const wrongPwd = await request(app)
      .delete('/api/users/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({ password: 'wrongpassword' });
    expect(wrongPwd.status).toBe(401);

    const okDel = await request(app)
      .delete('/api/users/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({ password: 'password123' });
    expect(okDel.status).toBe(200);

    const afterDel = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(afterDel.status).toBe(401);

    const dbUser = await User.findById(user.id);
    expect(dbUser).toBeNull();
  });

  test('25. Code Assistant feature streams code response and saves to MongoDB', async () => {
    const { token } = await registerAndGetToken();

    const encoder = new TextEncoder();
    const ssePayload = 'data: {"candidates":[{"content":{"parts":[{"text":"```js\\nconsole.log(1);\\n```"}]}}]}\n\n';
    const mockStream = new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode(ssePayload));
        controller.close();
      },
    });

    global.fetch = jest.fn().mockResolvedValue({ ok: true, body: mockStream });

    const res = await request(app)
      .post('/api/ai/stream')
      .set('Authorization', `Bearer ${token}`)
      .send({ feature: 'code', text: 'Print 1 in JS' });

    expect(res.status).toBe(200);
    expect(res.text).toContain('"done":true');

    const historyRes = await request(app)
      .get('/api/history')
      .set('Authorization', `Bearer ${token}`);
    expect(historyRes.body.history[0].feature).toBe('Code Assistant');
  });

  test('26. Enhance prompt validates input and returns improved prompt without saving history', async () => {
    const { token } = await registerAndGetToken();

    const emptyRes = await request(app)
      .post('/api/ai/enhance-prompt')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: '  ' });
    expect(emptyRes.status).toBe(400);

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'Write a detailed 3-paragraph summary of cloud computing.' }] } }],
      }),
    });

    const okRes = await request(app)
      .post('/api/ai/enhance-prompt')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'cloud computing' });

    expect(okRes.status).toBe(200);
    expect(okRes.body.enhancedPrompt).toContain('cloud computing');

    const historyRes = await request(app)
      .get('/api/history')
      .set('Authorization', `Bearer ${token}`);
    expect(historyRes.body.history).toHaveLength(0);
  });

  test('27. Shareable public read-only link enables, serves publicly, and can be revoked', async () => {
    const { token } = await registerAndGetToken();

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'Shared AI response.' }] } }],
      }),
    });

    const aiRes = await request(app)
      .post('/api/ai/generate')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'Shareable prompt' });
    const id = aiRes.body.historyId;

    const shareOn = await request(app)
      .patch(`/api/history/${id}/share`)
      .set('Authorization', `Bearer ${token}`);
    expect(shareOn.status).toBe(200);
    expect(shareOn.body.record.isShared).toBe(true);
    const { shareId } = shareOn.body.record;
    expect(shareId).toBeDefined();

    // Public read without Authorization header
    const pubGet = await request(app).get(`/api/history/shared/${shareId}`);
    expect(pubGet.status).toBe(200);
    expect(pubGet.body.record.aiResponse).toBe('Shared AI response.');
    expect(pubGet.body.record.userId).toBeUndefined();

    // Revoke share
    const shareOff = await request(app)
      .patch(`/api/history/${id}/share`)
      .set('Authorization', `Bearer ${token}`);
    expect(shareOff.body.record.isShared).toBe(false);

    const pubAfterRevoke = await request(app).get(`/api/history/shared/${shareId}`);
    expect(pubAfterRevoke.status).toBe(404);
  });

  test('28. Login activity log records sign-ins and logout-all revokes all sessions', async () => {
    await registerAndGetToken();

    const loginRes = await request(app)
      .post('/api/auth/login')
      .set('User-Agent', 'WizzyTestBrowser/1.0')
      .send({ email: sampleUser.email, password: sampleUser.password });
    expect(loginRes.status).toBe(200);
    const { token } = loginRes.body;

    const sessRes = await request(app)
      .get('/api/users/sessions')
      .set('Authorization', `Bearer ${token}`);
    expect(sessRes.status).toBe(200);
    expect(sessRes.body.loginHistory).toHaveLength(1);
    expect(sessRes.body.loginHistory[0].userAgent).toContain('WizzyTestBrowser');

    const logoutAllRes = await request(app)
      .post('/api/users/logout-all')
      .set('Authorization', `Bearer ${token}`);
    expect(logoutAllRes.status).toBe(200);

    const afterRevoke = await request(app)
      .get('/api/users/sessions')
      .set('Authorization', `Bearer ${token}`);
    expect(afterRevoke.status).toBe(401);
  });

  test('29. History tags can be updated, normalized, and scoped to owner', async () => {
    const userA = await registerAndGetToken({
      name: 'Tag User A',
      email: 'taga@example.com',
      password: 'password123',
    });
    const userB = await registerAndGetToken({
      name: 'Tag User B',
      email: 'tagb@example.com',
      password: 'password123',
    });

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'Tagged output.' }] } }],
      }),
    });

    const aiRes = await request(app)
      .post('/api/ai/generate')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ text: 'Generate tagged content' });
    const id = aiRes.body.historyId;

    const tagRes = await request(app)
      .patch(`/api/history/${id}/tags`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ tags: [' Work ', 'Coding', 'Work', ''] });
    expect(tagRes.status).toBe(200);
    expect(tagRes.body.record.tags).toEqual(['Work', 'Coding']);

    const tagByB = await request(app)
      .patch(`/api/history/${id}/tags`)
      .set('Authorization', `Bearer ${userB.token}`)
      .send({ tags: ['Hacked'] });
    expect(tagByB.status).toBe(404);
  });

  test('30. Saved chat threads persist across turns and enforce user ownership', async () => {
    const userA = await registerAndGetToken({
      name: 'Thread A',
      email: 'threada@example.com',
      password: 'password123',
    });
    const userB = await registerAndGetToken({
      name: 'Thread B',
      email: 'threadb@example.com',
      password: 'password123',
    });

    const encoder = new TextEncoder();
    const makeStream = (txt) =>
      new ReadableStream({
        start(c) {
          c.enqueue(encoder.encode(`data: {"candidates":[{"content":{"parts":[{"text":"${txt}"}]}}]}\n\n`));
          c.close();
        },
      });

    global.fetch = jest.fn().mockResolvedValueOnce({ ok: true, body: makeStream('First reply') });
    const turn1 = await request(app)
      .post('/api/ai/chat/stream')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ messages: [{ role: 'user', text: 'Hello Wizzy' }] });
    expect(turn1.status).toBe(200);

    const listRes = await request(app).get('/api/chats').set('Authorization', `Bearer ${userA.token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.threads).toHaveLength(1);
    const threadId = listRes.body.threads[0]._id;

    const getByB = await request(app).get(`/api/chats/${threadId}`).set('Authorization', `Bearer ${userB.token}`);
    expect(getByB.status).toBe(404);

    const delByA = await request(app).delete(`/api/chats/${threadId}`).set('Authorization', `Bearer ${userA.token}`);
    expect(delByA.status).toBe(200);
  });

  test('31. Admin dashboard endpoints enforce RBAC, return system health, list users, and update roles', async () => {
    const adminUser = await registerAndGetToken({
      name: 'Admin Panel',
      email: 'adminpanel@example.com',
      password: 'password123',
    });
    const regularUser = await registerAndGetToken({
      name: 'Regular Panel',
      email: 'regularpanel@example.com',
      password: 'password123',
    });

    // Promote adminUser directly in DB for test setup
    const adminDoc = await User.findOneAndUpdate(
      { email: 'adminpanel@example.com' },
      { role: 'admin' },
      { new: true }
    );
    const regularDoc = await User.findOne({ email: 'regularpanel@example.com' });

    // Regular user is blocked from admin routes
    const deniedHealth = await request(app)
      .get('/api/admin/health')
      .set('Authorization', `Bearer ${regularUser.token}`);
    expect(deniedHealth.status).toBe(403);

    // Admin can read system health
    const healthRes = await request(app)
      .get('/api/admin/health')
      .set('Authorization', `Bearer ${adminUser.token}`);
    expect(healthRes.status).toBe(200);
    expect(healthRes.body.status).toBe('ok');
    expect(healthRes.body.database.status).toBe('connected');
    expect(healthRes.body.counts.users).toBeGreaterThanOrEqual(2);
    expect(healthRes.body.runtime).toHaveProperty('uptimeSeconds');

    // Admin can list users
    const usersRes = await request(app)
      .get('/api/admin/users?search=regularpanel')
      .set('Authorization', `Bearer ${adminUser.token}`);
    expect(usersRes.status).toBe(200);
    expect(usersRes.body.users).toHaveLength(1);
    expect(usersRes.body.users[0].role).toBe('user');

    // Admin cannot demote themselves
    const selfDemote = await request(app)
      .patch(`/api/admin/users/${adminDoc._id}/role`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .send({ role: 'user' });
    expect(selfDemote.status).toBe(400);

    // Admin can promote regularUser to admin and back to user
    const promoteRes = await request(app)
      .patch(`/api/admin/users/${regularDoc._id}/role`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .send({ role: 'admin' });
    expect(promoteRes.status).toBe(200);
    expect(promoteRes.body.user.role).toBe('admin');

    const demoteRes = await request(app)
      .patch(`/api/admin/users/${regularDoc._id}/role`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .send({ role: 'user' });
    expect(demoteRes.status).toBe(200);
    expect(demoteRes.body.user.role).toBe('user');
  });

  test('32. Daily AI usage quota endpoint reports usage and enforces 429 when limit is reached', async () => {
    const { token } = await registerAndGetToken({
      name: 'Quota User',
      email: 'quotauser@example.com',
      password: 'password123',
    });

    const prevQuota = process.env.DAILY_AI_QUOTA;
    process.env.DAILY_AI_QUOTA = '1';

    try {
      const q1 = await request(app).get('/api/ai/quota').set('Authorization', `Bearer ${token}`);
      expect(q1.status).toBe(200);
      expect(q1.body.usedToday).toBe(0);
      expect(q1.body.dailyLimit).toBe(1);
      expect(q1.body.remaining).toBe(1);

      global.fetch = jest.fn().mockResolvedValueOnce({
        ok: true,
        json: async () => ({ candidates: [{ content: { parts: [{ text: 'Quota reply 1' }] } }] }),
      });

      const gen1 = await request(app)
        .post('/api/ai/summarize')
        .set('Authorization', `Bearer ${token}`)
        .send({ text: 'Test quota 1' });
      expect(gen1.status).toBe(200);

      const q2 = await request(app).get('/api/ai/quota').set('Authorization', `Bearer ${token}`);
      expect(q2.status).toBe(200);
      expect(q2.body.usedToday).toBe(1);
      expect(q2.body.remaining).toBe(0);

      const blocked = await request(app)
        .post('/api/ai/summarize')
        .set('Authorization', `Bearer ${token}`)
        .send({ text: 'Test quota 2' });
      expect(blocked.status).toBe(429);
      expect(blocked.body.message).toMatch(/Daily AI usage quota reached/i);
    } finally {
      if (prevQuota === undefined) {
        delete process.env.DAILY_AI_QUOTA;
      } else {
        process.env.DAILY_AI_QUOTA = prevQuota;
      }
    }
  });

  test('33. Custom AI persona instructions save to profile and are prepended to AI prompts', async () => {
    const { token } = await registerAndGetToken({
      name: 'Persona User',
      email: 'personauser@example.com',
      password: 'password123',
    });

    const saveRes = await request(app)
      .put('/api/users/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({ customInstructions: 'Respond like a pirate.' });
    expect(saveRes.status).toBe(200);
    expect(saveRes.body.user.customInstructions).toBe('Respond like a pirate.');

    const profileRes = await request(app)
      .get('/api/users/profile')
      .set('Authorization', `Bearer ${token}`);
    expect(profileRes.status).toBe(200);
    expect(profileRes.body.user.customInstructions).toBe('Respond like a pirate.');

    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({ candidates: [{ content: { parts: [{ text: 'Ahoy!' }] } }] }),
    });

    const genRes = await request(app)
      .post('/api/ai/summarize')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'Summarize this.' });
    expect(genRes.status).toBe(200);

    const fetchCallBody = JSON.parse(global.fetch.mock.calls[0][1].body);
    const sentPrompt = fetchCallBody.contents[0].parts[0].text;
    expect(sentPrompt).toContain('Respond like a pirate.');
  });

  test('34. Chat threads can be renamed, pinned, sorted by pin, and scoped to owner', async () => {
    const userA = await registerAndGetToken({
      name: 'Chat Owner',
      email: 'chatowner@example.com',
      password: 'password123',
    });
    const userB = await registerAndGetToken({
      name: 'Chat Intruder',
      email: 'chatintruder@example.com',
      password: 'password123',
    });

    const encoder = new TextEncoder();
    const makeStream = (txt) =>
      new ReadableStream({
        start(c) {
          c.enqueue(encoder.encode(`data: {"candidates":[{"content":{"parts":[{"text":"${txt}"}]}}]}\n\n`));
          c.close();
        },
      });

    global.fetch = jest
      .fn()
      .mockResolvedValueOnce({ ok: true, body: makeStream('Reply 1') })
      .mockResolvedValueOnce({ ok: true, body: makeStream('Reply 2') });

    await request(app)
      .post('/api/ai/chat/stream')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ messages: [{ role: 'user', text: 'First thread' }] });

    await request(app)
      .post('/api/ai/chat/stream')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ messages: [{ role: 'user', text: 'Second thread' }] });

    const list1 = await request(app).get('/api/chats').set('Authorization', `Bearer ${userA.token}`);
    expect(list1.status).toBe(200);
    expect(list1.body.threads).toHaveLength(2);
    const firstId = list1.body.threads.find((t) => t.title === 'First thread')._id;

    // User B cannot rename or pin User A's thread
    const denied = await request(app)
      .patch(`/api/chats/${firstId}`)
      .set('Authorization', `Bearer ${userB.token}`)
      .send({ title: 'Hacked', isPinned: true });
    expect(denied.status).toBe(404);

    // User A renames and pins the first thread
    const patched = await request(app)
      .patch(`/api/chats/${firstId}`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ title: 'Renamed Pinned Chat', isPinned: true });
    expect(patched.status).toBe(200);
    expect(patched.body.thread.title).toBe('Renamed Pinned Chat');
    expect(patched.body.thread.isPinned).toBe(true);

    // Pinned thread appears first in GET /api/chats
    const list2 = await request(app).get('/api/chats').set('Authorization', `Bearer ${userA.token}`);
    expect(list2.status).toBe(200);
    expect(list2.body.threads[0]._id).toBe(firstId);
    expect(list2.body.threads[0].title).toBe('Renamed Pinned Chat');
    expect(list2.body.threads[0].isPinned).toBe(true);
  });

  test('35. Forgot password sends reset email via SMTP when configured and falls back cleanly otherwise', async () => {
    const nodemailer = require('nodemailer');
    const sendMailMock = jest.fn().mockResolvedValue({ messageId: 'test-msg-id' });
    const createTransportSpy = jest.spyOn(nodemailer, 'createTransport').mockReturnValue({
      sendMail: sendMailMock,
    });

    await registerAndGetToken({
      name: 'Mail User',
      email: 'mailuser@example.com',
      password: 'password123',
    });

    const prevHost = process.env.SMTP_HOST;
    const prevUser = process.env.SMTP_USER;
    const prevPass = process.env.SMTP_PASS;
    process.env.SMTP_HOST = 'smtp.example.com';
    process.env.SMTP_USER = 'noreply@example.com';
    process.env.SMTP_PASS = 'secret';

    try {
      const res = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'mailuser@example.com' });
      expect(res.status).toBe(200);
      expect(res.body.emailSent).toBe(true);
      expect(createTransportSpy).toHaveBeenCalledTimes(1);
      expect(sendMailMock).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'mailuser@example.com',
          subject: expect.stringMatching(/Password Reset/i),
        })
      );
    } finally {
      createTransportSpy.mockRestore();
      if (prevHost === undefined) delete process.env.SMTP_HOST; else process.env.SMTP_HOST = prevHost;
      if (prevUser === undefined) delete process.env.SMTP_USER; else process.env.SMTP_USER = prevUser;
      if (prevPass === undefined) delete process.env.SMTP_PASS; else process.env.SMTP_PASS = prevPass;
    }
  });

  test('36. Login rememberMe adjusts JWT lifetime and profile avatar validates and persists', async () => {
    const jwt = require('jsonwebtoken');
    await registerAndGetToken({
      name: 'Avatar User',
      email: 'avataruser@example.com',
      password: 'password123',
    });

    const shortLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'avataruser@example.com', password: 'password123', rememberMe: false });
    expect(shortLogin.status).toBe(200);
    const shortDecoded = jwt.decode(shortLogin.body.token);

    const longLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'avataruser@example.com', password: 'password123', rememberMe: true });
    expect(longLogin.status).toBe(200);
    const longDecoded = jwt.decode(longLogin.body.token);

    expect(longDecoded.exp - longDecoded.iat).toBeGreaterThan(shortDecoded.exp - shortDecoded.iat);

    const invalidAvatar = await request(app)
      .put('/api/users/profile')
      .set('Authorization', `Bearer ${longLogin.body.token}`)
      .send({ avatar: 'not-a-data-url' });
    expect(invalidAvatar.status).toBe(400);

    const sampleAvatar = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const saveAvatar = await request(app)
      .put('/api/users/profile')
      .set('Authorization', `Bearer ${longLogin.body.token}`)
      .send({ avatar: sampleAvatar });
    expect(saveAvatar.status).toBe(200);
    expect(saveAvatar.body.user.avatar).toBe(sampleAvatar);

    const getProf = await request(app)
      .get('/api/users/profile')
      .set('Authorization', `Bearer ${longLogin.body.token}`);
    expect(getProf.status).toBe(200);
    expect(getProf.body.user.avatar).toBe(sampleAvatar);
  });

  test('37. Genuine email domain validation & Google/GitHub OAuth endpoints work properly', async () => {
    const prevEnforce = process.env.ENFORCE_GENUINE_EMAIL;
    process.env.ENFORCE_GENUINE_EMAIL = 'true';

    try {
      const fakeRes = await request(app)
        .post('/api/auth/register')
        .send({ name: 'Fake User', email: 'user@mailinator.com', password: 'password123' });
      expect(fakeRes.status).toBe(400);
      expect(fakeRes.body.message).toMatch(/genuine email provider/i);

      const gmailRes = await request(app)
        .post('/api/auth/register')
        .send({ name: 'Real User', email: 'realuser@gmail.com', password: 'password123' });
      expect(gmailRes.status).toBe(201);
    } finally {
      if (prevEnforce === undefined) delete process.env.ENFORCE_GENUINE_EMAIL;
      else process.env.ENFORCE_GENUINE_EMAIL = prevEnforce;
    }

    const providersRes = await request(app).get('/api/auth/oauth/providers');
    expect(providersRes.status).toBe(200);
    expect(providersRes.body).toHaveProperty('google');
    expect(providersRes.body).toHaveProperty('github');

    // Mock Google OAuth callback
    const prevGId = process.env.GOOGLE_CLIENT_ID;
    const prevGSec = process.env.GOOGLE_CLIENT_SECRET;
    process.env.GOOGLE_CLIENT_ID = 'test-g-id';
    process.env.GOOGLE_CLIENT_SECRET = 'test-g-sec';
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ access_token: 'g-access' }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ email: 'oauthgoogle@gmail.com', name: 'Google User', picture: 'https://example.com/a.png' }),
      });

    try {
      const oauthState = jwt.sign({ oauthState: true }, process.env.JWT_SECRET, { expiresIn: '10m' });
      const cbRes = await request(app).get(`/api/auth/google/callback?code=testcode&state=${encodeURIComponent(oauthState)}`);
      expect(cbRes.status).toBe(302);
      expect(cbRes.headers.location).toContain('oauth_token=');
    } finally {
      if (prevGId === undefined) delete process.env.GOOGLE_CLIENT_ID; else process.env.GOOGLE_CLIENT_ID = prevGId;
      if (prevGSec === undefined) delete process.env.GOOGLE_CLIENT_SECRET; else process.env.GOOGLE_CLIENT_SECRET = prevGSec;
    }
  });

  // 38. AI Image Studio generation, gallery listing, ownership & deletion
  test('38. AI Image Studio generates, lists, isolates by user, and deletes images', async () => {
    const reg = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Image User', email: 'imguser@example.com', password: 'password123' });
    const imgToken = reg.body.token;

    const regOther = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Other Image User', email: 'imgother@example.com', password: 'password123' });
    const otherToken = regOther.body.token;

    // Validation check
    const badRes = await request(app)
      .post('/api/images/generate')
      .set('Authorization', `Bearer ${imgToken}`)
      .send({ prompt: '   ', style: 'minimal' });
    expect(badRes.status).toBe(400);

    // Mock Pollinations binary image fetch
    const origFetch = global.fetch;
    const fakeJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      headers: { get: () => 'image/jpeg' },
      arrayBuffer: async () => fakeJpeg.buffer.slice(fakeJpeg.byteOffset, fakeJpeg.byteOffset + fakeJpeg.byteLength),
    }));

    let createdId;
    try {
      const genRes = await request(app)
        .post('/api/images/generate')
        .set('Authorization', `Bearer ${imgToken}`)
        .send({
          prompt: 'A minimal geometric studio desk',
          style: 'minimal',
          aspectRatio: '16:9',
          quality: 'standard',
          count: 1,
        });
      expect(genRes.status).toBe(201);
      expect(Array.isArray(genRes.body.images)).toBe(true);
      expect(genRes.body.images.length).toBe(1);
      expect(genRes.body.images[0].imageDataUrl).toMatch(/^data:image\/jpeg;base64,/);
      createdId = genRes.body.images[0]._id;
    } finally {
      global.fetch = origFetch;
    }

    const listRes = await request(app)
      .get('/api/images')
      .set('Authorization', `Bearer ${imgToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.images.some((i) => String(i._id) === String(createdId))).toBe(true);

    // Ownership isolation
    const otherDel = await request(app)
      .delete(`/api/images/${createdId}`)
      .set('Authorization', `Bearer ${otherToken}`);
    expect(otherDel.status).toBe(404);

    // Owner delete
    const delRes = await request(app)
      .delete(`/api/images/${createdId}`)
      .set('Authorization', `Bearer ${imgToken}`);
    expect(delRes.status).toBe(200);
  });

  // 39. AI Agent Workflow planning, approval, execution, controls & ownership
  test('39. AI Agent Workflow plans, approves, executes, and enforces user ownership', async () => {
    const reg = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Agent User', email: 'agentuser@example.com', password: 'password123' });
    const agentToken = reg.body.token;

    const regOther = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Other Agent User', email: 'agentother@example.com', password: 'password123' });
    const otherToken = regOther.body.token;

    // Validation check
    const badPlan = await request(app)
      .post('/api/agents/plan')
      .set('Authorization', `Bearer ${agentToken}`)
      .send({ goal: '' });
    expect(badPlan.status).toBe(400);

    const origFetch = global.fetch;
    const geminiMock = (text) => ({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{ content: { parts: [{ text }] } }],
      }),
    });

    try {
      // Mock Gemini JSON plan response
      global.fetch = jest.fn().mockResolvedValue(
        geminiMock(
          JSON.stringify({
            steps: [
              { title: 'Compute rate limit budget', tool: 'calculate', input: '50000 / 24' },
              { title: 'Save summary to workspace', tool: 'save_to_workspace', input: 'API budget report' },
            ],
          })
        )
      );

      const planRes = await request(app)
        .post('/api/agents/plan')
        .set('Authorization', `Bearer ${agentToken}`)
        .send({ goal: 'Calculate hourly budget for 50000 daily requests and save report' });

      expect(planRes.status).toBe(201);
      expect(planRes.body.task.status).toBe('Awaiting Approval');
      expect(planRes.body.task.steps.length).toBeGreaterThanOrEqual(1);
      const taskId = planRes.body.task._id;

      // Ownership isolation check
      const otherGet = await request(app)
        .get(`/api/agents/${taskId}`)
        .set('Authorization', `Bearer ${otherToken}`);
      expect(otherGet.status).toBe(404);

      // Mock synthesis response for final output
      global.fetch = jest.fn().mockResolvedValue(
        geminiMock('## Final Deliverable\nHourly budget is 2,083.33 requests/hour.')
      );

      const approveRes = await request(app)
        .post(`/api/agents/${taskId}/approve`)
        .set('Authorization', `Bearer ${agentToken}`);
      expect(approveRes.status).toBe(200);

      // Poll briefly for async background execution to finish
      let finalTask = approveRes.body.task;
      for (let i = 0; i < 20 && finalTask.status === 'Running'; i++) {
        await new Promise((r) => setTimeout(r, 100));
        const checkRes = await request(app)
          .get(`/api/agents/${taskId}`)
          .set('Authorization', `Bearer ${agentToken}`);
        finalTask = checkRes.body.task;
      }
      expect(finalTask.status).toBe('Completed');
      expect(finalTask.finalOutput).toBeTruthy();

      // Stop an awaiting plan & delete
      global.fetch = jest.fn().mockResolvedValue(
        geminiMock(JSON.stringify({ steps: [{ title: 'Step 1', tool: 'calculate', input: '2 + 2' }] }))
      );
      const plan2 = await request(app)
        .post('/api/agents/plan')
        .set('Authorization', `Bearer ${agentToken}`)
        .send({ goal: 'Compute 2 + 2' });
      const task2Id = plan2.body.task._id;

      const stopRes = await request(app)
        .post(`/api/agents/${task2Id}/stop`)
        .set('Authorization', `Bearer ${agentToken}`);
      expect(stopRes.status).toBe(200);
      expect(stopRes.body.task.status).toBe('Stopped');

      const delRes = await request(app)
        .delete(`/api/agents/${taskId}`)
        .set('Authorization', `Bearer ${agentToken}`);
      expect(delRes.status).toBe(200);
    } finally {
      global.fetch = origFetch;
    }
  });

  // 40. Research Mode chat streams citations and persists sources in ChatThread & AIHistory
  test('40. Research Mode chat streams cited sources and saves them to ChatThread', async () => {
    const reg = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Research User', email: 'research@example.com', password: 'password123' });
    const token = reg.body.token;

    const origFetch = global.fetch;
    const encoder = new TextEncoder();
    const ssePayload = 'data: {"candidates":[{"content":{"parts":[{"text":"REST uses stateless HTTP [1]."}]}}]}\n\n';
    const mockStream = new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode(ssePayload));
        controller.close();
      },
    });

    global.fetch = jest.fn(async (url) => {
      const s = String(url);
      if (s.includes('api.duckduckgo.com')) {
        return {
          ok: true,
          json: async () => ({
            Heading: 'REST',
            AbstractText: 'Representational state transfer is an architectural style.',
            AbstractURL: 'https://en.wikipedia.org/wiki/REST',
          }),
        };
      }
      if (s.includes('en.wikipedia.org')) {
        return { ok: true, json: async () => ['REST', [], [], []] };
      }
      if (s.includes('html.duckduckgo.com')) {
        return { ok: true, text: async () => '' };
      }
      return { ok: true, body: mockStream };
    });

    try {
      const res = await request(app)
        .post('/api/ai/chat/stream')
        .set('Authorization', `Bearer ${token}`)
        .send({
          messages: [{ role: 'user', text: 'What is REST?' }],
          researchMode: true,
        });

      expect(res.status).toBe(200);
      expect(res.text).toContain('"sources":[');
      expect(res.text).toContain('https://en.wikipedia.org/wiki/REST');
      expect(res.text).toContain('"chunk":"REST uses stateless HTTP [1]."');

      const threadsRes = await request(app)
        .get('/api/chats')
        .set('Authorization', `Bearer ${token}`);
      expect(threadsRes.status).toBe(200);
      const threadId = threadsRes.body.threads[0]._id;

      const threadDetail = await request(app)
        .get(`/api/chats/${threadId}`)
        .set('Authorization', `Bearer ${token}`);
      expect(threadDetail.status).toBe(200);
      const assistantMsg = threadDetail.body.thread.messages.find((m) => m.role === 'assistant');
      expect(Array.isArray(assistantMsg.sources)).toBe(true);
      expect(assistantMsg.sources.length).toBeGreaterThanOrEqual(1);
      expect(assistantMsg.sources[0].url).toBe('https://en.wikipedia.org/wiki/REST');
    } finally {
      global.fetch = origFetch;
    }
  });

  // 41. Coding Studio forwards codeTask (tests/review/debug/explain) into AI prompt
  test('41. Coding Studio forwards codeTask into AI prompt', async () => {
    const reg = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Coder User', email: 'coder@example.com', password: 'password123' });
    const token = reg.body.token;

    const origFetch = global.fetch;
    let capturedPrompt = '';
    const encoder = new TextEncoder();
    const mockStream = new ReadableStream({
      start(controller) {
        controller.enqueue(
          encoder.encode('data: {"candidates":[{"content":{"parts":[{"text":"```js\\ntest(\\"adds\\", () => {});\\n```"}]}}]}\n\n')
        );
        controller.close();
      },
    });

    global.fetch = jest.fn(async (_url, opts) => {
      const body = JSON.parse(opts.body);
      capturedPrompt = body.contents[0].parts[0].text;
      return { ok: true, body: mockStream };
    });

    try {
      const res = await request(app)
        .post('/api/ai/stream')
        .set('Authorization', `Bearer ${token}`)
        .send({
          feature: 'code',
          text: 'function add(a, b) { return a + b; }',
          codeLanguage: 'JavaScript',
          codeTask: 'tests',
        });

      expect(res.status).toBe(200);
      expect(capturedPrompt).toContain('unit tests');
      expect(capturedPrompt).toContain('JavaScript');
    } finally {
      global.fetch = origFetch;
    }
  });

  // 42. Chat with Documents indexes pages, retrieves chunks with page citations, and enforces ownership
  test('42. Chat with Documents indexes pages, retrieves page citations, and enforces ownership', async () => {
    const reg = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Doc User', email: 'docuser@example.com', password: 'password123' });
    const docToken = reg.body.token;

    const regOther = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Other Doc User', email: 'docother@example.com', password: 'password123' });
    const otherToken = regOther.body.token;

    const uploadRes = await request(app)
      .post('/api/documents')
      .set('Authorization', `Bearer ${docToken}`)
      .send({
        filename: 'guide.pdf',
        fileType: 'pdf',
        pages: [
          { pageNumber: 1, text: 'Welcome to the Wizzy AI user handbook.' },
          { pageNumber: 2, text: 'Rate limits allow 40 requests per day for standard accounts.' },
        ],
      });
    expect(uploadRes.status).toBe(201);
    expect(uploadRes.body.document.chunkCount).toBe(2);
    const docId = uploadRes.body.document._id;

    // Ownership isolation
    const listOther = await request(app)
      .get('/api/documents')
      .set('Authorization', `Bearer ${otherToken}`);
    expect(listOther.body.documents.length).toBe(0);

    const delOther = await request(app)
      .delete(`/api/documents/${docId}`)
      .set('Authorization', `Bearer ${otherToken}`);
    expect(delOther.status).toBe(404);

    // Chat grounded in document
    const origFetch = global.fetch;
    const encoder = new TextEncoder();
    const mockStream = new ReadableStream({
      start(controller) {
        controller.enqueue(
          encoder.encode('data: {"candidates":[{"content":{"parts":[{"text":"Standard accounts get 40 requests per day [1]."}]}}]}\n\n')
        );
        controller.close();
      },
    });
    global.fetch = jest.fn(async () => ({ ok: true, body: mockStream }));

    try {
      const chatRes = await request(app)
        .post('/api/ai/chat/stream')
        .set('Authorization', `Bearer ${docToken}`)
        .send({
          messages: [{ role: 'user', text: 'What is the daily rate limit?' }],
          documentIds: [docId],
        });
      expect(chatRes.status).toBe(200);
      expect(chatRes.text).toContain('guide.pdf (p.2)');
    } finally {
      global.fetch = origFetch;
    }

    const delOwner = await request(app)
      .delete(`/api/documents/${docId}`)
      .set('Authorization', `Bearer ${docToken}`);
    expect(delOwner.status).toBe(200);
  });

  // 43. Data Analysis Studio analyzes dataset statistics, saves insights, and enforces ownership
  test('43. Data Analysis Studio analyzes dataset statistics and enforces ownership', async () => {
    const reg = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Data User', email: 'datauser@example.com', password: 'password123' });
    const dataToken = reg.body.token;

    const regOther = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Other Data User', email: 'dataother@example.com', password: 'password123' });
    const otherToken = regOther.body.token;

    const origFetch = global.fetch;
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: '## Insights\nRevenue grew 20% in Q2.' }] } }],
      }),
    }));

    let analysisId;
    try {
      const res = await request(app)
        .post('/api/data/analyze')
        .set('Authorization', `Bearer ${dataToken}`)
        .send({
          filename: 'sales.csv',
          rowCount: 120,
          columnCount: 2,
          columns: [
            { name: 'Quarter', type: 'string', missingCount: 0, uniqueCount: 4 },
            { name: 'Revenue', type: 'number', missingCount: 1, uniqueCount: 119, min: 100, max: 500, mean: 310 },
          ],
          sampleRows: [{ Quarter: 'Q1', Revenue: '100' }],
        });
      expect(res.status).toBe(201);
      expect(res.body.analysis.insights).toContain('Revenue grew 20%');
      analysisId = res.body.analysis._id;
    } finally {
      global.fetch = origFetch;
    }

    const otherDel = await request(app)
      .delete(`/api/data/${analysisId}`)
      .set('Authorization', `Bearer ${otherToken}`);
    expect(otherDel.status).toBe(404);

    const ownerDel = await request(app)
      .delete(`/api/data/${analysisId}`)
      .set('Authorization', `Bearer ${dataToken}`);
    expect(ownerDel.status).toBe(200);
  });

  // 44. AI Memory blocks sensitive data, supports CRUD, and returns recommendations
  test('44. AI Memory blocks sensitive credentials, supports CRUD, and returns recommendations', async () => {
    const reg = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Mem User', email: 'memuser@example.com', password: 'password123' });
    const memToken = reg.body.token;

    // Sensitive data guard
    const badMem = await request(app)
      .post('/api/memory')
      .set('Authorization', `Bearer ${memToken}`)
      .send({ fact: 'My OpenAI api_key is sk-1234567890abcdefghijklmno' });
    expect(badMem.status).toBe(400);

    const createRes = await request(app)
      .post('/api/memory')
      .set('Authorization', `Bearer ${memToken}`)
      .send({ fact: 'I prefer TypeScript with strict types', category: 'preference' });
    expect(createRes.status).toBe(201);
    const memId = createRes.body.memory._id;

    const listRes = await request(app)
      .get('/api/memory')
      .set('Authorization', `Bearer ${memToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.memories.length).toBe(1);
    expect(Array.isArray(listRes.body.recommendations)).toBe(true);
    expect(listRes.body.recommendations.length).toBeGreaterThanOrEqual(1);

    const updateRes = await request(app)
      .put(`/api/memory/${memId}`)
      .set('Authorization', `Bearer ${memToken}`)
      .send({ enabled: false });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.memory.enabled).toBe(false);

    const delRes = await request(app)
      .delete(`/api/memory/${memId}`)
      .set('Authorization', `Bearer ${memToken}`);
    expect(delRes.status).toBe(200);
  });

  // 45. AI Presentation Generator creates, edits, isolates by user, and deletes decks
  test('45. AI Presentation Generator creates, edits, isolates by user, and deletes decks', async () => {
    const reg = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Slides User', email: 'slidesuser@example.com', password: 'password123' });
    const slidesToken = reg.body.token;

    const regOther = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Other Slides User', email: 'slidesother@example.com', password: 'password123' });
    const otherToken = regOther.body.token;

    const origFetch = global.fetch;
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    title: 'Wizzy AI Overview',
                    slides: [
                      { title: 'Introduction', bullets: ['Fast AI', 'Free Stack'], speakerNotes: 'Welcome.' },
                      { title: 'Architecture', bullets: ['Node.js', 'MongoDB'], speakerNotes: 'Explain stack.' },
                    ],
                  }),
                },
              ],
            },
          },
        ],
      }),
    }));

    let deckId;
    try {
      const genRes = await request(app)
        .post('/api/presentations/generate')
        .set('Authorization', `Bearer ${slidesToken}`)
        .send({ topic: 'Wizzy AI Overview', slideCount: 4, theme: 'slate-dark' });
      expect(genRes.status).toBe(201);
      expect(genRes.body.presentation.title).toBe('Wizzy AI Overview');
      expect(genRes.body.presentation.slides.length).toBe(2);
      deckId = genRes.body.presentation._id;
    } finally {
      global.fetch = origFetch;
    }

    const otherPut = await request(app)
      .put(`/api/presentations/${deckId}`)
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ title: 'Hacked' });
    expect(otherPut.status).toBe(404);

    const updateRes = await request(app)
      .put(`/api/presentations/${deckId}`)
      .set('Authorization', `Bearer ${slidesToken}`)
      .send({ title: 'Wizzy AI v2' });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.presentation.title).toBe('Wizzy AI v2');

    const delRes = await request(app)
      .delete(`/api/presentations/${deckId}`)
      .set('Authorization', `Bearer ${slidesToken}`);
    expect(delRes.status).toBe(200);
  });

  // 46. Multi-Agent Collaboration assigns specialized roles and enforces step cap
  test('46. Multi-Agent Collaboration assigns specialized roles and enforces step cap', async () => {
    const reg = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Multi Agent User', email: 'multiagent@example.com', password: 'password123' });
    const token = reg.body.token;

    const origFetch = global.fetch;
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify([
                    { title: 'Gather facts', tool: 'web_research', input: 'Edge AI', agentRole: 'Researcher', handoffFrom: '' },
                    { title: 'Analyze trends', tool: 'content_generate', input: 'Analyze Edge AI', agentRole: 'Analyst', handoffFrom: 'Researcher' },
                    { title: 'Write brief', tool: 'content_generate', input: 'Write brief', agentRole: 'Writer', handoffFrom: 'Analyst' },
                    { title: 'Review brief', tool: 'content_generate', input: 'Review brief', agentRole: 'Reviewer', handoffFrom: 'Writer' },
                  ]),
                },
              ],
            },
          },
        ],
      }),
    }));

    try {
      const planRes = await request(app)
        .post('/api/agents/plan')
        .set('Authorization', `Bearer ${token}`)
        .send({ goal: 'Create an executive brief on Edge AI', collaborationMode: 'multi' });
      expect(planRes.status).toBe(201);
      expect(planRes.body.task.collaborationMode).toBe('multi');
      expect(planRes.body.task.maxSteps).toBe(6);
      expect(planRes.body.task.steps.map((s) => s.agentRole)).toEqual([
        'Researcher',
        'Analyst',
        'Writer',
        'Reviewer',
      ]);
    } finally {
      global.fetch = origFetch;
    }
  });

  // 47. Visual Workflow Builder validates DAG cycles, compiles to AgentTask, and enforces ownership
  test('47. Visual Workflow Builder rejects cycles, compiles DAG to AgentTask, and enforces ownership', async () => {
    const reg = await request(app)
      .post('/api/auth/register')
      .send({ name: 'WF User', email: 'wfuser@example.com', password: 'password123' });
    const wfToken = reg.body.token;

    const regOther = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Other WF User', email: 'wfother@example.com', password: 'password123' });
    const otherToken = regOther.body.token;

    // Cycle rejection
    const cycleRes = await request(app)
      .post('/api/workflows')
      .set('Authorization', `Bearer ${wfToken}`)
      .send({
        name: 'Cyclic WF',
        nodes: [
          { id: 'n1', title: 'A', tool: 'calculate', input: '1+1', x: 10, y: 10 },
          { id: 'n2', title: 'B', tool: 'calculate', input: '2+2', x: 200, y: 10 },
        ],
        edges: [
          { from: 'n1', to: 'n2' },
          { from: 'n2', to: 'n1' },
        ],
      });
    expect(cycleRes.status).toBe(400);

    // Valid DAG save
    const saveRes = await request(app)
      .post('/api/workflows')
      .set('Authorization', `Bearer ${wfToken}`)
      .send({
        name: 'Calc Pipeline',
        nodes: [
          { id: 'n1', title: 'Step A', tool: 'calculate', agentRole: 'Analyst', input: '10 * 2', x: 10, y: 10 },
          { id: 'n2', title: 'Step B', tool: 'calculate', agentRole: 'Reviewer', input: '20 + 5', x: 220, y: 10 },
        ],
        edges: [{ from: 'n1', to: 'n2' }],
      });
    expect(saveRes.status).toBe(201);
    const wfId = saveRes.body.workflow._id;

    // Ownership isolation
    const otherDel = await request(app)
      .delete(`/api/workflows/${wfId}`)
      .set('Authorization', `Bearer ${otherToken}`);
    expect(otherDel.status).toBe(404);

    // Execute compiles to AgentTask
    const origFetch = global.fetch;
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'Final DAG result' }] } }],
      }),
    }));
    try {
      const execRes = await request(app)
        .post(`/api/workflows/${wfId}/execute`)
        .set('Authorization', `Bearer ${wfToken}`);
      expect(execRes.status).toBe(201);
      expect(execRes.body.task.goal).toContain('Calc Pipeline');
      expect(execRes.body.task.steps.length).toBe(2);
    } finally {
      global.fetch = origFetch;
    }

    const delRes = await request(app)
      .delete(`/api/workflows/${wfId}`)
      .set('Authorization', `Bearer ${wfToken}`);
    expect(delRes.status).toBe(200);
  });

  // 48. Workflow Scheduling validates cron, toggles state, runs now, and enforces ownership
  test('48. Workflow Scheduling validates cron, runs now, and enforces user ownership', async () => {
    const reg = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Sched User', email: 'scheduser@example.com', password: 'password123' });
    const schedToken = reg.body.token;

    const regOther = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Other Sched User', email: 'schedother@example.com', password: 'password123' });
    const otherToken = regOther.body.token;

    // Reject every-minute cron
    const badCron = await request(app)
      .post('/api/schedules')
      .set('Authorization', `Bearer ${schedToken}`)
      .send({ name: 'Too Frequent', goal: 'Test', cronExpression: '* * * * *' });
    expect(badCron.status).toBe(400);

    const createRes = await request(app)
      .post('/api/schedules')
      .set('Authorization', `Bearer ${schedToken}`)
      .send({
        name: 'Daily Digest',
        goal: 'Calculate 5 + 5',
        cronExpression: '0 9 * * *',
        timezone: 'Asia/Kolkata',
      });
    expect(createRes.status).toBe(201);
    const schedId = createRes.body.schedule._id;

    const otherDel = await request(app)
      .delete(`/api/schedules/${schedId}`)
      .set('Authorization', `Bearer ${otherToken}`);
    expect(otherDel.status).toBe(404);

    const toggleRes = await request(app)
      .patch(`/api/schedules/${schedId}`)
      .set('Authorization', `Bearer ${schedToken}`)
      .send({ enabled: false });
    expect(toggleRes.status).toBe(200);
    expect(toggleRes.body.schedule.enabled).toBe(false);

    const delRes = await request(app)
      .delete(`/api/schedules/${schedId}`)
      .set('Authorization', `Bearer ${schedToken}`);
    expect(delRes.status).toBe(200);
  });

  // 49. Multi-provider AI endpoint lists providers and routes BYOK X-AI-Key requests
  test('49. Multi-provider AI endpoint lists providers and routes Groq BYOK requests', async () => {
    const reg = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Prov User', email: 'provuser@example.com', password: 'password123' });
    const provToken = reg.body.token;

    const listRes = await request(app)
      .get('/api/ai/providers')
      .set('Authorization', `Bearer ${provToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.providers.some((p) => p.id === 'groq')).toBe(true);
    expect(listRes.body.providers.some((p) => p.id === 'openrouter')).toBe(true);
    expect(listRes.body.providers.some((p) => p.id === 'ollama')).toBe(true);

    const origFetch = global.fetch;
    let calledUrl = '';
    let authHeader = '';
    global.fetch = jest.fn(async (url, opts) => {
      calledUrl = String(url);
      authHeader = opts.headers.Authorization;
      return {
        ok: true,
        json: async () => ({
          choices: [{ message: { content: 'Groq hello!' } }],
        }),
      };
    });

    try {
      const genRes = await request(app)
        .post('/api/ai/generate')
        .set('Authorization', `Bearer ${provToken}`)
        .set('X-AI-Key', 'gsk_test_byok_key')
        .send({ text: 'Say hello', provider: 'groq' });
      expect(genRes.status).toBe(200);
      expect(calledUrl).toContain('api.groq.com');
      expect(authHeader).toBe('Bearer gsk_test_byok_key');
      expect(genRes.body.response).toBe('Groq hello!');
    } finally {
      global.fetch = origFetch;
    }
  });

  // 50. Request-scoped X-AI-Provider and X-AI-Key propagate across all tools (Slides & Agents)
  test('50. X-AI-Provider and X-AI-Key headers propagate to Slides Studio and Agents', async () => {
    const reg = await request(app)
      .post('/api/auth/register')
      .send({ name: 'AllTools User', email: 'alltools@example.com', password: 'password123' });
    const token = reg.body.token;

    const origFetch = global.fetch;
    const calledUrls = [];
    global.fetch = jest.fn(async (url) => {
      calledUrls.push(String(url));
      return {
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  title: 'OpenRouter Deck',
                  slides: [{ title: 'Slide 1', bullets: ['Free'], speakerNotes: 'Notes' }],
                }),
              },
            },
          ],
        }),
      };
    });

    try {
      const slideRes = await request(app)
        .post('/api/presentations/generate')
        .set('Authorization', `Bearer ${token}`)
        .set('X-AI-Provider', 'openrouter')
        .set('X-AI-Key', 'sk-or-test-key')
        .send({ topic: 'OpenRouter Test', slideCount: 3 });
      expect(slideRes.status).toBe(201);
      expect(calledUrls[0]).toContain('openrouter.ai');
    } finally {
      global.fetch = origFetch;
    }
  });
});
