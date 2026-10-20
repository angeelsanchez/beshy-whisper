'use client';

import { useState, useEffect } from 'react';
import { useSharedFocusSession } from '@/components/focus/FocusSessionContext';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import {
  House,
  LogIn,
  Mail,
  PenLine,
  Rows3,
  SquareCheckBig,
  User,
  type LucideIcon,
} from 'lucide-react';
import { useAuthSession } from '@/hooks/useAuthSession';
import { useDailyPostStatus } from '@/hooks/useDailyPostStatus';
import { useConversations } from '@/hooks/useConversations';

const ICON_SIZE = 20;
const ICON_STROKE_WIDTH = 1.5;

interface NavItem {
  readonly id: string;
  readonly label: string;
  readonly href: string;
  readonly Icon: LucideIcon;
  /** Rutas que también marcan este destino como activo (p. ej. /sapo y /focus son pestañas de Hoy). */
  readonly alsoActiveOn?: readonly string[];
}

interface NavDot {
  readonly show: boolean;
  readonly label: string;
}

const FEED_ITEM: NavItem = { id: 'feed', label: 'Feed', href: '/feed', Icon: Rows3 };
const CREATE_ITEM: NavItem = { id: 'create', label: 'Crear', href: '/create', Icon: PenLine };

const AUTHENTICATED_ITEMS: readonly NavItem[] = [
  FEED_ITEM,
  { id: 'today', label: 'Hoy', href: '/habits', Icon: SquareCheckBig, alsoActiveOn: ['/sapo', '/focus'] },
  CREATE_ITEM,
  { id: 'town', label: 'Pueblo', href: '/pueblo', Icon: House },
  { id: 'profile', label: 'Perfil', href: '/profile', Icon: User },
];

const MESSAGES_ITEM: NavItem = { id: 'messages', label: 'Mensajes', href: '/messages', Icon: Mail };

const ANONYMOUS_ITEMS: readonly NavItem[] = [
  FEED_ITEM,
  CREATE_ITEM,
  { id: 'login', label: 'Ingresar', href: '/login', Icon: LogIn },
];

function matchesPath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function isNavItemActive(pathname: string, item: Pick<NavItem, 'href' | 'alsoActiveOn'>): boolean {
  return [item.href, ...(item.alsoActiveOn ?? [])].some((href) => matchesPath(pathname, href));
}

export function unreadMessagesLabel(count: number): string {
  return count === 1 ? '1 mensaje sin leer' : `${count} mensajes sin leer`;
}

function NavItemLink({
  item,
  isActive,
  dot,
  variant,
}: {
  readonly item: NavItem;
  readonly isActive: boolean;
  readonly dot: NavDot | undefined;
  readonly variant: 'bar' | 'rail';
}): React.ReactElement {
  const isBar = variant === 'bar';
  const layout = isBar
    ? 'h-full min-w-12 flex-1 flex-col gap-0.5'
    : 'group h-14 w-14 justify-center';
  const indicatorPosition = isBar ? 'inset-x-3 top-0' : 'inset-x-3 bottom-0';

  return (
    <Link
      href={item.href}
      className={`relative flex items-center justify-center transition-colors duration-150 active:opacity-60 ${layout} ${
        isActive ? 'text-ink' : 'text-ink/70 hover:text-ink'
      }`}
      title={item.label}
      aria-current={isActive ? 'page' : undefined}
      aria-label={dot?.show ? `${item.label}, ${dot.label}` : item.label}
    >
      <span
        aria-hidden="true"
        className={`absolute h-0.5 bg-ink transition-opacity duration-150 ${indicatorPosition} ${
          isActive ? 'opacity-100' : 'opacity-0'
        }`}
      />
      <span className="relative">
        <item.Icon size={ICON_SIZE} strokeWidth={ICON_STROKE_WIDTH} aria-hidden="true" />
        {dot?.show && (
          <span aria-hidden="true" className="absolute -right-1 -top-0.5 h-1.5 w-1.5 rounded-full bg-ink" />
        )}
      </span>
      {isBar && <span className="text-meta">{item.label}</span>}
      {!isBar && (
        <span className="pointer-events-none absolute left-full ml-3 whitespace-nowrap rounded-lg bg-ink px-2 py-1 text-meta text-canvas opacity-0 transition-opacity duration-150 group-hover:opacity-100">
          {item.label}
        </span>
      )}
    </Link>
  );
}

export default function AdaptiveNavigation() {
  const { session } = useAuthSession();
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  const [isGuest, setIsGuest] = useState(false);
  const { contextualMissingCount, loading: statusLoading } = useDailyPostStatus();
  const { totalUnread } = useConversations(session?.user?.id);
  const focusOpen = useSharedFocusSession()?.focus.open ?? null;

  useEffect(() => {
    setMounted(true);
    setIsGuest(sessionStorage.getItem('isGuest') === 'true');
  }, []);

  if (!mounted) return null;

  if (pathname === '/login' || pathname === '/') return null;

  const navItems = session ? AUTHENTICATED_ITEMS : ANONYMOUS_ITEMS;

  const dots: Readonly<Record<string, NavDot>> = {
    create: {
      show: Boolean(session) && !isGuest && contextualMissingCount > 0 && !statusLoading,
      label: `${contextualMissingCount} whispers pendientes`,
    },
    messages: {
      show: totalUnread > 0,
      label: unreadMessagesLabel(totalUnread),
    },
    today: {
      show: focusOpen !== null,
      label: focusOpen?.status === 'paused' ? 'foco en pausa' : 'foco en marcha',
    },
  };

  const renderItem = (item: NavItem, variant: 'bar' | 'rail'): React.ReactElement => (
    <NavItemLink
      key={item.id}
      item={item}
      isActive={isNavItemActive(pathname, item)}
      dot={dots[item.id]}
      variant={variant}
    />
  );

  return (
    <>
      <nav
        aria-label="Navegación principal"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-ink/10 bg-field/90 pb-[env(safe-area-inset-bottom,0px)] backdrop-blur lg:hidden"
      >
        <div className="mx-auto flex h-14 max-w-md items-stretch justify-around safe-area-left safe-area-right">
          {navItems.map((item) => renderItem(item, 'bar'))}
        </div>
      </nav>

      <nav
        aria-label="Navegación principal"
        className="fixed bottom-0 left-0 top-0 z-30 hidden w-20 flex-col items-center border-r border-ink/10 bg-field/90 py-8 backdrop-blur safe-area-top safe-area-left lg:flex"
      >
        <div className="flex flex-1 flex-col items-center justify-center gap-4">
          {navItems.map((item) => renderItem(item, 'rail'))}
        </div>
        {session && (
          <div className="flex flex-col items-center border-t border-ink/10 pt-4">
            {renderItem(MESSAGES_ITEM, 'rail')}
          </div>
        )}
      </nav>
    </>
  );
}
