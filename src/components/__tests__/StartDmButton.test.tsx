import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const { mockPush, mockLogger } = vi.hoisted(() => ({
  mockPush: vi.fn(),
  mockLogger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mockPush }) }));
vi.mock('@/lib/logger', () => ({ logger: mockLogger }));

import StartDmButton from '@/components/StartDmButton';

const OTHER = '660e8400-e29b-41d4-a716-446655440001';
const mockFetch = vi.fn();
const response = (status: number, body: unknown): Response =>
  ({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) }) as unknown as Response;

describe('StartDmButton', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', mockFetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('opens the conversation', async () => {
    mockFetch.mockResolvedValue(response(200, { conversationId: 'c-1' }));
    render(<StartDmButton targetUserId={OTHER} />);
    await userEvent.click(screen.getByRole('button', { name: 'Enviar mensaje' }));
    expect(mockFetch).toHaveBeenCalledWith('/api/messages/start', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ targetUserId: OTHER }),
    }));
    expect(mockPush).toHaveBeenCalledWith('/messages?chat=c-1');
  });

  it('explains a refusal for lack of mutual follow instead of doing nothing', async () => {
    mockFetch.mockResolvedValue(response(403, { error: 'Solo puedes enviar mensajes a usuarios que te siguen y a quienes sigues' }));
    render(<StartDmButton targetUserId={OTHER} />);
    await userEvent.click(screen.getByRole('button', { name: 'Enviar mensaje' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Para escribiros, tenéis que seguiros mutuamente.');
    expect(screen.getByRole('button', { name: 'Enviar mensaje' })).toHaveAttribute('aria-describedby', `dm-error-${OTHER}`);
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('shows a generic error on other failures and clears it on retry', async () => {
    mockFetch.mockResolvedValueOnce(response(500, { error: 'x' }));
    render(<StartDmButton targetUserId={OTHER} />);
    await userEvent.click(screen.getByRole('button', { name: 'Enviar mensaje' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo abrir la conversación. Inténtalo de nuevo.');

    mockFetch.mockResolvedValueOnce(response(200, { conversationId: 'c-2' }));
    await userEvent.click(screen.getByRole('button', { name: 'Enviar mensaje' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(mockPush).toHaveBeenCalledWith('/messages?chat=c-2');
  });

  it('handles a malformed answer and a network failure', async () => {
    mockFetch.mockResolvedValueOnce(response(200, { nope: true }));
    render(<StartDmButton targetUserId={OTHER} />);
    await userEvent.click(screen.getByRole('button', { name: 'Enviar mensaje' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo abrir');

    mockFetch.mockResolvedValueOnce(response(200, null));
    await userEvent.click(screen.getByRole('button', { name: 'Enviar mensaje' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo abrir');

    mockFetch.mockRejectedValueOnce(new Error('offline'));
    await userEvent.click(screen.getByRole('button', { name: 'Enviar mensaje' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo abrir');
    mockFetch.mockRejectedValueOnce('offline');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar mensaje' }));
    expect(mockLogger.warn).toHaveBeenCalledTimes(2);
    expect(mockPush).not.toHaveBeenCalled();
  });
});
