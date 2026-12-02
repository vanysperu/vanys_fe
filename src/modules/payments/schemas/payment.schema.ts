import { z } from 'zod';

import { correctionReasonSchema } from '@/modules/moneyCorrections/schemas/correctionReason.schema';
import { hasAtMostMoneyDecimals, moneyDecimalsMessage } from '@/lib/moneySchema';

export const CASH_PAYMENT_METHOD = 'cash';

// Corrección de un pago: cuerpo completo + motivo obligatorio (queda en el
// historial inmutable del pago).
export const correctPaymentSchema = z
  .object({
    amount: z
      .number({ error: 'El monto es obligatorio' })
      .positive('Debe ser mayor a 0')
      // Decimales de la empresa (02-dic, "Montos con 4 decimales").
      .refine(hasAtMostMoneyDecimals, { error: moneyDecimalsMessage }),
    // { error } en el z.string() base: method/paid_at se cargan con
    // setValue() (Select/DateField, no un <input> nativo), así que sin
    // tocar el campo su valor es undefined — sin esto, Zod fallaba con el
    // mensaje crudo "Invalid input: expected string, received undefined"
    // antes de llegar a .min() (bug reportado por QA, mismo caso que Caja).
    method: z.string({ error: 'Selecciona un método de pago' }).min(1, 'Selecciona un método de pago').max(50, 'Máximo 50 caracteres'),
    paid_at: z.string({ error: 'La fecha es obligatoria' }).min(1, 'La fecha es obligatoria'),
    notes: z.string().max(500, 'Máximo 500 caracteres').optional(),
    operation_number: z.string().max(50, 'Máximo 50 caracteres').optional(),
    // Cuenta a la que entró (null = efectivo); ver QuotationPaymentsSection.
    payment_account_id: z.number().nullable().optional(),
    reason: correctionReasonSchema,
  })
  .refine((values) => values.method === CASH_PAYMENT_METHOD || Boolean(values.operation_number), {
    message: 'El número de operación es obligatorio para pagos que no son en efectivo',
    path: ['operation_number'],
  });

export type CorrectPaymentFormValues = z.infer<typeof correctPaymentSchema>;
