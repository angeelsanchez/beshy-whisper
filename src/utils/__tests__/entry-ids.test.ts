import { describe, it, expect } from 'vitest';
import { TEMP_ENTRY_PREFIX, createTemporaryEntryId, isTemporaryEntryId, persistedEntryIds } from '../entry-ids';

describe('entry ids', () => {
  it('creates optimistic ids with the temp prefix', () => {
    expect(createTemporaryEntryId(123)).toBe(`${TEMP_ENTRY_PREFIX}123`);
    expect(isTemporaryEntryId(createTemporaryEntryId())).toBe(true);
  });

  it('tells real ids apart', () => {
    expect(isTemporaryEntryId('5f0c1c1e-0000-4000-8000-000000000000')).toBe(false);
  });

  it('keeps only ids that exist in the database (no temp-, no empties)', () => {
    expect(persistedEntryIds(['a', 'temp-1', '', null, undefined, 'b'])).toEqual(['a', 'b']);
  });
});
