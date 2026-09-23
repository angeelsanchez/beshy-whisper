import { z } from 'zod';

export const APP_CONFIG_KEYS = ['founders_cap', 'founders_enabled', 'trial_days'] as const;
export type AppConfigKey = (typeof APP_CONFIG_KEYS)[number];

export const updateAppConfigSchema = z.object({
  key: z.enum(APP_CONFIG_KEYS),
  value: z.union([z.number().int().nonnegative(), z.boolean()]),
});

export type UpdateAppConfigInput = z.infer<typeof updateAppConfigSchema>;
