'use client';

import { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import {
  LogIn,
  MessageCircle,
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
}

interface NavDot {
  readonly show: boolean;
  readonly label: string;
}

const FEED_ITEM: NavItem = { id: 'feed', label: 'Feed', href: '/feed', Icon: Rows3 };
const CREATE_ITEM: NavItem = { id: 'create', label: 'Crear', href: '/create', Icon: PenLine };

const AUTHENTICATED_ITEMS: readonly NavItem[] = [
  FEED_ITEM,
  { id: 'habits', label: 'Hábitos', href: '/habits', Icon: SquareCheckBig },
  CREATE_ITEM,
  { id: 'messages', label: 'Mensajes', href: '/messages', Icon: MessageCircle },
  { id: 'profile', label: 'Perfil', href: '/profile', Icon: User },
];

const ANONYMOUS_ITEMS: readonly NavItem[] = [
  FEED_ITEM,
  CREATE_ITEM,
  { id: 'login', label: 'Ingresar', href: '/login', Icon: LogIn },
];

function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(href);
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
        isActive ? 'text-ink' : 'text-ink/60 hover:text-ink'
      }`}
      title={item.label}
      aria-current={isActive ? 'page' : undefined}
      aria-label={item.label}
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
          <output
            className="absolute -right-1 -top-0.5 h-1.5 w-1.5 rounded-full bg-ink"
            aria-label={dot.label}
          />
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
      label: `${totalUnread} mensajes sin leer`,
    },
  };

  const renderItems = (variant: 'bar' | 'rail'): React.ReactElement[] =>
    navItems.map((item) => (
      <NavItemLink
        key={item.id}
        item={item}
        isActive={isActivePath(pathname, item.href)}
        dot={dots[item.id]}
        variant={variant}
      />
    ));

  return (
    <>
      <nav
        aria-label="Navegación principal"
        className="fixed inset-x-0 bottom-0 z-50 border-t border-ink/10 bg-canvas/85 pb-[env(safe-area-inset-bottom,0px)] backdrop-blur lg:hidden"
      >
        <div className="mx-auto flex h-14 max-w-md items-stretch justify-around safe-area-left safe-area-right">
          {renderItems('bar')}
        </div>
      </nav>

      <nav
        aria-label="Navegación principal"
        className="fixed bottom-0 left-0 top-0 z-50 hidden w-20 flex-col items-center border-r border-ink/10 bg-canvas/85 py-8 backdrop-blur safe-area-top safe-area-left lg:flex"
      >
        <div className="flex flex-1 flex-col items-center justify-center gap-4">
          {renderItems('rail')}
        </div>
      </nav>
    </>
  );
}
