import nodemailer from 'nodemailer';

export interface MailResult {
  sent: boolean;
  reason?: string;
  provider?: string;
}

type EmailProvider = 'resend' | 'sendgrid' | 'postmark' | 'smtp' | 'none';

function cleanEnv(value: string | undefined): string {
  return (value || '').trim();
}

function getFromAddress(): string {
  const smtpUser = cleanEnv(process.env.SMTP_USER);
  return (
    cleanEnv(process.env.EMAIL_FROM) ||
    cleanEnv(process.env.SMTP_FROM) ||
    (smtpUser ? `DigiShop <${smtpUser}>` : '')
  );
}

function getReplyToAddress(): string {
  return cleanEnv(process.env.EMAIL_REPLY_TO) || cleanEnv(process.env.SMTP_USER);
}

function getProvider(): EmailProvider {
  const explicit = cleanEnv(process.env.EMAIL_PROVIDER).toLowerCase();
  const hasResend = Boolean(cleanEnv(process.env.RESEND_API_KEY));
  const hasSendgrid = Boolean(cleanEnv(process.env.SENDGRID_API_KEY));
  const hasPostmark = Boolean(cleanEnv(process.env.POSTMARK_SERVER_TOKEN));

  if (explicit === 'resend') return hasResend ? 'resend' : 'none';
  if (explicit === 'sendgrid') return hasSendgrid ? 'sendgrid' : 'none';
  if (explicit === 'postmark') return hasPostmark ? 'postmark' : 'none';
  if (explicit === 'smtp') return getSmtpConfig().configured ? 'smtp' : 'none';

  if (hasResend) return 'resend';
  if (hasSendgrid) return 'sendgrid';
  if (hasPostmark) return 'postmark';
  if (getSmtpConfig().configured) return 'smtp';
  return 'none';
}

function getSmtpConfig() {
  const host = cleanEnv(process.env.SMTP_HOST) || 'smtp.gmail.com';
  const port = Number(process.env.SMTP_PORT || 465);
  const user = cleanEnv(process.env.SMTP_USER);
  // Strip optional spaces when a 16-character Google App Password is pasted as "xxxx xxxx xxxx xxxx"
  const pass = (process.env.SMTP_PASS || '').replace(/\s+/g, '').trim();
  const from = getFromAddress();
  return {
    host,
    port,
    secure: port === 465,
    user,
    pass,
    from,
    configured: Boolean(host && port && user && pass && from),
  };
}

export function isSmtpConfigured(): boolean {
  return getSmtpConfig().configured;
}

export function getEmailProvider(): EmailProvider {
  return getProvider();
}

export function isEmailConfigured(): boolean {
  return getProvider() !== 'none';
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parseMailbox(value: string): { email: string; name?: string } {
  const match = value.match(/^\s*(?:"?([^"<]*)"?\s*)?<([^>]+)>\s*$/);
  if (match) {
    const name = (match[1] || '').trim();
    return { email: (match[2] || '').trim(), ...(name ? { name } : {}) };
  }
  return { email: value.trim() };
}

async function sendViaResend(params: {
  to: string;
  subject: string;
  text: string;
  html: string;
  from: string;
  replyTo: string;
}): Promise<MailResult> {
  const apiKey = cleanEnv(process.env.RESEND_API_KEY);
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: params.from,
      to: [params.to],
      subject: params.subject,
      html: params.html,
      text: params.text,
      ...(params.replyTo ? { reply_to: params.replyTo } : {}),
    }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Resend error ${res.status}${detail ? `: ${detail.slice(0, 300)}` : ''}`);
  }
  return { sent: true, provider: 'resend' };
}

async function sendViaSendgrid(params: {
  to: string;
  subject: string;
  text: string;
  html: string;
  from: string;
  replyTo: string;
}): Promise<MailResult> {
  const apiKey = cleanEnv(process.env.SENDGRID_API_KEY);
  const from = parseMailbox(params.from);
  const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      personalizations: [{ to: [{ email: params.to }] }],
      from,
      ...(params.replyTo ? { reply_to: parseMailbox(params.replyTo) } : {}),
      subject: params.subject,
      content: [
        { type: 'text/plain', value: params.text },
        { type: 'text/html', value: params.html },
      ],
    }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`SendGrid error ${res.status}${detail ? `: ${detail.slice(0, 300)}` : ''}`);
  }
  return { sent: true, provider: 'sendgrid' };
}

async function sendViaPostmark(params: {
  to: string;
  subject: string;
  text: string;
  html: string;
  from: string;
  replyTo: string;
}): Promise<MailResult> {
  const token = cleanEnv(process.env.POSTMARK_SERVER_TOKEN);
  const res = await fetch('https://api.postmarkapp.com/email', {
    method: 'POST',
    headers: {
      'X-Postmark-Server-Token': token,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      From: params.from,
      To: params.to,
      Subject: params.subject,
      HtmlBody: params.html,
      TextBody: params.text,
      ...(params.replyTo ? { ReplyTo: params.replyTo } : {}),
      MessageStream: cleanEnv(process.env.POSTMARK_MESSAGE_STREAM) || 'outbound',
    }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Postmark error ${res.status}${detail ? `: ${detail.slice(0, 300)}` : ''}`);
  }
  return { sent: true, provider: 'postmark' };
}

async function sendViaSmtp(params: {
  to: string;
  subject: string;
  text: string;
  html: string;
  from: string;
  replyTo: string;
}): Promise<MailResult> {
  const cfg = getSmtpConfig();
  if (!cfg.configured) {
    return { sent: false, reason: 'email_not_configured' };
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
  await transporter.sendMail({
    from: params.from || cfg.from,
    replyTo: params.replyTo || cfg.user,
    to: params.to,
    subject: params.subject,
    text: params.text,
    html: params.html,
  });
  return { sent: true, provider: 'smtp' };
}

async function sendTransactionalEmail(params: {
  to: string;
  subject: string;
  text: string;
  html: string;
  replyTo?: string;
}): Promise<MailResult> {
  const provider = getProvider();
  if (provider === 'none') {
    return { sent: false, reason: 'email_not_configured' };
  }
  const from = getFromAddress();
  const replyTo = params.replyTo || getReplyToAddress();
  try {
    const payload = {
      to: params.to,
      subject: params.subject,
      text: params.text,
      html: params.html,
      from,
      replyTo,
    };
    if (provider === 'resend') return await sendViaResend(payload);
    if (provider === 'sendgrid') return await sendViaSendgrid(payload);
    if (provider === 'postmark') return await sendViaPostmark(payload);
    return await sendViaSmtp(payload);
  } catch (error) {
    console.error(`Email send failed (${provider}):`, error instanceof Error ? error.message : error);
    return { sent: false, reason: 'email_provider_error', provider };
  }
}

function emailShell(params: {
  preheader: string;
  heading: string;
  intro: string;
  rows?: Array<{ label: string; value: string }>;
  ctaLabel?: string;
  ctaUrl?: string;
  fallbackNote?: string;
  bodyNote?: string;
  footerNote?: string;
}): string {
  const rowsHtml = (params.rows || [])
    .map(
      (row) => `<tr>
        <td style="padding:8px 0;font-size:12px;color:#64748b;width:130px;vertical-align:top;">${escapeHtml(row.label)}</td>
        <td style="padding:8px 0;font-size:13px;color:#0f172a;font-weight:600;vertical-align:top;">${escapeHtml(row.value)}</td>
      </tr>`,
    )
    .join('');
  const rowsBlock = rowsHtml
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:18px 0;border-top:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0;">${rowsHtml}</table>`
    : '';
  const ctaBlock =
    params.ctaLabel && params.ctaUrl
      ? `<div style="margin:26px 0;text-align:center;">
          <a href="${escapeHtml(params.ctaUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 30px;background:#16A34A;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;border-radius:10px;">${escapeHtml(params.ctaLabel)}</a>
        </div>
        ${
          params.fallbackNote
            ? `<p style="margin:0 0 18px;font-size:12px;line-height:1.6;color:#64748b;word-break:break-all;">
                ${escapeHtml(params.fallbackNote)}<br />
                <a href="${escapeHtml(params.ctaUrl)}" target="_blank" rel="noopener noreferrer" style="color:#16A34A;text-decoration:underline;">${escapeHtml(params.ctaUrl)}</a>
              </p>`
            : ''
        }`
      : '';
  const bodyNote = params.bodyNote
    ? `<p style="margin:0 0 14px;font-size:12px;line-height:1.6;color:#64748b;">${escapeHtml(params.bodyNote)}</p>`
    : '';
  const footerNote = params.footerNote || 'DigiShop - shop.digishebabd.com';

  return `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#f4f7f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
    <span style="display:none;font-size:1px;color:#f4f7f5;max-height:0;max-width:0;opacity:0;overflow:hidden;">${escapeHtml(params.preheader)}</span>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:540px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
      <tr>
        <td style="background:#05190E;padding:24px 28px;color:#ffffff;">
          <div style="font-size:20px;font-weight:800;letter-spacing:-0.02em;">Digi<span style="color:#22C55E;">Shop</span></div>
          <div style="font-size:12px;color:#a7f3d0;margin-top:4px;">Vendor Onboarding</div>
        </td>
      </tr>
      <tr>
        <td style="padding:28px;">
          <h1 style="margin:0 0 12px;font-size:20px;line-height:1.35;color:#0f172a;">${escapeHtml(params.heading)}</h1>
          <p style="margin:0 0 14px;font-size:14px;line-height:1.65;color:#334155;">${escapeHtml(params.intro)}</p>
          ${rowsBlock}
          ${ctaBlock}
          ${bodyNote}
          <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0 16px;" />
          <p style="margin:0;font-size:11px;color:#94a3b8;">${escapeHtml(footerNote)}</p>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export async function sendPasswordResetEmail(params: {
  to: string;
  recipientName: string;
  resetUrl: string;
}): Promise<MailResult> {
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
    'DigiShop Support - https://shop.digishebabd.com',
  ].join('\n');

  const htmlBody = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#f4f7f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:540px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
      <tr>
        <td style="background:#05190E;padding:24px 28px;color:#ffffff;">
          <div style="font-size:20px;font-weight:800;letter-spacing:-0.02em;">Digi<span style="color:#22C55E;">Shop</span></div>
          <div style="font-size:12px;color:#a7f3d0;margin-top:4px;">Password Recovery</div>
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
            If you didn't request this, you can safely ignore this email - your password will stay unchanged.
          </p>
          <p style="margin:0;font-size:11px;color:#94a3b8;">
            DigiShop - shop.digishebabd.com
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return sendTransactionalEmail({
    to: params.to,
    subject: 'Reset your DigiShop password',
    text: textBody,
    html: htmlBody,
  });
}

export async function sendVendorApplicationReceivedEmail(params: {
  to: string;
  recipientName: string;
  shopName: string;
  vendorId: number;
  statusUrl?: string;
}): Promise<MailResult> {
  const reference = `VND-${String(params.vendorId).padStart(5, '0')}`;
  const textBody = [
    `Hello ${params.recipientName || 'Seller'},`,
    '',
    `We received your vendor application for ${params.shopName}.`,
    `Reference: ${reference}`,
    'Status: Pending admin approval',
    '',
    'Our admin team will review your NID / Trade License details shortly.',
    'We will email you again as soon as your application is approved or if any changes are needed.',
    '',
    'DigiShop Vendor Team - https://shop.digishebabd.com',
  ].join('\n');
  const htmlBody = emailShell({
    preheader: 'Your DigiShop vendor application is waiting for admin approval.',
    heading: 'Application received - waiting for admin approval',
    intro: `Hello ${params.recipientName || 'Seller'}, thank you for applying to sell on DigiShop. Your application is now in the review queue.`,
    rows: [
      { label: 'Shop', value: params.shopName },
      { label: 'Reference', value: reference },
      { label: 'Status', value: 'Pending admin approval' },
    ],
    ctaLabel: 'Visit DigiShop',
    ctaUrl: params.statusUrl || 'https://shop.digishebabd.com',
    bodyNote:
      'Our admin team will review your NID / Trade License details shortly. We will email you again when your application is approved or if any changes are needed.',
  });
  return sendTransactionalEmail({
    to: params.to,
    subject: `Vendor application received - waiting for admin approval (${reference})`,
    text: textBody,
    html: htmlBody,
  });
}

export async function sendVendorApplicationLinkEmail(params: {
  to: string;
  recipientName: string;
  applyUrl: string;
}): Promise<MailResult> {
  const textBody = [
    `Hello ${params.recipientName || 'Seller'},`,
    '',
    'Your DigiShop account is ready. Complete your vendor application using this secure link:',
    params.applyUrl,
    '',
    'This link expires in 7 days. If you did not request a vendor account, you can ignore this email.',
    '',
    'DigiShop Vendor Team - https://shop.digishebabd.com',
  ].join('\n');
  const htmlBody = emailShell({
    preheader: 'Complete your DigiShop vendor application.',
    heading: 'Complete your vendor application',
    intro: `Hello ${params.recipientName || 'Seller'}, your DigiShop account has been created. Click below to open your pre-filled vendor application form.`,
    ctaLabel: 'Open Vendor Application',
    ctaUrl: params.applyUrl,
    fallbackNote: 'Button not working? Copy and open this link in your browser:',
    bodyNote: 'This link expires in 7 days and can only be used for your vendor application.',
  });
  return sendTransactionalEmail({
    to: params.to,
    subject: 'Complete your DigiShop vendor application',
    text: textBody,
    html: htmlBody,
  });
}

export async function sendVendorApprovedEmail(params: {
  to: string;
  recipientName: string;
  shopName: string;
  loginUrl: string;
  isPasswordlessGoogle?: boolean;
}): Promise<MailResult> {
  const textBody = [
    `Hello ${params.recipientName || 'Seller'},`,
    '',
    `Great news - your DigiShop vendor application for ${params.shopName} has been approved!`,
    `Open your vendor dashboard: ${params.loginUrl}`,
    params.isPasswordlessGoogle
      ? 'Sign in with your Google account or use "Forgot Password" to create a password.'
      : 'Sign in with your existing DigiShop account email and password.',
    '',
    'DigiShop Vendor Team - https://shop.digishebabd.com',
  ].join('\n');
  const htmlBody = emailShell({
    preheader: 'Your DigiShop vendor account is approved.',
    heading: 'Your vendor account is approved',
    intro: `Congratulations ${params.recipientName || 'Seller'}! ${params.shopName} is now an approved seller on DigiShop.`,
    rows: [
      { label: 'Shop', value: params.shopName },
      { label: 'Status', value: 'Approved & verified' },
    ],
    ctaLabel: 'Open Vendor Dashboard',
    ctaUrl: params.loginUrl,
    bodyNote: params.isPasswordlessGoogle
      ? 'Sign in with your Google account, or use "Forgot Password" on the sign-in screen to create a password.'
      : 'Sign in with your existing DigiShop email and password to manage products, orders and payouts.',
  });
  return sendTransactionalEmail({
    to: params.to,
    subject: 'Your DigiShop vendor account is approved',
    text: textBody,
    html: htmlBody,
  });
}

export async function sendVendorApprovedInviteEmail(params: {
  to: string;
  recipientName: string;
  shopName: string;
  inviteUrl: string;
}): Promise<MailResult> {
  const textBody = [
    `Hello ${params.recipientName || 'Seller'},`,
    '',
    `Great news - your DigiShop vendor application for ${params.shopName} has been approved!`,
    'Set your password to activate your vendor account and open your dashboard:',
    params.inviteUrl,
    '',
    'This one-time link expires in 48 hours.',
    'You can also sign in with Google using this same email address.',
    '',
    'DigiShop Vendor Team - https://shop.digishebabd.com',
  ].join('\n');
  const htmlBody = emailShell({
    preheader: 'Your vendor application is approved - set your password to continue.',
    heading: 'Vendor application approved - set your password',
    intro: `Congratulations ${params.recipientName || 'Seller'}! ${params.shopName} has been approved on DigiShop. Create your password to activate your vendor dashboard.`,
    rows: [
      { label: 'Shop', value: params.shopName },
      { label: 'Status', value: 'Approved & verified' },
      { label: 'Link validity', value: '48 hours, single use' },
    ],
    ctaLabel: 'Set Password & Open Dashboard',
    ctaUrl: params.inviteUrl,
    fallbackNote: 'Button not working? Copy and open this link in your browser:',
    bodyNote: 'This one-time link expires in 48 hours. You can also sign in with Google using this same email address.',
  });
  return sendTransactionalEmail({
    to: params.to,
    subject: 'Vendor application approved - set your DigiShop password',
    text: textBody,
    html: htmlBody,
  });
}

export async function sendVendorRejectedEmail(params: {
  to: string;
  recipientName: string;
  shopName: string;
  reason: string;
  reapplyUrl: string;
}): Promise<MailResult> {
  const textBody = [
    `Hello ${params.recipientName || 'Seller'},`,
    '',
    `Thank you for applying to sell on DigiShop with ${params.shopName}.`,
    'After reviewing your application, we are unable to approve it at this time.',
    `Reason: ${params.reason}`,
    '',
    'You are welcome to update your details and apply again:',
    params.reapplyUrl,
    '',
    'DigiShop Vendor Team - https://shop.digishebabd.com',
  ].join('\n');
  const htmlBody = emailShell({
    preheader: `Update on your DigiShop vendor application for ${params.shopName}.`,
    heading: 'Update on your vendor application',
    intro: `Hello ${params.recipientName || 'Seller'}, thank you for applying to sell on DigiShop with ${params.shopName}. After reviewing your application, we are unable to approve it at this time.`,
    rows: [
      { label: 'Shop', value: params.shopName },
      { label: 'Status', value: 'Not approved' },
      { label: 'Reason', value: params.reason },
    ],
    ctaLabel: 'Submit a New Application',
    ctaUrl: params.reapplyUrl,
    bodyNote: 'You can update your details and apply again at any time.',
  });
  return sendTransactionalEmail({
    to: params.to,
    subject: `Update on your DigiShop vendor application (${params.shopName})`,
    text: textBody,
    html: htmlBody,
  });
}

export async function sendVendorSuspendedEmail(params: {
  to: string;
  recipientName: string;
  shopName: string;
  reason?: string;
}): Promise<MailResult> {
  const reason = params.reason?.trim() || 'Please contact DigiShop support for more information.';
  const textBody = [
    `Hello ${params.recipientName || 'Seller'},`,
    '',
    `Your DigiShop vendor account for ${params.shopName} has been suspended.`,
    `Reason: ${reason}`,
    '',
    'Please contact DigiShop support to resolve this.',
    '',
    'DigiShop Vendor Team - https://shop.digishebabd.com',
  ].join('\n');
  const htmlBody = emailShell({
    preheader: `Your DigiShop vendor account for ${params.shopName} has been suspended.`,
    heading: 'Vendor account suspended',
    intro: `Hello ${params.recipientName || 'Seller'}, your DigiShop vendor account for ${params.shopName} has been suspended.`,
    rows: [
      { label: 'Shop', value: params.shopName },
      { label: 'Status', value: 'Suspended' },
      { label: 'Reason', value: reason },
    ],
    bodyNote: 'Please contact DigiShop support to resolve this.',
  });
  return sendTransactionalEmail({
    to: params.to,
    subject: `DigiShop vendor account suspended (${params.shopName})`,
    text: textBody,
    html: htmlBody,
  });
}
