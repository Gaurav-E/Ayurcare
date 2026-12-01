import nodemailer from "nodemailer";
import { config, isTest } from "../config.js";
import { logger } from "./logger.js";

const transport = config.SMTP_HOST
  ? nodemailer.createTransport({
      host: config.SMTP_HOST,
      port: config.SMTP_PORT,
      auth: config.SMTP_USER ? { user: config.SMTP_USER, pass: config.SMTP_PASS } : undefined,
    })
  : null;

/** Last message per recipient, so tests can read OTPs without an SMTP server. */
export const outbox = new Map<string, { subject: string; text: string }>();

export async function sendMail(to: string, subject: string, text: string) {
  if (isTest || !transport) {
    outbox.set(to, { subject, text });
    if (!isTest) logger.info({ to, subject, text }, "SMTP not configured, email logged instead");
    return;
  }
  await transport.sendMail({ from: config.MAIL_FROM, to, subject, text });
}
