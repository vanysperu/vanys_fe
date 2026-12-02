import { useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Minus, TrendingUp } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ReferenceLine, XAxis, YAxis } from 'recharts';

import { todayLocalDateString, toLocalIsoDate } from '@/lib/dateUtils';
import { cn } from '@/lib/utils';
import { useStatisticsGrowth } from '@/modules/statistics/hooks/useStatisticsGrowth';
import type { GrowthMonth } from '@/modules/statistics/types/statistics.types';
import { formatBucketLong, formatBucketShort, formatMoney, formatMoneyCompact, formatPercent } from '@/modules/statistics/utils/format';
import {
  buildMonthRows,
  buildYearRows,
  clampRange,
  DEFAULT_GROWTH_METRICS,
  GROWTH_METRICS,
  GROWTH_RANGE_PRESETS,
  MAX_COMPARED_YEARS,
  MAX_VISIBLE_MONTHS,
  metricDefinition,
  niceSignedScale,
  presetRange,
  relativeChange,
  shiftMonth,
  type GrowthMetric,
  type GrowthRangePreset,
  type MonthChartRow,
  type MonthRange,
  type YearChartRow,
} from '@/modules/statistics/utils/growth';
import { ChartCard, ChartLegendKey } from '@/presentation/components/shared/ChartCard';
import { DataTable, type DataTableColumn } from '@/presentation/components/shared/DataTable';
import { DateRangePickerField, type DateRange } from '@/presentation/components/shared/DateRangePickerField';
import { ChartContainer, ChartTooltip, type ChartConfig } from '@/presentation/components/shared/ui/chart';
import { Label } from '@/presentation/components/shared/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/presentation/components/shared/ui/select';

type GrowthMode = 'months' | 'years';

interface GrowthChartProps {
  // Mismos filtros de empresa y tienda del tablero (el backend los revalida).
  companyId?: number;
  businessUnitId?: number;
}

const MONTH_NAMES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MONTH_LONG_NAMES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

// Color de cada año al comparar años: el año actual el 1, el anterior el 2...
// Fijo por antigüedad, así un año no cambia de color al sumar o quitar otro.
const YEAR_COLORS: readonly string[] = ['var(--viz-series-1)', 'var(--viz-series-2)', 'var(--viz-series-3)', 'var(--viz-series-4)', 'var(--viz-series-7)'];

const DELTA_CLASS = { good: 'text-viz-delta-good', bad: 'text-destructive', neutral: 'text-muted-foreground' } as const;
const DELTA_ICON = { up: ArrowUpRight, down: ArrowDownRight, flat: Minus } as const;

// Menos de medio céntimo es "igual" (ruido de redondeo).
const SAME_AMOUNT = 0.005;

// "Subió 12 % (S/ 1,200.00) vs. mes anterior": el cambio nunca depende solo del
// color (lleva flecha y texto). Contra un mes en S/ 0 no hay porcentaje: solo el
// monto. Verde/rojo según si subir es bueno para esa métrica.
function Comparison({ metric, current, previous, against }: { metric: GrowthMetric; current: number; previous: number | undefined; against: string }) {
  if (previous === undefined) return <span className="block text-muted-foreground">Sin datos {against}</span>;
  const difference = current - previous;
  if (Math.abs(difference) < SAME_AMOUNT) {
    return (
      <span className={cn('flex items-center gap-1', DELTA_CLASS.neutral)}>
        <Minus className="size-3.5 shrink-0" aria-hidden />
        <span>Igual {against}</span>
      </span>
    );
  }
  const direction = difference > 0 ? 'up' : 'down';
  const tone = direction === metricDefinition(metric).goodWhen ? 'good' : 'bad';
  const change = relativeChange(current, previous);
  const amount = formatMoney(Math.abs(difference));
  const Icon = DELTA_ICON[direction];
  return (
    <span className={cn('flex items-center gap-1', DELTA_CLASS[tone])}>
      <Icon className="size-3.5 shrink-0" aria-hidden />
      <span>
        {direction === 'up' ? 'Subió' : 'Bajó'} {change === null ? amount : `${formatPercent(Math.abs(change))} (${amount})`} {against}
      </span>
    </span>
  );
}

// Botón de una métrica que se prende o apaga (con su color de línea al lado).
function MetricChip({ label, color, active, onClick, title }: { label: string; color: string; active: boolean; onClick: () => void; title: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      title={title}
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors',
        active ? 'border-foreground/30 bg-muted text-foreground' : 'text-muted-foreground hover:bg-muted/60',
      )}
    >
      <span aria-hidden className={cn('h-0.5 w-3.5 rounded-full', !active && 'opacity-40')} style={{ backgroundColor: color }} />
      {label}
    </button>
  );
}

function ModeButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'rounded-md px-3 py-1 text-xs font-medium transition-colors',
        active ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted',
      )}
    >
      {children}
    </button>
  );
}

// Resumen del último mes del rango: cada métrica elegida con su cambio contra el
// mes anterior y contra el mismo mes del año anterior.
function LastMonthSummary({ months, range, metrics }: { months: GrowthMonth[]; range: MonthRange; metrics: GrowthMetric[] }) {
  const byPeriod = new Map(months.map((month) => [month.period, month]));
  const current = byPeriod.get(range.to);
  if (!current) return null;
  const previous = byPeriod.get(shiftMonth(range.to, -1));
  const lastYear = byPeriod.get(shiftMonth(range.to, -12));

  return (
    <div className="space-y-2" data-testid="growth-summary">
      <p className="text-xs font-medium text-muted-foreground">{formatBucketLong(range.to, 'month')}</p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => {
          const definition = metricDefinition(metric);
          const value = current[metric];
          return (
            <div key={metric} className="rounded-lg border bg-background/60 p-3">
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <span aria-hidden className="h-0.5 w-3.5 rounded-full" style={{ backgroundColor: definition.color }} />
                {definition.label}
              </p>
              <p className="mt-1 text-xl font-semibold tabular-nums text-foreground">{formatMoney(value)}</p>
              <div className="mt-1 space-y-0.5 text-[11px]">
                <Comparison metric={metric} current={value} previous={previous?.[metric]} against="vs. mes anterior" />
                <Comparison metric={metric} current={value} previous={lastYear?.[metric]} against="vs. mismo mes del año anterior" />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// Totales de cada año comparado "a la fecha" (hasta el mes actual), con el
// cambio contra el año anterior en los mismos meses.
function YearsSummary({
  rows,
  years,
  metric,
  colorOf,
}: {
  rows: YearChartRow[];
  years: number[];
  metric: GrowthMetric;
  colorOf: (year: number) => string;
}) {
  const totals = years.map((year) => ({
    year,
    total: rows.reduce((sum, row) => sum + (row[String(year)] ?? 0), 0),
    // Meses con dato del año (el año actual va a medias).
    months: rows.filter((row) => row[String(year)] !== undefined).map((row) => row.month),
  }));
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-5" data-testid="growth-years-summary">
      {totals.map(({ year, total, months }) => {
        const previousYear = year - 1;
        const comparable = rows
          .filter((row) => months.includes(row.month))
          .reduce<number | null>((sum, row) => {
            const value = row[String(previousYear)];
            return value === undefined || sum === null ? null : sum + value;
          }, 0);
        const hasPrevious = years.includes(previousYear) && comparable !== null;
        return (
          <div key={year} className="rounded-lg border bg-background/60 p-3">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span aria-hidden className="h-0.5 w-3.5 rounded-full" style={{ backgroundColor: colorOf(year) }} />
              {year}
              {months.length < 12 && months.length > 0 && ` (ene – ${MONTH_NAMES[months.length - 1]})`}
            </p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-foreground">{formatMoney(total)}</p>
            <p className="mt-1 text-[11px]">
              {hasPrevious ? (
                <Comparison metric={metric} current={total} previous={comparable ?? undefined} against={`vs. ${previousYear} en los mismos meses`} />
              ) : (
                <span className="text-muted-foreground">{metricDefinition(metric).label}</span>
              )}
            </p>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Crecimiento de la empresa (pedido del usuario, 02-dic: "un gráfico de líneas
 * bonito que se vea cómo va creciendo la empresa comparado con el mes anterior
 * y con los años, que se puedan modificar las fechas, que deje claro cómo
 * aumentamos en gastos, entradas, egresos y ganancia neta del mes, que se pueda
 * personalizar bastante y sea grande"). Dos vistas: "Mes a mes" (varias
 * métricas en el rango elegido, con el año anterior punteado) y "Comparar años"
 * (una métrica, un año por línea, de enero a diciembre).
 */
export function GrowthChart({ companyId, businessUnitId }: GrowthChartProps) {
  const currentMonth = todayLocalDateString().slice(0, 7);
  const currentYear = Number(currentMonth.slice(0, 4));

  const [mode, setMode] = useState<GrowthMode>('months');
  const [metrics, setMetrics] = useState<GrowthMetric[]>([...DEFAULT_GROWTH_METRICS]);
  const [preset, setPreset] = useState<GrowthRangePreset>('12m');
  const [customRange, setCustomRange] = useState<DateRange | undefined>(undefined);
  const [showLastYear, setShowLastYear] = useState(true);
  const [yearMetric, setYearMetric] = useState<GrowthMetric>('net_after_igv');
  const [years, setYears] = useState<number[]>([currentYear, currentYear - 1]);

  const customMonths: MonthRange | null =
    customRange?.from && customRange.to
      ? clampRange({ from: toLocalIsoDate(customRange.from).slice(0, 7), to: toLocalIsoDate(customRange.to).slice(0, 7) })
      : null;
  const range: MonthRange = preset === 'custom' ? (customMonths ?? presetRange('12m', currentMonth)) : presetRange(preset, currentMonth);
  const sortedYears = [...years].sort((a, b) => b - a);
  const oldestYear = sortedYears[sortedYears.length - 1] ?? currentYear;
  const newestYear = sortedYears[0] ?? currentYear;

  // "Mes a mes" pide 12 meses más para comparar con el año anterior.
  const { data, isPlaceholderData, isError } = useStatisticsGrowth(
    mode === 'months'
      ? { from: shiftMonth(range.from, -12), to: range.to, companyId, businessUnitId }
      : { from: `${oldestYear}-01`, to: `${newestYear}-12`, companyId, businessUnitId },
  );
  const months = data?.months ?? [];

  const toggleMetric = (metric: GrowthMetric) =>
    setMetrics((current) => {
      if (!current.includes(metric)) return [...current, metric];
      // Siempre queda al menos una.
      return current.length === 1 ? current : current.filter((item) => item !== metric);
    });
  const toggleYear = (year: number) =>
    setYears((current) => {
      if (!current.includes(year)) return [...current, year];
      return current.length === 1 ? current : current.filter((item) => item !== year);
    });
  // Orden fijo de las métricas (el de la lista), elija la persona en el orden que elija.
  const activeMetrics = GROWTH_METRICS.map((metric) => metric.key).filter((key) => metrics.includes(key));

  const monthRows = buildMonthRows(months, range, activeMetrics);
  const yearRows = buildYearRows(months, yearMetric, sortedYears, currentMonth);
  const yearColor = (year: number): string => YEAR_COLORS[Math.min(currentYear - year, YEAR_COLORS.length - 1)] ?? 'var(--viz-series-1)';

  const plottedValues =
    mode === 'months'
      ? monthRows.flatMap((row) =>
          activeMetrics.flatMap((metric) => [row[metric], showLastYear ? row[`${metric}_ly`] : undefined]),
        )
      : yearRows.flatMap((row) => sortedYears.map((year) => row[String(year)]));
  const numbers = plottedValues.filter((value): value is number => typeof value === 'number');
  const scale = niceSignedScale(numbers);
  const isEmpty = Boolean(data) && numbers.every((value) => value === 0);

  const chartConfig: ChartConfig =
    mode === 'months'
      ? Object.fromEntries(activeMetrics.map((metric) => [metric, { label: metricDefinition(metric).label, color: metricDefinition(metric).color }]))
      : Object.fromEntries(sortedYears.map((year) => [String(year), { label: String(year), color: yearColor(year) }]));

  const toolbar = (
    <div className="space-y-3 rounded-lg border bg-muted/30 p-3" data-testid="growth-controls">
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <Label className="text-xs">Ver</Label>
          <div className="flex items-center rounded-lg border bg-card p-0.5" role="group" aria-label="Vista del crecimiento">
            <ModeButton active={mode === 'months'} onClick={() => setMode('months')}>
              Mes a mes
            </ModeButton>
            <ModeButton active={mode === 'years'} onClick={() => setMode('years')}>
              Comparar años
            </ModeButton>
          </div>
        </div>

        {mode === 'months' && (
          <>
            <div className="space-y-1">
              <Label className="text-xs" htmlFor="growth-range">
                Meses
              </Label>
              <Select
                value={preset}
                onValueChange={(next) => {
                  // Radix llama con "" al montar dentro de un formulario: no borra lo elegido.
                  if (!next) return;
                  setPreset(next as GrowthRangePreset);
                }}
              >
                <SelectTrigger id="growth-range" className="w-48 bg-card">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {GROWTH_RANGE_PRESETS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                  <SelectItem value="custom">Elegir fechas…</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {preset === 'custom' && (
              <div className="space-y-1">
                <Label className="text-xs" htmlFor="growth-custom-range">
                  Desde – hasta (máx. {MAX_VISIBLE_MONTHS / 12} años)
                </Label>
                <DateRangePickerField
                  id="growth-custom-range"
                  value={customRange}
                  onChange={setCustomRange}
                  placeholder="Elige el primer y el último mes"
                  fromYear={currentYear - 8}
                  toYear={currentYear}
                  className="w-64 bg-card"
                />
              </div>
            )}
            <label className="flex cursor-pointer items-center gap-2 pb-1.5 text-xs text-foreground">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={showLastYear}
                onChange={(event) => setShowLastYear(event.target.checked)}
              />
              Comparar con el año anterior (línea punteada)
            </label>
          </>
        )}

        {mode === 'years' && (
          <div className="space-y-1">
            <Label className="text-xs" htmlFor="growth-year-metric">
              Qué comparar
            </Label>
            <Select
              value={yearMetric}
              onValueChange={(next) => {
                if (!next) return;
                setYearMetric(next as GrowthMetric);
              }}
            >
              <SelectTrigger id="growth-year-metric" className="w-64 bg-card">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {GROWTH_METRICS.map((metric) => (
                  <SelectItem key={metric.key} value={metric.key}>
                    {metric.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      {mode === 'months' ? (
        <div className="space-y-1">
          <p className="text-xs font-medium text-muted-foreground">Qué ver (elige todas las que quieras)</p>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Métricas de la gráfica">
            {GROWTH_METRICS.map((metric) => (
              <MetricChip
                key={metric.key}
                label={metric.label}
                title={metric.description}
                color={metric.color}
                active={metrics.includes(metric.key)}
                onClick={() => toggleMetric(metric.key)}
              />
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-1">
          <p className="text-xs font-medium text-muted-foreground">Años (hasta {MAX_COMPARED_YEARS})</p>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Años a comparar">
            {Array.from({ length: MAX_COMPARED_YEARS }, (_, index) => currentYear - index).map((year) => (
              <MetricChip
                key={year}
                label={String(year)}
                title={`Mostrar ${year}`}
                color={yearColor(year)}
                active={years.includes(year)}
                onClick={() => toggleYear(year)}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );

  const legend =
    mode === 'months' ? (
      <>
        {activeMetrics.map((metric) => (
          <ChartLegendKey key={metric} mark="line" color={metricDefinition(metric).color} label={metricDefinition(metric).label} />
        ))}
        {showLastYear && <span className="text-muted-foreground">· punteada = mismo mes del año anterior</span>}
      </>
    ) : (
      sortedYears.map((year) => <ChartLegendKey key={year} mark="line" color={yearColor(year)} label={String(year)} />)
    );

  const monthColumns: DataTableColumn<MonthChartRow>[] = [
    { header: 'Mes', cell: (row) => formatBucketLong(row.period, 'month') },
    ...activeMetrics.map((metric) => ({
      header: metricDefinition(metric).label,
      align: 'right' as const,
      cell: (row: MonthChartRow) => formatMoney(row[metric] ?? 0),
    })),
  ];
  const yearColumns: DataTableColumn<YearChartRow>[] = [
    { header: 'Mes', cell: (row) => MONTH_LONG_NAMES[row.month - 1] ?? '' },
    ...sortedYears.map((year) => ({
      header: String(year),
      align: 'right' as const,
      cell: (row: YearChartRow) => {
        const value = row[String(year)];
        return value === undefined ? '—' : formatMoney(value);
      },
    })),
  ];

  return (
    <ChartCard
      title="Crecimiento de la empresa"
      description={
        mode === 'months'
          ? 'Mes a mes: lo que entró, lo que salió y lo que quedó, con los mismos números de Caja'
          : `${metricDefinition(yearMetric).label} de cada año, mes por mes`
      }
      testId="chart-growth"
      className={cn('transition-opacity', isPlaceholderData && 'opacity-60')}
      isEmpty={isEmpty || isError}
      emptyText={isError ? 'No se pudo cargar el crecimiento' : 'Sin movimientos en estos meses'}
      toolbar={
        <>
          {toolbar}
          {data && !isEmpty && mode === 'months' && <LastMonthSummary months={months} range={range} metrics={activeMetrics} />}
          {data && !isEmpty && mode === 'years' && <YearsSummary rows={yearRows} years={sortedYears} metric={yearMetric} colorOf={yearColor} />}
        </>
      }
      legend={legend}
      table={
        mode === 'months' ? (
          <DataTable<MonthChartRow> columns={monthColumns} rows={monthRows} rowKey={(row) => row.period} emptyIcon={TrendingUp} emptyTitle="Sin meses" />
        ) : (
          <DataTable<YearChartRow> columns={yearColumns} rows={yearRows} rowKey={(row) => row.month} emptyIcon={TrendingUp} emptyTitle="Sin meses" />
        )
      }
    >
      <ChartContainer config={chartConfig} className="aspect-auto h-[360px] w-full sm:h-[460px]">
        <LineChart<MonthChartRow | YearChartRow>
          data={mode === 'months' ? monthRows : yearRows}
          margin={{ top: 12, right: 16, bottom: 4, left: 4 }}
        >
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis
            dataKey={mode === 'months' ? 'period' : 'month'}
            tickLine={false}
            axisLine={{ stroke: 'var(--border)' }}
            minTickGap={12}
            // Comparar años: los 12 meses siempre se nombran.
            interval={mode === 'years' ? 0 : 'preserveStartEnd'}
            tickFormatter={(value: string | number) =>
              mode === 'months' ? formatBucketShort(String(value), 'month') : (MONTH_NAMES[Number(value) - 1] ?? '')
            }
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={72}
            domain={[scale.min, scale.max]}
            ticks={scale.ticks}
            tickFormatter={(value: number) => formatMoneyCompact(value)}
          />
          {scale.min < 0 && <ReferenceLine y={0} stroke="var(--muted-foreground)" strokeOpacity={0.6} />}
          <ChartTooltip
            cursor={{ stroke: 'var(--muted-foreground)', strokeWidth: 1, strokeDasharray: '3 3' }}
            content={({ active, label }) => {
              if (!active) return null;
              if (mode === 'months') {
                const row = monthRows.find((item) => item.period === label);
                return row ? <MonthTooltip row={row} months={months} metrics={activeMetrics} showLastYear={showLastYear} /> : null;
              }
              const row = yearRows.find((item) => item.month === label);
              return row ? <YearTooltip row={row} years={sortedYears} colorOf={yearColor} /> : null;
            }}
          />
          {mode === 'months' &&
            showLastYear &&
            activeMetrics.map((metric) => (
              <Line
                key={`${metric}_ly`}
                dataKey={`${metric}_ly`}
                stroke={metricDefinition(metric).color}
                strokeWidth={1.5}
                strokeDasharray="5 4"
                strokeOpacity={0.55}
                dot={false}
                activeDot={false}
                isAnimationActive={false}
              />
            ))}
          {mode === 'months' &&
            activeMetrics.map((metric) => (
              <Line
                key={metric}
                dataKey={metric}
                stroke={metricDefinition(metric).color}
                strokeWidth={2.5}
                animationDuration={600}
                dot={monthRows.length <= 24 ? { r: 3.5, strokeWidth: 0, fill: metricDefinition(metric).color } : false}
                activeDot={{ r: 6, strokeWidth: 2, stroke: 'var(--card)' }}
              />
            ))}
          {mode === 'years' &&
            sortedYears.map((year) => (
              <Line
                key={year}
                dataKey={String(year)}
                stroke={yearColor(year)}
                strokeWidth={year === newestYear ? 3 : 2}
                animationDuration={600}
                dot={{ r: 3.5, strokeWidth: 0, fill: yearColor(year) }}
                activeDot={{ r: 6, strokeWidth: 2, stroke: 'var(--card)' }}
                connectNulls={false}
              />
            ))}
        </LineChart>
      </ChartContainer>
    </ChartCard>
  );
}

// Tooltip de "mes a mes": cada métrica con su valor y cuánto cambió contra el
// mes anterior y contra el mismo mes del año anterior.
function MonthTooltip({
  row,
  months,
  metrics,
  showLastYear,
}: {
  row: MonthChartRow;
  months: GrowthMonth[];
  metrics: GrowthMetric[];
  showLastYear: boolean;
}) {
  const previous = months.find((month) => month.period === shiftMonth(row.period, -1));
  return (
    <div className="grid min-w-64 gap-2 rounded-lg border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-lg">
      <p className="font-medium text-muted-foreground">{formatBucketLong(row.period, 'month')}</p>
      {metrics.map((metric) => {
        const value = row[metric] ?? 0;
        const lastYear = row[`${metric}_ly`];
        const definition = metricDefinition(metric);
        return (
          <div key={metric} className="space-y-0.5">
            <div className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <span aria-hidden className="h-0.5 w-3 shrink-0 rounded-full" style={{ backgroundColor: definition.color }} />
                {definition.label}
              </span>
              <span className="font-semibold text-foreground tabular-nums">{formatMoney(value)}</span>
            </div>
            <div className="pl-4 text-[11px]">
              <Comparison metric={metric} current={value} previous={previous?.[metric]} against="vs. mes anterior" />
              {showLastYear && lastYear !== undefined && (
                <span className="block text-muted-foreground">
                  Año anterior: {formatMoney(lastYear)}
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function YearTooltip({ row, years, colorOf }: { row: YearChartRow; years: number[]; colorOf: (year: number) => string }) {
  return (
    <div className="grid min-w-48 gap-1.5 rounded-lg border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-lg">
      <p className="font-medium text-muted-foreground">{MONTH_LONG_NAMES[row.month - 1]}</p>
      {years.map((year) => {
        const value = row[String(year)];
        return (
          <div key={year} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span aria-hidden className="h-0.5 w-3 shrink-0 rounded-full" style={{ backgroundColor: colorOf(year) }} />
              {year}
            </span>
            <span className="font-semibold text-foreground tabular-nums">{value === undefined ? '—' : formatMoney(value)}</span>
          </div>
        );
      })}
    </div>
  );
}
