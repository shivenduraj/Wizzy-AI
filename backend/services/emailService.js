const nodemailer = require('nodemailer');

/**
 * Sends a password reset email when SMTP credentials are configured.
 * Gracefully returns { sent: false } in local/test environments without SMTP.
 */
async function sendPasswordResetEmail({ to, name, rawToken }) {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !user || !pass) {
    return { sent: false, reason: 'smtp_not_configured' };
  }

  const port = Number(process.env.SMTP_PORT || 587);
  const secure = port === 465;
  const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:5501').replace(/\/+$/, '');
  const resetUrl = `${frontendUrl}/reset-password.html?token=${encodeURIComponent(rawToken)}`;

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
  });

  await transporter.sendMail({
    from: process.env.SMTP_FROM || `"Wizzy AI" <${user}>`,
    to,
    subject: 'Wizzy AI — Password Reset Request',
    text: `Hi ${name || 'there'},\n\nReset your Wizzy AI password using this link (valid for 15 minutes):\n${resetUrl}\n\nOr use reset token: ${rawToken}\n\nIf you didn't request this, you can safely ignore this email.`,
    html: `
      <div style="font-family: Inter, Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e4e4e7; border-radius: 8px;">
        <h2 style="margin: 0 0 12px; color: #09090b;">Wizzy AI Password Reset</h2>
        <p style="color: #52525b; font-size: 14px; line-height: 1.5;">Hi ${name || 'there'}, click the button below to reset your password. This link expires in 15 minutes.</p>
        <p style="margin: 20px 0;">
          <a href="${resetUrl}" style="display: inline-block; padding: 10px 18px; background: #1d4ed8; color: #ffffff; text-decoration: none; border-radius: 6px; font-weight: 600; font-size: 14px;">Reset Password</a>
        </p>
        <p style="color: #71717a; font-size: 12px;">Or paste this token manually: <code>${rawToken}</code></p>
      </div>
    `,
  });

  return { sent: true };
}

module.exports = { sendPasswordResetEmail };
