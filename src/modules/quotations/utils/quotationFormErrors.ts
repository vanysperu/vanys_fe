import type { FieldError, FieldErrors } from 'react-hook-form';

import type { CreateQuotationFormValues, QuotationItemFormValues } from '@/modules/quotations/schemas/quotation.schema';

// Pedido del usuario (30-nov): "si se da guardar y falta algún dato, señálalo
// bien; a veces no se crea y no dice cuál es el error". Antes el error del
// PRODUCTO de un ítem no se mostraba en ningún lado: el formulario no se
// enviaba y no decía por qué.

export type QuotationItemField = keyof QuotationItemFormValues;

// Mensaje de error de un campo de un ítem. react-hook-form tipa los errores de
// un array con `.refine` como una unión que no deja indexar por campo.
export function itemErrorMessage(
  errors: FieldErrors<CreateQuotationFormValues>,
  index: number,
  field: QuotationItemField,
): string | undefined {
  const row = errors.items?.[index];
  if (!row) return undefined;
  return (row as Partial<Record<QuotationItemField, FieldError>>)[field]?.message;
}

// Nombre de cada campo tal como se ve en pantalla, para el aviso de "falta completar".
const FORM_FIELD_LABEL: Partial<Record<keyof CreateQuotationFormValues, string>> = {
  company_id: 'Empresa',
  client_id: 'Cliente',
  billing_name: 'Nombre a facturar',
  billing_document_number: 'DNI / RUC a facturar',
  production_days: 'Días de producción',
  notes: 'Notas',
};

const ITEM_FIELD_LABEL: Record<QuotationItemField, string> = {
  item_id: 'ítem',
  product_id: 'producto',
  technique_id: 'técnica',
  product_code: 'código',
  color: 'color',
  quantity: 'cantidad',
  pricing_mode: 'modo de precio',
  custom_price: 'precio del producto',
  custom_technique_price: 'precio de la técnica',
  discount_type: 'tipo de descuento',
  discount_value: 'descuento',
};

const ITEM_FIELDS = Object.keys(ITEM_FIELD_LABEL) as QuotationItemField[];

// Lista corta de lo que falta, en el orden del formulario:
// ["Cliente", "Ítem 2: producto, cantidad"].
export function summarizeQuotationErrors(errors: FieldErrors<CreateQuotationFormValues>): string[] {
  const summary: string[] = [];
  for (const [field, label] of Object.entries(FORM_FIELD_LABEL)) {
    if (errors[field as keyof CreateQuotationFormValues]) summary.push(label);
  }
  // "Agrega al menos un producto" (error de la lista completa).
  if (errors.items?.message) summary.push('Productos');
  const rows = Array.isArray(errors.items) ? errors.items : [];
  rows.forEach((_row, index) => {
    const fields = ITEM_FIELDS.filter((field) => itemErrorMessage(errors, index, field));
    if (fields.length === 0) return;
    summary.push(`Ítem ${index + 1}: ${fields.map((field) => ITEM_FIELD_LABEL[field]).join(', ')}`);
  });
  return summary;
}

// Lleva la vista al primer mensaje de error del formulario (los mensajes llevan
// `data-field-error`). Se espera un cuadro para que React ya los haya pintado.
export function scrollToFirstFieldError(root: HTMLElement | null) {
  requestAnimationFrame(() => {
    const first = root?.querySelector<HTMLElement>('[data-field-error]');
    first?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
}
