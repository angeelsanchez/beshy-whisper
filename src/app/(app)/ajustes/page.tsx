'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuthSession } from '@/hooks/useAuthSession';
import ThemePreferencePanel from '@/components/ThemePreferencePanel';

const NotificationPreferencesPanel = dynamic(() => import('@/components/NotificationPreferencesPanel'), { ssr: false });
const PrivacyPreferencesPanel = dynamic(() => import('@/components/PrivacyPreferencesPanel'), { ssr: false });

const HELP_LINKS: readonly { readonly href: string; readonly label: string }[] = [
  { href: '/ayuda', label: 'Ayuda y contacto' },
  { href: '/precios', label: 'Planes y precios' },
  { href: '/legal/terminos', label: 'Términos de uso' },
  { href: '/legal/privacidad', label: 'Política de privacidad' },
  { href: '/legal/cookies', label: 'Cookies' },
];

const SECTION_CLASS = 'space-y-3 border-t border-ink/10 pt-6';

export default function SettingsPage(): React.ReactElement | null {
  const router = useRouter();
  const { session, isLoading } = useAuthSession();

  if (isLoading) return null;

  if (!session) {
    router.replace('/login');
    return null;
  }

  return (
    <div className="min-h-screen bg-canvas pb-24 text-ink lg:pb-8 lg:pl-20">
      <div className="mx-auto max-w-lg space-y-6 px-4 pt-6">
        <h1 className="text-title font-semibold">Ajustes</h1>

        <ThemePreferencePanel />

        <section id="notificaciones" aria-labelledby="settings-notifications-title" className={SECTION_CLASS}>
          <h2 id="settings-notifications-title" className="text-heading font-semibold">
            Notificaciones
          </h2>
          <NotificationPreferencesPanel />
        </section>

        <section id="privacidad" aria-labelledby="settings-privacy-title" className={SECTION_CLASS}>
          <h2 id="settings-privacy-title" className="text-heading font-semibold">
            Privacidad
          </h2>
          <PrivacyPreferencesPanel />
        </section>

        <nav aria-labelledby="settings-help-title" className={SECTION_CLASS}>
          <h2 id="settings-help-title" className="text-heading font-semibold">
            Ayuda y legal
          </h2>
          <ul>
            {HELP_LINKS.map(({ href, label }) => (
              <li key={href} className="border-b border-ink/10 last:border-b-0">
                <Link href={href} className="flex min-h-[44px] items-center text-sm transition-opacity active:opacity-60">
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  );
}
