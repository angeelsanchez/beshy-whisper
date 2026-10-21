import { describe, it, expect, afterEach, vi } from 'vitest';
import { SUPPORT_CATEGORY_LABELS, SUPPORT_RESPONSE_NOTE, getSupportEmail } from '../support-contact';
import { SUPPORT_CATEGORIES } from '@/lib/schemas/support';

describe('support-contact', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('labels every category, with the withdrawal period spelled out', () => {
    expect(Object.keys(SUPPORT_CATEGORY_LABELS).sort()).toEqual([...SUPPORT_CATEGORIES].sort());
    expect(SUPPORT_CATEGORY_LABELS.withdrawal).toBe('Desistimiento (14 días)');
  });

  it('uses a neutral response note with no address in it', () => {
    expect(SUPPORT_RESPONSE_NOTE).toBe('Te responderemos por email en 48 h laborables.');
    expect(SUPPORT_RESPONSE_NOTE).not.toContain('@');
  });

  it('returns the configured support email, trimmed', () => {
    expect(getSupportEmail('  hola@beshy.es ')).toBe('hola@beshy.es');
  });

  it('returns null when unset, empty or malformed', () => {
    expect(getSupportEmail(undefined)).toBeNull();
    expect(getSupportEmail('   ')).toBeNull();
    expect(getSupportEmail('not-an-email')).toBeNull();
    expect(getSupportEmail('a@b.c"><script>')).toBeNull();
  });

  it('reads NEXT_PUBLIC_SUPPORT_EMAIL by default', () => {
    vi.stubEnv('NEXT_PUBLIC_SUPPORT_EMAIL', 'soporte@beshy.es');
    expect(getSupportEmail()).toBe('soporte@beshy.es');
  });
});
