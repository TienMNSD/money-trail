import type { MoneyDB } from './db';

/** Remind to export a backup when the last one is this old (or, never backed up, the first data is). */
export const BACKUP_REMIND_DAYS = 7;
/** "Để sau" hides the reminder for this long. */
export const BACKUP_SNOOZE_DAYS = 3;
const DAY = 24 * 60 * 60 * 1000;

export function backupReminder(s: {
  now: number;
  /** createdAt of the oldest transaction, null if there is no data yet. */
  firstDataAt: number | null;
  lastBackupAt: number | null;
  snoozeUntil: number | null;
}): { days: number; never: boolean } | null {
  if (s.firstDataAt == null) return null;
  // A snooze can never legitimately be longer than BACKUP_SNOOZE_DAYS; longer = set while the clock was wrong.
  if (s.snoozeUntil != null && s.now < s.snoozeUntil && s.snoozeUntil - s.now <= BACKUP_SNOOZE_DAYS * DAY) return null;
  // A backup "in the future" was recorded with a wrong clock: count from the data instead.
  const lastBackupOk = s.lastBackupAt != null && s.lastBackupAt <= s.now;
  const since = lastBackupOk ? s.lastBackupAt! : s.firstDataAt;
  const days = Math.floor((s.now - since) / DAY);
  return days >= BACKUP_REMIND_DAYS ? { days, never: s.lastBackupAt == null } : null;
}

const MIN_VALID_CREATED_AT = Date.UTC(2020, 0, 1);

/** A usable "entered into the app at" time: finite, not before 2020, not more than a day ahead of now. */
export function isValidCreatedAt(v: unknown, now: number): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= MIN_VALID_CREATED_AT && v <= now + DAY;
}

/** Oldest valid createdAt, or null if there is none (broken values are ignored, not read as 1970). */
export function oldestCreatedAt(txs: { createdAt: unknown }[], now: number): number | null {
  let min: number | null = null;
  for (const t of txs) if (isValidCreatedAt(t.createdAt, now) && (min == null || t.createdAt < min)) min = t.createdAt;
  return min;
}

/**
 * Rows with a broken createdAt (hand-edited backup, bad clock) would keep the reminder silent forever.
 * Store the time we first see them instead, so the 7-day count starts now. Returns how many were fixed.
 */
export async function repairCreatedAt(db: MoneyDB, now: number): Promise<number> {
  return db.transaction('rw', db.transactions, async () => {
    const broken = await db.transactions.filter((t) => !isValidCreatedAt(t.createdAt, now)).toArray();
    for (const t of broken) await db.transactions.update(t.id!, { createdAt: now });
    return broken.length;
  });
}

/**
 * Backups use one fixed file name, so a new export replaces the old file. Refuse an empty export
 * and warn when it has fewer transactions than the last successful one (data may have been lost).
 */
export function exportDecision(count: number, lastCount: number | null): 'empty' | 'fewer' | 'ok' {
  if (count === 0) return 'empty';
  if (lastCount != null && count < lastCount) return 'fewer';
  return 'ok';
}
