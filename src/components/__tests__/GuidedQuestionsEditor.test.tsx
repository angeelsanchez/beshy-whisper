import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

vi.mock('@/lib/logger', () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }));

import GuidedQuestionsEditor from '../GuidedQuestionsEditor';
import { TWA_STORAGE_KEY } from '@/lib/twa';

afterEach(() => sessionStorage.clear());

const mockFetch = vi.fn();
const onClose = vi.fn();
const onSaved = vi.fn();

function renderEditor(props: Partial<React.ComponentProps<typeof GuidedQuestionsEditor>> = {}) {
  return render(
    <GuidedQuestionsEditor
      franja="DIA"
      questions={[]}
      canEdit
      onClose={onClose}
      onSaved={onSaved}
      {...props}
    />,
  );
}

function okResponse(questions: unknown) {
  return Promise.resolve({ ok: true, json: () => Promise.resolve({ franja: 'DIA', questions }) });
}

describe('GuidedQuestionsEditor', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    globalThis.fetch = mockFetch;
  });

  it('starts from the default questions when the user has none', () => {
    renderEditor();
    expect(screen.getByLabelText('Pregunta 1')).toHaveValue('Tres cosas por las que doy gracias');
    expect(screen.getByLabelText('Pregunta 3')).toHaveValue('Mi afirmación de hoy');
    expect(screen.getByLabelText('Respuestas de la pregunta 3')).toHaveValue('1');
  });

  it('starts from the saved custom questions and shows the franja title', () => {
    renderEditor({ franja: 'NOCHE', questions: [{ prompt: 'Qué aprendí', lines: 2 }] });
    expect(screen.getByRole('dialog', { name: 'Preguntas de la noche' })).toBeInTheDocument();
    expect(screen.getByLabelText('Pregunta 1')).toHaveValue('Qué aprendí');
    expect(screen.queryByLabelText('Pregunta 2')).not.toBeInTheDocument();
  });

  it('limits prompts to 120 characters', () => {
    renderEditor();
    expect(screen.getByLabelText('Pregunta 1')).toHaveAttribute('maxlength', '120');
  });

  it('adds questions up to five and hides the add button afterwards', () => {
    renderEditor();
    fireEvent.click(screen.getByRole('button', { name: /añadir pregunta/i }));
    fireEvent.click(screen.getByRole('button', { name: /añadir pregunta/i }));
    expect(screen.getByLabelText('Pregunta 5')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /añadir pregunta/i })).not.toBeInTheDocument();
  });

  it('removes a question', () => {
    renderEditor();
    fireEvent.click(screen.getByRole('button', { name: 'Quitar pregunta 1' }));
    expect(screen.getAllByLabelText(/^Pregunta \d$/)).toHaveLength(2);
    expect(screen.getByLabelText('Pregunta 1')).toHaveValue('Qué haría que hoy fuera un gran día');
  });

  it('blocks saving with an empty prompt or no questions', () => {
    renderEditor({ questions: [{ prompt: 'Una', lines: 1 }] });
    fireEvent.change(screen.getByLabelText('Pregunta 1'), { target: { value: '   ' } });
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Quitar pregunta 1' }));
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled();
  });

  it('saves the trimmed questions with their line counts', async () => {
    mockFetch.mockReturnValue(okResponse([{ prompt: 'Mi intención', lines: 3 }]));
    renderEditor({ questions: [{ prompt: 'Vieja', lines: 1 }] });

    fireEvent.change(screen.getByLabelText('Pregunta 1'), { target: { value: '  Mi intención  ' } });
    fireEvent.change(screen.getByLabelText('Respuestas de la pregunta 1'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith([{ prompt: 'Mi intención', lines: 3 }]));
    const [url, init] = mockFetch.mock.calls[0] as [string, { method: string; body: string }];
    expect(url).toBe('/api/user/guided-questions');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body)).toEqual({ franja: 'DIA', questions: [{ prompt: 'Mi intención', lines: 3 }] });
  });

  it('restores the defaults by saving an empty list', async () => {
    mockFetch.mockReturnValue(okResponse([]));
    renderEditor({ questions: [{ prompt: 'Una', lines: 1 }] });
    fireEvent.click(screen.getByRole('button', { name: 'Usar las predeterminadas' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith([]));
    expect(JSON.parse((mockFetch.mock.calls[0][1] as { body: string }).body)).toEqual({ franja: 'DIA', questions: [] });
  });

  it('shows an error and keeps the sheet open when the save fails', async () => {
    mockFetch.mockResolvedValue({ ok: false, json: () => Promise.resolve({}) });
    renderEditor();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron guardar las preguntas');
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('shows a connection error when the request throws', async () => {
    mockFetch.mockRejectedValue(new Error('offline'));
    renderEditor();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Error de conexión');
  });

  it('closes on cancel, backdrop and Escape', () => {
    renderEditor();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    fireEvent.click(document.querySelector('[aria-hidden="true"].fixed')!);
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('ignores other keys', () => {
    renderEditor();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'a' });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('explains the Pro plan to users who cannot edit and links to pricing', () => {
    renderEditor({ canEdit: false });
    expect(screen.getByRole('dialog', { name: 'Preguntas propias' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver planes' })).toHaveAttribute('href', '/precios');
    expect(screen.queryByLabelText('Pregunta 1')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(onClose).toHaveBeenCalled();
  });
});

describe('GuidedQuestionsEditor Pro notice inside the TWA', () => {
  it('shows a neutral notice without the plan pitch or any link', () => {
    sessionStorage.setItem(TWA_STORAGE_KEY, '1');
    renderEditor({ canEdit: false });
    expect(screen.getByRole('dialog', { name: 'Preguntas propias' })).toBeInTheDocument();
    expect(screen.getByText('Esta función es de Plus/Pro.')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByText(/plan Pro/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(onClose).toHaveBeenCalled();
  });
});
