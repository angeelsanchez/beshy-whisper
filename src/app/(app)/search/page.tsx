'use client';

import { useRouter } from 'next/navigation';
import { useAuthSession } from '@/hooks/useAuthSession';
import { useUserSearch } from '@/hooks/useUserSearch';
import Link from 'next/link';
import Avatar from '@/components/Avatar';
import FollowButton from '@/components/FollowButton';

export default function SearchPage() {
  const router = useRouter();
  const { session, isLoading: authLoading } = useAuthSession();
  const { users, total, loading, query, hasMore, setQuery, loadMore } = useUserSearch();

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas">
        <p className="text-sm text-ink/60">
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
        <h1 className="text-title font-bold text-ink">
          Buscar usuarios
        </h1>

        <div className="relative">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-ink/50">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" fill="currentColor" viewBox="0 0 16 16">
              <path d="M11.742 10.344a6.5 6.5 0 1 0-1.397 1.398h-.001c.03.04.062.078.098.115l3.85 3.85a1 1 0 0 0 1.415-1.414l-3.85-3.85a1.007 1.007 0 0 0-.115-.1zM12 6.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0z"/>
            </svg>
          </div>
          <input
            type="search"
            inputMode="search"
            autoComplete="off"
            placeholder="Buscar por nombre, alias o BSY ID..."
            value={query}
            onChange={e => setQuery(e.target.value)}
            className="w-full pl-10 pr-10 py-3 rounded-xl border-2 transition-colors focus:outline-none focus:ring-2 bg-field border-ink/20 focus:border-ink focus:ring-ink/20 text-ink placeholder-ink/40"
            aria-label="Buscar usuarios"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute inset-y-0 right-0 pr-3 flex items-center cursor-pointer text-ink/50 hover:text-ink"
              aria-label="Limpiar búsqueda"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" fill="currentColor" viewBox="0 0 16 16">
                <path d="M4.646 4.646a.5.5 0 0 1 .708 0L8 7.293l2.646-2.647a.5.5 0 0 1 .708.708L8.707 8l2.647 2.646a.5.5 0 0 1-.708.708L8 8.707l-2.646 2.647a.5.5 0 0 1-.708-.708L7.293 8 4.646 5.354a.5.5 0 0 1 0-.708z"/>
              </svg>
            </button>
          )}
        </div>

        {query.trim() && !loading && (
          <p className="text-sm text-ink/60">
            {total === 0
              ? 'Sin resultados'
              : `${total} usuario${total !== 1 ? 's' : ''} encontrado${total !== 1 ? 's' : ''}`}
          </p>
        )}

        <div className="space-y-3">
          {users.map(user => (
            <div
              key={user.id}
              className="flex items-center gap-3 p-3 rounded-xl transition-colors bg-ink/5 hover:bg-ink/10"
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
                className="flex-1 min-w-0 text-ink"
              >
                <p className="font-medium text-sm truncate">{user.name || user.alias}</p>
                <p className="text-xs opacity-60 truncate">@{user.bsy_id || user.alias}</p>
                {user.bio && (
                  <p className="text-xs opacity-50 truncate mt-0.5">{user.bio}</p>
                )}
              </Link>

              <div className="shrink-0">
                <FollowButton targetUserId={user.id} compact />
              </div>
            </div>
          ))}
        </div>

        {loading && (
          <div className="text-center py-4 text-sm opacity-70 text-ink" aria-live="polite">
            Buscando...
          </div>
        )}

        {hasMore && !loading && (
          <button
            type="button"
            onClick={loadMore}
            className="w-full py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer bg-ink/10 text-ink hover:bg-ink/20"
          >
            Ver más
          </button>
        )}

        {!query.trim() && !loading && (
          <div className="text-center py-12 text-ink/40">
            <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" fill="currentColor" viewBox="0 0 16 16" className="mx-auto mb-3 opacity-50">
              <path d="M11.742 10.344a6.5 6.5 0 1 0-1.397 1.398h-.001c.03.04.062.078.098.115l3.85 3.85a1 1 0 0 0 1.415-1.414l-3.85-3.85a1.007 1.007 0 0 0-.115-.1zM12 6.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0z"/>
            </svg>
            <p className="text-sm">Busca usuarios por nombre, alias o BSY ID</p>
          </div>
        )}
      </div>
    </div>
  );
}
