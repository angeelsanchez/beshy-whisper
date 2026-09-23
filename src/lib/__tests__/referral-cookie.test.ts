import { describe, it, expect } from 'vitest';
import { signReferralCookie, verifyReferralCookie, REFERRAL_COOKIE_MAX_AGE_SECONDS } from '../referral-cookie';

const SECRET = 'test-secret-with-enough-length-123456';
const NOW = new Date('2026-09-23T12:00:00Z');

describe('referral cookie', () => {
  it('round-trips a signed code', async () => {
    const value = await signReferralCookie('LUCIA10', SECRET, NOW);
    expect(await verifyReferralCookie(value, SECRET, NOW)).toBe('LUCIA10');
  });

  it('uses the current time by default', async () => {
    const value = await signReferralCookie('LUCIA10', SECRET);
    expect(await verifyReferralCookie(value, SECRET)).toBe('LUCIA10');
  });

  it('rejects tampered codes and signatures', async () => {
    const value = await signReferralCookie('LUCIA10', SECRET, NOW);
    const [, issued, sig] = value.split('.');
    expect(await verifyReferralCookie(`OTRO10.${issued}.${sig}`, SECRET, NOW)).toBeNull();
    expect(await verifyReferralCookie(`LUCIA10.${issued}.AAAA`, SECRET, NOW)).toBeNull();
    expect(await verifyReferralCookie(value, 'another-secret', NOW)).toBeNull();
  });

  it('rejects expired, future and malformed values', async () => {
    const value = await signReferralCookie('LUCIA10', SECRET, NOW);
    const later = new Date(NOW.getTime() + (REFERRAL_COOKIE_MAX_AGE_SECONDS + 1) * 1000);
    const earlier = new Date(NOW.getTime() - 60_000);
    expect(await verifyReferralCookie(value, SECRET, later)).toBeNull();
    expect(await verifyReferralCookie(value, SECRET, earlier)).toBeNull();
    expect(await verifyReferralCookie(undefined, SECRET, NOW)).toBeNull();
    expect(await verifyReferralCookie(value, '', NOW)).toBeNull();
    expect(await verifyReferralCookie('a.b', SECRET, NOW)).toBeNull();
    expect(await verifyReferralCookie('lucia10.1.x', SECRET, NOW)).toBeNull();
    expect(await verifyReferralCookie('LUCIA10.abc.x', SECRET, NOW)).toBeNull();
  });
});
