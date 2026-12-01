import type { PagedListResult } from '@/config/api.types';
import type {
  CashEntryKind,
  CashPeriodStatus,
  CashRowAdjustmentInfo,
  CashRowPeriodStatus,
} from '@/modules/cashClosings/types/cashClosings.types';
import type { ExpenseInvoiceRef } from '@/modules/invoices/types/invoice.types';

export type CashMovementDirection = 'income' | 'expense';

export const CASH_MOVEMENT_DIRECTION_LABEL: Record<CashMovementDirection, string> = {
  income: 'Ingreso',
  expense: 'Egreso',
};

// Espejo de CashMovementListItem (grulla_be: cash_movement/services/find).
// "source" distingue si la fila vive en cash_movement (editable/deshabilitable
// desde este módulo) o es un reflejo de algo registrado en su propia pantalla
// (solo lectura acá): pagos y gastos de cotizaciones, gastos que un
// trabajador pagó con su plata (deuda manual) y reposiciones a trabajadores.
export type CashMovementSource =
  | 'manual'
  | 'quotation_payment'
  | 'quotation_expense'
  | 'employee_debt'
  | 'employee_debt_payment';

// Fuentes de las filas de Caja: las de arriba + las transferencias entre
// cuentas. Una transferencia llega como DOS filas (sale de una cuenta / entra
// a otra): mueven el saldo de cada cuenta pero no son ingreso ni egreso de la
// empresa (van a `transfers` en el resumen). No tienen historial de
// correcciones ni patas de ajuste.
// 'loan' (21-nov): préstamos a personas. El capital no es ingreso ni egreso
// (suma en transferencias); el interés cobrado sí es ingreso.
export type CashFlowSource = CashMovementSource | 'transfer' | 'loan';

// Solo en filas de préstamo: de qué préstamo y qué parte es.
export interface CashLoanLegInfo {
  loan_id: number;
  borrower_name: string;
  part: 'disbursement' | 'principal' | 'interest';
}

// Solo en filas de transferencia: las dos puntas (null = Efectivo).
export interface CashTransferLegInfo {
  transfer_id: number;
  from_payment_account_id: number | null;
  from_account_name: string;
  to_payment_account_id: number | null;
  to_account_name: string;
}

export interface CashMovementListItem {
  id: string;
  source: CashFlowSource;
  source_id: number;
  direction: CashMovementDirection;
  category: string | null;
  amount: number;
  description: string | null;
  occurred_at: string;
  operation_number: string | null;
  quotation_id: number | null;
  purchase_order_id: number | null;
  business_unit_id: number | null;
  // Empresa del movimiento (el Super Administrador la usa para ofrecer las
  // cuentas correctas al corregir uno).
  company_id: number;
  // false = gasto pagado con plata de un trabajador: se muestra para saber
  // quién lo pagó, pero no suma (la empresa no soltó nada; su egreso es la
  // reposición).
  moves_cash: boolean;
  // Cuenta por la que entró/salió (null = efectivo; siempre null en las
  // filas que no mueven caja).
  payment_account_id: number | null;
  payment_account_name: string | null;
  // Solo en gastos pagados con plata de un trabajador.
  paid_by_employee_name: string | null;
  reimbursement_status: 'pending' | 'paid' | null;
  reimbursed_amount: number | null;
  reimbursed_at: string | null;
  // Solo en reposiciones: su monto total (con filtro de tienda o cotización,
  // amount es solo la parte que les corresponde).
  reimbursement_total: number | null;
  // Cuántas correcciones tiene la fila, de cualquier fuente (badge
  // "Corregido" + historial). Cada fuente guarda su historial en
  // money_correction.
  corrections_count: number;
  // Solo en filas quotation_expense que son una COMPRA de una orden: id de la
  // compra. Con él, Caja abre el diálogo de corregir compra en vez del de
  // corregir gasto. Null = gasto manual.
  purchase_id: number | null;
  // Solo en filas employee_debt: origen de la deuda (Caja solo lista las
  // manuales; las de compra se corrigen desde la compra).
  debt_origin: 'manual' | 'purchase' | null;
  // Factura de un gasto general (30-nov): en egresos manuales y deudas manuales.
  general_invoice: ExpenseInvoiceRef | null;
  created_at: string;
  // Cierre mensual: tipo de fila (movimiento real, 'Valor al cierre' o ajuste de
  // un mes cerrado) y estado del mes de la fila (candado si está cerrado).
  entry_kind: CashEntryKind;
  period_status: CashRowPeriodStatus;
  // Solo en filas entry_kind = 'adjustment' / 'closing_hold'.
  adjustment: CashRowAdjustmentInfo | null;
  // Solo en filas source = 'transfer'.
  transfer: CashTransferLegInfo | null;
  // Solo en filas source = 'loan' (21-nov).
  loan?: CashLoanLegInfo | null;
}

export interface CashAccountSummary {
  // null = efectivo.
  payment_account_id: number | null;
  payment_account_name: string;
  income: number;
  expense: number;
  // Transferencias entre cuentas: lo que entró menos lo que salió por
  // transferencia (con signo). No es ingreso ni egreso.
  transfers: number;
  // Ajustes de meses cerrados registrados en el rango (puede ser negativo).
  adjustments: number;
  net: number;
}

// Totales de TODO lo filtrado (no de la página), solo lo que mueve caja.
// net = income − expense + transfers + adjustments. `transfers` de la empresa
// es 0 salvo con filtro de cuenta (se ve solo una punta).
export interface CashMovementSummary {
  income: number;
  expense: number;
  transfers: number;
  adjustments: number;
  net: number;
  by_account: CashAccountSummary[];
}

export interface CashMovementListResult extends PagedListResult<CashMovementListItem> {
  summary: CashMovementSummary;
  // Estado de los meses de la empresa (null si un Super Administrador no
  // eligió empresa).
  cash_period: CashPeriodStatus | null;
}

export interface CashMovementListParams {
  // Solo el Super Administrador: acotar a una empresa (si no, ve todas).
  companyId?: number;
  page?: number;
  limit?: number;
  direction?: CashMovementDirection;
  category?: string;
  source?: CashFlowSource;
  // Id de la cuenta, o "cash" para los movimientos en efectivo.
  paymentAccountId?: number | 'cash';
  quotationId?: number;
  purchaseOrderId?: number;
  dateFrom?: string;
  dateTo?: string;
}

export interface CreateCashMovementDto {
  direction: CashMovementDirection;
  category: string;
  amount: number;
  description?: string;
  // "YYYY-MM-DD"
  occurred_at: string;
  quotation_id?: number;
  purchase_order_id?: number;
  // Solo la usa un is_system (elige la tienda al no tener una propia); un
  // admin de empresa limitado a su tienda queda forzado server-side.
  business_unit_id?: number;
  // Desde/hacia qué cuenta se movió el dinero (null = efectivo).
  payment_account_id?: number | null;
  operation_number?: string | null;
}

// Corrección de un movimiento manual (PUT /cash-movement/update/:id). Campo
// ausente = se queda como está; null = se limpia. El tipo (ingreso/egreso) no
// se corrige: un movimiento con el sentido equivocado se anula y se registra
// de nuevo.
export interface UpdateCashMovementDto {
  amount?: number;
  category?: string;
  // "YYYY-MM-DD"
  occurred_at?: string;
  payment_account_id?: number | null;
  operation_number?: string | null;
  description?: string | null;
  quotation_id?: number | null;
  purchase_order_id?: number | null;
  reason: string;
}

// Transferencia entre cuentas de la empresa (espejo de grulla_be
// cash_transfer/types). null en una cuenta = Efectivo.
export interface CashTransferItem {
  id: number;
  company_id: number;
  business_unit_id: number | null;
  from_payment_account_id: number | null;
  from_account_name: string;
  to_payment_account_id: number | null;
  to_account_name: string;
  amount: number;
  occurred_at: string;
  description: string | null;
  operation_number: string | null;
  is_deleted: boolean;
}

// POST /cash-movement/transfer/create
export interface CreateCashTransferDto {
  from_payment_account_id: number | null;
  to_payment_account_id: number | null;
  amount: number;
  // "YYYY-MM-DD"
  occurred_at: string;
  description?: string | null;
  operation_number?: string | null;
  // Solo el Super Administrador elige la empresa; la tienda, quien no tiene
  // una propia (el backend fuerza el resto).
  company_id?: number;
  business_unit_id?: number;
}

// PUT /cash-movement/transfer/update/:id — campo ausente = no cambia.
export interface UpdateCashTransferDto {
  amount?: number;
  occurred_at?: string;
  from_payment_account_id?: number | null;
  to_payment_account_id?: number | null;
  description?: string | null;
  operation_number?: string | null;
  reason: string;
}

// Resultado de un mes y el IGV estimado para SUNAT (espejo de grulla_be
// cash_movement/services/shared/period_finance.ts). Lo usan Caja y Cierres.
export interface PeriodFinance {
  period: string; // YYYY-MM
  income: number;
  expenses: number;
  adjustments: number;
  result: number; // ingresos − egresos + ajustes
  igv_sales: number; // IGV de los cobros del mes
  igv_purchases: number; // IGV de las compras con factura del mes
  igv_balance: number; // positivo = a pagar; negativo = saldo a favor
  igv_payable: number;
  net_after_igv: number; // resultado − IGV a pagar
}

// GET /cash-movement/month-summary
export interface MonthSummary extends PeriodFinance {
  is_current: boolean; // mes en curso: "lo que va del mes"
}

export interface MonthSummaryParams {
  period: string;
  companyId?: number;
}

// "¿Cómo se calculó el IGV del mes?" (21-nov): los cobros y las compras con
// factura que lo forman. Los totales son los mismos del resumen del mes.
export interface IgvSaleLine {
  payment_id: number;
  paid_at: string; // YYYY-MM-DD
  quotation_id: number;
  client_name: string;
  amount: number; // cobrado (con IGV)
  base: number;
  igv: number;
  invoice_issued: boolean;
}

export interface IgvPurchaseLine {
  invoice_id: number;
  series_number: string | null;
  issue_date: string | null; // YYYY-MM-DD
  supplier_name: string | null;
  first_spent_at: string; // YYYY-MM-DD
  products: string[];
  quotation_ids: number[];
  // Factura de un gasto general (30-nov): en `products` va la descripción del gasto.
  general_expense: boolean;
  amount: number; // pagado (con IGV)
  base: number;
  igv: number;
}

// Lo que NO cuenta para el IGV porque pasó por cuentas de otra empresa (30-nov,
// espejo de IgvThirdPartySummary en grulla_be: igv_breakdown.service.ts).
export interface IgvThirdPartySummary {
  accounts: string[];
  sales_amount: number;
  sales_igv: number;
  purchases_amount: number;
  purchases_igv: number;
}

export interface IgvBreakdown {
  period: string;
  igv_rate: number | null;
  sales: { lines: IgvSaleLine[]; total_amount: number; total_igv: number; truncated: boolean };
  purchases: { lines: IgvPurchaseLine[]; total_amount: number; total_igv: number; truncated: boolean };
  igv_balance: number;
  igv_payable: number;
  third_party?: IgvThirdPartySummary;
}
