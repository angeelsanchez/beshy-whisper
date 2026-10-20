import { NextRequest } from 'next/server';
import { DEFAULT_TOWN_SETTINGS, EMPTY_TOWN_INPUTS, deriveTown, type TownView } from '@/lib/town';

export const USER_ID = '550e8400-e29b-41d4-a716-446655440000';
export const OTHER_ID = '660e8400-e29b-41d4-a716-446655440001';
export const SESSION_ID = '770e8400-e29b-41d4-a716-446655440002';
export const NOTE_ID = '880e8400-e29b-41d4-a716-446655440003';

export const session = { user: { id: USER_ID }, expires: '2099-01-01T00:00:00Z' };

export function jsonRequest(url: string, method: string, body?: unknown): NextRequest {
  return new NextRequest(`http://localhost${url}`, {
    method,
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  });
}

export function params<T extends Record<string, string>>(value: T): { params: Promise<T> } {
  return { params: Promise.resolve(value) };
}

export function sampleTown(): TownView {
  return deriveTown({
    inputs: { ...EMPTY_TOWN_INPUTS, minutesByKind: { ...EMPTY_TOWN_INPUTS.minutesByKind, lectura: 400 } },
    settings: DEFAULT_TOWN_SETTINGS,
    plan: 'plus',
    now: new Date('2026-10-21T10:00:00Z'),
  });
}
