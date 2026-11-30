import type { ChangeHandler, UseFormRegisterReturn } from 'react-hook-form';

// No basta con mostrar el error al enviar (pedido explícito del usuario:
// "claro salió el mensaje pero debe limitar los input también") — estos
// filtros bloquean en vivo, mientras se escribe, los caracteres que el
// campo nunca debería aceptar (mismas reglas que ya validan Zod/backend:
// NAME_REGEX letras, PHONE_REGEX dígitos).
type InputFilter = (raw: string) => string;

export const lettersFilter =
  (maxLength?: number): InputFilter =>
  (raw) => {
    const letters = raw.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ\s'.-]/g, '');
    return maxLength ? letters.slice(0, maxLength) : letters;
  };

export const digitsFilter =
  (maxLength?: number): InputFilter =>
  (raw) => {
    const digits = raw.replace(/\D/g, '');
    return maxLength ? digits.slice(0, maxLength) : digits;
  };

// Celular peruano (también Yape/Plin): exactamente 9 dígitos (pedido del
// usuario, 29-nov: "limita a que sea máximo y mínimo 9 dígitos").
export const PERU_PHONE_DIGITS = 9;
export const PERU_PHONE_REGEX = /^\d{9}$/;
export const PERU_PHONE_MESSAGE = 'El celular debe tener 9 dígitos';

// Número pegado tal cual desde WhatsApp ("+51 987 654 321", "987-654-321",
// "(51) 987654321"): se quitan espacios, guiones, paréntesis y el código de
// Perú (51 o 0051), y queda en 9 dígitos. Antes el <input> tenía maxLength=9
// y el navegador cortaba lo pegado ANTES de limpiarlo ("987 654 3" → 7
// dígitos): así quedaron guardados teléfonos incompletos. Por eso los campos
// con este filtro NO llevan maxLength.
const PERU_COUNTRY_PREFIXES = ['0051', '51'];

export const peruPhoneFilter: InputFilter = (raw) => {
  const digits = raw.replace(/\D/g, '');
  // El código de país solo se quita si sobra (más de 9 dígitos).
  const prefix = digits.length > PERU_PHONE_DIGITS ? PERU_COUNTRY_PREFIXES.find((code) => digits.startsWith(code)) : undefined;
  return digits.slice(prefix?.length ?? 0).slice(0, PERU_PHONE_DIGITS);
};

export const maxLengthFilter =
  (maxLength: number): InputFilter =>
  (raw) =>
    raw.slice(0, maxLength);

// Envuelve el resultado de `register(field)` de React Hook Form: corrige
// `e.target.value` ANTES de que el onChange original de RHF lo lea, así
// el estado del form (y por lo tanto la validación de Zod) nunca llega a
// ver un carácter inválido — no es solo un mensaje después de enviar.
export function withInputFilter(fieldProps: UseFormRegisterReturn, filter: InputFilter): UseFormRegisterReturn {
  const handleChange: ChangeHandler = (event) => {
    (event.target as HTMLInputElement).value = filter((event.target as HTMLInputElement).value);
    return fieldProps.onChange(event);
  };

  return { ...fieldProps, onChange: handleChange };
}

// `register(field, { valueAsNumber: true })` entrega NaN (no undefined)
// cuando el <input type="number"> queda vacío — y Zod rechaza NaN aunque
// el campo sea `.optional()` (optional solo exceptúa undefined). Como el
// error de ese campo casi nunca se renderiza explícito en el JSX, el
// `handleSubmit` queda bloqueado en silencio, sin ningún mensaje visible.
// Usar esto en vez de `valueAsNumber: true` en todo campo numérico opcional.
export function toOptionalNumber(raw: string): number | undefined {
  return raw === '' ? undefined : Number(raw);
}

// `step` de todo campo numérico con decimales (precios, montos): las flechas
// del campo suben y bajan de a 1 (pedido explícito del usuario: de 1 a 2 y de
// 2 a 1, no de 1 a 1.01), pero igual se pueden escribir decimales como 18.50.
// Con step="1" el navegador marcaría 18.50 como inválido al guardar.
export const DECIMAL_INPUT_STEP = 'any';
