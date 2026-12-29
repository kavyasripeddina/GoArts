// GoArts AI - Email Dispatch Service (Nodemailer SMTP with Safe Dev Fallback)
import nodemailer from 'nodemailer';
import env from '../config/env.js';
import { logger } from '../core/logger.js';

let cachedTransporter = null;

function getTransporter() {
  if (cachedTransporter) return cachedTransporter;
  if (!env.email.smtpHost || !env.email.smtpUser || !env.email.smtpPass) {
    return null;
  }
  cachedTransporter = nodemailer.createTransport({
    host: env.email.smtpHost,
    port: env.email.smtpPort,
    secure: env.email.smtpPort === 465,
    auth: {
      user: env.email.smtpUser,
      pass: env.email.smtpPass,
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
    return { sent: false, deliveryMode: 'dev_preview' };
  }

  try {
    await transporter.sendMail({
      from: env.email.fromAddress,
      to,
      subject: `${otp} is your GoArts AI Verification Code`,
      text: `Hello ${displayName}, your GoArts AI verification code is ${otp}. It expires in 10 minutes.`,
      html,
    });
    return { sent: true, deliveryMode: 'smtp' };
  } catch (err) {
    logger.warn('SMTP send failed, falling back gracefully', { to, error: err.message });
    return { sent: false, deliveryMode: 'dev_preview', error: err.message };
  }
}
