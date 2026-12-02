import { z } from 'zod';

import { NOTES_MAX_LENGTH } from '@/lib/constants';
import { moneyAmountSchema, hasAtMostPriceDecimals, priceDecimalsMessage, moneyPriceSchema } from '@/lib/moneySchema';
import { correctionReasonSchema } from '@/modules/moneyCorrections/schemas/correctionReason.schema';

// La cantidad es siempre obligatoria: cada modo de precio (unidad/ciento/
// medio millar/millar/personalizado) es una tarifa POR UNIDAD, no el
// precio de un lote cerrado — el subtotal es precio_por_unidad × cantidad
// en todos los casos.
export const quotationItemSchema = z
  .object({
    // Id del item al editar. No se llama `id`: useFieldArray usa ese nombre.
    item_id: z.number().optional(),
    product_id: z.number({ error: 'Selecciona un producto' }),
    // Obligatoria solo si el producto requiere personalización — eso lo
    // revisa el formulario al enviar (depende del producto elegido) y lo
    // revalida el backend.
    technique_id: z.number().optional(),
    // Variante elegida: el backend valida que el color sea del producto.
    product_code: z.string().optional(),
    color: z.string().optional(),
    quantity: z.number({ error: 'La cantidad es obligatoria' }).int().min(1, 'Mínimo 1'),
    pricing_mode: z.enum(['unit', 'hundred', 'half_thousand', 'thousand', 'custom'], {
      error: 'Selecciona un modo de precio',
    }),
    custom_price: moneyPriceSchema().optional(),
    // Extra de la técnica cuando pricing_mode="custom" — opcional (si la
    // técnica es "percentage" no hace falta, ya escala desde custom_price;
    // si es "fixed" y no se manda, el backend cae a technique.price_unit).
    custom_technique_price: moneyPriceSchema().optional(),
    // Descuento opcional (21-nov): "percent" (ej. 20) o "final_price" (precio
    // unitario final). Que el precio final sea menor al de lista se revisa en
    // vivo en el formulario y lo revalida el backend.
    discount_type: z.enum(['percent', 'final_price']).optional(),
    // 0 vale para "queda en S/ 0.00" (gratis); el % se revisa abajo (más de 0 y hasta 100).
    discount_value: z.number().min(0, 'No puede ser negativo').optional(),
  })
  .refine((data) => data.pricing_mode !== 'custom' || data.custom_price != null, {
    message: 'Ingresa el precio personalizado',
    path: ['custom_price'],
  })
  .refine((data) => !data.discount_type || (data.discount_value != null && !Number.isNaN(data.discount_value)), {
    message: 'Indica el descuento',
    path: ['discount_value'],
  })
  // Hasta 100 % (pedido del usuario, 29-nov): el producto puede ir gratis.
  .refine((data) => data.discount_type !== 'percent' || ((data.discount_value ?? 0) > 0 && (data.discount_value ?? 0) <= 100), {
    message: 'Debe ser más de 0% y hasta 100%',
    path: ['discount_value'],
  })
  // El precio final es un precio por unidad: con los decimales de PRECIO de la
  // empresa (02-dic).
  .refine(
    (data) =>
      data.discount_type !== 'final_price' ||
      data.discount_value == null ||
      Number.isNaN(data.discount_value) ||
      hasAtMostPriceDecimals(data.discount_value),
    { error: priceDecimalsMessage, path: ['discount_value'] },
  );

export type QuotationItemFormValues = z.infer<typeof quotationItemSchema>;

export const createQuotationSchema = z.object({
  client_id: z.number({ error: 'Selecciona un cliente' }),
  business_unit_id: z.number().optional(),
  notes: z.string().max(NOTES_MAX_LENGTH, `Máximo ${NOTES_MAX_LENGTH} caracteres`).optional(),
  company_id: z.number().optional(),
  items: z.array(quotationItemSchema).min(1, 'Agrega al menos un producto'),
  // includes_delivery/includes_design son solo informativas (se muestran
  // en el PDF); includes_igv sí afecta el total (18%, ver backend
  // computeQuotationTotal).
  includes_delivery: z.boolean().optional(),
  includes_design: z.boolean().optional(),
  includes_igv: z.boolean().optional(),
  // Solo se usan si billing_enabled está marcado — el cliente vinculado
  // (client_id) nunca cambia, esto solo afecta el nombre/documento que se
  // imprime en el PDF.
  billing_enabled: z.boolean().optional(),
  billing_name: z.string().max(255, 'Máximo 255 caracteres').optional(),
  billing_document_number: z.string().max(20, 'Máximo 20 caracteres').optional(),
  // Días hábiles que toma la producción — informativo, se imprime en el PDF.
  production_days: z.number().int().min(1, 'Mínimo 1 día').max(365, 'Máximo 365 días').optional(),
});

export type CreateQuotationFormValues = z.infer<typeof createQuotationSchema>;

// El "efectivo" es el único método que no exige número de operación —
// mismo identificador estable (prefix_id de general_variable) que usa el
// backend para validar esto (ver CASH_PAYMENT_METHOD).
export const CASH_PAYMENT_METHOD = 'cash';

export const createQuotationPaymentSchema = z
  .object({
    amount: moneyAmountSchema(),
    method: z.string({ error: 'Selecciona un método de pago' }).min(1, 'Selecciona un método de pago'),
    paid_at: z.string({ error: 'La fecha es obligatoria' }).min(1, 'La fecha es obligatoria'),
    notes: z.string().max(NOTES_MAX_LENGTH, `Máximo ${NOTES_MAX_LENGTH} caracteres`).optional(),
    operation_number: z.string().max(50, 'Máximo 50 caracteres').optional(),
    // Cuenta a la que entró el dinero (null = efectivo). Que sea obligatoria
    // cuando el método no es efectivo y la empresa tiene cuentas lo decide
    // el formulario (depende de las cuentas configuradas) y lo revalida el
    // backend.
    payment_account_id: z.number().nullable().optional(),
  })
  .refine((data) => data.method === CASH_PAYMENT_METHOD || Boolean(data.operation_number?.trim()), {
    message: 'El número de operación es obligatorio para pagos que no son en efectivo',
    path: ['operation_number'],
  });

export type CreateQuotationPaymentFormValues = z.infer<typeof createQuotationPaymentSchema>;

export const PAYMENT_ACCOUNT_REQUIRED_MESSAGE = 'Indica a qué cuenta (banco, Yape o Plin) entró el pago';

// 300/50 caracteres: mismos topes que el backend (columna VARCHAR(50) para
// category) — evita el error de "dato demasiado largo" antes de enviarlo.
export const createQuotationExpenseSchema = z.object({
  description: z
    .string({ error: 'La descripción es obligatoria' })
    .min(1, 'La descripción es obligatoria')
    .max(300, 'Máximo 300 caracteres'),
  amount: moneyAmountSchema(),
  category: z.string().max(50, 'Máximo 50 caracteres').optional(),
  spent_at: z.string({ error: 'La fecha es obligatoria' }).min(1, 'La fecha es obligatoria'),
  // Plata de un trabajador: nace su deuda y no sale de Caja hasta reponerle.
  funding_source: z.enum(['company', 'employee']),
  paid_by_user_id: z.number().nullable().optional(),
  // Cuenta de la empresa desde la que se pagó (null = efectivo).
  payment_account_id: z.number().nullable().optional(),
  operation_number: z.string().max(50, 'Máximo 50 caracteres').optional(),
});

export type CreateQuotationExpenseFormValues = z.infer<typeof createQuotationExpenseSchema>;

// Motivo obligatorio de toda corrección de dinero: el esquema vive en el kit
// compartido de correcciones; se re-exporta por compatibilidad con quien ya
// lo importa desde acá.
export { correctionReasonSchema };

// Corrección de un gasto manual: los mismos campos (y reglas) que al
// registrarlo + motivo. La cotización no se corrige.
export const correctQuotationExpenseSchema = createQuotationExpenseSchema.extend({ reason: correctionReasonSchema });

export type CorrectQuotationExpenseFormValues = z.infer<typeof correctQuotationExpenseSchema>;
