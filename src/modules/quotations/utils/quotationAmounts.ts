// Cálculo de montos de una cotización, espejo EXACTO del backend (grulla_be:
// utils/numbers.ts -> roundMoney, quotation.model.ts -> computeQuotationIgv /
// computeQuotationTotal, quotation/services/shared/igv_breakdown.ts). Lo usan
// "Nueva cotización" (vista previa antes de guardar) y el detalle, para que
// lo que se ve en pantalla sea unidad a unidad lo que dice el PDF.
//
// `scale`: decimales de la empresa de la cotización (02-dic, "Montos con 4
// decimales"): 2, o 4. Por defecto, los de la sesión (lib/money).
import { getMoneyScale, roundMoney, type MoneyScale } from '@/lib/money';

// Redondeo con media unidad hacia arriba (como SUNAT): vive en lib/money.
export { roundMoney };

// El IGV se calcula UNA vez sobre el subtotal de toda la cotización.
export function computeQuotationIgv(
  subtotal: number,
  includesIgv: boolean,
  igvRate: number,
  scale: MoneyScale = getMoneyScale(),
): number {
  return includesIgv ? roundMoney(subtotal * igvRate, scale) : 0;
}

export interface LineIgvAmounts {
  subtotal: number;
  igv: number;
  total: number;
}

// Reparte el IGV de la cotización entre sus líneas (mayor residuo, en unidades
// enteras: céntimos, o diezmilésimos con 4 decimales): cada fila cuadra
// (subtotal + IGV = total), las filas suman exactamente el resumen, y si
// redondear línea por línea ya cuadraba, el resultado es ese mismo. Devuelve
// cada línea original junto a sus montos.
export function allocateIgvByLine<T extends { subtotal: number | string }>(
  lines: T[],
  igvTotal: number,
  scale: MoneyScale = getMoneyScale(),
): Array<{ line: T; amounts: LineIgvAmounts }> {
  const factor = 10 ** scale;
  const toUnits = (amount: number | string): number => Math.round(Number(amount) * factor);

  const lineUnits = lines.map((line) => toUnits(line.subtotal));
  const baseUnits = lineUnits.reduce((sum, units) => sum + units, 0);
  const igvUnits = baseUnits > 0 ? Math.max(toUnits(igvTotal), 0) : 0;

  // Parte entera y residuo con BigInt: con 4 decimales, unidades × IGV pasa de
  // 2^53 en cotizaciones grandes y un Number perdería exactitud.
  const base = BigInt(baseUnits);
  const igv = BigInt(igvUnits);
  const shares = lineUnits.map((units, index) => {
    if (baseUnits <= 0) return { index, floor: 0, remainder: 0n };
    const product = BigInt(units) * igv;
    const remainder = product % base;
    return { index, floor: Number((product - remainder) / base), remainder };
  });

  const assigned = shares.reduce((sum, share) => sum + share.floor, 0);
  const extraUnits = new Set(
    [...shares]
      .sort((a, b) => (b.remainder > a.remainder ? 1 : b.remainder < a.remainder ? -1 : a.index - b.index))
      .slice(0, Math.max(igvUnits - assigned, 0))
      .map((share) => share.index),
  );

  return lines.map((line, index) => {
    const units = lineUnits[index] ?? 0;
    const lineIgvUnits = (shares[index]?.floor ?? 0) + (extraUnits.has(index) ? 1 : 0);
    return {
      line,
      amounts: { subtotal: units / factor, igv: lineIgvUnits / factor, total: (units + lineIgvUnits) / factor },
    };
  });
}
