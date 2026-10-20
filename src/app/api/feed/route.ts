import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth';
import { logger } from '@/lib/logger';
import { getHiddenUserIds } from '@/lib/user-safety';
import { z } from 'zod';

const feedQuerySchema = z.object({
  filter: z.enum(['all', 'following']).default('all'),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

// Lista explícita (nunca `*`): `ip` no debe salir de esta ruta service_role.
const ENTRY_COLUMNS = 'id, user_id, nombre, mensaje, fecha, franja, guest, is_private, edited, hidden_at';
const USER_EMBED = 'users:user_id (alias, name, bsy_id, profile_photo_url)';
const ENTRY_SELECT = `${ENTRY_COLUMNS}, ${USER_EMBED}`;

interface FeedPage {
  readonly currentUserId: string | undefined;
  readonly hiddenUserIds: ReadonlySet<string>;
  readonly limit: number;
  readonly offset: number;
}

interface FollowingFeedPage extends FeedPage {
  readonly currentUserId: string;
}

interface FeedUser {
  readonly alias: string;
  readonly name?: string;
  readonly bsy_id?: string;
  readonly profile_photo_url?: string | null;
}

interface EntryRow {
  readonly id: string;
  readonly user_id: string | null;
  readonly nombre: string;
  readonly mensaje: string;
  readonly fecha: string;
  readonly franja: 'DIA' | 'NOCHE';
  readonly guest: boolean;
  readonly is_private?: boolean;
  readonly edited?: boolean;
  readonly hidden_at?: string | null;
  readonly users?: FeedUser | null;
}

interface RepostRow {
  readonly id: string;
  readonly user_id: string;
  readonly created_at: string;
  readonly users?: FeedUser | null;
  readonly entries: EntryRow | null;
}

const jsonError = (message: string, status: number): NextResponse =>
  NextResponse.json({ error: message }, { status });

/** PostgREST: `(a,b)`. Los ids vienen de la BD (uuid), no del cliente. */
const inList = (ids: Iterable<string>): string => `(${[...ids].join(',')})`;

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const { searchParams } = new URL(request.url);

    const parsed = feedQuerySchema.safeParse({
      filter: searchParams.get('filter') || 'all',
      limit: searchParams.get('limit') || '50',
      offset: searchParams.get('offset') || '0',
    });

    if (!parsed.success) {
      return jsonError('Invalid request data', 400);
    }

    const { filter, limit, offset } = parsed.data;
    const currentUserId = session?.user?.id;

    if (filter === 'following' && !currentUserId) {
      return jsonError('Unauthorized', 401);
    }

    const hiddenUserIds = currentUserId ? await getHiddenUserIds(currentUserId) : new Set<string>();

    if (filter === 'following' && currentUserId) {
      return await getFollowingFeed({ currentUserId, hiddenUserIds, limit, offset });
    }
    return await getAllFeed({ currentUserId, hiddenUserIds, limit, offset });
  } catch (error) {
    logger.error('Error in feed API', { detail: error instanceof Error ? error.message : String(error) });
    return jsonError('Internal server error', 500);
  }
}

async function getAllFeed({ currentUserId, hiddenUserIds, limit, offset }: FeedPage): Promise<NextResponse> {
  let query = supabaseAdmin
    .from('entries')
    .select(ENTRY_SELECT, { count: 'exact' })
    .is('hidden_at', null);

  if (hiddenUserIds.size > 0) {
    // `user_id NOT IN (...)` descartaría también los invitados (user_id NULL).
    query = query.or(`user_id.is.null,user_id.not.in.${inList(hiddenUserIds)}`);
  }

  const { data: entries, error: entriesError, count } = await query
    .order('fecha', { ascending: false })
    .range(offset, offset + limit - 1);

  if (entriesError) {
    logger.error('Error fetching feed', { detail: entriesError.message });
    return jsonError('Internal server error', 500);
  }

  const filteredEntries = ((entries || []) as unknown as EntryRow[]).filter(entry =>
    !entry.is_private || entry.user_id === currentUserId
  );

  return NextResponse.json({ entries: formatEntries(filteredEntries, currentUserId), total: count || 0 });
}

async function getFollowingFeed(page: FollowingFeedPage): Promise<NextResponse> {
  const { currentUserId, hiddenUserIds, limit, offset } = page;

  const { data: followingList, error: followError } = await supabaseAdmin
    .from('follows')
    .select('following_id')
    .eq('follower_id', currentUserId);

  if (followError) {
    logger.error('Error fetching following list', { detail: followError.message });
    return jsonError('Internal server error', 500);
  }

  const followingIds = (followingList || [])
    .map(f => f.following_id as string)
    .filter(id => !hiddenUserIds.has(id));

  if (followingIds.length === 0) {
    return NextResponse.json({ entries: [], total: 0 });
  }

  const { data: entries, error: entriesError, count } = await supabaseAdmin
    .from('entries')
    .select(ENTRY_SELECT, { count: 'exact' })
    .in('user_id', followingIds)
    .eq('is_private', false)
    .eq('guest', false)
    .is('hidden_at', null)
    .order('fecha', { ascending: false })
    .range(offset, offset + limit - 1);

  if (entriesError) {
    logger.error('Error fetching following feed', { detail: entriesError.message });
    return jsonError('Internal server error', 500);
  }

  const formattedEntries = formatEntries((entries || []) as unknown as EntryRow[], currentUserId);
  const repostEntries = await getFollowingReposts(page, followingIds, new Set(formattedEntries.map(e => e.id)));

  const merged = [...formattedEntries.map(e => ({ ...e, sort_date: e.fecha })), ...repostEntries]
    .sort((a, b) => new Date(b.sort_date).getTime() - new Date(a.sort_date).getTime())
    .slice(0, limit);

  return NextResponse.json({ entries: merged, total: (count || 0) + repostEntries.length });
}

function isVisibleRepost(row: RepostRow, hiddenUserIds: ReadonlySet<string>, existingIds: ReadonlySet<string>): boolean {
  const entry = row.entries;
  if (!entry || entry.is_private || entry.hidden_at || existingIds.has(entry.id)) return false;
  return !(entry.user_id && hiddenUserIds.has(entry.user_id));
}

async function getFollowingReposts(
  { currentUserId, hiddenUserIds, limit, offset }: FeedPage,
  followingIds: readonly string[],
  existingIds: ReadonlySet<string>,
) {
  const { data: repostRows, error: repostError } = await supabaseAdmin
    .from('reposts')
    .select(`id, user_id, created_at, ${USER_EMBED}, entries:entry_id (${ENTRY_SELECT})`)
    .in('user_id', followingIds)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (repostError) {
    logger.warn('Error fetching reposts for following feed', { detail: repostError.message });
  }

  return ((repostRows || []) as unknown as RepostRow[])
    .filter(r => isVisibleRepost(r, hiddenUserIds, existingIds))
    .map(r => {
      const reposterName = r.users?.name || r.users?.alias || 'Alguien';
      return {
        ...formatEntries([r.entries as EntryRow], currentUserId)[0],
        is_repost: true,
        reposted_by: {
          user_id: r.user_id,
          display_name: reposterName,
          reposted_at: r.created_at,
        },
        sort_date: r.created_at,
      };
    });
}

function formatEntries(entries: readonly EntryRow[], currentUserId?: string) {
  return entries.map(entry => {
    let display_id: string;
    let display_name: string;

    if (entry.user_id && entry.users?.alias) {
      display_id = entry.users.alias;
      display_name = entry.users.name || `Usuario ${entry.users.alias}`;
    } else {
      const guestName = entry.nombre?.trim() || 'Anónimo';
      display_id = `${guestName} (Invitado)`;
      display_name = guestName;
    }

    return {
      id: entry.id,
      user_id: entry.user_id,
      nombre: entry.nombre,
      mensaje: entry.mensaje,
      fecha: entry.fecha,
      franja: entry.franja,
      guest: entry.guest,
      is_private: entry.is_private,
      edited: entry.edited,
      display_id,
      display_name,
      likes_count: 0,
      reposts_count: 0,
      has_objectives: entry.franja === 'DIA',
      is_own: entry.user_id === currentUserId,
      profile_photo_url: entry.users?.profile_photo_url ?? null,
    };
  });
}
