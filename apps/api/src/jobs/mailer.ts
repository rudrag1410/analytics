import { createTransport } from 'nodemailer';
import type { Mailer } from './reminder-tick';

/** SMTP mailer (Mailpit locally; any SMTP relay in production). */
export function smtpMailer(url: string, from: string): Mailer {
  const transport = createTransport(url);
  return {
    async send(message) {
      await transport.sendMail({ from, ...message });
    },
  };
}
