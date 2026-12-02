import { AlarmClock, LayoutGrid, List, Wallet, type LucideIcon } from 'lucide-react';
import { useState } from 'react';

import { TONE_BAR, TONE_CHIP, TONE_TEXT, type Tone } from '@/lib/tones';
import { PageHeader } from '@/presentation/components/shared/PageHeader';

import { QuotationDetailDialog } from '@/modules/quotations/components/QuotationDetailDialog';
import { QuotationPdfPreviewDialog } from '@/modules/quotations/components/QuotationPdfPreviewDialog';
import { QuotationsByStatus, type QuotationQuickActionTab } from '@/modules/quotations/components/QuotationsByStatus';
import { QuotationsKanbanBoard } from '@/modules/quotations/components/QuotationsKanbanBoard';
import { useQuotations } from '@/modules/quotations/hooks/useQuotations';
import { MyPurchaseOrdersWidget } from '@/modules/purchaseOrders/components/MyPurchaseOrdersWidget';
import type { Quotation } from '@/modules/quotations/types/quotation.types';
import { RECEIVABLE_STATUSES } from '@/modules/receivables/types/receivable.types';
import { Skeleton } from '@/presentation/components/shared/ui/skeleton';
import { useAccess, usePermission, usePermissionButton } from '@/presentation/hooks/shared/useAccess';
import { cn } from '@/lib/utils';
import { AUTO_REFRESH_MS } from '@/lib/autoRefresh';
import { useClients } from '@/modules/clients/hooks/useClients';
import { useBusinessUnits } from '@/modules/platform/hooks/useBusinessUnits';
import { DateRangeFilter, type DateRangeValue } from '@/presentation/components/shared/DateRangeFilter';
import { FiltersBar } from '@/presentation/components/shared/FiltersBar';
import { FilterSelect } from '@/presentation/components/shared/FilterSelect';
import { formatSolesPlain, moneyUnit } from '@/lib/money';

interface DashboardKpi {
  label: string;
  value: number;
  note: string;
  tone: Tone;
  icon: LucideIcon;
  testId: string;
}

// Las dos cifras de arriba del panel: lo que te deben (azul) y lo vencido (rojo).
const DASHBOARD_KPIS = (receivable: number, receivableCount: number, expired: number, expiredCount: number): DashboardKpi[] => [
  { label: 'Total por cobrar', value: receivable, note: `${receivableCount} cotizaciones con saldo`, tone: 'blue', icon: Wallet, testId: 'dashboard-receivable' },
  { label: 'Vencido', value: expired, note: `${expiredCount} sin respuesta`, tone: 'red', icon: AlarmClock, testId: 'dashboard-expired' },
];

type ViewMode = 'list' | 'board';
type TabKey = 'todas' | 'accion' | 'cobrar' | 'produccion';

const TABS: { key: TabKey; label: string }[] = [
  { key: 'todas', label: 'Todas' },
  { key: 'accion', label: 'Requieren acción' },
  { key: 'cobrar', label: 'Por cobrar' },
  { key: 'produccion', label: 'Producción' },
];

function matchesTab(quotation: Quotation, tab: TabKey): boolean {
  const balance = Number(quotation.total) - Number(quotation.total_paid);
  if (tab === 'accion') return ['pending', 'design_pending', 'expired'].includes(quotation.status);
  // Mismo criterio que la pantalla "Por cobrar": aceptadas en adelante y con
  // saldo. Una cotización pendiente todavía no es una deuda.
  // La unidad más chica de la empresa (S/ 0.01, o S/ 0.0001 con 4 decimales).
  if (tab === 'cobrar') return balance >= moneyUnit() && RECEIVABLE_STATUSES.includes(quotation.status);
  if (tab === 'produccion') return ['design_pending', 'in_process', 'ready'].includes(quotation.status);
  return true;
}

// "Panel principal": la pantalla de inicio que ve cualquier rol no-superadmin
// con sus propias cotizaciones agrupadas por estado — mismo componente que
// usa la página de Cotizaciones (CLAUDE.md sección 7 - reuso de componentes).
// Los KPIs mostrados son solo los calculables con datos reales hoy (no hay
// módulo de Finanzas todavía) — el spec de diseño Vanys pide 7 KPIs, de los
// cuales 5 dependen de Ingresos/Egresos, aún sin construir.
export function DashboardPage() {
  const [tab, setTab] = useState<TabKey>('todas');
  const [view, setView] = useState<ViewMode>('list');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [previewId, setPreviewId] = useState<number | null>(null);
  const [initialTab, setInitialTab] = useState<QuotationQuickActionTab | 'products'>('products');
  const { data: access } = useAccess();
  const canSeeQuotations = usePermission('cotizacion');
  const canChangeStatus = usePermissionButton('cotizacion.changeStatus.button');

  // Filtros (pedido explícito del usuario): los mismos que en Cotizaciones y
  // con el mismo criterio para la tienda (a un Gestor el backend ya lo limita
  // a la suya). Aplican a la lista, al tablero y a los totales de arriba.
  const [clientFilter, setClientFilter] = useState<string | undefined>(undefined);
  const [businessUnitFilter, setBusinessUnitFilter] = useState<string | undefined>(undefined);
  const [dateRange, setDateRange] = useState<DateRangeValue>({});
  const canFilterByStore = !access?.isSystem && Boolean(access?.modules.includes('platform'));
  const { data: businessUnits } = useBusinessUnits({ page: 1, limit: 100 }, { enabled: canFilterByStore && canSeeQuotations });
  const { data: clients } = useClients({ page: 1, limit: 100 }, { enabled: canSeeQuotations });
  const filters = {
    clientId: clientFilter ? Number(clientFilter) : undefined,
    businessUnitId: businessUnitFilter ? Number(businessUnitFilter) : undefined,
    dateFrom: dateRange.dateFrom,
    dateTo: dateRange.dateTo,
  };
  const hasActiveFilters = Boolean(clientFilter || businessUnitFilter || dateRange.dateFrom || dateRange.dateTo);

  // Las 100 que cambiaron de estado más recientemente, igual que Cotizaciones:
  // una cotización recién pasada a Pendiente sale arriba de su grupo. Se
  // recarga sola cada 10 minutos (pedido explícito del usuario).
  const { data, isLoading } = useQuotations(
    { ...filters, page: 1, limit: 100, orderBy: 'status_changed_at', orderDir: 'desc' },
    { enabled: canSeeQuotations, refetchInterval: AUTO_REFRESH_MS },
  );

  const quotations = data?.data ?? [];
  const filtered = quotations.filter((quotation) => matchesTab(quotation, tab));

  // Los totales salen del resumen que calcula el backend sobre TODAS las
  // cotizaciones (no solo las 100 cargadas acá), con el mismo criterio que
  // "Por cobrar" y "Estadísticas". Antes se sumaban en el navegador e incluían
  // las pendientes, así que el Panel mostraba otra cifra (bug reportado).
  const totalPorCobrar = data?.summary.receivable_balance ?? 0;
  const conSaldoCount = data?.summary.receivable_count ?? 0;
  const vencido = data?.summary.expired_balance ?? 0;
  const vencidoCount = data?.summary.expired_count ?? 0;

  // Con céntimos: la misma cifra exacta que muestra "Por cobrar".
  const money = (n: number) =>
    formatSolesPlain(n);

  if (!canSeeQuotations) {
    return (
      <div className="space-y-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Panel principal</h1>
          <p className="text-sm text-muted-foreground">
            Bienvenido{access?.isSystem ? '' : ''} — tu rol no tiene acceso al módulo de cotizaciones.
          </p>
        </div>
        <MyPurchaseOrdersWidget refetchInterval={AUTO_REFRESH_MS} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Panel principal"
        description="De un vistazo: qué cotizaciones requieren acción"
        action={
        <div className="flex items-center rounded-lg border bg-card p-0.5">
          <button
            type="button"
            onClick={() => setView('list')}
            className={cn(
              'flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors',
              view === 'list' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted',
            )}
          >
            <List className="size-3.5" /> Lista
          </button>
          <button
            type="button"
            onClick={() => setView('board')}
            className={cn(
              'flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors',
              view === 'board' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted',
            )}
          >
            <LayoutGrid className="size-3.5" /> Tablero
          </button>
        </div>
        }
      />

      {/* Colores de la paleta (tonos), no a mano (27-nov, "colores vivos"). */}
      <div className="stagger-children grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {DASHBOARD_KPIS(totalPorCobrar, conSaldoCount, vencido, vencidoCount).map((kpi) => (
          <div
            key={kpi.label}
            className={cn(
              "relative flex flex-col gap-1.5 overflow-hidden rounded-xl border bg-card p-4 shadow-sm before:absolute before:inset-x-0 before:top-0 before:h-1 before:content-['']",
              TONE_BAR[kpi.tone],
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-semibold tracking-wide text-muted-foreground uppercase">{kpi.label}</span>
              <span aria-hidden className={cn('flex size-8 items-center justify-center rounded-lg', TONE_CHIP[kpi.tone])}>
                <kpi.icon className="size-4" />
              </span>
            </div>
            <div className={cn('font-mono-nums text-2xl font-semibold', TONE_TEXT[kpi.tone])} data-testid={kpi.testId}>
              {isLoading ? <Skeleton className="h-7 w-28" /> : money(kpi.value)}
            </div>
            <span className="text-[10.5px] font-semibold text-muted-foreground">{kpi.note}</span>
          </div>
        ))}
      </div>

      <MyPurchaseOrdersWidget refetchInterval={AUTO_REFRESH_MS} />

      <FiltersBar
        hasActiveFilters={hasActiveFilters}
        onClear={() => {
          setClientFilter(undefined);
          setBusinessUnitFilter(undefined);
          setDateRange({});
        }}
      >
        <FilterSelect
          aria-label="Cliente"
          allLabel="Todos los clientes"
          className="w-56"
          value={clientFilter}
          onChange={setClientFilter}
          options={(clients?.data ?? []).map((client) => ({ value: String(client.id), label: client.name }))}
        />
        {canFilterByStore && (
          <FilterSelect
            aria-label="Tienda"
            allLabel="Todas las tiendas"
            value={businessUnitFilter}
            onChange={setBusinessUnitFilter}
            options={(businessUnits?.data ?? []).map((unit) => ({ value: String(unit.id), label: unit.business_code }))}
          />
        )}
        <DateRangeFilter placeholder="Fecha de emisión" value={dateRange} onChange={setDateRange} />
      </FiltersBar>

      {view === 'list' && (
        // Celular: las pestañas no entran; se deslizan de lado sin partirse.
        <nav className="scrollbar-thin flex gap-1 overflow-x-auto border-b">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={cn(
                'flex shrink-0 items-center gap-1.5 px-2.5 pb-2.5 text-[12.5px] font-medium whitespace-nowrap text-muted-foreground transition-colors',
                tab === t.key && 'font-bold text-foreground shadow-[inset_0_-2px_0_var(--primary)]',
              )}
            >
              {t.label}
              <span
                className={cn(
                  'rounded-md px-1.5 py-0.5 font-mono-nums text-[10px] font-semibold',
                  tab === t.key ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground',
                )}
              >
                {quotations.filter((q) => matchesTab(q, t.key)).length}
              </span>
            </button>
          ))}
        </nav>
      )}

      {view === 'board' ? (
        // El tablero carga sus propias columnas, con sus totales reales.
        <QuotationsKanbanBoard
          filters={filters}
          onSelect={setSelectedId}
          canChangeStatus={canChangeStatus}
          refetchInterval={AUTO_REFRESH_MS}
        />
      ) : isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : (
        <QuotationsByStatus
          quotations={filtered}
          onSelect={(id) => {
            setInitialTab('products');
            setSelectedId(id);
          }}
          onQuickAction={(id, quickTab) => {
            setInitialTab(quickTab);
            setSelectedId(id);
          }}
          onPreviewPdf={setPreviewId}
        />
      )}

      <QuotationDetailDialog quotationId={selectedId} initialTab={initialTab} onClose={() => setSelectedId(null)} />
      <QuotationPdfPreviewDialog quotationId={previewId} onClose={() => setPreviewId(null)} />
    </div>
  );
}
