import { describe, it, expect } from 'vitest';
import { getClientIp, UNKNOWN_CLIENT_IP } from '@/lib/client-ip';

describe('getClientIp', () => {
  it('prefers x-real-ip over x-forwarded-for', () => {
    const headers = new Headers({ 'x-real-ip': '203.0.113.7', 'x-forwarded-for': '198.51.100.1' });
    expect(getClientIp(headers)).toBe('203.0.113.7');
  });

  it('ignores a spoofed first x-forwarded-for entry and uses the last one', () => {
    const headers = new Headers({ 'x-forwarded-for': '1.2.3.4, 203.0.113.9' });
    expect(getClientIp(headers)).toBe('203.0.113.9');
  });

  it('ignores a spoofed x-forwarded-for when x-real-ip is present', () => {
    const headers = new Headers({ 'x-forwarded-for': '6.6.6.6, 203.0.113.10', 'x-real-ip': '203.0.113.10' });
    expect(getClientIp(headers)).toBe('203.0.113.10');
  });

  it('uses a single x-forwarded-for entry', () => {
    expect(getClientIp(new Headers({ 'x-forwarded-for': ' 203.0.113.11 ' }))).toBe('203.0.113.11');
  });

  it('accepts IPv6 addresses', () => {
    expect(getClientIp(new Headers({ 'x-real-ip': '2001:db8::1' }))).toBe('2001:db8::1');
  });

  it('falls back to x-forwarded-for when x-real-ip is malformed', () => {
    const headers = new Headers({ 'x-real-ip': '<script>', 'x-forwarded-for': '203.0.113.12' });
    expect(getClientIp(headers)).toBe('203.0.113.12');
  });

  it('rejects oversized values', () => {
    expect(getClientIp(new Headers({ 'x-real-ip': '1'.repeat(46) }))).toBe(UNKNOWN_CLIENT_IP);
  });

  it('returns unknown when the last x-forwarded-for entry is empty', () => {
    expect(getClientIp(new Headers({ 'x-forwarded-for': '203.0.113.13,' }))).toBe(UNKNOWN_CLIENT_IP);
  });

  it('returns unknown without proxy headers', () => {
    expect(getClientIp(new Headers())).toBe(UNKNOWN_CLIENT_IP);
  });

  it('reads plain header records (NextAuth authorize req.headers)', () => {
    expect(getClientIp({ 'x-forwarded-for': '9.9.9.9, 203.0.113.14' })).toBe('203.0.113.14');
    expect(getClientIp({ 'x-real-ip': '203.0.113.15' })).toBe('203.0.113.15');
  });

  it('only reads lowercase keys and joins array values in header records', () => {
    expect(getClientIp({ 'X-Real-IP': '203.0.113.16' })).toBe(UNKNOWN_CLIENT_IP);
    expect(getClientIp({ 'x-real-ip': undefined, 'x-forwarded-for': ['8.8.8.8', '203.0.113.17'] })).toBe('203.0.113.17');
  });

  it('ignores non-string values in header records', () => {
    const headers = { 'x-real-ip': 42 } as unknown as Record<string, string>;
    expect(getClientIp(headers)).toBe(UNKNOWN_CLIENT_IP);
  });
});
