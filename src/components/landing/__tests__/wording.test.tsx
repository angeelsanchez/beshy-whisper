import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import FAQ from '@/components/FAQ';
import StepsSection from '../StepsSection';
import StructuredData from '../StructuredData';
import { getPromptsForFranja } from '@/data/writing-prompts';

const FORBIDDEN = /susurr|diurno|nocturno/i;

describe('landing wording', () => {
  it('uses "whisper" for the product noun and mañana/noche for the franjas in the FAQ', () => {
    const { container } = render(<FAQ />);
    screen.getAllByRole('button', { expanded: false }).forEach((button) => fireEvent.click(button));
    expect(container.textContent).not.toMatch(FORBIDDEN);
    expect(container.textContent).toContain('whisper de mañana');
    expect(container.textContent).toContain('whisper de noche');
  });

  it('uses "whisper" in the steps', () => {
    const { container } = render(<StepsSection />);
    expect(container.textContent).not.toMatch(FORBIDDEN);
    expect(container.textContent).toContain('Escribe tu whisper');
  });

  it('uses the same wording in the structured data', () => {
    const { container } = render(<StructuredData />);
    expect(container.innerHTML).not.toMatch(FORBIDDEN);
    expect(container.innerHTML).toContain('whisper de mañana');
  });

  it('keeps the writing prompts free of the old nouns', () => {
    const prompts = [...getPromptsForFranja('DIA', new Date(2026, 0, 1), 12), ...getPromptsForFranja('NOCHE', new Date(2026, 0, 1), 12)];
    expect(JSON.stringify(prompts)).not.toMatch(FORBIDDEN);
  });
});
