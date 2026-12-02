import { z } from 'zod';

import { getMoneyScale, getPriceScale, hasAtMostDecimals } from '@/lib/money';

// Espejo de core/validators/money.validator.ts del backend: el mismo monto se
// acepta o rechaza igual en todos los formularios de dinero (pagos, gastos,
// compras, caja y reposiciones), antes de llegar al servidor.
// Tope de las columnas de dinero: 8 cifras enteras (DECIMAL(12, 4) desde el 02-dic).
export const MAX_MONEY_AMOUNT = 99999999.9999;

// Decimales de la empresa (2, o 4 con "Montos con 4 decimales", ver lib/money):
// más decimales no existen en su moneda y la base los redondearía en silencio.
// Se mira el número escrito, igual que el backend (money.validator.ts): antes se
// comparaba value * 100 con su redondeo y, en binario, 35.66 * 100 da
// 3565.9999999999995, así que un monto correcto como 35.66 se rechazaba con
// "Máximo 2 decimales" (bug reportado por el usuario).
export const hasAtMostMoneyDecimals = (value: number): boolean => hasAtMostDecimals(value, getMoneyScale());

// Mensaje del límite de decimales, armado al validar (la precisión es de la sesión).
export const moneyDecimalsMessage = (): string => `Máximo ${getMoneyScale()} decimales`;

export const moneyAmountSchema = (requiredMessage = 'El monto es obligatorio') =>
  z
    .number({ error: requiredMessage })
    .positive('Debe ser mayor a 0')
    .max(MAX_MONEY_AMOUNT, 'El monto es demasiado grande')
    .refine(hasAtMostMoneyDecimals, { error: moneyDecimalsMessage });

// Lo mismo para un PRECIO POR UNIDAD (02-dic): con "Montos a 2 decimales
// (precios a 4)" admite 4 decimales aunque los montos vayan con 2.
export const hasAtMostPriceDecimals = (value: number): boolean => hasAtMostDecimals(value, getPriceScale());
export const priceDecimalsMessage = (): string => `Máximo ${getPriceScale()} decimales`;

// Precio por unidad que puede ser 0 (precios del catálogo, precio libre, precio
// final con descuento): con los decimales de PRECIO de la empresa.
export const moneyPriceSchema = (negativeMessage = 'Debe ser un número positivo') =>
  z
    .number()
    .min(0, negativeMessage)
    .max(MAX_MONEY_AMOUNT, 'El monto es demasiado grande')
    .refine(hasAtMostPriceDecimals, { error: priceDecimalsMessage });
