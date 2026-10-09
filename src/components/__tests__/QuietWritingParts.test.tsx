import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PromptSuggestions from '../PromptSuggestions';
import DailyQuote from '../DailyQuote';
import MoodSelector from '../MoodSelector';
import ChallengeToggle from '../ChallengeToggle';
import { getPromptsForFranja } from '@/data/writing-prompts';
import { getQuoteOfTheDay } from '@/data/quotes';
import { MOOD_OPTIONS } from '@/types/mood';
import type { Challenge } from '@/types/challenge';

describe('PromptSuggestions', () => {
  it('renders the prompts of the day as quiet chips and reports the selected one', async () => {
    const onSelect = vi.fn();
    render(<PromptSuggestions franja="NOCHE" onSelect={onSelect} />);
    const [first] = getPromptsForFranja('NOCHE');
    await userEvent.click(screen.getByRole('button', { name: first.text }));
    expect(onSelect).toHaveBeenCalledWith(first.text);
    expect(screen.getAllByRole('button')).toHaveLength(3);
  });
});

describe('DailyQuote', () => {
  beforeEach(() => sessionStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it('renders an epigraph without card or icons', () => {
    const quote = getQuoteOfTheDay();
    render(<DailyQuote />);
    const blockquote = screen.getByText(new RegExp(quote.text.slice(0, 20)));
    expect(blockquote).toHaveClass('font-reading', 'italic', 'text-ink/70');
    expect(screen.getByText(`— ${quote.author}`)).toHaveClass('text-meta', 'text-ink/60');
    expect(document.querySelector('figure')?.className).not.toMatch(/border|bg-|shadow/);
  });

  it('can be dismissed and stays dismissed for the session', async () => {
    const { unmount } = render(<DailyQuote />);
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar frase del día' }));
    expect(document.querySelector('figure')).toBeNull();
    unmount();
    render(<DailyQuote />);
    expect(document.querySelector('figure')).toBeNull();
  });

  it('still dismisses when sessionStorage is unavailable', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    render(<DailyQuote />);
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar frase del día' }));
    expect(document.querySelector('figure')).toBeNull();
  });
});

describe('MoodSelector', () => {
  it('renders one monochrome button per mood with an svg icon and no emoji', () => {
    render(<MoodSelector selected={null} onChange={vi.fn()} />);
    for (const option of MOOD_OPTIONS) {
      const button = screen.getByRole('button', { name: option.label });
      expect(button).toHaveClass('text-ink/60');
      expect(button.querySelector('svg')).not.toBeNull();
      expect(button.textContent).not.toContain(option.emoji);
      expect(button.querySelector('[color], [style*="color"]')).toBeNull();
    }
  });

  it('marks the selected mood with an ink fill', () => {
    render(<MoodSelector selected="feliz" onChange={vi.fn()} />);
    const selected = screen.getByRole('button', { name: 'Feliz' });
    expect(selected).toHaveAttribute('aria-pressed', 'true');
    expect(selected).toHaveClass('bg-ink', 'text-canvas');
    expect(screen.getByRole('button', { name: 'Triste' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('selects a mood and clears it when pressed again', async () => {
    const onChange = vi.fn();
    const { rerender } = render(<MoodSelector selected={null} onChange={onChange} />);
    await userEvent.click(screen.getByRole('button', { name: 'Triste' }));
    expect(onChange).toHaveBeenLastCalledWith('triste');
    rerender(<MoodSelector selected="triste" onChange={onChange} />);
    await userEvent.click(screen.getByRole('button', { name: 'Triste' }));
    expect(onChange).toHaveBeenLastCalledWith(null);
  });
});

describe('ChallengeToggle', () => {
  const challenge: Challenge = {
    id: 'c1',
    title: 'Reto de gratitud',
    description: 'desc',
    theme: null,
    start_date: '2026-01-01',
    end_date: '2026-12-31',
    is_active: true,
    created_at: '2026-01-01',
  };

  it('shows the challenge title without emoji and toggles participation', async () => {
    const onChange = vi.fn();
    render(<ChallengeToggle challenge={challenge} checked={false} onChange={onChange} />);
    const checkbox = screen.getByRole('checkbox', { name: /participar en: reto de gratitud/i });
    expect(screen.getByText(/Participar en:/).textContent).not.toMatch(/\p{Extended_Pictographic}/u);
    await userEvent.click(checkbox);
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('draws a check icon only when checked', () => {
    const { container, rerender } = render(<ChallengeToggle challenge={challenge} checked={false} onChange={vi.fn()} />);
    expect(container.querySelector('svg')).toBeNull();
    rerender(<ChallengeToggle challenge={challenge} checked onChange={vi.fn()} />);
    expect(container.querySelector('svg')).not.toBeNull();
  });
});
