const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.JWT_SECRET = 'test_security_jwt_secret_wizzy';
process.env.JWT_EXPIRES_IN = '1h';
process.env.AI_PROVIDER = 'gemini';
process.env.GEMINI_API_KEY = 'test_gemini_key';

const app = require('../server');
const User = require('../models/User');
const { redactSecrets } = require('../services/aiService');
const { executeTool } = require('../services/agentTools');

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

beforeEach(async () => {
  await User.deleteMany({});
  jest.restoreAllMocks();
});

describe('Wizzy AI – Red Team & Security Regression Suite', () => {
  async function createUser(name, email) {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name, email, password: 'Password@123' });
    return { token: res.body.token, user: res.body.user };
  }

  test('SEC-01: Unauthenticated requests to all protected endpoints are rejected (401)', async () => {
    const endpoints = [
      ['get', '/api/history'],
      ['get', '/api/chats'],
      ['get', '/api/documents'],
      ['get', '/api/images'],
      ['get', '/api/agents'],
      ['get', '/api/data'],
      ['get', '/api/memory'],
      ['get', '/api/presentations'],
      ['get', '/api/workflows'],
      ['get', '/api/schedules'],
      ['get', '/api/users/profile'],
      ['get', '/api/admin/health'],
    ];
    for (const [method, path] of endpoints) {
      const res = await request(app)[method](path);
      expect(res.status).toBe(401);
    }
  });

  test('SEC-02: Normal user cannot escalate role via mass assignment or access Admin endpoints (403)', async () => {
    const reg = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Attacker', email: 'attacker@gmail.com', password: 'Password@123', role: 'admin' });
    expect(reg.status).toBe(201);
    expect(reg.body.user.role).toBe('user');

    const token = reg.body.token;
    const adminHealth = await request(app).get('/api/admin/health').set('Authorization', `Bearer ${token}`);
    expect(adminHealth.status).toBe(403);

    const adminUsers = await request(app).get('/api/admin/users').set('Authorization', `Bearer ${token}`);
    expect(adminUsers.status).toBe(403);
  });

  test('SEC-03: Tampered, expired, and revoked JWTs are rejected (401)', async () => {
    const { token, user } = await createUser('Victim', 'victim@gmail.com');

    // Tampered JWT signed with wrong secret
    const forged = jwt.sign({ id: user.id, role: 'admin', tv: 0 }, 'wrong_secret', { expiresIn: '1h' });
    const forgedRes = await request(app).get('/api/users/profile').set('Authorization', `Bearer ${forged}`);
    expect(forgedRes.status).toBe(401);

    // Expired JWT
    const expired = jwt.sign({ id: user.id, tv: 0 }, process.env.JWT_SECRET, { expiresIn: '-10s' });
    const expRes = await request(app).get('/api/users/profile').set('Authorization', `Bearer ${expired}`);
    expect(expRes.status).toBe(401);

    // Revoke via logout
    await request(app).post('/api/auth/logout').set('Authorization', `Bearer ${token}`);
    const afterLogout = await request(app).get('/api/users/profile').set('Authorization', `Bearer ${token}`);
    expect(afterLogout.status).toBe(401);
  });

  test('SEC-04: BOLA/IDOR isolation prevents User A from accessing User B resources', async () => {
    const userA = await createUser('User A', 'usera@gmail.com');
    const userB = await createUser('User B', 'userb@gmail.com');

    const docRes = await request(app)
      .post('/api/documents')
      .set('Authorization', `Bearer ${userB.token}`)
      .send({ filename: 'secret-b.txt', fileType: 'txt', text: 'Confidential User B roadmap.' });
    const docId = docRes.body.document._id;

    const memRes = await request(app)
      .post('/api/memory')
      .set('Authorization', `Bearer ${userB.token}`)
      .send({ fact: 'User B prefers Python' });
    const memId = memRes.body.memory._id;

    // User A cannot delete User B's document or memory
    const delDoc = await request(app).delete(`/api/documents/${docId}`).set('Authorization', `Bearer ${userA.token}`);
    expect(delDoc.status).toBe(404);

    const delMem = await request(app).delete(`/api/memory/${memId}`).set('Authorization', `Bearer ${userA.token}`);
    expect(delMem.status).toBe(404);
  });

  test('SEC-05: NoSQL operator injection and prototype pollution keys are stripped', async () => {
    await createUser('Target', 'target@gmail.com');

    const nosqlLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: { $ne: '' }, password: { $ne: '' } });
    expect(nosqlLogin.status).toBe(400);

    const protoRes = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Proto Test',
        email: 'proto@gmail.com',
        password: 'Password@123',
        __proto__: { polluted: true },
      });
    expect(({}).polluted).toBeUndefined();
    expect(protoRes.status).toBe(201);
  });

  test('SEC-06: Forgot-password never leaks resetToken outside NODE_ENV=test', async () => {
    await createUser('Reset Target', 'resettarget@gmail.com');
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development';
    try {
      const res = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'resettarget@gmail.com' });
      expect(res.status).toBe(200);
      expect(res.body.resetToken).toBeUndefined();
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
  });

  test('SEC-07: OAuth callbacks reject missing or forged state parameter (CSRF protection)', async () => {
    const prevId = process.env.GOOGLE_CLIENT_ID;
    const prevSec = process.env.GOOGLE_CLIENT_SECRET;
    process.env.GOOGLE_CLIENT_ID = 'g-id';
    process.env.GOOGLE_CLIENT_SECRET = 'g-sec';
    try {
      const badCb = await request(app).get('/api/auth/google/callback?code=abc&state=forged_state');
      expect(badCb.status).toBe(302);
      expect(badCb.headers.location).toContain('oauth_error=');
    } finally {
      if (prevId === undefined) delete process.env.GOOGLE_CLIENT_ID; else process.env.GOOGLE_CLIENT_ID = prevId;
      if (prevSec === undefined) delete process.env.GOOGLE_CLIENT_SECRET; else process.env.GOOGLE_CLIENT_SECRET = prevSec;
    }
  });

  test('SEC-08: File/Avatar upload rejects SVG/XSS payloads and Memory rejects API keys', async () => {
    const { token } = await createUser('Upload User', 'upload@gmail.com');

    const svgAvatar = await request(app)
      .put('/api/users/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({ avatar: 'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+' });
    expect(svgAvatar.status).toBe(400);

    const secretMem = await request(app)
      .post('/api/memory')
      .set('Authorization', `Bearer ${token}`)
      .send({ fact: 'My secret key is AIzaSyDummyKey12345678901234567890' });
    expect(secretMem.status).toBe(400);
  });

  test('SEC-09: AI output secret redaction & Agent calculate tool blocks code execution', async () => {
    const leaked = 'Here is the key: AIzaSyAbCdEfGhIjKlMnOpQrStUvWxYz123456 and sk-proj1234567890123456789012';
    const scrubbed = redactSecrets(leaked);
    expect(scrubbed).not.toContain('AIzaSy');
    expect(scrubbed).not.toContain('sk-proj');
    expect(scrubbed).toContain('[REDACTED_KEY]');

    await expect(
      executeTool('calculate', 'process.exit(1)', { user: {}, task: { goal: 'hack' }, previousOutputs: [] })
    ).rejects.toThrow(/operators/i);
  });

  test('SEC-10: Admin user search escapes regex metacharacters (ReDoS protection)', async () => {
    const { user } = await createUser('Admin User', 'secadmin@gmail.com');
    await User.findByIdAndUpdate(user.id, { role: 'admin' });
    const adminToken = jwt.sign({ id: user.id, tv: 0, role: 'admin' }, process.env.JWT_SECRET, { expiresIn: '1h' });

    const res = await request(app)
      .get('/api/admin/users?search=' + encodeURIComponent('(a+)+$'))
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
  });
});
