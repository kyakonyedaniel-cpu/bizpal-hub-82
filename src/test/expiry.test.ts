import { describe, expect, it } from 'vitest';
import { daysUntilExpiry, expiryStatus } from '@/lib/expiry';

const today = new Date(2026, 11, 24); // 24 Dec 2026

describe('expiryStatus', () => {
  it('returns null when there is no expiry date', () => {
    expect(expiryStatus(null, today)).toBeNull();
    expect(expiryStatus('', today)).toBeNull();
    expect(expiryStatus('not-a-date', today)).toBeNull();
  });

  it('marks past dates as expired', () => {
    expect(expiryStatus('2026-12-23', today)).toBe('expired');
    expect(daysUntilExpiry('2026-12-23', today)).toBe(-1);
  });

  it('marks today and the next 30 days as soon', () => {
    expect(expiryStatus('2026-12-24', today)).toBe('soon');
    expect(expiryStatus('2027-01-23', today)).toBe('soon');
    expect(daysUntilExpiry('2027-01-23', today)).toBe(30);
  });

  it('marks dates beyond 30 days as ok', () => {
    expect(expiryStatus('2027-01-24', today)).toBe('ok');
    expect(daysUntilExpiry('2027-01-24', today)).toBe(31);
  });
});
