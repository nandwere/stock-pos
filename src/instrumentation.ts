// Runs once when the Next.js server starts. Nothing called startScheduler() before, so the daily credit and
// billing reminders never fired on their own. Run ONE instance of the app (or set ENABLE_SCHEDULER=false on the others),
// otherwise every instance would send the reminders.
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  if (process.env.ENABLE_SCHEDULER === 'false') return;
  if (process.env.NODE_ENV !== 'production') return; // keep `yarn dev` quiet
  const { startScheduler } = await import('./lib/scheduler');
  startScheduler();
  console.log('[scheduler] daily reminder jobs scheduled');
}
