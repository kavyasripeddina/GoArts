// GoArts AI - Email Dispatch Service (Nodemailer SMTP with Safe Dev Fallback)
import nodemailer from 'nodemailer';
import env from '../config/env.js';
import { logger } from '../core/logger.js';

let cachedTransporter = null;
let cachedConfigKey = '';

function getTransporter() {
  const { smtpHost, smtpPort, smtpUser, smtpPass, isGmail } = env.email;
  if (!smtpUser || !smtpPass || (!smtpHost && !isGmail)) {
    return null;
  }
  const configKey = `${smtpHost}:${smtpPort}:${smtpUser}:${smtpPass.length}`;
  if (cachedTransporter && cachedConfigKey === configKey) return cachedTransporter;

  cachedConfigKey = configKey;
  cachedTransporter = nodemailer.createTransport({
    ...(isGmail && (!smtpHost || smtpHost === 'smtp.gmail.com')
      ? { service: 'gmail' }
      : {
          host: smtpHost,
          port: smtpPort,
          secure: smtpPort === 465,
        }),
    auth: {
      user: smtpUser,
      pass: smtpPass,
    },
  });
  return cachedTransporter;
}

export async function sendOtpEmail({ to, name, otp }) {
  const transporter = getTransporter();
  const displayName = name || 'Creator';

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 14px;">
      <h2 style="color: #4285F4; margin: 0 0 8px;">GoArts AI — Verify Your Email</h2>
      <p style="color: #374151; font-size: 14px;">Hello ${displayName},</p>
      <p style="color: #374151; font-size: 14px;">Use the 6-digit One-Time Password (OTP) below to verify your email address during account registration. This code expires in <strong>10 minutes</strong>.</p>
      <div style="background: #f3f4f6; padding: 16px; border-radius: 10px; text-align: center; font-size: 28px; font-weight: 800; letter-spacing: 6px; color: #111827; margin: 18px 0;">
        ${otp}
      </div>
      <p style="color: #6b7280; font-size: 12px;">If you did not request this account on GoArts AI, please ignore this email.</p>
    </div>
  `;

  if (!transporter) {
    logger.info('SMTP not configured; OTP generated in dev preview mode', { to });
    return {
      sent: false,
      smtpConfigured: false,
      deliveryMode: 'dev_preview',
      error: 'SMTP credentials (SMTP_USER / SMTP_PASS or GMAIL_USER / GMAIL_APP_PASSWORD) are not configured on the backend.',
    };
  }

  try {
    await transporter.sendMail({
      from: `"GoArts AI" <${env.email.fromAddress}>`,
      to,
      subject: `${otp} is your GoArts AI Verification Code`,
      text: `Hello ${displayName}, your GoArts AI verification code is ${otp}. It expires in 10 minutes.`,
      html,
    });
    return { sent: true, smtpConfigured: true, deliveryMode: 'smtp' };
  } catch (err) {
    logger.warn('SMTP send failed, falling back gracefully', { to, error: err.message });
    return {
      sent: false,
      smtpConfigured: true,
      deliveryMode: 'dev_preview',
      error: err.message,
    };
  }
}
