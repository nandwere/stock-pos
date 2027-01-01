// lib/scheduler.ts — import this once from your app's entry point (e.g. instrumentation.ts)
import cron from 'node-cron';
import { internalAppUrl } from './app-url';

export function startScheduler() {
  // In Docker the app can call itself directly instead of going out through the public URL and the reverse proxy.
  const base = internalAppUrl();
  cron.schedule('0 8 * * *', async () => {
    await fetch(`${base}/api/cron/credit-reminders`, {
      headers: { 'x-cron-secret': process.env.CRON_SECRET! },
    });
  });
  // Yesterday's sales and low stock, to each business's admins
  cron.schedule('30 7 * * *', async () => {
    await fetch(`${base}/api/cron/daily-summary`, {
      headers: { 'x-cron-secret': process.env.CRON_SECRET! },
    });
  });
  // Plan renewal reminders, and moving expired plans off paid features
  cron.schedule('0 7 * * *', async () => {
    await fetch(`${base}/api/cron/billing-reminders`, {
      headers: { 'x-cron-secret': process.env.CRON_SECRET! },
    });
  });
}