import { Eye, FileText, FileX, ListChecks, RefreshCw, Search, Upload } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';

import type { ApiClientError } from '@/config/api.types';
import { InvoiceFileDialog } from '@/modules/invoices/components/InvoiceFileDialog';
import { InvoicePurchasesDialog } from '@/modules/invoices/components/InvoicePurchasesDialog';
import { PendingPurchasesTab } from '@/modules/invoices/components/PendingPurchasesTab';
import { UploadInvoiceDialog } from '@/modules/invoices/components/UploadInvoiceDialog';
import { generalExpenseOrigin } from '@/modules/invoices/utils/generalExpense';
import { useInvoices, useMarkInvoiceNotObtained, useRetryInvoiceDrive } from '@/modules/invoices/hooks/useInvoices';
import { ConfirmDialog } from '@/presentation/components/shared/ConfirmDialog';
import {
  DRIVE_STATUS_LABEL,
  INVOICE_TYPE_LABEL,
  type Invoice,
  type InvoiceDriveStatus,
  type InvoiceType,
} from '@/modules/invoices/types/invoice.types';
import { useCompanies } from '@/modules/platform/hooks/useCompanies';
import { formatMoney } from '@/modules/moneyCorrections/utils/correctionChanges';
import { DataTable } from '@/presentation/components/shared/DataTable';
import { DateRangeFilter, type DateRangeValue } from '@/presentation/components/shared/DateRangeFilter';
import { FilterSelect } from '@/presentation/components/shared/FilterSelect';
import { FiltersBar } from '@/presentation/components/shared/FiltersBar';
import { PageHeader } from '@/presentation/components/shared/PageHeader';
import { Pagination } from '@/presentation/components/shared/Pagination';
import { Badge } from '@/presentation/components/shared/ui/badge';
import { Button } from '@/presentation/components/shared/ui/button';
import { Input } from '@/presentation/components/shared/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/presentation/components/shared/ui/tabs';
import { useAccess, usePermissionButton } from '@/presentation/hooks/shared/useAccess';
import { formatDate } from '@/lib/dateUtils';
import { ExportExcelButton } from '@/presentation/components/shared/ExportExcelButton';
import { exportInvoices } from '@/modules/invoices/api/invoices.api';
import { todayLocalDateString } from '@/lib/dateUtils';
import type { InvoiceListParams } from '@/modules/invoices/types/invoice.types';

type TypeTab = 'all' | InvoiceType;
// Pestañas principales: las facturas, o la bandeja de compras sin factura (Sprint 2, ítem 3).
type ViewTab = 'invoices' | 'pending-purchases';

const DRIVE_BADGE: Record<InvoiceDriveStatus, 'muted' | 'warning' | 'success' | 'destructive'> = {
  none: 'muted',
  pending: 'warning',
  copied: 'success',
  failed: 'destructive',
};

const sizeLabel = (bytes: number | null) => (bytes === null ? '' : `${Math.max(1, Math.round(bytes / 1024))} KB`);

// Facturas emitidas (al cerrar una cotización) y de compras (al registrar una
// compra de una orden de compra), con la lista de las que "faltan subir" —
// pedido explícito del usuario: tener todas las facturas mapeadas.
export function InvoicesPage() {
  const [view, setView] = useState<ViewTab>('invoices');
  // Factura de compra abierta para ver/editar sus compras y datos (se lee de la
  // lista, así se actualiza sola después de quitar o agregar compras).
  const [managingId, setManagingId] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [typeTab, setTypeTab] = useState<TypeTab>('all');
  const [onlyPending, setOnlyPending] = useState(false);
  const [driveFilter, setDriveFilter] = useState<string | undefined>(undefined);
  const [companyFilter, setCompanyFilter] = useState<string | undefined>(undefined);
  // ?search= llega desde la fila de un gasto general (Caja o Deudas a personal, 30-nov).
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState(() => searchParams.get('search') ?? '');
  const [dateRange, setDateRange] = useState<DateRangeValue>({});
  const [uploading, setUploading] = useState<Invoice | null>(null);
  // Factura abierta en el visor (modal).
  const [viewing, setViewing] = useState<Invoice | null>(null);

  const { data: access } = useAccess();
  const isSystem = access?.isSystem ?? false;
  const { data: companies } = useCompanies({ page: 1, limit: 100 }, { enabled: isSystem });
  const canUpload = usePermissionButton('invoice.file.upload.button');
  const canView = usePermissionButton('invoice.file.view.button');
  const canRetry = usePermissionButton('invoice.drive.retry.button');
  const canLink = usePermissionButton('invoice.link.button');
  const canRemovePurchase = usePermissionButton('invoice.removePurchase.button');
  const canEditDetails = usePermissionButton('invoice.details.button');
  const canManagePurchases = canLink || canRemovePurchase || canEditDetails;
  // "No se consiguió la factura" (pedido del usuario, 29-nov).
  const canMarkNotObtained = usePermissionButton('invoice.notObtained.button');
  const [notObtained, setNotObtained] = useState<Invoice | null>(null);
  const { mutate: markNotObtained } = useMarkInvoiceNotObtained();

  const listParams: InvoiceListParams = {
    page,
    limit: pageSize,
    type: typeTab === 'all' ? undefined : typeTab,
    file: onlyPending ? 'pending' : undefined,
    drive: driveFilter as InvoiceDriveStatus | undefined,
    companyId: companyFilter ? Number(companyFilter) : undefined,
    search: search.trim() || undefined,
    dateFrom: dateRange.dateFrom,
    dateTo: dateRange.dateTo,
  };
  const { data, isLoading } = useInvoices(listParams);
  const canExport = usePermissionButton('invoice.export.button');
  const { mutate: retryDrive, isPending: isRetrying } = useRetryInvoiceDrive();

  const withPageReset = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value);
    setPage(1);
  };
  const hasActiveFilters = Boolean(onlyPending || driveFilter || companyFilter || search || dateRange.dateFrom || dateRange.dateTo);
  const clearFilters = () => {
    setOnlyPending(false);
    setDriveFilter(undefined);
    setCompanyFilter(undefined);
    setSearch('');
    setDateRange({});
    setPage(1);
  };

  const showError = (error: unknown) => toast.error((error as ApiClientError).message);
  const pendingCount = data?.summary.pending_count ?? 0;
  const failedCount = data?.summary.drive_failed_count ?? 0;
  const pendingPurchasesCount = data?.summary.pending_purchases_count ?? 0;
  const managing = (data?.data ?? []).find((row) => row.id === managingId) ?? null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Facturas"
        description="Facturas emitidas a clientes y facturas de las compras"
        action={
          canExport && (
            <ExportExcelButton onExport={() => exportInvoices(listParams)} fileName={`facturas-${todayLocalDateString()}.xlsx`} />
          )
        }
      />

      {canLink && (
        <Tabs value={view} onValueChange={(value) => setView(value as ViewTab)}>
          <TabsList>
            <TabsTrigger value="invoices">Facturas</TabsTrigger>
            <TabsTrigger value="pending-purchases" data-testid="pending-purchases-tab">
              Compras sin factura
              {pendingPurchasesCount > 0 && <Badge variant="warning">{pendingPurchasesCount}</Badge>}
            </TabsTrigger>
          </TabsList>
        </Tabs>
      )}

      {view === 'pending-purchases' ? (
        <PendingPurchasesTab companyId={companyFilter ? Number(companyFilter) : undefined} />
      ) : (
      <>
      <div className="flex flex-wrap items-center gap-3">
        <Tabs value={typeTab} onValueChange={(value) => withPageReset(setTypeTab)(value as TypeTab)}>
          <TabsList>
            <TabsTrigger value="all">Todas</TabsTrigger>
            <TabsTrigger value="issued">Emitidas</TabsTrigger>
            <TabsTrigger value="purchase">Compras</TabsTrigger>
          </TabsList>
        </Tabs>
        <Button
          type="button"
          size="sm"
          variant={onlyPending ? 'default' : 'outline'}
          onClick={() => withPageReset(setOnlyPending)(!onlyPending)}
          data-testid="invoices-pending-toggle"
        >
          <Upload className="size-4" />
          Faltan subir ({pendingCount})
        </Button>
        {failedCount > 0 && (
          <Button type="button" size="sm" variant="ghost" onClick={() => withPageReset(setDriveFilter)('failed')}>
            <Badge variant="destructive">{failedCount}</Badge>
            no se copiaron a Drive
          </Button>
        )}
      </div>

      <FiltersBar hasActiveFilters={hasActiveFilters} onClear={clearFilters}>
        <div className="relative">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar número, proveedor, cotización o producto..."
            className="h-9 w-72 pl-9"
            value={search}
            onChange={(event) => withPageReset(setSearch)(event.target.value)}
          />
        </div>
        {isSystem && (
          <FilterSelect
            aria-label="Empresa"
            allLabel="Todas las empresas"
            value={companyFilter}
            onChange={withPageReset(setCompanyFilter)}
            options={(companies?.data ?? []).map((row) => ({ value: String(row.id), label: row.business_name }))}
          />
        )}
        <FilterSelect
          aria-label="Copia en Drive"
          allLabel="Drive: todas"
          value={driveFilter}
          onChange={withPageReset(setDriveFilter)}
          options={(['copied', 'pending', 'failed', 'none'] as const).map((status) => ({ value: status, label: `Drive: ${DRIVE_STATUS_LABEL[status]}` }))}
        />
        <DateRangeFilter placeholder="Fecha de registro" value={dateRange} onChange={withPageReset(setDateRange)} />
      </FiltersBar>

      <DataTable<Invoice>
        columns={[
          {
            header: 'Fecha',
            cell: (row) => (
              <span>
                {formatDate(row.created_at.date)}
                <span className="block text-[10px] text-muted-foreground">{row.created_by_name ?? ''}</span>
              </span>
            ),
          },
          { header: 'Tipo', cell: (row) => <Badge variant={row.type === 'issued' ? 'default' : 'secondary'}>{INVOICE_TYPE_LABEL[row.type]}</Badge> },
          {
            header: 'Origen',
            cell: (row) => (
              <span>
                {row.general_expense ? (
                  // Factura de un gasto general (30-nov): no es de ninguna cotización.
                  <span className="flex flex-wrap items-center gap-1" data-testid={`invoice-general-${row.id}`}>
                    Gasto general
                    {row.general_expense.cancelled && <Badge variant="muted">Gasto anulado</Badge>}
                    {!row.counts_for_igv && <Badge variant="muted">No cuenta para el IGV</Badge>}
                    <span className="block w-full text-[10px] text-muted-foreground">
                      {generalExpenseOrigin(row.general_expense)} · {formatMoney(row.general_expense.amount)}
                    </span>
                  </span>
                ) : (
                  row.quotation_codes.join(', ')
                )}
                <span className="block max-w-64 truncate text-[10px] text-muted-foreground" title={row.description}>
                  {row.description}
                </span>
                {(row.series_number || row.supplier_name) && (
                  <span className="block text-[10px] text-muted-foreground">
                    {[row.series_number, row.supplier_name].filter(Boolean).join(' · ')}
                  </span>
                )}
                {/* Una factura puede cubrir varios productos: el detalle está en el visor. */}
                {row.purchases.length > 1 && (
                  <span className="block text-[10px] text-muted-foreground" data-testid={`invoice-products-${row.id}`}>
                    {row.purchases.length} productos · {formatMoney(row.purchases_total)}
                  </span>
                )}
              </span>
            ),
          },
          ...(isSystem ? [{ header: 'Empresa', cell: (row: Invoice) => row.company_name ?? '—' }] : []),
          {
            header: 'Archivo',
            cell: (row) =>
              row.has_file ? (
                <span className="text-xs">
                  <Badge variant="success">Subida</Badge>
                  <span className="mt-1 block text-[10px] text-muted-foreground">
                    {formatDate(row.file_uploaded_at?.date)} · {sizeLabel(row.size_bytes)}
                  </span>
                </span>
              ) : (
                <Badge variant="warning">Falta subir</Badge>
              ),
          },
          {
            header: 'Drive',
            cell: (row) => (
              <span title={row.drive_error ?? undefined}>
                <Badge variant={DRIVE_BADGE[row.drive_status]}>{DRIVE_STATUS_LABEL[row.drive_status]}</Badge>
              </span>
            ),
          },
          {
            header: '',
            align: 'right',
            cell: (row) => (
              <div className="flex justify-end gap-1">
                {canManagePurchases && row.type === 'purchase' && (
                  <button
                    type="button"
                    title="Compras y datos de la factura"
                    onClick={() => setManagingId(row.id)}
                    className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary"
                    data-testid={`invoice-manage-${row.id}`}
                  >
                    <ListChecks className="size-3.5" />
                  </button>
                )}
                {canView && row.has_file && (
                  <button
                    type="button"
                    title="Ver factura"
                    onClick={() => setViewing(row)}
                    className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary"
                  >
                    <Eye className="size-3.5" />
                  </button>
                )}
                {/* Factura de compra sin archivo que nunca se consiguió (29-nov): se quita y deja de contar para el IGV. */}
                {canMarkNotObtained && row.type === 'purchase' && !row.has_file && (
                  <button
                    type="button"
                    title="No se consiguió la factura"
                    onClick={() => setNotObtained(row)}
                    className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                    data-testid={`invoice-not-obtained-${row.id}`}
                  >
                    <FileX className="size-3.5" />
                  </button>
                )}
                {canUpload && (
                  <button
                    type="button"
                    title={row.has_file ? 'Reemplazar archivo' : 'Subir factura'}
                    onClick={() => setUploading(row)}
                    className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary"
                    data-testid={`invoice-upload-${row.id}`}
                  >
                    <Upload className="size-3.5" />
                  </button>
                )}
                {canRetry && row.drive_status === 'failed' && (
                  <button
                    type="button"
                    title="Reintentar copia a Drive"
                    disabled={isRetrying}
                    onClick={() =>
                      retryDrive(row.id, {
                        onSuccess: () => toast.success('Copia a Drive reintentada'),
                        onError: showError,
                      })
                    }
                    className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary"
                  >
                    <RefreshCw className="size-3.5" />
                  </button>
                )}
              </div>
            ),
          },
        ]}
        rows={data?.data ?? []}
        rowKey={(row) => row.id}
        isLoading={isLoading}
        emptyIcon={FileText}
        emptyTitle={onlyPending ? 'No faltan facturas por subir' : 'No se encontraron facturas'}
      />

      {data && (
        <Pagination
          result={{ page: data.meta.page, pageSize: data.meta.limit, totalCount: data.meta.total }}
          onPageChange={setPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
        />
      )}

      </>
      )}

      <UploadInvoiceDialog invoice={uploading} onClose={() => setUploading(null)} />
      <InvoicePurchasesDialog invoice={managing} onClose={() => setManagingId(null)} />
      <ConfirmDialog
        open={notObtained !== null}
        onOpenChange={(open) => !open && setNotObtained(null)}
        title="¿No se consiguió la factura?"
        description={
          notObtained
            ? notObtained.general_expense
              ? `${notObtained.series_number ? `La factura ${notObtained.series_number}` : `La factura #${notObtained.id}`} se quita: el gasto queda sin factura y ya no se toma en cuenta para el IGV del mes.`
              : `${notObtained.series_number ? `La factura ${notObtained.series_number}` : `La factura #${notObtained.id}`} se quita: sus compras quedan sin factura y ya no se toman en cuenta para el IGV del mes. Queda anotado en el historial de la cotización.`
            : ''
        }
        confirmLabel="Sí, no se consiguió"
        variant="destructive"
        onConfirm={() => {
          if (!notObtained) return;
          markNotObtained(notObtained.id, {
            onSuccess: () => {
              toast.success('Listo: la factura se quitó y sus compras ya no cuentan para el IGV');
              setNotObtained(null);
            },
            onError: (error) => toast.error((error as ApiClientError).message ?? 'No se pudo guardar'),
          });
        }}
      />
      <InvoiceFileDialog invoice={viewing} onClose={() => setViewing(null)} />
    </div>
  );
}
