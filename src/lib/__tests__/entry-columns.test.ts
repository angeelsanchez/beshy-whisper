import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { ENTRY_PUBLIC_COLUMNS, ENTRY_WITH_AUTHOR_SELECT } from '@/lib/entry-columns';

const SRC_ROOT = join(process.cwd(), 'src');
const SERVER_ONLY_PREFIXES = ['app/api/', 'lib/supabase-admin'];
const ENTRIES_SELECT_ALL = /\.from\(\s*['"]entries['"]\s*\)\s*\.select\(\s*(\)|['"`]\s*(\*|[^'"`]*,\s*\*)\s*[,'"`])/;

function listClientSources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return name === '__tests__' ? [] : listClientSources(full);
    const rel = relative(SRC_ROOT, full).split('\\').join('/');
    const isSource = /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name);
    return isSource && !SERVER_ONLY_PREFIXES.some((p) => rel.startsWith(p)) ? [full] : [];
  });
}

describe('entry-columns', () => {
  const columns = ENTRY_PUBLIC_COLUMNS.split(',').map((c) => c.trim());

  it('never lists the private ip column or a wildcard', () => {
    expect(columns).not.toContain('ip');
    expect(columns).not.toContain('*');
    expect(ENTRY_WITH_AUTHOR_SELECT).not.toMatch(/\bip\b|\*/);
  });

  it('lists every column the feed needs, without duplicates', () => {
    expect(columns).toEqual(
      expect.arrayContaining(['id', 'user_id', 'nombre', 'mensaje', 'fecha', 'franja', 'guest', 'edited', 'is_private', 'mood', 'hidden_at']),
    );
    expect(new Set(columns).size).toBe(columns.length);
  });

  it('embeds the public author columns for the feed', () => {
    expect(ENTRY_WITH_AUTHOR_SELECT.startsWith(ENTRY_PUBLIC_COLUMNS)).toBe(true);
    expect(ENTRY_WITH_AUTHOR_SELECT).toContain('users:user_id (alias, name, profile_photo_url)');
  });

  it('keeps client code from selecting * (or nothing) from entries with the anon key', () => {
    const offenders = listClientSources(SRC_ROOT).filter((file) => {
      const source = readFileSync(file, 'utf8');
      return source.includes('@/lib/supabase\'') && ENTRIES_SELECT_ALL.test(source);
    });
    expect(offenders.map((f) => relative(SRC_ROOT, f))).toEqual([]);
  });

  it('detects the forbidden patterns the guard looks for', () => {
    expect(ENTRIES_SELECT_ALL.test("supabase.from('entries').select('*')")).toBe(true);
    expect(ENTRIES_SELECT_ALL.test("supabase.from('entries').select()")).toBe(true);
    expect(ENTRIES_SELECT_ALL.test("supabase.from('entries').select(`*, users:user_id (alias)`)")).toBe(true);
    expect(ENTRIES_SELECT_ALL.test("supabase.from('entries').select('id, mensaje')")).toBe(false);
  });
});
