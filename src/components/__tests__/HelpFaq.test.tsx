import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const mocks = vi.hoisted(() => ({ isTwa: false }));
vi.mock('@/hooks/useIsTwa', () => ({ useIsTwa: () => mocks.isTwa }));

import HelpFaq, { getHelpItems } from '@/components/HelpFaq';

function hrefs(): string[] {
  return screen.getAllByRole('link').map((link) => link.getAttribute('href') ?? '');
}

describe('HelpFaq', () => {
  beforeEach(() => {
    mocks.isTwa = false;
  });

  it('covers billing, withdrawal, data export and account deletion on the web', () => {
    render(<HelpFaq initialTwa={false} />);
    expect(screen.getByText('¿Cómo cancelo o cambio mi suscripción?')).toBeInTheDocument();
    expect(screen.getByText(/Perfil → Gestionar suscripción/)).toBeInTheDocument();
    expect(screen.getByText('¿Cómo ejerzo el desistimiento (14 días)?')).toBeInTheDocument();
    expect(screen.getByText(/Perfil → Descargar mis datos/)).toBeInTheDocument();
    expect(screen.getByText(/Perfil → Privacidad → Eliminar mi cuenta/)).toBeInTheDocument();
    expect(hrefs()).toEqual(expect.arrayContaining(['/profile', '/precios', '/legal/terminos', '/legal/privacidad']));
  });

  it('never links to /precios inside the TWA (server cookie)', () => {
    render(<HelpFaq initialTwa />);
    expect(hrefs()).not.toContain('/precios');
    expect(screen.getByText('¿Dónde veo mi plan?')).toBeInTheDocument();
    expect(screen.queryByText(/Gestionar suscripción/)).toBeNull();
  });

  it('never links to /precios inside the TWA (client detection)', () => {
    mocks.isTwa = true;
    render(<HelpFaq initialTwa={false} />);
    expect(hrefs()).not.toContain('/precios');
  });

  it('getHelpItems keeps the shared items in both modes', () => {
    expect(getHelpItems(true)).toHaveLength(getHelpItems(false).length);
    expect(getHelpItems(true).flatMap((item) => item.links.map((l) => l.href))).not.toContain('/precios');
  });
});
