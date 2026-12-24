import nodemailer from 'nodemailer';
import dns from 'node:dns';

// Prefer IPv4 when available; avoids timeouts on hosts with broken IPv6 DNS/routing.
dns.setDefaultResultOrder?.('ipv4first');

const hasSmtp = Boolean(process.env.SMTP_HOST);

// With SMTP settings, send real mail. Without them (local development), use
// nodemailer's JSON transport and print the message so the flow still works.
const transporter = hasSmtp
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: false,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    })
  : nodemailer.createTransport({ jsonTransport: true });

export const sendMail = async (
  to: string,
  subject: string,
  text: string,
  attachments?: { filename: string; content: string; contentType?: string }[]
) => {
  const info = await transporter.sendMail({
    from: process.env.MAIL_FROM || 'Construction App <no-reply@localhost>',
    to,
    subject,
    text,
    ...(attachments?.length ? { attachments } : {}),
  });
  if (!hasSmtp) {
    console.log(`[mail:json] ${subject} -> ${to}\n${text}`);
  }
  return info;
};
