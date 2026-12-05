const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { sendPasswordResetEmail } = require('../services/emailService');

function signToken(user, expiresInOverride) {
  return jwt.sign({ id: user._id, tv: user.tokenVersion || 0, role: user.role || 'user' }, process.env.JWT_SECRET, {
    expiresIn: expiresInOverride || process.env.JWT_EXPIRES_IN || '7d',
  });
}

function sanitizeUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role || 'user',
    avatar: user.avatar || '',
    customInstructions: user.customInstructions || '',
    createdAt: user.createdAt,
  };
}

const GENUINE_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'yahoo.co.in',
  'yahoo.in',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'msn.com',
  'icloud.com',
  'me.com',
  'mac.com',
  'rediffmail.com',
  'proton.me',
  'protonmail.com',
  'zoho.com',
  'aol.com',
  'gmx.com',
  'yandex.com',
]);

const DISPOSABLE_OR_FAKE_DOMAINS = new Set([
  'example.com',
  'test.com',
  'fake.com',
  'mailinator.com',
  'tempmail.com',
  '10minutemail.com',
  'yopmail.com',
  'guerrillamail.com',
  'throwaway.email',
]);

function isGenuineEmailDomain(email) {
  const domain = String(email || '').trim().toLowerCase().split('@')[1] || '';
  if (!domain || DISPOSABLE_OR_FAKE_DOMAINS.has(domain)) return false;
  if (GENUINE_EMAIL_DOMAINS.has(domain)) return true;
  // Allow legitimate institutional/educational/government domains (e.g., .edu, .ac.in, .edu.in, .gov)
  if (/\.(edu|ac\.in|edu\.in|gov|gov\.in)$/.test(domain)) return true;
  return false;
}

/**
 * POST /api/auth/register
 */
async function register(req, res, next) {
  try {
    const { name, email, password } = req.body || {};

    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      return res.status(400).json({ message: 'Full name must be at least 2 characters.' });
    }
    if (!email || typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return res.status(400).json({ message: 'Please provide a valid email address.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const enforceDomain = process.env.NODE_ENV !== 'test' || process.env.ENFORCE_GENUINE_EMAIL === 'true';
    if (enforceDomain && !isGenuineEmailDomain(normalizedEmail)) {
      return res.status(400).json({
        message: 'Please use a genuine email provider (e.g., gmail.com, yahoo.com, outlook.com, icloud.com, rediffmail.com, or .edu/.ac.in).',
      });
    }

    if (!password || typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters long.' });
    }
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password,
      role: 'user',
    });

    const token = signToken(user);
    return res.status(201).json({
      message: 'Registration successful.',
      token,
      user: sanitizeUser(user),
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/auth/login
 */
async function login(req, res, next) {
  try {
    const { email, password, rememberMe } = req.body || {};

    if (!email || !password || typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ message: 'Email and password are required.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail }).select('+password');

    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const ua = String(req.headers['user-agent'] || 'Unknown').slice(0, 120);
    const ip = String(req.headers['x-forwarded-for'] || req.ip || '')
      .split(',')[0]
      .trim()
      .slice(0, 64);
    user.loginHistory = [{ timestamp: new Date(), userAgent: ua, ip }, ...(user.loginHistory || [])].slice(0, 10);
    await user.save({ validateBeforeSave: false });

    const token = signToken(user, rememberMe ? '30d' : '1d');
    return res.status(200).json({
      message: 'Login successful.',
      token,
      user: sanitizeUser(user),
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/auth/me
 */
async function getMe(req, res) {
  return res.status(200).json({
    user: sanitizeUser(req.user),
  });
}

/**
 * POST /api/auth/forgot-password
 */
async function forgotPassword(req, res, next) {
  try {
    const { email } = req.body || {};
    if (!email || typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return res.status(400).json({ message: 'Please provide a valid email address.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });

    if (!user) {
      // Do not reveal whether an email exists
      return res.status(200).json({
        message: 'If an account with that email exists, a password reset token has been generated.',
      });
    }

    const rawToken = crypto.randomBytes(24).toString('hex');
    const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');

    user.resetPasswordToken = hashedToken;
    user.resetPasswordExpires = new Date(Date.now() + 15 * 60 * 1000);
    await user.save({ validateBeforeSave: false });

    const emailResult = await sendPasswordResetEmail({
      to: user.email,
      name: user.name,
      rawToken,
    }).catch((err) => {
      console.error('Password reset email failed:', err.message);
      return { sent: false };
    });

    const payload = {
      message: emailResult.sent
        ? 'Password reset instructions have been sent to your email.'
        : 'Password reset token generated. It expires in 15 minutes.',
      emailSent: Boolean(emailResult.sent),
    };

    if (process.env.NODE_ENV === 'test') {
      payload.resetToken = rawToken;
    }

    return res.status(200).json(payload);
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/auth/reset-password
 */
async function resetPassword(req, res, next) {
  try {
    const { token, password } = req.body || {};

    if (!token || typeof token !== 'string' || !token.trim()) {
      return res.status(400).json({ message: 'Reset token is required.' });
    }
    if (!password || typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ message: 'New password must be at least 6 characters long.' });
    }

    const hashedToken = crypto.createHash('sha256').update(token.trim()).digest('hex');
    const user = await User.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpires: { $gt: new Date() },
    }).select('+resetPasswordToken +resetPasswordExpires');

    if (!user) {
      return res.status(400).json({ message: 'Reset token is invalid or has expired.' });
    }

    user.password = password;
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    user.resetPasswordToken = undefined;
    user.resetPasswordExpires = undefined;
    await user.save();

    return res.status(200).json({ message: 'Password has been reset successfully. You can now log in.' });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/auth/logout
 * Revokes all active JWTs for the authenticated user by incrementing tokenVersion.
 */
async function logoutUser(req, res, next) {
  try {
    await User.findByIdAndUpdate(req.user._id, { $inc: { tokenVersion: 1 } });
    return res.status(200).json({ message: 'Logged out successfully.' });
  } catch (err) {
    return next(err);
  }
}

function getFrontendLoginUrl(req) {
  if (process.env.FRONTEND_URL) {
    return `${process.env.FRONTEND_URL.replace(/\/+$/, '')}/login.html`;
  }
  const host = req.get('host') || '';
  if (host.includes('localhost') || host.includes('127.0.0.1')) {
    return 'http://localhost:5501/login.html';
  }
  return 'https://wizzy-ai-studio.vercel.app/login.html';
}

function getBackendCallbackBase(req) {
  if (process.env.BACKEND_URL) {
    return process.env.BACKEND_URL.replace(/\/+$/, '');
  }
  return `${req.protocol}://${req.get('host')}`;
}

async function upsertOAuthUser({ email, name, avatar, provider, req }) {
  const normalizedEmail = String(email).trim().toLowerCase();
  const ua = String(req.headers['user-agent'] || 'OAuth').slice(0, 120);
  const ip = String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim().slice(0, 64);

  let user = await User.findOne({ email: normalizedEmail });
  if (!user) {
    user = await User.create({
      name: (name || normalizedEmail.split('@')[0]).slice(0, 80),
      email: normalizedEmail,
      authProvider: provider,
      avatar: avatar || '',
      role: 'user',
      loginHistory: [{ timestamp: new Date(), userAgent: ua, ip }],
    });
  } else {
    if (avatar && !user.avatar) user.avatar = avatar;
    user.loginHistory = [{ timestamp: new Date(), userAgent: ua, ip }, ...(user.loginHistory || [])].slice(0, 10);
    await user.save({ validateBeforeSave: false });
  }
  return signToken(user, '30d');
}

/**
 * GET /api/auth/oauth/providers
 */
function getOAuthProviders(_req, res) {
  return res.status(200).json({
    google: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
    github: Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET),
  });
}

function signOAuthState() {
  const secret = process.env.JWT_SECRET || 'dev_oauth_state_fallback';
  return jwt.sign({ oauthState: true, nonce: crypto.randomBytes(8).toString('hex') }, secret, { expiresIn: '10m' });
}

function verifyOAuthState(stateToken) {
  if (!stateToken || typeof stateToken !== 'string') return false;
  try {
    const secret = process.env.JWT_SECRET || 'dev_oauth_state_fallback';
    const decoded = jwt.verify(stateToken, secret);
    return Boolean(decoded && decoded.oauthState === true);
  } catch {
    return false;
  }
}

/**
 * GET /api/auth/google
 */
function googleAuthStart(req, res) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId || !process.env.GOOGLE_CLIENT_SECRET) {
    return res.redirect(`${getFrontendLoginUrl(req)}?oauth_error=${encodeURIComponent('Google OAuth is not configured on the server yet.')}`);
  }
  const redirectUri = `${getBackendCallbackBase(req)}/api/auth/google/callback`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    prompt: 'select_account',
    state: signOAuthState(),
  });
  return res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
}

/**
 * GET /api/auth/google/callback
 */
async function googleAuthCallback(req, res) {
  const loginUrl = getFrontendLoginUrl(req);
  try {
    const { code, state } = req.query;
    if (!code) {
      return res.redirect(`${loginUrl}?oauth_error=${encodeURIComponent('Google sign-in was cancelled.')}`);
    }
    if (!verifyOAuthState(state)) {
      return res.redirect(`${loginUrl}?oauth_error=${encodeURIComponent('Invalid or expired OAuth state parameter.')}`);
    }
    const redirectUri = `${getBackendCallbackBase(req)}/api/auth/google/callback`;
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: String(code),
        client_id: process.env.GOOGLE_CLIENT_ID,
        client_secret: process.env.GOOGLE_CLIENT_SECRET,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error('Failed to exchange Google authorization code.');
    }

    const profileRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const profile = await profileRes.json();
    if (!profile.email) {
      throw new Error('Google account did not return an email address.');
    }

    const token = await upsertOAuthUser({
      email: profile.email,
      name: profile.name,
      avatar: profile.picture || '',
      provider: 'google',
      req,
    });
    return res.redirect(`${loginUrl}?oauth_token=${encodeURIComponent(token)}`);
  } catch (err) {
    return res.redirect(`${loginUrl}?oauth_error=${encodeURIComponent(err.message || 'Google sign-in failed.')}`);
  }
}

/**
 * GET /api/auth/github
 */
function githubAuthStart(req, res) {
  const clientId = process.env.GITHUB_CLIENT_ID;
  if (!clientId || !process.env.GITHUB_CLIENT_SECRET) {
    return res.redirect(`${getFrontendLoginUrl(req)}?oauth_error=${encodeURIComponent('GitHub OAuth is not configured on the server yet.')}`);
  }
  const redirectUri = `${getBackendCallbackBase(req)}/api/auth/github/callback`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: 'read:user user:email',
    state: signOAuthState(),
  });
  return res.redirect(`https://github.com/login/oauth/authorize?${params.toString()}`);
}

/**
 * GET /api/auth/github/callback
 */
async function githubAuthCallback(req, res) {
  const loginUrl = getFrontendLoginUrl(req);
  try {
    const { code, state } = req.query;
    if (!code) {
      return res.redirect(`${loginUrl}?oauth_error=${encodeURIComponent('GitHub sign-in was cancelled.')}`);
    }
    if (!verifyOAuthState(state)) {
      return res.redirect(`${loginUrl}?oauth_error=${encodeURIComponent('Invalid or expired OAuth state parameter.')}`);
    }
    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: process.env.GITHUB_CLIENT_ID,
        client_secret: process.env.GITHUB_CLIENT_SECRET,
        code: String(code),
      }),
    });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error('Failed to exchange GitHub authorization code.');
    }

    const userRes = await fetch('https://api.github.com/user', {
      headers: { Authorization: `Bearer ${tokenData.access_token}`, 'User-Agent': 'Wizzy-AI' },
    });
    const ghUser = await userRes.json();

    let email = ghUser.email;
    if (!email) {
      const emailsRes = await fetch('https://api.github.com/user/emails', {
        headers: { Authorization: `Bearer ${tokenData.access_token}`, 'User-Agent': 'Wizzy-AI' },
      });
      const emails = await emailsRes.json();
      const primary = Array.isArray(emails) ? emails.find((e) => e.primary && e.verified) || emails.find((e) => e.verified) : null;
      email = primary?.email;
    }
    if (!email) {
      throw new Error('GitHub account has no verified email address.');
    }

    const token = await upsertOAuthUser({
      email,
      name: ghUser.name || ghUser.login,
      avatar: ghUser.avatar_url || '',
      provider: 'github',
      req,
    });
    return res.redirect(`${loginUrl}?oauth_token=${encodeURIComponent(token)}`);
  } catch (err) {
    return res.redirect(`${loginUrl}?oauth_error=${encodeURIComponent(err.message || 'GitHub sign-in failed.')}`);
  }
}

module.exports = {
  register,
  login,
  getMe,
  forgotPassword,
  resetPassword,
  logoutUser,
  getOAuthProviders,
  googleAuthStart,
  googleAuthCallback,
  githubAuthStart,
  githubAuthCallback,
};
