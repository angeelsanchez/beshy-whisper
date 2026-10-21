import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within, act } from '@testing-library/react';
import { getPromptOfTheDay } from '@/data/writing-prompts';
import { GUIDED_MODE_STORAGE_KEY } from '@/lib/guided-entry';
import { WHISPER_DRAFT_MAX_AGE_MS, WHISPER_DRAFT_SAVE_DELAY_MS, whisperDraftKey } from '@/lib/whisper-draft';

const mockUseSession = vi.hoisted(() => vi.fn());
const mockUseRouter = vi.hoisted(() => vi.fn());
const mockUsePostContext = vi.hoisted(() => vi.fn());
const mockUseActiveChallenge = vi.hoisted(() => vi.fn());
const mockFetch = vi.hoisted(() => vi.fn());
const mockLoggerError = vi.hoisted(() => vi.fn());
const mockAddLocalPost = vi.hoisted(() => vi.fn());
const mockRefreshPosts = vi.hoisted(() => vi.fn());
const mockSupabaseFrom = vi.hoisted(() => vi.fn());

vi.mock('next-auth/react', () => ({
  useSession: mockUseSession,
}));

vi.mock('next/navigation', () => ({
  useRouter: mockUseRouter,
}));

vi.mock('@/context/PostContext', () => ({
  usePostContext: mockUsePostContext,
}));

vi.mock('@/hooks/useActiveChallenge', () => ({
  useActiveChallenge: mockUseActiveChallenge,
}));

vi.mock('@/lib/logger', () => ({
  logger: {
    error: mockLoggerError,
    warn: vi.fn(),
    info: vi.fn(),
  },
}));

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: mockSupabaseFrom,
  },
}));

vi.mock('../MoodSelector', () => ({
  default: ({ onChange }: { onChange: (mood: string) => void }) => (
    <button type="button" onClick={() => onChange('happy')}>
      Select Mood
    </button>
  ),
}));

vi.mock('../ChallengeToggle', () => ({
  default: ({ onChange }: { onChange: (checked: boolean) => void }) => (
    <button type="button" onClick={() => onChange(true)}>
      Challenge Toggle
    </button>
  ),
}));

vi.mock('../WhisperHabitSelector', () => ({
  default: () => <div data-testid="habit-selector" />,
}));

vi.mock('../ManifestationSection', () => ({
  default: () => <div data-testid="manifestation-section" />,
}));

vi.mock('../ManifestationCelebrationModal', () => ({
  default: () => <div data-testid="manifestation-celebration-modal" />,
}));

import WhisperForm from '../WhisperForm';

const mockPush = vi.fn();
const SESSION_USER = {
  id: 'user-123',
  name: 'Test User',
  email: 'test@example.com',
  alias: 'BSY001',
};

const DAY_TIMESTAMP = new Date('2026-02-21T10:00:00').getTime();
const NIGHT_TIMESTAMP = new Date('2026-02-21T22:00:00').getTime();

function setupDefaultMocks() {
  mockUseSession.mockReturnValue({ data: { user: SESSION_USER } });
  mockUseRouter.mockReturnValue({ push: mockPush });
  mockUsePostContext.mockReturnValue({
    addLocalPost: mockAddLocalPost,
    refreshPosts: mockRefreshPosts,
    entries: [],
    loading: false,
  });
  mockUseActiveChallenge.mockReturnValue({ challenge: null, participantCount: 0, loading: false });
  globalThis.fetch = mockFetch;
  mockFetch.mockImplementation((url: string) => {
    if (url === '/api/user/settings') {
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ defaultPostPrivacy: 'public' }) });
    }
    if (url?.includes('ipify.org') || url?.includes('ip.sb')) {
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ ip: '1.2.3.4' }) });
    }
    if (url === '/api/objectives/today?franja=DIA') {
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ objectives: [] }) });
    }
    if (url === '/api/objectives/previous-week') {
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ objectives: [] }) });
    }
    if (url === '/api/posts/create') {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ entry: { id: 'real-entry-id' } }),
        clone: () => ({
          json: () => Promise.resolve({ entry: { id: 'real-entry-id' } }),
        }),
      });
    }
    return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
  });

  mockSupabaseFrom.mockReturnValue({
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    gte: vi.fn().mockReturnThis(),
    lt: vi.fn().mockReturnThis(),
    data: [],
    error: null,
  });
}

function useAsyncTimersAtDaytime() {
  vi.useRealTimers();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(DAY_TIMESTAMP);
  setupDefaultMocks();
}

function typeInTextarea(textarea: HTMLElement, value: string) {
  fireEvent.change(textarea, { target: { value } });
}

describe('WhisperForm', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(DAY_TIMESTAMP);
    vi.clearAllMocks();
    setupDefaultMocks();
    // The draft autosave flushes on unmount, which RTL runs after this file's afterEach.
    window.localStorage.clear();

    Object.defineProperty(window, 'sessionStorage', {
      value: {
        getItem: vi.fn().mockReturnValue(null),
        setItem: vi.fn(),
        removeItem: vi.fn(),
      },
      writable: true,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    window.localStorage.clear();
  });

  describe('basic rendering', () => {
    it('renders the textarea', () => {
      render(<WhisperForm />);
      expect(screen.getByRole('textbox')).toBeInTheDocument();
    });

    it('renders the submit button', () => {
      render(<WhisperForm />);
      expect(screen.getByRole('button', { name: /guardar whisper/i })).toBeInTheDocument();
    });

    it('renders the textarea label', () => {
      render(<WhisperForm />);
      expect(screen.getByText(/escribe tu whisper aquí/i)).toBeInTheDocument();
    });

    it('renders the Diaria tab button', () => {
      render(<WhisperForm />);
      expect(screen.getByRole('button', { name: 'Diaria' })).toBeInTheDocument();
    });

    it('renders the Semanal tab button', () => {
      render(<WhisperForm />);
      expect(screen.getByRole('button', { name: 'Semanal' })).toBeInTheDocument();
    });

    it('renders character counter at zero initially', () => {
      render(<WhisperForm />);
      expect(screen.getByText('0/300')).toBeInTheDocument();
    });

    it('renders the private checkbox for authenticated users', () => {
      render(<WhisperForm />);
      expect(screen.getByRole('checkbox', { name: /whisper es solo para mí/i })).toBeInTheDocument();
    });

    it('does not render private checkbox for unauthenticated users', () => {
      mockUseSession.mockReturnValue({ data: null });
      render(<WhisperForm />);
      expect(screen.queryByRole('checkbox', { name: /whisper es solo para mí/i })).not.toBeInTheDocument();
    });

    it('shows daytime heading when it is 10am', () => {
      render(<WhisperForm />);
      expect(screen.getByText(/whisper de la mañana/i)).toBeInTheDocument();
    });

    it('shows nighttime heading when system time is night', () => {
      vi.setSystemTime(NIGHT_TIMESTAMP);
      render(<WhisperForm />);
      expect(screen.getByText(/whisper de la noche/i)).toBeInTheDocument();
    });
  });

  describe('tab switching', () => {
    it('defaults to Diaria mode at daytime', () => {
      render(<WhisperForm />);
      expect(screen.getByText(/whisper de la mañana/i)).toBeInTheDocument();
    });

    it('switches to Semanal mode when clicking Semanal tab', () => {
      render(<WhisperForm />);
      fireEvent.click(screen.getByRole('button', { name: 'Semanal' }));
      expect(screen.getByText(/reflexión semanal/i)).toBeInTheDocument();
    });

    it('switches back to Diaria mode when clicking Diaria tab', () => {
      render(<WhisperForm />);
      fireEvent.click(screen.getByRole('button', { name: 'Semanal' }));
      fireEvent.click(screen.getByRole('button', { name: 'Diaria' }));
      expect(screen.getByText(/whisper de la mañana/i)).toBeInTheDocument();
    });
  });

  describe('textarea interaction', () => {
    it('updates character counter when typing', () => {
      render(<WhisperForm />);
      typeInTextarea(screen.getByRole('textbox'), 'Hello');
      expect(screen.getByText('5/300')).toBeInTheDocument();
    });

    it('updates counter correctly for longer text', () => {
      render(<WhisperForm />);
      typeInTextarea(screen.getByRole('textbox'), 'a'.repeat(150));
      expect(screen.getByText('150/300')).toBeInTheDocument();
    });

    it('offers the prompt of the day as the only writing cue', () => {
      render(<WhisperForm />);
      expect(screen.getByRole('textbox').getAttribute('placeholder')).toMatch(/\.\.\.$/);
      expect(screen.queryByText('Prueba con una de estas ideas')).not.toBeInTheDocument();
    });

    it('disables submit button when textarea is empty', () => {
      render(<WhisperForm />);
      expect(screen.getByRole('button', { name: /guardar whisper/i })).toBeDisabled();
    });

    it('enables submit button when textarea has content', () => {
      render(<WhisperForm />);
      typeInTextarea(screen.getByRole('textbox'), 'Some text');
      expect(screen.getByRole('button', { name: /guardar whisper/i })).not.toBeDisabled();
    });

    it('disables submit button when message exceeds 300 characters', () => {
      render(<WhisperForm />);
      typeInTextarea(screen.getByRole('textbox'), 'a'.repeat(301));
      expect(screen.getByRole('button', { name: /guardar whisper/i })).toBeDisabled();
    });
  });

  describe('objective management', () => {
    it('renders add objective button in Diaria mode at daytime', () => {
      render(<WhisperForm />);
      expect(screen.getByRole('button', { name: /añadir objetivo/i })).toBeInTheDocument();
    });

    it('does not render add objective button in night mode', () => {
      vi.setSystemTime(NIGHT_TIMESTAMP);
      render(<WhisperForm />);
      expect(screen.queryByRole('button', { name: /añadir objetivo/i })).not.toBeInTheDocument();
    });

    it('adds an objective input when add objective button is clicked', () => {
      render(<WhisperForm />);
      fireEvent.click(screen.getByRole('button', { name: /añadir objetivo/i }));
      expect(screen.getByPlaceholderText(/escribe tu objetivo aquí/i)).toBeInTheDocument();
    });

    it('removes objective when delete button is clicked', () => {
      render(<WhisperForm />);
      fireEvent.click(screen.getByRole('button', { name: /añadir objetivo/i }));
      expect(screen.getByPlaceholderText(/escribe tu objetivo aquí/i)).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /eliminar objetivo/i }));
      expect(screen.queryByPlaceholderText(/escribe tu objetivo aquí/i)).not.toBeInTheDocument();
    });

    it('shows error when trying to add more than 15 objectives', () => {
      render(<WhisperForm />);
      const addButton = screen.getByRole('button', { name: /añadir objetivo/i });
      for (let i = 0; i < 15; i++) {
        fireEvent.click(addButton);
      }
      fireEvent.click(addButton);
      expect(screen.getByRole('alert')).toBeInTheDocument();
      expect(screen.getByText(/máximo 15 objetivos/i)).toBeInTheDocument();
    });

    it('allows typing in objective input', () => {
      render(<WhisperForm />);
      fireEvent.click(screen.getByRole('button', { name: /añadir objetivo/i }));
      const objectiveInput = screen.getByPlaceholderText(/escribe tu objetivo aquí/i);
      fireEvent.change(objectiveInput, { target: { value: 'My goal' } });
      expect(objectiveInput).toHaveValue('My goal');
    });

    it('adds a new objective on Enter key in objective input', () => {
      render(<WhisperForm />);
      fireEvent.click(screen.getByRole('button', { name: /añadir objetivo/i }));
      const objectiveInput = screen.getByPlaceholderText(/escribe tu objetivo aquí/i);
      fireEvent.keyDown(objectiveInput, { key: 'Enter', code: 'Enter' });
      const inputs = screen.getAllByPlaceholderText(/escribe tu objetivo aquí/i);
      expect(inputs).toHaveLength(2);
    });

    it('adds multiple objectives correctly', () => {
      render(<WhisperForm />);
      const addButton = screen.getByRole('button', { name: /añadir objetivo/i });
      fireEvent.click(addButton);
      fireEvent.click(addButton);
      fireEvent.click(addButton);
      expect(screen.getAllByPlaceholderText(/escribe tu objetivo aquí/i)).toHaveLength(3);
    });
  });

  describe('form validation on submit', () => {
    it('submit button is disabled when message is empty', () => {
      render(<WhisperForm />);
      expect(screen.getByRole('button', { name: /guardar whisper/i })).toBeDisabled();
    });

    it('shows error when submitting empty message via form submit', () => {
      render(<WhisperForm />);
      const form = document.querySelector('form');
      if (form) {
        fireEvent.submit(form);
      }
      expect(screen.getByRole('alert')).toBeInTheDocument();
      expect(screen.getByText(/por favor escribe un mensaje/i)).toBeInTheDocument();
    });

    it('does not call API when message is empty', () => {
      render(<WhisperForm />);
      mockFetch.mockClear();
      const form = document.querySelector('form');
      if (form) fireEvent.submit(form);
      const postCalls = mockFetch.mock.calls.filter((args: unknown[]) => args[0] === '/api/posts/create');
      expect(postCalls).toHaveLength(0);
    });
  });

  describe('private post toggle', () => {
    it('toggles private checkbox when clicked', () => {
      render(<WhisperForm />);
      const checkbox = screen.getByRole('checkbox', { name: /whisper es solo para mí/i });
      expect(checkbox).not.toBeChecked();
      fireEvent.click(checkbox);
      expect(checkbox).toBeChecked();
    });

    it('keeps the private label as plain text without decorative icons', () => {
      render(<WhisperForm />);
      expect(document.querySelectorAll('label[for="isPrivate"] svg')).toHaveLength(0);
    });
  });

  describe('successful submission', () => {
    it('shows success toast after submitting', async () => {
      vi.useRealTimers();
      setupDefaultMocks();

      render(<WhisperForm />);
      typeInTextarea(screen.getByRole('textbox'), 'My whisper message');
      fireEvent.submit(document.querySelector('form')!);

      await waitFor(() => {
        expect(screen.getByRole('status')).toBeInTheDocument();
      }, { timeout: 5000 });
    });

    it('shows a line from a past whisper after publishing (peak-end close)', async () => {
      vi.useRealTimers();
      setupDefaultMocks();
      const defaultImpl = mockFetch.getMockImplementation();
      mockFetch.mockImplementation((url: string) => {
        if (url === '/api/posts/memory-line') {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ memory: { excerpt: 'Un día tranquilo', ago: 'hace 3 semanas' } }),
          });
        }
        return defaultImpl?.(url);
      });

      render(<WhisperForm />);
      typeInTextarea(screen.getByRole('textbox'), 'My whisper message');
      fireEvent.submit(document.querySelector('form')!);

      expect(await screen.findByText('“Un día tranquilo”', {}, { timeout: 5000 })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Cerrar recuerdo' }));
      await waitFor(() => expect(screen.queryByTestId('peak-end-memory')).toBeNull());
    });

    it('closes the slot after publishing: the calm done state replaces the form, with the confirmation', async () => {
      useAsyncTimersAtDaytime();

      render(<WhisperForm />);
      typeInTextarea(screen.getByRole('textbox'), 'My whisper message');
      fireEvent.submit(document.querySelector('form')!);

      expect(await screen.findByText('Ya escribiste tu whisper de la mañana.', {}, { timeout: 5000 })).toBeInTheDocument();
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
      expect(screen.getByRole('status')).toHaveTextContent('Guardado.');
    });

    it('calls addLocalPost before API call', async () => {
      vi.useRealTimers();
      setupDefaultMocks();

      render(<WhisperForm />);
      typeInTextarea(screen.getByRole('textbox'), 'My whisper');
      fireEvent.submit(document.querySelector('form')!);

      await waitFor(() => {
        expect(mockAddLocalPost).toHaveBeenCalledTimes(1);
      }, { timeout: 5000 });
    });

    it('addLocalPost is called with correct message', async () => {
      vi.useRealTimers();
      setupDefaultMocks();

      render(<WhisperForm />);
      typeInTextarea(screen.getByRole('textbox'), 'Test message');
      fireEvent.submit(document.querySelector('form')!);

      await waitFor(() => {
        expect(mockAddLocalPost).toHaveBeenCalledWith(
          expect.objectContaining({
            mensaje: 'Test message',
            user_id: SESSION_USER.id,
            guest: false,
          })
        );
      }, { timeout: 5000 });
    });
  });

  describe('error handling on submission', () => {
    it('shows error from API response', async () => {
      vi.useRealTimers();
      mockFetch.mockImplementation((url: string) => {
        if (url === '/api/user/settings') {
          return Promise.resolve({ ok: true, json: () => Promise.resolve({ defaultPostPrivacy: 'public' }) });
        }
        if (url?.includes('ipify.org') || url?.includes('ip.sb')) {
          return Promise.resolve({ ok: true, json: () => Promise.resolve({ ip: '1.2.3.4' }) });
        }
        if (url === '/api/posts/create') {
          return Promise.resolve({
            ok: false,
            json: () => Promise.resolve({ error: 'Ya has publicado hoy' }),
          });
        }
        return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
      });

      render(<WhisperForm />);
      typeInTextarea(screen.getByRole('textbox'), 'My whisper');
      fireEvent.submit(document.querySelector('form')!);

      await waitFor(() => {
        expect(screen.getByRole('alert')).toBeInTheDocument();
        expect(screen.getByText('Ya has publicado hoy')).toBeInTheDocument();
      }, { timeout: 5000 });
    });
  });

  describe('own-entry duplicate check', () => {
    function withOwnEntries(response: { ok: boolean; entries?: readonly unknown[] }): void {
      const defaultImpl = mockFetch.getMockImplementation();
      mockFetch.mockImplementation((url: string) => {
        if (typeof url === 'string' && url.startsWith('/api/user/entries')) {
          return Promise.resolve({
            ok: response.ok,
            status: response.ok ? 200 : 500,
            json: () => Promise.resolve({ entries: response.entries ?? [], windowStart: null }),
          });
        }
        return defaultImpl?.(url);
      });
    }

    it('blocks a second whisper in the same slot when the earlier one is private (read through the API, not the anon key)', async () => {
      vi.useRealTimers();
      setupDefaultMocks();
      // Only the submit-time check (franja + limit=1) sees it: a whisper published elsewhere after the page opened.
      const defaultImpl = mockFetch.getMockImplementation();
      mockFetch.mockImplementation((url: string) => {
        if (typeof url === 'string' && url.startsWith('/api/user/entries')) {
          const lateEntry = /franja=(DIA|NOCHE)/.test(url) && url.includes('limit=1');
          const entries = lateEntry ? [{ id: 'private-entry', fecha: new Date().toISOString(), franja: 'DIA' }] : [];
          return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ entries, windowStart: null }) });
        }
        return defaultImpl?.(url);
      });

      render(<WhisperForm />);
      typeInTextarea(screen.getByRole('textbox'), 'My whisper');
      fireEvent.submit(document.querySelector('form')!);

      // Real timers: the slot (day/night) depends on the wall clock when the suite runs.
      expect(await screen.findByText(/Ya has publicado tu whisper de (la mañana|la noche) hoy\./, {}, { timeout: 4000 })).toBeInTheDocument();
      const ownEntriesCall = mockFetch.mock.calls.find(([url]) => /^\/api\/user\/entries.*franja=(DIA|NOCHE)/.test(String(url)));
      expect(String(ownEntriesCall?.[0])).toContain('fields=dates');
      expect(String(ownEntriesCall?.[0])).toMatch(/franja=(DIA|NOCHE)/);
      expect(String(ownEntriesCall?.[0])).toContain('limit=1');
      expect(mockFetch.mock.calls.some(([url]) => url === '/api/posts/create')).toBe(false);
      expect(mockSupabaseFrom).not.toHaveBeenCalledWith('entries');
    });

    it('lets the server decide when the check itself fails', async () => {
      vi.useRealTimers();
      setupDefaultMocks();
      withOwnEntries({ ok: false });

      render(<WhisperForm />);
      typeInTextarea(screen.getByRole('textbox'), 'My whisper');
      fireEvent.submit(document.querySelector('form')!);

      await waitFor(() => {
        expect(mockFetch.mock.calls.some(([url]) => url === '/api/posts/create')).toBe(true);
      }, { timeout: 5000 });
    });
  });

  describe('slot already used when Crear opens', () => {
    function withUsedSlots({ today = [], week = [], ok = true }: {
      readonly today?: readonly { franja: string }[];
      readonly week?: readonly { franja: string }[];
      readonly ok?: boolean;
    }): void {
      const defaultImpl = mockFetch.getMockImplementation();
      mockFetch.mockImplementation((url: string) => {
        if (typeof url === 'string' && url.startsWith('/api/user/entries')) {
          const entries = url.includes('franja=SEMANA') ? week : url.includes('franja=') ? [] : today;
          return Promise.resolve({
            ok,
            status: ok ? 200 : 500,
            json: () => Promise.resolve({ entries: entries.map((e, i) => ({ id: `e-${i}`, fecha: new Date().toISOString(), ...e })), windowStart: null }),
          });
        }
        return defaultImpl?.(url);
      });
    }

    it('shows the calm done state instead of a form the server would refuse', async () => {
      useAsyncTimersAtDaytime();
      withUsedSlots({ today: [{ franja: 'DIA' }] });

      render(<WhisperForm />);

      expect(await screen.findByText('Ya escribiste tu whisper de la mañana.')).toBeInTheDocument();
      expect(screen.getByText('Vuelve por la noche (desde las 18:00).')).toBeInTheDocument();
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Modo guiado' })).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Ir a Hoy' })).toHaveAttribute('href', '/habits');
      const weekCall = mockFetch.mock.calls.find(([url]) => String(url).includes('franja=SEMANA'));
      expect(String(weekCall?.[0])).toContain('limit=1');
    });

    it('offers the weekly reflection when it is still free this week', async () => {
      useAsyncTimersAtDaytime();
      withUsedSlots({ today: [{ franja: 'DIA' }] });

      render(<WhisperForm />);
      fireEvent.click(await screen.findByRole('button', { name: 'Reflexión semanal' }));

      expect(screen.getByRole('heading', { name: 'Reflexión semanal' })).toBeInTheDocument();
      expect(screen.getByRole('textbox')).toBeInTheDocument();
    });

    it('does not offer the weekly reflection once it is written, and closes that tab too', async () => {
      useAsyncTimersAtDaytime();
      withUsedSlots({ today: [{ franja: 'DIA' }], week: [{ franja: 'SEMANA' }] });

      render(<WhisperForm />);
      await screen.findByText('Ya escribiste tu whisper de la mañana.');
      expect(screen.queryByRole('button', { name: 'Reflexión semanal' })).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Semanal' }));
      expect(screen.getByText('Ya escribiste tu reflexión semanal.')).toBeInTheDocument();
      expect(screen.getByText('La próxima se abre el lunes.')).toBeInTheDocument();
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    });

    it('tells the night writer when the morning slot opens', async () => {
      vi.useRealTimers();
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(NIGHT_TIMESTAMP);
      setupDefaultMocks();
      withUsedSlots({ today: [{ franja: 'NOCHE' }] });

      render(<WhisperForm />);

      expect(await screen.findByText('Ya escribiste tu whisper de la noche.')).toBeInTheDocument();
      expect(screen.getByText('Vuelve mañana por la mañana (desde las 6:00).')).toBeInTheDocument();
    });

    it('keeps the form read-only while checking, then lets the user write in a free slot', async () => {
      useAsyncTimersAtDaytime();
      withUsedSlots({ today: [{ franja: 'NOCHE' }] });

      render(<WhisperForm />);
      expect(screen.getByRole('textbox')).toHaveAttribute('readonly');

      await waitFor(() => expect(screen.getByRole('textbox')).not.toHaveAttribute('readonly'));
      expect(screen.queryByText(/Ya escribiste/)).not.toBeInTheDocument();
    });

    it('leaves the decision to the server when the check fails', async () => {
      useAsyncTimersAtDaytime();
      withUsedSlots({ ok: false });

      render(<WhisperForm />);

      await waitFor(() => expect(screen.getByRole('textbox')).not.toHaveAttribute('readonly'));
      expect(screen.queryByText(/Ya escribiste/)).not.toBeInTheDocument();
    });

    it('does not check own slots for guests', () => {
      mockUseSession.mockReturnValue({ data: null });
      render(<WhisperForm />);
      expect(mockFetch.mock.calls.some(([url]) => String(url).startsWith('/api/user/entries'))).toBe(false);
      expect(screen.getByRole('textbox')).not.toHaveAttribute('readonly');
    });
  });

  describe('guest user flow', () => {
    it('renders form for guest users', () => {
      mockUseSession.mockReturnValue({ data: null });
      Object.defineProperty(window, 'sessionStorage', {
        value: {
          getItem: vi.fn((key: string) => (key === 'isGuest' ? 'true' : null)),
          setItem: vi.fn(),
          removeItem: vi.fn(),
        },
        writable: true,
      });
      render(<WhisperForm />);
      expect(screen.getByRole('textbox')).toBeInTheDocument();
    });

    it('publishes as guest asking only for the id back (never the ip column)', async () => {
      vi.useRealTimers();
      setupDefaultMocks();
      mockUseSession.mockReturnValue({ data: null });
      const setItem = vi.fn();
      Object.defineProperty(window, 'sessionStorage', {
        value: {
          getItem: vi.fn((key: string) => ({ isGuest: 'true', guestName: 'Lola' })[key] ?? null),
          setItem,
          removeItem: vi.fn(),
        },
        writable: true,
      });
      const mockSelectAfterInsert = vi.fn().mockResolvedValue({ data: [{ id: 'guest-entry' }], error: null });
      const mockInsert = vi.fn().mockReturnValue({ select: mockSelectAfterInsert });
      mockSupabaseFrom.mockReturnValue({ insert: mockInsert });

      render(<WhisperForm />);
      typeInTextarea(screen.getByRole('textbox'), 'Mensaje de invitada');
      fireEvent.submit(document.querySelector('form')!);

      await waitFor(() => expect(mockSelectAfterInsert).toHaveBeenCalledWith('id'), { timeout: 5000 });
      expect(mockSupabaseFrom).toHaveBeenCalledWith('entries');
      expect(mockInsert).toHaveBeenCalledWith(
        expect.objectContaining({ guest: true, user_id: null, nombre: 'Lola', mensaje: 'Mensaje de invitada' })
      );
      await waitFor(() => expect(setItem).toHaveBeenCalledWith('guestHasPosted', 'true'));
    });
  });

  describe('unauthenticated user redirect', () => {
    it('redirects to login when not guest and not authenticated', async () => {
      vi.useRealTimers();
      mockUseSession.mockReturnValue({ data: null });

      Object.defineProperty(window, 'sessionStorage', {
        value: {
          getItem: vi.fn().mockReturnValue(null),
          setItem: vi.fn(),
          removeItem: vi.fn(),
        },
        writable: true,
      });

      render(<WhisperForm />);
      typeInTextarea(screen.getByRole('textbox'), 'My whisper message');
      fireEvent.submit(document.querySelector('form')!);

      await waitFor(() => {
        expect(mockPush).toHaveBeenCalledWith('/login');
      }, { timeout: 5000 });
    });
  });

  describe('accessibility', () => {
    it('has accessible label for textarea', () => {
      render(<WhisperForm />);
      const textarea = screen.getByLabelText(/escribe tu whisper aquí/i);
      expect(textarea).toBeInTheDocument();
    });

    it('has accessible label for submit button', () => {
      render(<WhisperForm />);
      expect(screen.getByRole('button', { name: /guardar whisper/i })).toBeInTheDocument();
    });

    it('error message has role="alert"', () => {
      render(<WhisperForm />);
      const form = document.querySelector('form');
      if (form) fireEvent.submit(form);
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });

    it('success toast has role="status"', async () => {
      vi.useRealTimers();
      setupDefaultMocks();

      render(<WhisperForm />);
      typeInTextarea(screen.getByRole('textbox'), 'My whisper message');
      fireEvent.submit(document.querySelector('form')!);

      await waitFor(() => {
        expect(screen.getByRole('status')).toBeInTheDocument();
      }, { timeout: 5000 });
    });
  });

  describe('active challenge integration', () => {
    it('renders ChallengeToggle when there is an active challenge and user is authenticated', () => {
      mockUseActiveChallenge.mockReturnValue({
        challenge: {
          id: 'ch-1',
          title: 'Challenge',
          description: 'desc',
          is_active: true,
          start_date: '2026-01-01',
          end_date: '2026-12-31',
        },
        participantCount: 10,
        loading: false,
      });
      render(<WhisperForm />);
      expect(screen.getByRole('button', { name: 'Challenge Toggle' })).toBeInTheDocument();
    });

    it('does not render ChallengeToggle when there is no active challenge', () => {
      mockUseActiveChallenge.mockReturnValue({ challenge: null, participantCount: 0, loading: false });
      render(<WhisperForm />);
      expect(screen.queryByRole('button', { name: 'Challenge Toggle' })).not.toBeInTheDocument();
    });
  });

  describe('writing surface', () => {
    it('uses the daily day prompt as the textarea placeholder', () => {
      render(<WhisperForm />);
      expect(screen.getByRole('textbox')).toHaveAttribute('placeholder', getPromptOfTheDay('DIA').text);
    });

    it('uses the daily night prompt at night', () => {
      vi.setSystemTime(NIGHT_TIMESTAMP);
      render(<WhisperForm />);
      expect(screen.getByRole('textbox')).toHaveAttribute('placeholder', getPromptOfTheDay('NOCHE').text);
    });

    it('renders no box around the textarea', () => {
      render(<WhisperForm />);
      const textarea = screen.getByRole('textbox');
      expect(textarea).toHaveClass('font-reading', 'border-0', 'bg-transparent');
    });
  });

  describe('more options disclosure', () => {
    it('starts collapsed and toggles with aria-expanded', () => {
      render(<WhisperForm />);
      const toggle = screen.getByRole('button', { name: /más opciones/i });
      const panel = document.getElementById('whisper-more-options')!;
      expect(toggle).toHaveAttribute('aria-expanded', 'false');
      expect(panel).toHaveClass('hidden');

      fireEvent.click(toggle);
      expect(toggle).toHaveAttribute('aria-expanded', 'true');
      expect(panel).not.toHaveClass('hidden');

      fireEvent.click(toggle);
      expect(panel).toHaveClass('hidden');
    });

    it('keeps secondary controls mounted inside the panel so their state survives collapsing', () => {
      render(<WhisperForm />);
      const panel = document.getElementById('whisper-more-options')!;
      expect(within(panel).getByRole('button', { name: 'Select Mood' })).toBeInTheDocument();
    });

    it('mounts night-only sections in the panel', () => {
      vi.setSystemTime(NIGHT_TIMESTAMP);
      render(<WhisperForm />);
      const panel = document.getElementById('whisper-more-options')!;
      expect(within(panel).getByTestId('habit-selector')).toBeInTheDocument();
      expect(within(panel).getByTestId('manifestation-section')).toBeInTheDocument();
    });
  });

  describe('guided mode', () => {
    it('is off by default and shows the free textarea', () => {
      render(<WhisperForm />);
      expect(screen.getByRole('button', { name: 'Modo guiado' })).toHaveAttribute('aria-pressed', 'false');
      expect(screen.getAllByRole('textbox')).toHaveLength(1);
    });

    it('switches to the morning questions and remembers the choice', () => {
      render(<WhisperForm />);
      fireEvent.click(screen.getByRole('button', { name: 'Modo guiado' }));

      expect(screen.getByRole('button', { name: 'Modo guiado' })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByText('Tres cosas por las que doy gracias')).toBeInTheDocument();
      expect(screen.getByLabelText('Mi afirmación de hoy')).toBeInTheDocument();
      expect(screen.getAllByRole('textbox')).toHaveLength(7);
      expect(window.localStorage.getItem(GUIDED_MODE_STORAGE_KEY)).toBe('on');
    });

    it('shows the evening questions at night', () => {
      vi.setSystemTime(NIGHT_TIMESTAMP);
      render(<WhisperForm />);
      fireEvent.click(screen.getByRole('button', { name: 'Modo guiado' }));
      expect(screen.getByText('Tres cosas buenas de hoy')).toBeInTheDocument();
      expect(screen.getByLabelText('Qué podría haber hecho mejor')).toBeInTheDocument();
      expect(screen.getAllByRole('textbox')).toHaveLength(4);
    });

    it('restores the stored preference on mount', async () => {
      window.localStorage.setItem(GUIDED_MODE_STORAGE_KEY, 'on');
      await act(async () => {
        render(<WhisperForm />);
      });
      expect(screen.getByText('Tres cosas por las que doy gracias')).toBeInTheDocument();
    });

    it('turns the preference off again', () => {
      render(<WhisperForm />);
      fireEvent.click(screen.getByRole('button', { name: 'Modo guiado' }));
      fireEvent.click(screen.getByRole('button', { name: 'Modo guiado' }));
      expect(window.localStorage.getItem(GUIDED_MODE_STORAGE_KEY)).toBeNull();
      expect(screen.getAllByRole('textbox')).toHaveLength(1);
    });

    it('hides the guided toggle for weekly reflections', () => {
      render(<WhisperForm />);
      fireEvent.click(screen.getByRole('button', { name: 'Semanal' }));
      expect(screen.queryByRole('button', { name: 'Modo guiado' })).not.toBeInTheDocument();
    });

    it('enables submit only once some answer is filled and counts the composed text', () => {
      render(<WhisperForm />);
      fireEvent.click(screen.getByRole('button', { name: 'Modo guiado' }));
      expect(screen.getByRole('button', { name: /guardar whisper/i })).toBeDisabled();

      fireEvent.change(screen.getByLabelText('Mi afirmación de hoy'), { target: { value: 'Puedo' } });
      expect(screen.getByRole('button', { name: /guardar whisper/i })).not.toBeDisabled();
      expect(screen.getByText('28/300')).toBeInTheDocument();
    });

    it('disables submit when the composed text exceeds the whisper limit', () => {
      render(<WhisperForm />);
      fireEvent.click(screen.getByRole('button', { name: 'Modo guiado' }));
      fireEvent.change(screen.getByLabelText('Tres cosas por las que doy gracias 1'), {
        target: { value: 'a'.repeat(300) },
      });
      expect(screen.getByRole('button', { name: /guardar whisper/i })).toBeDisabled();
    });

    it('posts the composed plain text through the normal create endpoint', async () => {
      useAsyncTimersAtDaytime();
      render(<WhisperForm />);
      fireEvent.click(screen.getByRole('button', { name: 'Modo guiado' }));
      fireEvent.change(screen.getByLabelText('Tres cosas por las que doy gracias 1'), { target: { value: 'Mi familia' } });
      fireEvent.change(screen.getByLabelText('Tres cosas por las que doy gracias 3'), { target: { value: 'El café' } });
      fireEvent.submit(document.querySelector('form')!);

      await waitFor(() => {
        const call = mockFetch.mock.calls.find((args: unknown[]) => args[0] === '/api/posts/create');
        expect(call).toBeDefined();
        const body = JSON.parse((call![1] as { body: string }).body);
        expect(body.mensaje).toBe('Tres cosas por las que doy gracias\n– Mi familia\n– El café');
        expect(Object.keys(body).sort()).toEqual(
          ['franja', 'habitSnapshots', 'is_private', 'mensaje', 'mood', 'objectives'],
        );
      }, { timeout: 5000 });
      expect(await screen.findByText('Ya escribiste tu whisper de la mañana.')).toBeInTheDocument();
    });
  });

  describe('custom guided questions', () => {
    const CUSTOM = {
      DIA: [
        { prompt: 'Mi intención del día', lines: 2 },
        { prompt: 'Una cosa que evitar', lines: 1 },
      ],
      NOCHE: [],
    };

    beforeEach(() => {
      useAsyncTimersAtDaytime();
    });

    function mockQuestionsResponse(body: unknown, ok = true) {
      const base = mockFetch.getMockImplementation()!;
      mockFetch.mockImplementation((url: string, init?: unknown) =>
        url === '/api/user/guided-questions' && !(init as { method?: string } | undefined)?.method
          ? Promise.resolve({ ok, json: () => Promise.resolve(body) })
          : base(url),
      );
    }

    async function renderGuided() {
      window.localStorage.setItem(GUIDED_MODE_STORAGE_KEY, 'on');
      await act(async () => {
        render(<WhisperForm />);
      });
    }

    it('uses the custom questions when present', async () => {
      mockQuestionsResponse({ questions: CUSTOM, canEdit: true });
      await renderGuided();

      expect(await screen.findByText('Mi intención del día')).toBeInTheDocument();
      expect(screen.queryByText('Tres cosas por las que doy gracias')).not.toBeInTheDocument();
      expect(screen.getAllByRole('textbox')).toHaveLength(3);
    });

    it('composes the entry with the custom prompts', async () => {
      mockQuestionsResponse({ questions: CUSTOM, canEdit: true });
      await renderGuided();

      fireEvent.change(await screen.findByLabelText('Mi intención del día 1'), { target: { value: 'Calma' } });
      fireEvent.submit(document.querySelector('form')!);

      await waitFor(() => {
        const call = mockFetch.mock.calls.find((args: unknown[]) => args[0] === '/api/posts/create');
        expect(JSON.parse((call![1] as { body: string }).body).mensaje).toBe('Mi intención del día\n– Calma');
      }, { timeout: 5000 });
    });

    it('keeps the default questions when the user has none', async () => {
      mockQuestionsResponse({ questions: { DIA: [], NOCHE: [] }, canEdit: true });
      await renderGuided();
      expect(screen.getByText('Tres cosas por las que doy gracias')).toBeInTheDocument();
    });

    it('keeps the default questions when the request fails', async () => {
      mockQuestionsResponse({}, false);
      await renderGuided();
      expect(screen.getByText('Tres cosas por las que doy gracias')).toBeInTheDocument();
    });

    it('does not request custom questions while guided mode is off', () => {
      render(<WhisperForm />);
      expect(mockFetch.mock.calls.some((args: unknown[]) => args[0] === '/api/user/guided-questions')).toBe(false);
    });

    it('shows a quiet Pro label and the upgrade explanation to non-Pro users', async () => {
      mockQuestionsResponse({ questions: { DIA: [], NOCHE: [] }, canEdit: false });
      await renderGuided();

      expect(screen.getByText('Pro')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Editar preguntas' }));
      expect(screen.getByRole('dialog', { name: 'Preguntas propias' })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Ver planes' })).toHaveAttribute('href', '/precios');
      expect(screen.queryByLabelText('Pregunta 1')).not.toBeInTheDocument();
    });

    it('opens the editor for Pro users and swaps in the saved questions', async () => {
      mockQuestionsResponse({ questions: { DIA: [], NOCHE: [] }, canEdit: true });
      await renderGuided();
      await waitFor(() => expect(screen.queryByText('Pro')).not.toBeInTheDocument());

      fireEvent.click(screen.getByRole('button', { name: 'Editar preguntas' }));
      expect(screen.getByRole('dialog', { name: 'Preguntas de la mañana' })).toBeInTheDocument();
      expect(screen.getByLabelText('Pregunta 1')).toHaveValue('Tres cosas por las que doy gracias');

      mockFetch.mockImplementationOnce(() =>
        Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ franja: 'DIA', questions: [{ prompt: 'Mi propia pregunta', lines: 1 }] }),
        }),
      );
      fireEvent.click(screen.getByRole('button', { name: 'Usar las predeterminadas' }));

      expect(await screen.findByText('Mi propia pregunta')).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  describe('calm confirmation', () => {
    it('shows a plain inline confirmation without celebration elements', async () => {
      vi.useRealTimers();
      setupDefaultMocks();

      render(<WhisperForm />);
      typeInTextarea(screen.getByRole('textbox'), 'My whisper message');
      fireEvent.submit(document.querySelector('form')!);

      const status = await screen.findByRole('status', {}, { timeout: 5000 });
      expect(status).toHaveTextContent('Guardado.');
      expect(status.querySelector('svg')).not.toBeNull();
      expect(document.querySelector('[class*="confetti"], [class*="celebration"]')).toBeNull();
    });

    it('mentions the objectives when some were added', async () => {
      useAsyncTimersAtDaytime();

      render(<WhisperForm />);
      fireEvent.click(screen.getByRole('button', { name: /añadir objetivo/i }));
      fireEvent.change(screen.getByPlaceholderText(/escribe tu objetivo aquí/i), { target: { value: 'Correr' } });
      typeInTextarea(screen.getByRole('textbox', { name: /escribe tu whisper aquí/i }), 'Hola');
      fireEvent.submit(document.querySelector('form')!);

      expect(await screen.findByRole('status', {}, { timeout: 5000 })).toHaveTextContent(
        'Guardado. Los objetivos aparecerán en breve.',
      );
    });
  });

  describe('draft autosave', () => {
    const DRAFT_DAY = '2026-02-21';
    const USER_DIA_KEY = whisperDraftKey({ owner: 'user-123', franja: 'DIA', day: DRAFT_DAY });

    function storeDraft(key: string, draft: { text: string; answers: Record<string, string[]> }, savedAt = DAY_TIMESTAMP) {
      window.localStorage.setItem(key, JSON.stringify({ ...draft, savedAt }));
    }

    it('saves what is typed about half a second later', () => {
      render(<WhisperForm />);
      typeInTextarea(screen.getByRole('textbox'), 'Empiezo el día');
      expect(window.localStorage.getItem(USER_DIA_KEY)).toBeNull();
      act(() => {
        vi.advanceTimersByTime(WHISPER_DRAFT_SAVE_DELAY_MS);
      });
      expect(JSON.parse(window.localStorage.getItem(USER_DIA_KEY)!)).toEqual(
        expect.objectContaining({ text: 'Empiezo el día' }),
      );
    });

    it('restores the draft with a quiet notice', () => {
      storeDraft(USER_DIA_KEY, { text: 'Lo que escribí antes', answers: {} });
      render(<WhisperForm />);
      expect(screen.getByText('Borrador recuperado')).toBeInTheDocument();
      expect(screen.getByRole('textbox')).toHaveValue('Lo que escribí antes');
    });

    it('discarding empties the form and forgets the draft', () => {
      storeDraft(USER_DIA_KEY, { text: 'Lo que escribí antes', answers: {} });
      render(<WhisperForm />);
      fireEvent.click(screen.getByRole('button', { name: 'Descartar' }));
      expect(screen.getByRole('textbox')).toHaveValue('');
      expect(screen.queryByText('Borrador recuperado')).not.toBeInTheDocument();
      act(() => {
        vi.advanceTimersByTime(WHISPER_DRAFT_SAVE_DELAY_MS);
      });
      expect(window.localStorage.getItem(USER_DIA_KEY)).toBeNull();
    });

    it('restores guided answers', () => {
      window.localStorage.setItem(GUIDED_MODE_STORAGE_KEY, 'on');
      storeDraft(USER_DIA_KEY, { text: '', answers: { affirmation: ['Puedo con esto'] } });
      render(<WhisperForm />);
      expect(screen.getByText('Borrador recuperado')).toBeInTheDocument();
      expect(screen.getByLabelText('Mi afirmación de hoy')).toHaveValue('Puedo con esto');
    });

    it('does not bring back drafts older than 48 hours', () => {
      storeDraft(USER_DIA_KEY, { text: 'Viejo', answers: {} }, DAY_TIMESTAMP - WHISPER_DRAFT_MAX_AGE_MS - 1);
      render(<WhisperForm />);
      expect(screen.queryByText('Borrador recuperado')).not.toBeInTheDocument();
      expect(screen.getByRole('textbox')).toHaveValue('');
    });

    it('keeps the night draft apart from the morning one', () => {
      vi.setSystemTime(NIGHT_TIMESTAMP);
      storeDraft(USER_DIA_KEY, { text: 'Mañana', answers: {} });
      storeDraft(whisperDraftKey({ owner: 'user-123', franja: 'NOCHE', day: DRAFT_DAY }), { text: 'Noche', answers: {} }, NIGHT_TIMESTAMP);
      render(<WhisperForm />);
      screen.getByText('Borrador recuperado');
      expect(screen.getByRole('textbox')).toHaveValue('Noche');
      expect(window.localStorage.getItem(USER_DIA_KEY)).not.toBeNull();
    });

    it('stores guest drafts under the guest owner', () => {
      mockUseSession.mockReturnValue({ data: null, status: 'unauthenticated' });
      render(<WhisperForm />);
      typeInTextarea(screen.getByRole('textbox'), 'Invitado');
      act(() => {
        vi.advanceTimersByTime(WHISPER_DRAFT_SAVE_DELAY_MS);
      });
      expect(window.localStorage.getItem(whisperDraftKey({ owner: 'guest', franja: 'DIA', day: DRAFT_DAY }))).not.toBeNull();
    });

    it('does not touch drafts while the session is loading', () => {
      storeDraft(USER_DIA_KEY, { text: 'Antes', answers: {} });
      mockUseSession.mockReturnValue({ data: null, status: 'loading' });
      render(<WhisperForm />);
      expect(screen.getByRole('textbox')).toHaveValue('');
    });

    it('clears the draft after publishing', async () => {
      useAsyncTimersAtDaytime();
      storeDraft(USER_DIA_KEY, { text: 'Lo publico ya', answers: {} });
      render(<WhisperForm />);
      await screen.findByText('Borrador recuperado');
      fireEvent.submit(document.querySelector('form')!);

      expect(await screen.findByRole('status', {}, { timeout: 5000 })).toHaveTextContent('Guardado.');
      expect(screen.queryByText('Borrador recuperado')).not.toBeInTheDocument();
      expect(window.localStorage.getItem(USER_DIA_KEY)).toBeNull();
    });

    it('keeps the draft when publishing fails', async () => {
      useAsyncTimersAtDaytime();
      const defaultImpl = mockFetch.getMockImplementation();
      mockFetch.mockImplementation((url: string) => {
        if (url === '/api/posts/create') {
          return Promise.resolve({ ok: false, json: () => Promise.resolve({ error: 'Sin conexión' }) });
        }
        return defaultImpl?.(url);
      });
      storeDraft(USER_DIA_KEY, { text: 'No lo pierdas', answers: {} });
      render(<WhisperForm />);
      await screen.findByText('Borrador recuperado');
      fireEvent.submit(document.querySelector('form')!);

      expect(await screen.findByRole('alert', {}, { timeout: 5000 })).toHaveTextContent('Sin conexión');
      expect(JSON.parse(window.localStorage.getItem(USER_DIA_KEY)!)).toEqual(
        expect.objectContaining({ text: 'No lo pierdas' }),
      );
    });
  });
});
