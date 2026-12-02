import type { GrowthMonth } from '@/modules/statistics/types/statistics.types';

// Gráfica de crecimiento (pedido del usuario, 02-dic): qué se puede ver, cómo se
// arman los rangos de meses y las comparaciones. Funciones puras, sin React.

export type GrowthMetric =
  | 'income'
  | 'expenses'
  | 'net_after_igv'
  | 'result'
  | 'quotation_expenses'
  | 'other_expenses'
  | 'won'
  | 'igv_payable';

export interface GrowthMetricDefinition {
  key: GrowthMetric;
  label: string;
  description: string;
  // Color FIJO de la métrica (el color sigue a la métrica, nunca al orden en
  // que se eligió): tokens validados --viz-series-1..8 (index.css).
  color: string;
  // Si subir es bueno (más entradas) o malo (más egresos).
  goodWhen: 'up' | 'down';
}

export const GROWTH_METRICS: readonly GrowthMetricDefinition[] = [
  {
    key: 'income',
    label: 'Entradas',
    description: 'Cobros a clientes, otros ingresos de Caja e interés de préstamos',
    color: 'var(--viz-series-1)',
    goodWhen: 'up',
  },
  {
    key: 'expenses',
    label: 'Egresos',
    description: 'Todo lo que salió de Caja: compras, gastos, reposiciones y egresos',
    color: 'var(--viz-series-2)',
    goodWhen: 'down',
  },
  {
    key: 'net_after_igv',
    label: 'Ganancia neta',
    description: 'Entradas − egresos, después de apartar el IGV a pagar',
    color: 'var(--viz-series-3)',
    goodWhen: 'up',
  },
  {
    key: 'result',
    label: 'Resultado de caja',
    description: 'Entradas − egresos (+ ajustes de meses cerrados), antes del IGV',
    color: 'var(--viz-series-4)',
    goodWhen: 'up',
  },
  {
    key: 'quotation_expenses',
    label: 'Compras y gastos de cotizaciones',
    description: 'Lo que la empresa pagó por las cotizaciones (compras y gastos)',
    color: 'var(--viz-series-5)',
    goodWhen: 'down',
  },
  {
    key: 'other_expenses',
    label: 'Gastos generales',
    description: 'Egresos manuales de Caja y reposiciones a trabajadores',
    color: 'var(--viz-series-6)',
    goodWhen: 'down',
  },
  {
    key: 'won',
    label: 'Ventas ganadas',
    description: 'Total de las cotizaciones ganadas, por fecha de emisión',
    color: 'var(--viz-series-7)',
    goodWhen: 'up',
  },
  {
    key: 'igv_payable',
    label: 'IGV a pagar',
    description: 'IGV estimado del mes (de lo cobrado menos el de compras con factura)',
    color: 'var(--viz-series-8)',
    goodWhen: 'down',
  },
];

export const DEFAULT_GROWTH_METRICS: readonly GrowthMetric[] = ['income', 'expenses', 'net_after_igv'];

export const metricDefinition = (key: GrowthMetric): GrowthMetricDefinition =>
  GROWTH_METRICS.find((metric) => metric.key === key) ?? (GROWTH_METRICS[0] as GrowthMetricDefinition);

// ---- Meses (YYYY-MM) ----

export const shiftMonth = (period: string, months: number): string => {
  const [year = 0, month = 1] = period.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1 + months, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
};

const monthIndex = (period: string): number => {
  const [year = 0, month = 1] = period.split('-').map(Number);
  return year * 12 + month - 1;
};

export const monthsCount = (from: string, to: string): number => monthIndex(to) - monthIndex(from) + 1;

// Tope del backend: 60 meses por consulta. En "mes a mes" se piden 12 meses
// más (para comparar con el año anterior), así que el rango visible llega a 48.
export const MAX_BACKEND_MONTHS = 60;
export const MAX_VISIBLE_MONTHS = MAX_BACKEND_MONTHS - 12;
// En "comparar años", hasta 5 años.
export const MAX_COMPARED_YEARS = 5;

export type GrowthRangePreset = '6m' | '12m' | '24m' | 'thisYear' | 'lastYear' | 'custom';

export const GROWTH_RANGE_PRESETS: readonly { value: Exclude<GrowthRangePreset, 'custom'>; label: string }[] = [
  { value: '6m', label: 'Últimos 6 meses' },
  { value: '12m', label: 'Últimos 12 meses' },
  { value: '24m', label: 'Últimos 24 meses' },
  { value: 'thisYear', label: 'Este año' },
  { value: 'lastYear', label: 'Año pasado' },
];

export interface MonthRange {
  from: string;
  to: string;
}

export const presetRange = (preset: Exclude<GrowthRangePreset, 'custom'>, currentMonth: string): MonthRange => {
  const year = Number(currentMonth.slice(0, 4));
  if (preset === 'thisYear') return { from: `${year}-01`, to: currentMonth };
  if (preset === 'lastYear') return { from: `${year - 1}-01`, to: `${year - 1}-12` };
  const length = preset === '6m' ? 6 : preset === '12m' ? 12 : 24;
  return { from: shiftMonth(currentMonth, -(length - 1)), to: currentMonth };
};

// Un rango elegido a mano, acotado al máximo visible (se recorta desde el inicio).
export const clampRange = (range: MonthRange): MonthRange => {
  const ordered = range.from <= range.to ? range : { from: range.to, to: range.from };
  if (monthsCount(ordered.from, ordered.to) <= MAX_VISIBLE_MONTHS) return ordered;
  return { from: shiftMonth(ordered.to, -(MAX_VISIBLE_MONTHS - 1)), to: ordered.to };
};

// ---- Comparaciones ----

// Variación relativa contra una base; null si la base es 0 (no hay porcentaje).
export const relativeChange = (current: number, previous: number): number | null =>
  previous === 0 ? null : (current - previous) / Math.abs(previous);

// Fila de la gráfica "mes a mes": los valores del mes y, con sufijo _ly, los del
// mismo mes del año anterior (línea punteada).
export type MonthChartRow = { period: string } & Partial<Record<GrowthMetric | `${GrowthMetric}_ly`, number>>;

export const buildMonthRows = (months: GrowthMonth[], range: MonthRange, metrics: readonly GrowthMetric[]): MonthChartRow[] => {
  const byPeriod = new Map(months.map((month) => [month.period, month]));
  return months
    .filter((month) => month.period >= range.from && month.period <= range.to)
    .map((month) => {
      const lastYear = byPeriod.get(shiftMonth(month.period, -12));
      const row: MonthChartRow = { period: month.period };
      for (const metric of metrics) {
        row[metric] = month[metric];
        if (lastYear) row[`${metric}_ly`] = lastYear[metric];
      }
      return row;
    });
};

// Fila de "comparar años": un mes del año (1..12) con el valor de cada año.
export type YearChartRow = { month: number } & Record<string, number | undefined>;

export const buildYearRows = (months: GrowthMonth[], metric: GrowthMetric, years: readonly number[], currentMonth: string): YearChartRow[] => {
  const byPeriod = new Map(months.map((month) => [month.period, month]));
  return Array.from({ length: 12 }, (_, index) => {
    const row: YearChartRow = { month: index + 1 };
    for (const year of years) {
      const period = `${year}-${String(index + 1).padStart(2, '0')}`;
      // Los meses que todavía no llegan no se dibujan (no son un cero).
      if (period > currentMonth) continue;
      row[String(year)] = byPeriod.get(period)?.[metric] ?? 0;
    }
    return row;
  });
};

// Escala del eje Y con números redondos que incluye negativos (una ganancia
// neta puede ser negativa): 4 a 6 marcas, siempre con el 0.
export const niceSignedScale = (values: number[]): { min: number; max: number; ticks: number[] } => {
  const max = Math.max(0, ...values);
  const min = Math.min(0, ...values);
  const span = max - min;
  if (!(span > 0)) return { min: 0, max: 1, ticks: [0, 1] };
  const roughStep = span / 5;
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const residual = roughStep / magnitude;
  const step = ([1, 2, 2.5, 5, 10].find((candidate) => residual <= candidate) ?? 10) * magnitude;
  const niceMin = Math.floor(min / step) * step;
  const niceMax = Math.ceil(max / step) * step;
  // Cantidad acotada (≈ 6 marcas): nunca un bucle largo.
  const count = Math.round((niceMax - niceMin) / step);
  return { min: niceMin, max: niceMax, ticks: Array.from({ length: count + 1 }, (_, index) => niceMin + index * step) };
};
