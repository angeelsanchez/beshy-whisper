export const NOTIFICATION_TYPES = [
  'like',
  'repost',
  'follow',
  'follow_post',
  'chat',
  'dm',
  'reminder_daily',
  'reminder_habit',
  'frog_nudge',
  'focus_end',
  'initiative_reminder',
  'initiative_weekly',
  'initiative_streak',
  'initiative_checkin',
  'habit_milestone',
  'habit_link_request',
  'habit_link_response',
  'habit_link_completion',
  'billing_trial',
  'billing_renewal',
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

/**
 * Avisos que se envían aunque el usuario haya desactivado su tipo o su
 * categoría: el de renovación lo exige el art. 97.1.p TRLGDCU (Ley 10/2025)
 * y el de fin de prueba es el aviso de que deja de tener Pro. Ver
 * `dispatchBillingPush` en src/lib/billing-lifecycle.ts.
 */
export const LEGALLY_REQUIRED_NOTIFICATION_TYPES: ReadonlyArray<NotificationType> = [
  'billing_trial',
  'billing_renewal',
];

export interface NotificationTypeConfig {
  readonly type: NotificationType;
  readonly label: string;
  readonly description: string;
  /** Si es true, el toggle no tiene efecto: el aviso se envía siempre. */
  readonly legallyRequired?: boolean;
}

export interface NotificationCategory {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly icon: string;
  readonly types: ReadonlyArray<NotificationTypeConfig>;
  readonly legallyRequired?: boolean;
}

export const NOTIFICATION_CATEGORIES: ReadonlyArray<NotificationCategory> = [
  {
    id: 'social',
    label: 'Social',
    description: 'Interacciones con otros usuarios',
    icon: 'Users',
    types: [
      { type: 'like', label: 'Likes', description: 'Cuando alguien da like a tu whisper' },
      { type: 'repost', label: 'Reposts', description: 'Cuando alguien repostea tu whisper' },
      { type: 'follow', label: 'Nuevos seguidores', description: 'Cuando alguien te sigue' },
      { type: 'follow_post', label: 'Publicaciones de seguidos', description: 'Cuando alguien que sigues publica' },
      { type: 'chat', label: 'Mensajes de grupo', description: 'Mensajes en chats de iniciativas' },
      { type: 'dm', label: 'Mensajes directos', description: 'Cuando recibes un mensaje directo' },
    ],
  },
  {
    id: 'reminders',
    label: 'Recordatorios',
    description: 'Recordatorios para escribir tus whispers',
    icon: 'Bell',
    types: [
      { type: 'reminder_daily', label: 'Recordatorio para escribir', description: 'Uno al día, en la franja que elijas, solo si aún no has escrito' },
      { type: 'reminder_habit', label: 'Recordatorio de hábitos', description: 'A la hora configurada por hábito' },
      { type: 'frog_nudge', label: 'Recordatorio del sapo', description: 'Uno por la mañana, a la hora que elijas, con el primer paso de tu sapo' },
      { type: 'focus_end', label: 'Fin de la sesión de foco', description: 'Cuando se cumple el tiempo de tu sesión, aunque la app esté en segundo plano' },
    ],
  },
  {
    id: 'initiatives',
    label: 'Iniciativas',
    description: 'Actividad de iniciativas comunitarias',
    icon: 'Flag',
    types: [
      { type: 'initiative_reminder', label: 'Recordatorio diario', description: 'Recordatorio de check-in diario' },
      { type: 'initiative_weekly', label: 'Resumen semanal', description: 'Resumen de progreso los domingos' },
      { type: 'initiative_streak', label: 'Racha comunitaria', description: 'Hitos de racha del equipo (7, 14, 21...)' },
      { type: 'initiative_checkin', label: 'Hitos de completitud', description: 'Cuando el equipo alcanza 50%, 75%, 100%' },
    ],
  },
  {
    id: 'achievements',
    label: 'Logros',
    description: 'Hitos de hábitos y progreso personal',
    icon: 'Trophy',
    types: [
      { type: 'habit_milestone', label: 'Hitos de hábitos', description: 'Al alcanzar 21, 66 repeticiones o retomas' },
    ],
  },
  {
    id: 'habit_links',
    label: 'Hábitos compartidos',
    description: 'Vinculación de hábitos con otras personas',
    icon: 'Link',
    types: [
      { type: 'habit_link_request', label: 'Solicitudes de vínculo', description: 'Cuando alguien quiere vincular un hábito contigo' },
      { type: 'habit_link_response', label: 'Respuestas a solicitudes', description: 'Cuando responden a tu solicitud de vínculo' },
      { type: 'habit_link_completion', label: 'Completado del compañero', description: 'Cuando tu compañero completa el hábito vinculado' },
    ],
  },
  {
    id: 'billing',
    label: 'Suscripción',
    description: 'Avisos sobre tu prueba y tu suscripción. Son obligatorios y se envían siempre',
    icon: 'CreditCard',
    legallyRequired: true,
    types: [
      { type: 'billing_trial', label: 'Prueba de Pro', description: 'Cuando tu prueba está a punto de terminar y cuando termina', legallyRequired: true },
      { type: 'billing_renewal', label: 'Renovación', description: 'Al menos 15 días antes de cada renovación, con la fecha y el importe', legallyRequired: true },
    ],
  },
];
