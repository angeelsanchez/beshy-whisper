'use client';

import { useRouter } from 'next/navigation';
import { useAuthSession } from '@/hooks/useAuthSession';
import { useUserSearch } from '@/hooks/useUserSearch';
import Link from 'next/link';
import { Search, X } from 'lucide-react';
import Avatar from '@/components/Avatar';
import FollowButton from '@/components/FollowButton';

// Nuestro botón de limpiar es el único: el nativo de type=search se oculta.
const NATIVE_CLEAR_HIDDEN_CLASS =
  'appearance-none [&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none';

export default function SearchPage() {
  const router = useRouter();
  const { session, isLoading: authLoading } = useAuthSession();
  const { users, total, loading, query, hasMore, setQuery, loadMore } = useUserSearch();

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas">
        <p className="text-sm text-ink/70">
          Cargando...
        </p>
      </div>
    );
  }

  if (!session) {
    router.replace('/login');
    return null;
  }

  return (
    <div className="min-h-screen pb-24 lg:pb-8 lg:pl-20 bg-canvas">
      <div className="max-w-lg mx-auto px-4 pt-6 space-y-4">
        <h1 className="text-title font-semibold text-ink">
          Buscar usuarios
        </h1>

        <div className="relative">
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 w-[18px] h-[18px] pointer-events-none text-ink/70"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <input
            type="search"
            inputMode="search"
            autoComplete="off"
            placeholder="Buscar por nombre, alias o BSY ID..."
            value={query}
            onChange={e => setQuery(e.target.value)}
            className={`${NATIVE_CLEAR_HIDDEN_CLASS} w-full pl-10 pr-10 py-3 rounded-lg border border-ink/10 transition-colors focus:outline-none focus:border-ink/30 bg-field text-ink placeholder-ink/60`}
            aria-label="Buscar usuarios"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute inset-y-0 right-0 pr-3 flex items-center cursor-pointer text-ink/70 transition-opacity active:opacity-60"
              aria-label="Limpiar búsqueda"
            >
              <X className="w-[18px] h-[18px]" strokeWidth={1.5} />
            </button>
          )}
        </div>

        {query.trim() && !loading && (
          <p className="text-meta text-ink/70" aria-live="polite">
            {total === 0
              ? 'Sin resultados'
              : `${total} usuario${total !== 1 ? 's' : ''} encontrado${total !== 1 ? 's' : ''}`}
          </p>
        )}

        <ul>
          {users.map(user => (
            <li
              key={user.id}
              className="flex items-center gap-3 py-3 border-b border-ink/10"
            >
              <Link href={`/profile?user=${user.id}`} className="shrink-0">
                <Avatar
                  src={user.profile_photo_url}
                  name={user.name || user.alias}
                  size="md"
                />
              </Link>

              <Link
                href={`/profile?user=${user.id}`}
                className="flex-1 min-w-0 text-ink transition-opacity active:opacity-60"
              >
                <p className="font-medium text-sm truncate">{user.name || user.alias}</p>
                <p className="text-meta truncate text-ink/70">@{user.bsy_id || user.alias}</p>
                {user.bio && (
                  <p className="text-meta truncate mt-0.5 text-ink/70">{user.bio}</p>
                )}
              </Link>

              <div className="shrink-0">
                <FollowButton targetUserId={user.id} compact />
              </div>
            </li>
          ))}
        </ul>

        {loading && (
          <div className="text-center py-4 text-sm text-ink/70" aria-live="polite">
            Buscando...
          </div>
        )}

        {hasMore && !loading && (
          <button
            type="button"
            onClick={loadMore}
            className="w-full py-2 rounded-lg text-sm font-medium transition-opacity cursor-pointer border border-ink/10 text-ink active:opacity-60"
          >
            Ver más
          </button>
        )}

        {!query.trim() && !loading && (
          <p className="py-8 text-sm text-center text-ink/70">
            Busca usuarios por nombre, alias o BSY ID.
          </p>
        )}
      </div>
    </div>
  );
}
