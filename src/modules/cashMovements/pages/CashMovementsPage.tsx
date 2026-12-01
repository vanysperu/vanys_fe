import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import {
  ArrowDownCircle,
  ArrowLeftRight,
  ArrowUpCircle,
  Ban,
  Check,
  Lock,
  Pencil,
  Plus,
  Scale,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';

import { useAdjustmentReason } from '@/modules/cashClosings/hooks/useAdjustmentReason';
import { useCashPeriodStatus } from '@/modules/cashClosings/hooks/useCashClosings';
import { useCanAdjustClosedPeriods } from '@/modules/cashClosings/hooks/useClosedPeriodGuard';
import { formatPeriodEs, lockedDatesExcept } from '@/modules/cashClosings/utils/period';
import { CashBalancesPanel } from '@/modules/cashMovements/components/CashBalancesPanel';
import { MonthSummaryCard } from '@/modules/cashMovements/components/MonthSummaryCard';
import { AdjustmentEntryDescription, PeriodLockIcon } from '@/modules/cashMovements/components/CashEntryParts';
import {
  adjustmentCategoryText,
  isMovementSourceRow,
  isLoanCapitalRow,
  isTransferRow,
  netAmountOf,
  type CashMovementSourceRow,
  type CashTransferRow,
} from '@/modules/cashMovements/utils/cashEntry';
import { CompanyStoreFields } from '@/modules/platform/components/CompanyStoreFields';
import { CreateCashTransferDialog } from '@/modules/cashMovements/components/CreateCashTransferDialog';
import { EditCashMovementDialog } from '@/modules/cashMovements/components/EditCashMovementDialog';
import { EditCashTransferDialog } from '@/modules/cashMovements/components/EditCashTransferDialog';
import { CorrectedBadge } from '@/modules/moneyCorrections/components/CorrectedBadge';
import { CorrectionHistoryDialog } from '@/modules/moneyCorrections/components/CorrectionHistoryDialog';
import { moneyCorrectionsKeys } from '@/modules/moneyCorrections/hooks/moneyCorrections.keys';
import { CorrectPaymentDialog } from '@/modules/payments/components/CorrectPaymentDialog';
import { CorrectManualDebtDialog } from '@/modules/employeeDebts/components/CorrectManualDebtDialog';
import { CorrectReimbursementDialog } from '@/modules/employeeDebts/components/CorrectReimbursementDialog';
import { CreateManualDebtDialog } from '@/modules/employeeDebts/components/CreateManualDebtDialog';
import { CorrectPurchaseDialog } from '@/modules/purchaseOrders/components/CorrectPurchaseDialog';
import { usePurchaseAnnulment } from '@/modules/purchaseOrders/hooks/usePurchaseAnnulment';
import { CorrectQuotationExpenseDialog } from '@/modules/quotations/components/CorrectQuotationExpenseDialog';
import { ExpenseInvoiceButton } from '@/modules/invoices/components/ExpenseInvoiceButton';
import { GeneralExpenseInvoiceDialog, type GeneralExpenseTarget } from '@/modules/invoices/components/GeneralExpenseInvoiceDialog';
import { usePurchaseOrders } from '@/modules/purchaseOrders/hooks/usePurchaseOrders';
import { useQuotations } from '@/modules/quotations/hooks/useQuotations';
import { useVariableGenerals } from '@/modules/variableGeneral/hooks/useVariableGeneral';
import { PaymentAccountSelect, usePaymentAccounts } from '@/modules/variableGeneral/components/PaymentAccountSelect';
import { DateRangeFilter, type DateRangeValue } from '@/presentation/components/shared/DateRangeFilter';
import { FiltersBar } from '@/presentation/components/shared/FiltersBar';
import { FilterSelect } from '@/presentation/components/shared/FilterSelect';
import {
  useCashMovements,
  useCreateCashMovement,
  useToggleCashMovementStatus,
  useToggleCashTransferStatus,
} from '@/modules/cashMovements/hooks/useCashMovements';
import { createCashMovementSchema, type CreateCashMovementFormValues } from '@/modules/cashMovements/schemas/cashMovement.schema';
import {
  CASH_MOVEMENT_DIRECTION_LABEL,
  type CashFlowSource,
  type CashMovementDirection,
  type CashMovementListItem,
  type CashMovementSummary,
} from '@/modules/cashMovements/types/cashMovement.types';
import { useCompanies } from '@/modules/platform/hooks/useCompanies';
import { cn } from '@/lib/utils';
import { DataTable } from '@/presentation/components/shared/DataTable';
import { DateField } from '@/presentation/components/shared/DateField';
import { combineDisabled, disableFuture } from '@/presentation/components/shared/ui/calendar';
import { PageHeader } from '@/presentation/components/shared/PageHeader';
import { Pagination } from '@/presentation/components/shared/Pagination';
import { SearchableSelect } from '@/presentation/components/shared/SearchableSelect';
import { ToggleStatusButton } from '@/presentation/components/shared/ToggleStatusButton';
import { Badge } from '@/presentation/components/shared/ui/badge';
import { OperationNumberField } from '@/presentation/components/shared/OperationNumberField';
import { Button } from '@/presentation/components/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/presentation/components/shared/ui/dialog';
import { Input } from '@/presentation/components/shared/ui/input';
import { Label } from '@/presentation/components/shared/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/presentation/components/shared/ui/select';
import { Textarea } from '@/presentation/components/shared/ui/textarea';
import { flattenViewRoutes, useAccess, usePermissionButton } from '@/presentation/hooks/shared/useAccess';
import type { ApiClientError } from '@/config/api.types';
import { DECIMAL_INPUT_STEP } from '@/lib/inputRestrictions';
import { formatDate } from '@/lib/dateUtils';
import { ExportExcelButton } from '@/presentation/components/shared/ExportExcelButton';
import { exportCashMovements } from '@/modules/cashMovements/api/cashMovements.api';
import { todayLocalDateString } from '@/lib/dateUtils';
import type { CashMovementListParams } from '@/modules/cashMovements/types/cashMovement.types';

function money(amount: number) {
  return 'S/ ' + amount.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const SOURCE_LABEL: Record<CashFlowSource, string> = {
  manual: 'Movimiento manual',
  quotation_payment: 'Pago de cotización',
  quotation_expense: 'Gasto de cotización',
  employee_debt: 'Pagado por un trabajador',
  employee_debt_payment: 'Reposición a trabajador',
  transfer: 'Transferencia entre cuentas',
  loan: 'Préstamo',
};

// Botón de permiso que habilita corregir cada tipo de fila (el backend lo
// vuelve a validar en el endpoint de cada módulo).
const UPDATE_BUTTON_BY_SOURCE: Record<CashFlowSource, string> = {
  manual: 'cash_movement.update.button',
  quotation_payment: 'payment.update.button',
  quotation_expense: 'cotizacion.expense.update.button',
  employee_debt: 'employee_debt.update.button',
  employee_debt_payment: 'employee_debt.payment.update.button',
  transfer: 'cash_movement.transfer.update.button',
  // Los préstamos se corrigen en su pantalla (ver canCorrect).
  loan: 'loan.update.button',
};

// Una compra de orden (gasto con purchase_id) se corrige como compra.
const PURCHASE_UPDATE_BUTTON = 'purchase_order.purchase.update.button';

// Libro de caja: junta en un solo listado lo que ya se registra en
// cotizaciones (Pagos = ingreso, Gastos = egreso, y toda compra de una
// orden ya genera un gasto), las reposiciones a trabajadores y los
// movimientos manuales propios de este módulo (ej. pagar el alquiler) —
// pedido explícito del usuario: "toda entrada y salida de dinero". Caja es
// el dinero que REALMENTE se movió: lo que un trabajador pagó con su plata
// se ve (para saber quién lo pagó) pero no suma; su egreso es la reposición.
// Los totales los calcula el backend sobre todo lo filtrado, no sobre la
// página. Solo los movimientos "manual" se deshabilitan acá; el resto se
// gestiona desde su propia pantalla (cotización, Deudas a personal).
export function CashMovementsPage() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [direction, setDirection] = useState<CashMovementDirection | undefined>(undefined);
  const [source, setSource] = useState<CashFlowSource | undefined>(undefined);
  const [account, setAccount] = useState<string | undefined>(undefined);
  const [category, setCategory] = useState<string | undefined>(undefined);
  // El enlace 'Ver movimientos en Caja' de Cierres de caja llega con el rango del mes.
  const [searchParams] = useSearchParams();
  const [dateRange, setDateRange] = useState<DateRangeValue>({
    dateFrom: searchParams.get('dateFrom') ?? undefined,
    dateTo: searchParams.get('dateTo') ?? undefined,
  });
  // ?companyId= (enlace desde Cierres de caja de un Super Administrador): empresa
  // inicial del filtro. Solo es UX: el backend ignora la empresa de quien no es is_system.
  const [companyFilter, setCompanyFilter] = useState<string | undefined>(
    () => searchParams.get('companyId') ?? undefined,
  );
  const { data: access } = useAccess();
  const isSystem = access?.isSystem ?? false;
  const { data: companies } = useCompanies({ page: 1, limit: 100 }, { enabled: isSystem });
  const companyId = companyFilter ? Number(companyFilter) : undefined;
  const { data: accountsResult } = usePaymentAccounts(companyId);
  const { data: categoriesResult } = useVariableGenerals({ category: 'cash_movement_type', ignorePagination: true });
  const { data: methodsResult } = useVariableGenerals({ category: 'payment_method', ignorePagination: true });
  // Nombre legible de la categoría (los pagos traen su método): la fila guarda
  // el código interno ("pago_servicios", "cash").
  const categoryNames = new Map(
    [...(categoriesResult?.data ?? []), ...(methodsResult?.data ?? [])].map((row) => [row.prefix_id, row.name]),
  );

  const canExport = usePermissionButton('cash_movement.export.button');
  const canCreate = usePermissionButton('cash_movement.create.button');
  const canDisable = usePermissionButton('cash_movement.disable.button');
  const canViewHistory = usePermissionButton('cash_movement.corrections.button');
  const canAnnulPurchase = usePermissionButton('purchase_order.purchase.disable.button');
  const canCreateDebt = usePermissionButton('employee_debt.create.button');
  const canCreateTransfer = usePermissionButton('cash_movement.transfer.create.button');
  const canDisableTransfer = usePermissionButton('cash_movement.transfer.disable.button');
  const { requestAnnul, dialog: annulDialog } = usePurchaseAnnulment();
  const canSeeBalances = usePermissionButton('cash_closing.balances.button');
  // Factura de un gasto general (30-nov): egreso manual o deuda manual a un trabajador.
  const canRegisterInvoice = usePermissionButton('invoice.generalExpense.link.button');
  const [invoiceOf, setInvoiceOf] = useState<GeneralExpenseTarget | null>(null);
  // Filas de un mes cerrado: solo quien puede ajustar meses cerrados ve sus
  // acciones (el backend respondería 403 CASH_PERIOD_ADJUST_FORBIDDEN). Una
  // transferencia de un mes cerrado no se toca nunca (409): hay que reabrir el mes.
  const canAdjustClosed = useCanAdjustClosedPeriods();
  const rowActionsLocked = (row: CashMovementListItem): boolean =>
    row.period_status === 'closed' && (!canAdjustClosed || row.source === 'transfer');
  const canOpenClosings = flattenViewRoutes(access?.views ?? []).includes('/caja/cierres');
  // Cada fila se corrige con el diálogo de su módulo, que llama a SU endpoint
  // (Caja solo anula las filas manuales).
  const canCorrect = (row: CashMovementListItem): boolean => {
    // Un préstamo o su cobro se corrige en Préstamos, nunca desde acá.
    if (row.source === 'loan') return false;
    // Una deuda de compra se corrige desde la compra, nunca desde acá.
    if (row.source === 'employee_debt' && row.debt_origin !== 'manual') return false;
    const code = row.source === 'quotation_expense' && row.purchase_id !== null ? PURCHASE_UPDATE_BUTTON : UPDATE_BUTTON_BY_SOURCE[row.source];
    return Boolean(access?.buttons.includes(code));
  };
  const [correctingMovement, setCorrectingMovement] = useState<CashMovementListItem | null>(null);
  // Las transferencias no tienen historial de correcciones (su rastro va al
  // registro de auditoría), así que solo las demás fuentes lo abren.
  const [historyMovement, setHistoryMovement] = useState<CashMovementSourceRow | null>(null);

  const listParams: CashMovementListParams = {
    companyId,
    page,
    limit: pageSize,
    direction,
    source,
    category,
    paymentAccountId: account === 'cash' ? 'cash' : account ? Number(account) : undefined,
    dateFrom: dateRange.dateFrom,
    dateTo: dateRange.dateTo,
  };
  const { data, isLoading } = useCashMovements(listParams);

  const hasActiveFilters = Boolean(
    companyFilter || direction || source || account || category || dateRange.dateFrom || dateRange.dateTo,
  );
  const clearFilters = () => {
    setCompanyFilter(undefined);
    setDirection(undefined);
    setSource(undefined);
    setAccount(undefined);
    setCategory(undefined);
    setDateRange({});
    setPage(1);
  };
  // Cambiar cualquier filtro vuelve a la primera página.
  const withPageReset = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value);
    setPage(1);
  };
  const { mutateAsync: toggleStatus, isPending: isToggling } = useToggleCashMovementStatus();
  // Anular un movimiento de un mes cerrado se registra como ajuste y pide motivo.
  const adjustmentReason = useAdjustmentReason<CashMovementListItem>({
    run: (row, reason) => toggleStatus({ id: row.source_id, reason }),
    successMessage: () => 'Movimiento anulado como ajuste de un mes cerrado',
    fallbackErrorMessage: 'No se pudo actualizar el movimiento',
  });
  const disableMovement = async (row: CashMovementListItem) => {
    if (row.period_status === 'closed') {
      adjustmentReason.open(row, 'annul', formatPeriodEs(row.occurred_at.slice(0, 7)));
      return;
    }
    // try/catch solo para avisar o pedir el motivo si el servidor lo exige.
    try {
      await toggleStatus({ id: row.source_id });
      toast.success('Movimiento deshabilitado');
    } catch (mutationError) {
      if (adjustmentReason.absorbError(mutationError, row, 'annul')) return;
      toast.error((mutationError as ApiClientError).message ?? 'No se pudo actualizar el movimiento');
    }
  };

  // Anular una transferencia quita sus dos filas (salida y entrada).
  const { mutate: toggleTransfer, isPending: isTogglingTransfer } = useToggleCashTransferStatus();
  const annulTransfer = (row: CashTransferRow) =>
    toggleTransfer(row.transfer.transfer_id, {
      onSuccess: () => toast.success('Transferencia anulada'),
      onError: (mutationError) => toast.error((mutationError as ApiClientError).message ?? 'No se pudo anular la transferencia'),
    });

  const summary = data?.summary;
  // La cuenta elegida pertenece a una empresa: al cambiar de empresa se suelta.
  const handleCompanyFilter = withPageReset((value: string | undefined) => {
    setCompanyFilter(value);
    setAccount(undefined);
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Caja"
        description="Ingresos y salidas de dinero — pagos, gastos y movimientos manuales"
        action={
          <div className="flex items-center gap-3">
            {canExport && (
              <ExportExcelButton onExport={() => exportCashMovements(listParams)} fileName={`caja-${todayLocalDateString()}.xlsx`} />
            )}
            {canOpenClosings && (
              <Button asChild variant="outline">
                <Link to="/caja/cierres">
                  <Lock className="size-4" />
                  Cierres de caja
                </Link>
              </Button>
            )}
            {/* Lo que un trabajador pagó con su plata (un servicio, un almuerzo):
                no sale de Caja hasta que se le repone. */}
            {canCreateDebt && <CreateManualDebtDialog triggerLabel="Deuda a personal" triggerVariant="outline" />}
            {/* Pasar plata entre cuentas propias: no es ingreso ni egreso. */}
            {canCreateTransfer && <CreateCashTransferDialog />}
            {canCreate && <CreateCashMovementDialog />}
          </div>
        }
      />

      <FiltersBar hasActiveFilters={hasActiveFilters} onClear={clearFilters}>
        {/* El Super Administrador ve todas las empresas: sin acotar a una, los
            totales mezclan la plata de todas. */}
        {isSystem && (
          <FilterSelect
            aria-label="Empresa"
            allLabel="Todas las empresas"
            className="w-56"
            value={companyFilter}
            onChange={handleCompanyFilter}
            options={(companies?.data ?? []).map((row) => ({ value: String(row.id), label: row.business_name }))}
          />
        )}
        <FilterSelect
          aria-label="Tipo"
          allLabel="Ingresos y egresos"
          value={direction}
          onChange={withPageReset((value) => setDirection(value as CashMovementDirection | undefined))}
          options={[
            { value: 'income', label: 'Solo ingresos' },
            { value: 'expense', label: 'Solo egresos' },
          ]}
        />
        <FilterSelect
          aria-label="Origen"
          allLabel="Todos los orígenes"
          value={source}
          onChange={withPageReset((value) => setSource(value as CashFlowSource | undefined))}
          options={(Object.keys(SOURCE_LABEL) as CashFlowSource[]).map((value) => ({ value, label: SOURCE_LABEL[value] }))}
        />
        <FilterSelect
          aria-label="Cuenta"
          allLabel="Todas las cuentas"
          value={account}
          onChange={withPageReset(setAccount)}
          options={[
            { value: 'cash', label: 'Efectivo' },
            ...(accountsResult?.data ?? []).map((row) => ({ value: String(row.id), label: row.name })),
          ]}
        />
        <FilterSelect
          aria-label="Categoría"
          allLabel="Todas las categorías"
          value={category}
          onChange={withPageReset(setCategory)}
          options={(categoriesResult?.data ?? []).map((row) => ({ value: row.prefix_id, label: row.name }))}
        />
        <DateRangeFilter placeholder="Fecha" value={dateRange} onChange={withPageReset(setDateRange)} />
      </FiltersBar>

      {/* Resultado del mes e IGV para SUNAT (pedido explícito del usuario). */}
      <MonthSummaryCard companyId={companyId} enabled />

      <CashBalancesPanel companyId={companyId} enabled={canSeeBalances && (!isSystem || companyId !== undefined)} canOpenClosings={canOpenClosings} />

      <CashSummaryCards summary={summary} filtered={hasActiveFilters} ledgerStarted={data?.cash_period?.started === true} />

      <DataTable<CashMovementListItem>
        columns={[
          {
            header: 'Fecha',
            cell: (row) => (
              <span className="whitespace-nowrap">
                {formatDate(row.occurred_at)}
                <PeriodLockIcon row={row} />
              </span>
            ),
          },
          {
            header: 'Tipo',
            cell: (row) =>
              // Una transferencia no es ingreso ni egreso de la empresa.
              isLoanCapitalRow(row) ? (
                <Badge variant="default" title="No es ingreso ni egreso: es el capital de un préstamo">
                  {row.direction === 'income' ? 'Préstamo (capital devuelto)' : 'Préstamo (sale)'}
                </Badge>
              ) : row.source === 'transfer' ? (
                <Badge variant="default" title="No es ingreso ni egreso: solo cambia de cuenta">
                  <ArrowLeftRight className="size-3" />
                  {row.direction === 'income' ? 'Transferencia (entra)' : 'Transferencia (sale)'}
                </Badge>
              ) : (
                <Badge variant={row.direction === 'income' ? 'success' : 'destructive'}>
                  {CASH_MOVEMENT_DIRECTION_LABEL[row.direction]}
                </Badge>
              ),
          },
          {
            header: 'Categoría',
            cell: (row) =>
              adjustmentCategoryText(row) ?? (row.category ? (categoryNames.get(row.category) ?? row.category) : '—'),
          },
          {
            header: 'Descripción',
            className: 'min-w-56',
            cell: (row) => (
              row.entry_kind !== 'movement' ? (
                <AdjustmentEntryDescription row={row} />
              ) : (
              <div>
                <span>{row.description ?? '—'}</span>
                {/* Fila corregida (cualquier fuente): badge + acceso a su historial. */}
                {isMovementSourceRow(row) && (
                  <CorrectedBadge
                    count={row.corrections_count}
                    canOpen={canViewHistory}
                    onOpen={() => setHistoryMovement(row)}
                  />
                )}
                {row.transfer && (
                  <span className="mt-0.5 block text-[11px] text-muted-foreground">
                    De {row.transfer.from_account_name} a {row.transfer.to_account_name}
                  </span>
                )}
                {row.operation_number && <span className="block text-[10px] text-muted-foreground">Op. {row.operation_number}</span>}
                <span className="block text-[10px] text-muted-foreground">
                  {SOURCE_LABEL[row.source]}
                  {row.quotation_id && ` · COT-${String(row.quotation_id).padStart(4, '0')}`}
                  {row.purchase_order_id && ` · OC-${String(row.purchase_order_id).padStart(4, '0')}`}
                </span>
                {/* Pagado con plata de un trabajador: quién lo pagó y cuánto
                    se le repuso (pedido explícito del usuario). */}
                {row.paid_by_employee_name && <EmployeeReimbursementNote row={row} />}
                {row.reimbursement_total !== null && row.reimbursement_total > row.amount && (
                  <span className="mt-0.5 block text-[11px] text-muted-foreground">
                    Parte de una reposición de {money(row.reimbursement_total)}
                  </span>
                )}
              </div>
              )
            ),
          },
          {
            header: 'Cuenta',
            // Lo que pagó un trabajador no salió de ninguna cuenta de la empresa.
            cell: (row) => (row.moves_cash ? (row.payment_account_name ?? 'Efectivo') : '—'),
          },
          {
            header: 'Monto',
            align: 'right',
            cell: (row) =>
              row.moves_cash ? (
                <span
                  className={cn(
                    'whitespace-nowrap font-semibold',
                    netAmountOf(row) >= 0 ? 'text-[var(--success)]' : 'text-destructive',
                    row.entry_kind === 'closing_hold' && 'opacity-60',
                  )}
                >
                  {netAmountOf(row) >= 0 ? '+' : '-'} {money(Math.abs(row.amount))}
                </span>
              ) : (
                // No suma: se ve tachado para que nadie lo cuente como salida.
                <span
                  className="block whitespace-nowrap text-right text-muted-foreground"
                  title="No mueve caja: lo pagó un trabajador con su plata"
                >
                  <span className="line-through">{money(row.amount)}</span>
                  <span className="block text-[10px]">no mueve caja</span>
                </span>
              ),
          },
          {
            header: '',
            align: 'right',
            cell: (row) => (
              <div className="flex items-center justify-end gap-1">
                {isGeneralExpenseRow(row) && (
                  <ExpenseInvoiceButton
                    invoice={row.general_invoice}
                    canRegister={canRegisterInvoice}
                    label={row.description ?? SOURCE_LABEL[row.source]}
                    testId={`cash-invoice-${row.id}`}
                    onOpen={() =>
                      setInvoiceOf({
                        source: row.source === 'manual' ? 'cash_movement' : 'employee_debt',
                        id: row.source_id,
                        description: row.description ?? SOURCE_LABEL[row.source],
                        amount: Math.abs(row.amount),
                        date: row.occurred_at,
                        invoice: row.general_invoice,
                      })
                    }
                  />
                )}
                {row.entry_kind === 'movement' && canCorrect(row) && !rowActionsLocked(row) && (
                  <button
                    type="button"
                    title="Corregir"
                    onClick={() => setCorrectingMovement(row)}
                    className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary"
                  >
                    <Pencil className="size-3.5" />
                  </button>
                )}
                {row.entry_kind === 'movement' && row.source === 'quotation_expense' && row.purchase_id !== null && canAnnulPurchase && !rowActionsLocked(row) && (
                  <button
                    type="button"
                    title="Anular compra"
                    aria-label="Anular compra"
                    onClick={() =>
                      requestAnnul({
                        id: row.purchase_id as number,
                        amount: Math.abs(row.amount),
                        spent_at: row.occurred_at,
                        funding_source: row.moves_cash ? 'company' : 'employee',
                        label: row.description ?? undefined,
                      })
                    }
                    className="rounded-md p-1.5 text-destructive transition-colors hover:bg-destructive/10"
                  >
                    <Ban className="size-3.5" />
                  </button>
                )}
                {row.entry_kind === 'movement' && row.source === 'manual' && canDisable && !rowActionsLocked(row) && (
                  <ToggleStatusButton
                    active
                    disabled={isToggling}
                    entityLabel="movimiento"
                    onToggle={() => disableMovement(row)}
                  />
                )}
                {isTransferRow(row) && canDisableTransfer && !rowActionsLocked(row) && (
                  <ToggleStatusButton
                    active
                    disabled={isTogglingTransfer}
                    entityLabel="transferencia"
                    onToggle={() => annulTransfer(row)}
                  />
                )}
              </div>
            ),
          },
        ]}
        rows={data?.data ?? []}
        rowKey={(row) => row.id}
        isLoading={isLoading}
        emptyIcon={Wallet}
        emptyTitle="No se encontraron movimientos"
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

      {adjustmentReason.dialog}
      {annulDialog}
      {correctingMovement && <CorrectRowDialog row={correctingMovement} onClose={() => setCorrectingMovement(null)} />}
      <GeneralExpenseInvoiceDialog expense={invoiceOf} companyId={companyId} onClose={() => setInvoiceOf(null)} />
      {historyMovement && (
        <CorrectionHistoryDialog
          title={historyMovement.description ?? SOURCE_LABEL[historyMovement.source]}
          historyUrl={`/cash-movement/${historyMovement.source_id}/corrections?source=${historyMovement.source}`}
          queryKey={moneyCorrectionsKeys.history(historyMovement.source, historyMovement.source_id)}
          onClose={() => setHistoryMovement(null)}
        />
      )}
    </div>
  );
}

// Gasto general que puede llevar factura (30-nov): egreso manual de Caja o
// deuda manual a un trabajador (fila informativa "lo pagó un trabajador").
const isGeneralExpenseRow = (row: CashMovementListItem): boolean =>
  row.entry_kind === 'movement' &&
  row.direction === 'expense' &&
  (row.source === 'manual' || (row.source === 'employee_debt' && row.debt_origin === 'manual'));

// Abre el diálogo de corrección del módulo dueño de la fila: cada uno
// consulta su registro por id y llama a su propio endpoint.
function CorrectRowDialog({ row, onClose }: { row: CashMovementListItem; onClose: () => void }) {
  if (isTransferRow(row)) return <EditCashTransferDialog row={row} onClose={onClose} />;
  switch (row.source) {
    case 'manual':
      return <EditCashMovementDialog movement={row} onClose={onClose} />;
    case 'quotation_payment':
      return <CorrectPaymentDialog paymentId={row.source_id} onClose={onClose} />;
    case 'quotation_expense':
      return row.purchase_id !== null ? (
        <CorrectPurchaseDialog purchaseId={row.purchase_id} onClose={onClose} />
      ) : (
        <CorrectQuotationExpenseDialog expenseId={row.source_id} onClose={onClose} />
      );
    case 'employee_debt':
      return <CorrectManualDebtDialog debtId={row.source_id} onClose={onClose} />;
    case 'employee_debt_payment':
      return <CorrectReimbursementDialog reimbursementId={row.source_id} onClose={onClose} />;
    case 'transfer':
      // Sin sus dos puntas no hay qué corregir (no debería pasar).
      return null;
    case 'loan':
      // Se corrige en Préstamos (canCorrect no ofrece el botón).
      return null;
  }
}

// Gasto que un trabajador pagó con su plata: no salió de la caja de la
// empresa. Dice quién lo pagó y cuánto se le repuso (la reposición es el
// egreso, en su propia fila).
function EmployeeReimbursementNote({ row }: { row: CashMovementListItem }) {
  const reimbursed = row.reimbursed_amount ?? 0;
  if (row.reimbursement_status === 'paid') {
    const date = formatDate(row.reimbursed_at, '');
    return (
      <span className="mt-0.5 block text-[11px] text-[var(--success)]">
        Pagado por {row.paid_by_employee_name} con su plata · ya repuesto (último abono el {date})
      </span>
    );
  }
  return (
    <span className="mt-0.5 block text-[11px] text-[var(--warning,#b45309)]">
      Pagado por {row.paid_by_employee_name} con su plata ·{' '}
      {reimbursed > 0 ? `repuesto ${money(reimbursed)} de ${money(row.amount)}` : 'pendiente de reponer'}
    </span>
  );
}

// Totales de todo lo filtrado (los calcula el backend): ingresos, egresos y
// saldo, y el mismo desglose por cuenta — así se puede comparar cada cuenta
// con el banco o con el efectivo contado.
const VISIBLE_ACCOUNTS = 6;

// ledgerStarted: con el cierre configurado, el panel "Saldos de caja" ya muestra
// el SALDO real por cuenta; estas tarjetas son entradas menos salidas de lo
// filtrado, así que se rotulan "Neto" para no mostrar dos "saldos" distintos.
function CashSummaryCards({
  summary,
  filtered,
  ledgerStarted,
}: {
  summary: CashMovementSummary | undefined;
  filtered: boolean;
  ledgerStarted: boolean;
}) {
  const netWord = ledgerStarted ? 'Neto' : 'Saldo';
  const [showAllAccounts, setShowAllAccounts] = useState(false);
  const scope = filtered ? 'del filtro' : 'total';
  const net = summary?.net ?? 0;
  const accounts = summary?.by_account ?? [];
  const adjustments = summary?.adjustments ?? 0;
  // De toda la empresa las transferencias suman 0: solo se ven al filtrar por
  // una cuenta (entonces es lo que entró o salió de ella por transferencia).
  const transfers = summary?.transfers ?? 0;
  const extraCards = (adjustments !== 0 ? 1 : 0) + (transfers !== 0 ? 1 : 0);
  const visibleAccounts = showAllAccounts ? accounts : accounts.slice(0, VISIBLE_ACCOUNTS);

  return (
    <div className="space-y-3">
      <div
        className={cn(
          'grid grid-cols-1 gap-4 sm:grid-cols-3',
          extraCards === 1 && 'lg:grid-cols-4',
          extraCards === 2 && 'lg:grid-cols-5',
        )}
      >
        <SummaryCard icon={ArrowUpCircle} iconClassName="text-[var(--success)]" label={`Ingresos (${scope})`} value={summary?.income ?? 0} />
        <SummaryCard icon={ArrowDownCircle} iconClassName="text-destructive" label={`Egresos (${scope})`} value={summary?.expense ?? 0} />
        {transfers !== 0 && (
          <SummaryCard
            icon={ArrowLeftRight}
            iconClassName="text-primary"
            label={`Transferencias y capital de préstamos (${scope})`}
            value={transfers}
          />
        )}
        {adjustments !== 0 && (
          <SummaryCard
            icon={Lock}
            iconClassName="text-muted-foreground"
            label={`Ajustes de meses cerrados (${scope})`}
            value={adjustments}
          />
        )}
        <SummaryCard
          icon={Scale}
          iconClassName={net < 0 ? 'text-destructive' : 'text-primary'}
          label={`${netWord} (${scope})`}
          value={net}
        />
      </div>
      {accounts.length > 0 && (
        <div className="rounded-xl border bg-card p-3 shadow-sm">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-muted-foreground">{netWord} por cuenta</p>
            {accounts.length > VISIBLE_ACCOUNTS && (
              <Button type="button" size="sm" variant="ghost" className="h-6 text-xs" onClick={() => setShowAllAccounts((all) => !all)}>
                {showAllAccounts ? 'Ver menos' : `Ver todas (${accounts.length})`}
              </Button>
            )}
          </div>
          {/* Con "Ver todas" desplegado (hay empresas con decenas de cuentas):
              altura máxima y scroll, en vez de empujar la tabla hacia abajo. */}
          <div className="scrollbar-thin -mr-1 max-h-56 overflow-y-auto pr-1" data-testid="cash-net-by-account">
            <div className="grid grid-cols-1 gap-x-6 gap-y-0.5 sm:grid-cols-2 lg:grid-cols-3">
              {visibleAccounts.map((account) => (
                <div
                  key={account.payment_account_id ?? 'cash'}
                  className="flex min-w-0 items-center justify-between gap-3 rounded-md px-1.5 py-1 text-sm hover:bg-muted/50"
                >
                  <span className="truncate" title={account.payment_account_name}>
                    {account.payment_account_name}
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
                    {account.transfers !== 0 && (
                      <Badge
                        variant="default"
                        className="px-1.5 py-0 text-[10px]"
                        title="Lo que entró (+) o salió (−) de esta cuenta por transferencias entre cuentas"
                      >
                        transf. {account.transfers > 0 ? '+' : '−'}
                        {money(Math.abs(account.transfers))}
                      </Badge>
                    )}
                    {account.adjustments !== 0 && (
                      <Badge variant="warning" className="px-1.5 py-0 text-[10px]" title="Incluye ajustes de meses cerrados">
                        ajuste {money(account.adjustments)}
                      </Badge>
                    )}
                    <span className={cn('tabular-nums', account.net < 0 && 'text-destructive')}>{money(account.net)}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SummaryCard({
  icon: Icon,
  iconClassName,
  label,
  value,
}: {
  icon: LucideIcon;
  iconClassName: string;
  label: string;
  value: number;
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl border bg-card p-4 shadow-sm">
      <Icon className={cn('size-8', iconClassName)} />
      <div>
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-lg font-semibold">{money(value)}</p>
      </div>
    </div>
  );
}

function CreateCashMovementDialog() {
  const [open, setOpen] = useState(false);
  const { data: access } = useAccess();
  const isSystem = access?.isSystem ?? false;
  const { data: categories } = useVariableGenerals({ category: 'cash_movement_type', ignorePagination: true });
  const { mutate: create, isPending, error } = useCreateCashMovement();

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    setError,
    watch,
    formState: { errors },
  } = useForm<CreateCashMovementFormValues>({ resolver: zodResolver(createCashMovementSchema) });

  // Super Administrador: primero la empresa, y recién ahí sus cotizaciones,
  // órdenes de compra, tiendas y cuentas — nunca las de todas las empresas
  // mezcladas (pedido explícito del usuario). Un usuario de empresa siempre
  // ve las suyas (el backend lo fuerza).
  const selectedCompanyId = isSystem ? watch('company_id') : undefined;
  const listsEnabled = !isSystem || Boolean(selectedCompanyId);
  const { data: quotations } = useQuotations({ page: 1, limit: 100, companyId: selectedCompanyId }, { enabled: listsEnabled });
  const { data: purchaseOrders } = usePurchaseOrders(
    { page: 1, limit: 100, companyId: selectedCompanyId },
    { enabled: listsEnabled },
  );
  const belongsToSelectedCompany = (row: { company_id: number }) =>
    !isSystem || row.company_id === selectedCompanyId;

  const handleCompanyChange = (companyId: number) => {
    setValue('company_id', companyId, { shouldValidate: true });
    // Todo lo elegido antes era de otra empresa.
    setValue('quotation_id', undefined);
    setValue('purchase_order_id', undefined);
    setValue('payment_account_id', null);
  };

  // Fechas de meses cerrados no se pueden usar al registrar.
  const { data: periodStatus } = useCashPeriodStatus(selectedCompanyId, { enabled: listsEnabled });
  const direction = watch('direction');
  const categoryOptions = (categories?.data ?? []).map((item) => ({ value: item.prefix_id, label: item.name }));

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    // reset() sin argumentos, NO reset({}): con un objeto vacío explícito,
    // los <input>/<textarea> nativos (amount, description) volvían a
    // mostrar lo último tipeado al reabrir el modal — los campos
    // Select/DateField (controlados vía watch()) sí se limpiaban bien, pero
    // los de registro nativo no (bug reportado por QA: "se mantienen los
    // datos al cerrar y reabrir").
    if (!next) reset();
  };

  const onSubmit = (values: CreateCashMovementFormValues) => {
    if (isSystem && !values.company_id) {
      setError('company_id', { message: 'Selecciona la empresa' });
      return;
    }
    create(values, {
      onSuccess: () => {
        toast.success('Movimiento registrado correctamente');
        reset();
        handleOpenChange(false);
      },
    });
  };

  const apiError = error as ApiClientError | null;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="size-4" />
          Nuevo movimiento
        </Button>
      </DialogTrigger>
      <DialogContent expandable className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Nuevo movimiento de caja</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <CompanyStoreFields
            companyId={watch('company_id')}
            onCompanyChange={handleCompanyChange}
            businessUnitId={watch('business_unit_id')}
            onBusinessUnitChange={(value) => setValue('business_unit_id', value)}
            companyError={errors.company_id?.message}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Tipo</Label>
              <Select
                value={direction}
                onValueChange={(value) => setValue('direction', value as CashMovementDirection, { shouldValidate: true })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="income">Ingreso</SelectItem>
                  <SelectItem value="expense">Egreso</SelectItem>
                </SelectContent>
              </Select>
              {errors.direction && <p className="text-sm text-destructive">{errors.direction.message}</p>}
            </div>
            <div className="space-y-2">
              <Label>Categoría</Label>
              <SearchableSelect
                placeholder="Selecciona una categoría"
                value={watch('category')}
                onChange={(value) => setValue('category', value, { shouldValidate: true })}
                options={categoryOptions}
              />
              {errors.category && <p className="text-sm text-destructive">{errors.category.message}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="cash-movement-amount">Monto (S/)</Label>
              <Input id="cash-movement-amount" type="number" step={DECIMAL_INPUT_STEP} {...register('amount', { valueAsNumber: true })} />
              {errors.amount && <p className="text-sm text-destructive">{errors.amount.message}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="cash-movement-date">Fecha</Label>
              <DateField
                id="cash-movement-date"
                value={watch('occurred_at')}
                onChange={(value) => setValue('occurred_at', value, { shouldValidate: true })}
                disabled={combineDisabled(disableFuture, lockedDatesExcept(periodStatus))}
              />
              {errors.occurred_at && <p className="text-sm text-destructive">{errors.occurred_at.message}</p>}
            </div>
          </div>

          {/* De qué cuenta salió / a qué cuenta entró (pedido explícito del
              usuario); por defecto efectivo. */}
          <div className="space-y-2">
            <Label htmlFor="cash-movement-account">{direction === 'income' ? 'Entró a' : direction === 'expense' ? 'Salió de' : 'Cuenta'}</Label>
            <PaymentAccountSelect
              id="cash-movement-account"
              value={watch('payment_account_id')}
              onChange={(value) => setValue('payment_account_id', value)}
              companyId={selectedCompanyId}
            />
          </div>

          <OperationNumberField id="cash-movement-operation" error={errors.operation_number?.message} {...register('operation_number')} />

          <div className="space-y-2">
            <Label htmlFor="cash-movement-description">Descripción</Label>
            <Textarea id="cash-movement-description" rows={2} {...register('description')} />
            {errors.description && <p className="text-sm text-destructive">{errors.description.message}</p>}
          </div>

          {/* Vínculo opcional a una cotización u orden de compra (pedido
              explícito del usuario) — NUNCA reemplaza el registro de Pagos/
              Gastos propio de la cotización, solo da contexto a un
              movimiento manual relacionado a ese trabajo puntual. */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Cotización (opcional)</Label>
              <SearchableSelect
                placeholder="Ninguna"
                value={watch('quotation_id') ? String(watch('quotation_id')) : undefined}
                onChange={(value) => setValue('quotation_id', Number(value))}
                onClear={() => setValue('quotation_id', undefined)}
                options={(quotations?.data ?? []).filter(belongsToSelectedCompany).map((quotation) => ({
                  value: String(quotation.id),
                  label: `COT-${String(quotation.id).padStart(4, '0')} — ${quotation.client?.name ?? 'Sin cliente'}`,
                }))}
              />
            </div>
            <div className="space-y-2">
              <Label>Orden de compra (opcional)</Label>
              <SearchableSelect
                placeholder="Ninguna"
                value={watch('purchase_order_id') ? String(watch('purchase_order_id')) : undefined}
                onChange={(value) => setValue('purchase_order_id', Number(value))}
                onClear={() => setValue('purchase_order_id', undefined)}
                options={(purchaseOrders?.data ?? []).filter(belongsToSelectedCompany).map((order) => ({
                  value: String(order.id),
                  label: `OC-${String(order.id).padStart(4, '0')} — ${order.quotation?.client?.name ?? 'Sin cliente'}`,
                }))}
              />
            </div>
          </div>

          {apiError &&<p className="text-sm text-destructive">{apiError.message}</p>}

          <DialogFooter>
            <Button type="submit" disabled={isPending}>
              <Check className="size-4" />
              {isPending ? 'Guardando...' : 'Registrar movimiento'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
