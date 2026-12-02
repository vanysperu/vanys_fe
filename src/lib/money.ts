// Dinero de la empresa con 2 o 4 decimales (pedido del usuario, 02-dic: "que a
// las empresas les podamos dejar ingresar y trabajar a 4 decimales"; alcance
// elegido: todo el dinero). Lo prende el Super Administrador por empresa en
// Empresas → Funcionalidades ("Montos con 4 decimales", código four_decimals).
// Espejo del backend: grulla_be utils/numbers.ts y core/money/company_money_scale.ts.
//
// La precisión es de la SESIÓN (la empresa del usuario): MoneyPrecisionBoundary
// la fija apenas llega /access/me, antes de pintar cualquier pantalla, y vuelve a
// montar la app si cambia. Así los formatos y esquemas de toda la app (muchos son
// constantes de módulo) la leen sin tener que recibirla por props.
//   - Empresa sin la funcionalidad: 2 decimales, igual que siempre.
//   - Empresa con la funcionalidad: 4 decimales al escribir y al mostrar.
//   - Super Administrador (sin empresa): escribe hasta 4 (el backend revisa la
//     empresa sobre la que actúa) y ve de 2 a 4 decimales según el monto.
//
// Dos precisiones: la de MONTO (casi todo) y la de PRECIO POR UNIDAD (catálogo,
// precio de cada producto en la cotización, precio final con descuento). Son
// iguales salvo con "Montos a 2 decimales (precios a 4)" (two_decimal_amounts):
// ahí los precios van con 4 y los montos con 2 (pedido del usuario, 02-dic).

export type MoneyScale = 2 | 4;

export const FOUR_DECIMALS_FEATURE = 'four_decimals';
export const TWO_DECIMAL_AMOUNTS_FEATURE = 'two_decimal_amounts';

export interface DigitsPrecision {
  // Decimales que se pueden escribir y con los que se redondea.
  scale: MoneyScale;
  // Decimales que se muestran (mínimo y máximo).
  minDigits: number;
  maxDigits: number;
}

// La de los montos, más la de los precios por unidad.
export interface MoneyPrecision extends DigitsPrecision {
  price: DigitsPrecision;
}

const TWO: DigitsPrecision = { scale: 2, minDigits: 2, maxDigits: 2 };
const FOUR: DigitsPrecision = { scale: 4, minDigits: 4, maxDigits: 4 };
const PLATFORM: DigitsPrecision = { scale: 4, minDigits: 2, maxDigits: 4 };

export const DEFAULT_MONEY_PRECISION: MoneyPrecision = { ...TWO, price: TWO };
const FOUR_DECIMALS_PRECISION: MoneyPrecision = { ...FOUR, price: FOUR };
const PRICES_ONLY_FOUR_PRECISION: MoneyPrecision = { ...TWO, price: FOUR };
const PLATFORM_PRECISION: MoneyPrecision = { ...PLATFORM, price: PLATFORM };

// Decimales de una empresa según sus funcionalidades (espejo de
// grulla_be core/money/company_money_scale.ts -> scalesFromFeatures).
export function moneyScalesFromFeatures(features: readonly string[] | undefined): { amount: MoneyScale; price: MoneyScale } {
  if (!features?.includes(FOUR_DECIMALS_FEATURE)) return { amount: 2, price: 2 };
  if (features.includes(TWO_DECIMAL_AMOUNTS_FEATURE)) return { amount: 2, price: 4 };
  return { amount: 4, price: 4 };
}

let currentPrecision: MoneyPrecision = DEFAULT_MONEY_PRECISION;
let numberFormatter = buildNumberFormatter(currentPrecision);
let solesFormatter = buildSolesFormatter(currentPrecision);

function buildNumberFormatter(precision: MoneyPrecision) {
  return new Intl.NumberFormat('es-PE', {
    minimumFractionDigits: precision.minDigits,
    maximumFractionDigits: precision.maxDigits,
  });
}

function buildSolesFormatter(precision: MoneyPrecision) {
  return new Intl.NumberFormat('es-PE', {
    style: 'currency',
    currency: 'PEN',
    minimumFractionDigits: precision.minDigits,
    maximumFractionDigits: precision.maxDigits,
  });
}

// Lo que corresponde a la sesión según /access/me.
export function moneyPrecisionFor(access: { isSystem?: boolean; features?: string[] } | null | undefined): MoneyPrecision {
  const scales = moneyScalesFromFeatures(access?.features);
  if (scales.price === 4) return scales.amount === 2 ? PRICES_ONLY_FOUR_PRECISION : FOUR_DECIMALS_PRECISION;
  if (access?.isSystem) return PLATFORM_PRECISION;
  return DEFAULT_MONEY_PRECISION;
}

export const moneyPrecisionKey = (precision: MoneyPrecision): string =>
  `${precision.scale}-${precision.minDigits}-${precision.maxDigits}/${precision.price.scale}-${precision.price.minDigits}-${precision.price.maxDigits}`;

export function setMoneyPrecision(precision: MoneyPrecision): void {
  if (moneyPrecisionKey(precision) === moneyPrecisionKey(currentPrecision)) return;
  currentPrecision = precision;
  numberFormatter = buildNumberFormatter(precision);
  solesFormatter = buildSolesFormatter(precision);
}

export const getMoneyPrecision = (): MoneyPrecision => currentPrecision;
export const getMoneyScale = (): MoneyScale => currentPrecision.scale;
// Decimales de los precios por unidad de la sesión.
export const getPriceScale = (): MoneyScale => currentPrecision.price.scale;

// La unidad más chica: S/ 0.01 o S/ 0.0001 (reemplaza los 0.01 fijos).
export const moneyUnit = (scale: MoneyScale = currentPrecision.scale): number => 10 ** -scale;

// "S/ 1,234.50" (o "S/ 1,234.5000" con 4 decimales).
export const formatSoles = (value: number | string): string => solesFormatter.format(Number(value));

// "1,234.50" sin el "S/" (tablas que ya dicen "S/" en la cabecera, Excel...).
export const formatMoneyNumber = (value: number | string): string => numberFormatter.format(Number(value));

// "1234.50" sin separador de miles (precios por unidad, vistas previas): con 2
// decimales es igual al toFixed(2) de siempre; con 4, "0.4583"; el Super
// Administrador ve de 2 a 4 según el monto.
const toFixedWith = (value: number | string | null | undefined, { minDigits, maxDigits }: DigitsPrecision): string => {
  const fixed = Number(value).toFixed(maxDigits);
  if (minDigits === maxDigits) return fixed;
  return fixed.replace(new RegExp(`(\\.\\d{${minDigits}}\\d*?)0+$`), '$1');
};

export const toMoneyFixed = (value: number | string | null | undefined): string => toFixedWith(value, currentPrecision);

// Lo mismo para un PRECIO POR UNIDAD ("0.4583" aunque los montos vayan con 2).
export const toPriceFixed = (value: number | string | null | undefined): string => toFixedWith(value, currentPrecision.price);

// "S/ 1,234.50" con espacio normal y el signo después ("S/ -5.00"): el formato
// de las pantallas de dinero (pagos, Caja, cotizaciones, correcciones). Con 2
// decimales queda idéntico al de siempre ('S/ ' + toLocaleString(...)).
export const formatSolesPlain = (value: number | string): string => `S/ ${formatMoneyNumber(value)}`;

// ¿El número tiene como máximo `scale` decimales? Se mira el número escrito
// (35.66 * 100 da 3565.9999999999995 en binario: multiplicar rechazaría un
// monto correcto).
export const hasAtMostDecimals = (value: number, scale: number = currentPrecision.scale): boolean =>
  Number.isFinite(value) && new RegExp(`^-?\\d+(\\.\\d{1,${scale}})?$`).test(String(value));

// Redondeo con media unidad hacia arriba (como SUNAT), espejo de roundMoney del
// backend. 374.25 × 1.18 es 441.615, pero en binario llega como
// 441.61499999999995 y un Math.round directo lo bajaba a 441.61: se limpia ese
// ruido con 15 cifras significativas y la coma se corre como texto ("e2").
export function roundMoney(value: number, scale: MoneyScale = currentPrecision.scale): number {
  const digits = Math.abs(value).toPrecision(15);
  // Notación exponencial: ruido de una resta (ej. 5.55e-17) o un número fuera
  // de rango; ahí no hay media unidad que cuidar.
  if (digits.includes('e')) {
    const factor = 10 ** scale;
    return Math.round(value * factor) / factor;
  }
  const units = Math.round(Number(`${digits}e${scale}`));
  return Math.sign(value) * Number(`${units}e-${scale}`);
}

// Monto → unidades enteras de la escala (céntimos con 2, diezmilésimos con 4):
// para repartir sin errores de punto flotante.
export const toMoneyUnits = (amount: number | string, scale: MoneyScale = currentPrecision.scale): number =>
  Math.round(Number(amount) * 10 ** scale);

export const fromMoneyUnits = (units: number, scale: MoneyScale = currentPrecision.scale): number => units / 10 ** scale;
