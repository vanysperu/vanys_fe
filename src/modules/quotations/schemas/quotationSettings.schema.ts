import { z } from 'zod';

// Mismos límites que el backend (quotation/validators/settings.validator.ts).
export const MIN_VALIDITY_DAYS = 1;
export const MAX_VALIDITY_DAYS = 365;

export const quotationSettingsSchema = z.object({
  validity_days: z
    .number({ error: 'Indica los días de vigencia' })
    .int('Usa un número entero de días')
    .min(MIN_VALIDITY_DAYS, `Mínimo ${MIN_VALIDITY_DAYS} día`)
    .max(MAX_VALIDITY_DAYS, `Máximo ${MAX_VALIDITY_DAYS} días`),
  expiry_alert_enabled: z.boolean(),
});

export type QuotationSettingsFormValues = z.infer<typeof quotationSettingsSchema>;
