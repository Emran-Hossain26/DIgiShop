import nodemailer from 'nodemailer';

function getSmtpConfig() {
  const host = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const port = Number(process.env.SMTP_PORT || 465);
  const user = (process.env.SMTP_USER || '').trim();
  // Strip optional spaces when a 16-character Google App Password is pasted as "xxxx xxxx xxxx xxxx"
  const pass = (process.env.SMTP_PASS || '').replace(/\s+/g, '').trim();
  const from = (process.env.SMTP_FROM || (user ? `DigiShop <${user}>` : '')).trim();
  return { host, port, secure: port === 465, user, pass, from };
}

export function isSmtpConfigured(): boolean {
  const cfg = getSmtpConfig();
  return Boolean(cfg.host && cfg.port && cfg.user && cfg.pass && cfg.from);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function sendPasswordResetEmail(params: {
  to: string;
  recipientName: string;
  resetUrl: string;
}): Promise<{ sent: boolean; reason?: string }> {
  const cfg = getSmtpConfig();
  if (!cfg.user || !cfg.pass) {
    return { sent: false, reason: 'smtp_not_configured' };
  }

  const transporter = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: {
      user: cfg.user,
      pass: cfg.pass,
    },
  });

  const safeName = escapeHtml(params.recipientName || 'Customer');
  const safeUrl = escapeHtml(params.resetUrl);

  const textBody = [
    `Hello ${params.recipientName || 'Customer'},`,
    '',
    'We received a request to reset your DigiShop password.',
    'Open this link to choose a new password (valid for 30 minutes):',
    params.resetUrl,
    '',
    'If you did not request this password reset, you can safely ignore this email.',
    '',
    'DigiShop Support — https://shop.digishebabd.com',
    'আপনি যদি এই অনুরোধ না করে থাকেন, তবে অনুগ্রহ করে এই ইমেইলটি উপেক্ষা করুন।',
  ].join('\n');

  const htmlBody = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#f4f7f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:540px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
      <tr>
        <td style="background:#05190E;padding:24px 28px;color:#ffffff;">
          <div style="font-size:20px;font-weight:800;letter-spacing:-0.02em;">Digi<span style="color:#22C55E;">Shop</span></div>
          <div style="font-size:12px;color:#a7f3d0;margin-top:4px;">Password Recovery • পাসওয়ার্ড রিকভারি</div>
        </td>
      </tr>
      <tr>
        <td style="padding:28px;">
          <p style="margin:0 0 12px;font-size:15px;">Hello <strong>${safeName}</strong>,</p>
          <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#334155;">
            We received a request to reset your DigiShop account password. Click the button below to create a new password. This link expires in <strong>30 minutes</strong> and can only be used once.
          </p>
          <div style="margin:28px 0;text-align:center;">
            <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 32px;background:#16A34A;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;border-radius:10px;">
              Reset My Password
            </a>
          </div>
          <p style="margin:0 0 18px;font-size:12px;line-height:1.6;color:#64748b;word-break:break-all;">
            Button not working? Copy and open this link in your browser:<br />
            <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="color:#16A34A;text-decoration:underline;">${safeUrl}</a>
          </p>
          <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0 18px;" />
          <p style="margin:0 0 6px;font-size:12px;line-height:1.5;color:#64748b;">
            If you didn't request this, you can safely ignore this email — your password will stay unchanged.
          </p>
          <p style="margin:0 0 10px;font-size:12px;line-height:1.5;color:#64748b;">
            আপনি যদি পাসওয়ার্ড রিসেটের অনুরোধ না করে থাকেন, তবে এই ইমেইলটি উপেক্ষা করুন।
          </p>
          <p style="margin:0;font-size:11px;color:#94a3b8;">
            DigiShop • shop.digishebabd.com
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  await transporter.sendMail({
    from: cfg.from,
    replyTo: cfg.user,
    to: params.to,
    subject: 'Reset your DigiShop password',
    text: textBody,
    html: htmlBody,
  });

  return { sent: true };
}
