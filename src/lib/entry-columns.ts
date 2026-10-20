// `entries.ip` es un dato personal (RGPD): la anon key no tiene SELECT sobre esa
// columna (supabase/migrations/20261021000003_entries_ip_private.sql), así que
// cualquier select('*') o select() del navegador sobre entries falla.
// Mantener sincronizada con las columnas concedidas en esa migración.
export const ENTRY_PUBLIC_COLUMNS: string =
  'id, user_id, nombre, mensaje, fecha, franja, guest, edited, is_private, mood, hidden_at';

export const ENTRY_WITH_AUTHOR_SELECT: string = `${ENTRY_PUBLIC_COLUMNS}, users:user_id (alias, name, profile_photo_url)`;
