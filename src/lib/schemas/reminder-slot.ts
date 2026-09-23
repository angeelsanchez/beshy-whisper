import { z } from 'zod';
import { REMINDER_SLOTS } from '@/lib/reminder-slot';

export const updateReminderSlotSchema = z.object({
  slot: z.enum(REMINDER_SLOTS),
});

export type UpdateReminderSlotInput = z.infer<typeof updateReminderSlotSchema>;
