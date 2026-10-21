import { describe, it, expect } from 'vitest';
import { isNetworkFailure } from '@/lib/connectivity';

describe('isNetworkFailure', () => {
  it('is true for a fetch that never reached the server', () => {
    expect(isNetworkFailure(new TypeError('Failed to fetch'))).toBe(true);
    expect(isNetworkFailure(new TypeError('Load failed'))).toBe(true);
    expect(isNetworkFailure({ message: 'TypeError: NetworkError when attempting to fetch resource.', code: '' })).toBe(true);
  });

  it('is false for a server answer such as an RLS refusal', () => {
    expect(isNetworkFailure({ message: 'permission denied for table entries', code: '42501' })).toBe(false);
    expect(isNetworkFailure({ message: 'Failed to fetch', code: 'PGRST301' })).toBe(false);
  });

  it('is false for a fetch aborted by navigation', () => {
    const abort = new Error('The operation was aborted.');
    abort.name = 'AbortError';
    expect(isNetworkFailure(abort)).toBe(false);
    expect(isNetworkFailure({ message: 'AbortError: signal is aborted without reason' })).toBe(false);
  });

  it('is false for nothing or unrelated values', () => {
    expect(isNetworkFailure(null)).toBe(false);
    expect(isNetworkFailure(undefined)).toBe(false);
    expect(isNetworkFailure('Failed to fetch')).toBe(false);
    expect(isNetworkFailure(new Error('x.abortSignal is not a function'))).toBe(false);
    expect(isNetworkFailure({ message: 42 })).toBe(false);
  });
});
