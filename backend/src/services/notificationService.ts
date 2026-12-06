import nodemailer from 'nodemailer';
import { env } from '../config/env';
import type { IAlertEvent } from '../models/AlertEvent';

export interface NotificationDispatchResult {
  sent: boolean;
  skipped: boolean;
  reason?: string;
}

export function isSmtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim()
  );
}

export async function sendAlertEmailNotification(
  event: IAlertEvent,
  recipientEmail?: string
): Promise<NotificationDispatchResult> {
  const recipient = recipientEmail?.trim();
  if (!recipient) {
    return {
      sent: false,
      skipped: true,
      reason: 'No recipient email configured on rule',
    };
  }

  if (!isSmtpConfigured()) {
    if (env.NODE_ENV !== 'test') {
      console.info(
        `[NotificationService] SMTP not configured; skipping email for alert "${event.ruleName}" (in-app notification delivered).`
      );
    }
    return {
      sent: false,
      skipped: true,
      reason: 'SMTP not configured',
    };
  }

  try {
    const port = Number(process.env.SMTP_PORT) || 587;
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });

    const fromAddress =
      process.env.SMTP_FROM?.trim() || process.env.SMTP_USER!;

    await transporter.sendMail({
      from: fromAddress,
      to: recipient,
      subject: `[CentralLog ${event.severity}] Alert triggered: ${event.ruleName}`,
      text: `${event.message}\n\nApplication: ${event.applicationName}\nMatched: ${event.matchedCount} (threshold ${event.thresholdCount} in ${event.windowMinutes}m)\nTriggered at: ${new Date(event.triggeredAt).toISOString()}`,
      html: `
        <div style="font-family: sans-serif; line-height: 1.5; color: #0f172a;">
          <h2 style="color: #dc2626;">CentralLog Alert: ${event.ruleName}</h2>
          <p>${event.message}</p>
          <ul>
            <li><strong>Severity:</strong> ${event.severity}</li>
            <li><strong>Application:</strong> ${event.applicationName}</li>
            <li><strong>Matched Count:</strong> ${event.matchedCount} (Threshold: ${event.thresholdCount} / ${event.windowMinutes}m)</li>
            <li><strong>Triggered At:</strong> ${new Date(event.triggeredAt).toISOString()}</li>
          </ul>
        </div>
      `,
    });

    return { sent: true, skipped: false };
  } catch (error) {
    if (env.NODE_ENV !== 'test') {
      console.error('[NotificationService] Failed to dispatch SMTP alert:', error);
    }
    return {
      sent: false,
      skipped: false,
      reason: error instanceof Error ? error.message : 'SMTP delivery failed',
    };
  }
}
