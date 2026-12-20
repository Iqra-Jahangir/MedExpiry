import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

export interface MailMessage { to: string; subject: string; text: string; html: string }
export interface SendResult { sent: boolean; mode: 'smtp' | 'console' }

/**
 * Sends email over SMTP (Gmail app password, Brevo, Mailtrap... anything with SMTP).
 * With no SMTP_HOST the app still runs: emails are only printed to the server log ("console" mode).
 */
@Injectable()
export class MailService {
  private log = new Logger('Mail');
  private transport: nodemailer.Transporter | null = null;
  private from: string;

  constructor(cfg: ConfigService) {
    const host = cfg.get<string>('SMTP_HOST');
    const user = cfg.get<string>('SMTP_USER');
    this.from = cfg.get<string>('MAIL_FROM') || `MedExpiry <${user || 'no-reply@medexpiry.local'}>`;
    if (host) {
      this.transport = nodemailer.createTransport({
        host,
        port: Number(cfg.get('SMTP_PORT', 587)),
        secure: cfg.get('SMTP_SECURE') === 'true', // true for port 465, false for 587 (STARTTLS)
        auth: user ? { user, pass: cfg.get<string>('SMTP_PASS') } : undefined,
        connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000,
      });
    }
  }

  isConfigured() { return this.transport !== null; }

  async send(msg: MailMessage): Promise<SendResult> {
    if (!this.transport) {
      this.log.log(`[preview: SMTP not configured, nothing was sent]\nTo: ${msg.to}\nSubject: ${msg.subject}\n\n${msg.text}`);
      return { sent: false, mode: 'console' };
    }
    await this.transport.sendMail({ from: this.from, to: msg.to, subject: msg.subject, text: msg.text, html: msg.html });
    return { sent: true, mode: 'smtp' };
  }
}
