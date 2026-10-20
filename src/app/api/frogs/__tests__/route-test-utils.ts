import { NextRequest } from 'next/server';

export const USER_ID = '550e8400-e29b-41d4-a716-446655440000';
export const FROG_ID = '660e8400-e29b-41d4-a716-446655440001';
export const STEP_ID = '770e8400-e29b-41d4-a716-446655440002';
export const PARTNER_ID = '880e8400-e29b-41d4-a716-446655440003';

export const session = { user: { id: USER_ID }, expires: '2099-01-01T00:00:00Z' };

export function jsonRequest(url: string, method: string, body?: unknown): NextRequest {
  return new NextRequest(`http://localhost${url}`, {
    method,
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  });
}

export const frogRow = {
  id: FROG_ID,
  user_id: USER_ID,
  frog_date: '2026-10-20',
  title: 'Declaración',
  first_step: 'Abre la web',
  barrier: null,
  status: 'pending' as const,
  first_step_done_at: null,
  done_at: null,
  feeling: null,
  created_at: '2026-10-20T08:00:00Z',
};

export const frog = {
  id: FROG_ID,
  date: '2026-10-20',
  title: 'Declaración',
  firstStep: 'Abre la web',
  barrier: null,
  status: 'pending' as const,
  firstStepDoneAt: null,
  doneAt: null,
  feeling: null,
  steps: [],
};
