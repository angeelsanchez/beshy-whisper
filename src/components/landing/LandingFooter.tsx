import Link from 'next/link';
import HideInTwa from '@/components/HideInTwa';

export default function LandingFooter() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="border-t border-ink/10 bg-canvas py-10 text-ink">
      <div className="mx-auto flex max-w-[65ch] flex-col gap-4 px-6 text-meta text-ink/70 sm:flex-row sm:items-center sm:justify-between">
        <p>&copy; {currentYear} Beshy Whisper · Tu espacio de reflexión personal</p>
        <nav aria-label="Accesos">
          <ul className="flex gap-4">
            <li>
              <Link href="/login" className="hover:text-ink">
                Iniciar sesión
              </Link>
            </li>
            <li>
              <Link href="/guest" className="hover:text-ink">
                Modo invitado
              </Link>
            </li>
            <HideInTwa>
              <li>
                <Link href="/precios" className="hover:text-ink">
                  Precios
                </Link>
              </li>
            </HideInTwa>
          </ul>
        </nav>
      </div>
    </footer>
  );
}
