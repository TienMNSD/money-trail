import { describe, it, expect } from 'vitest';
import { BACKUP_REMIND_DAYS, BACKUP_SNOOZE_DAYS, backupReminder } from '../src/core/reminder';

const DAY = 24 * 60 * 60 * 1000;
const now = Date.UTC(2026, 11, 16);

describe('backupReminder', () => {
  it('uses 7 days and a 3-day snooze', () => {
    expect(BACKUP_REMIND_DAYS).toBe(7);
    expect(BACKUP_SNOOZE_DAYS).toBe(3);
  });

  it('no data -> never remind', () => {
    expect(backupReminder({ now, firstDataAt: null, lastBackupAt: null, snoozeUntil: null })).toBeNull();
  });

  it('new user: counts from the first transaction, not from day one of the app', () => {
    expect(backupReminder({ now, firstDataAt: now - 6 * DAY, lastBackupAt: null, snoozeUntil: null })).toBeNull();
    expect(backupReminder({ now, firstDataAt: now - 8 * DAY, lastBackupAt: null, snoozeUntil: null })).toEqual({ days: 8, never: true });
  });

  it('counts from the last backup', () => {
    expect(backupReminder({ now, firstDataAt: now - 100 * DAY, lastBackupAt: now - 3 * DAY, snoozeUntil: null })).toBeNull();
    expect(backupReminder({ now, firstDataAt: now - 100 * DAY, lastBackupAt: now - 7 * DAY, snoozeUntil: null })).toEqual({ days: 7, never: false });
  });

  it('"Để sau" hides it until the snooze ends', () => {
    const base = { now, firstDataAt: now - 100 * DAY, lastBackupAt: now - 30 * DAY };
    expect(backupReminder({ ...base, snoozeUntil: now + DAY })).toBeNull();
    expect(backupReminder({ ...base, snoozeUntil: now - 1 })).toEqual({ days: 30, never: false });
  });
});

describe('backupReminder: wrong device clock', () => {
  it('a lastBackupAt in the future (clock was ahead) does not silence the reminder forever', () => {
    expect(backupReminder({ now, firstDataAt: now - 30 * DAY, lastBackupAt: now + 300 * DAY, snoozeUntil: null })).toEqual({ days: 30, never: false });
  });
  it('a snooze longer than the snooze period (clock was ahead) is ignored', () => {
    expect(backupReminder({ now, firstDataAt: now - 30 * DAY, lastBackupAt: null, snoozeUntil: now + 300 * DAY })).toEqual({ days: 30, never: true });
  });
});
