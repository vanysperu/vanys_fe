import type { ExpenseInvoiceRef, InvoiceGeneralExpense } from '@/modules/invoices/types/invoice.types';

// Quién o qué pagó un gasto general (30-nov): el trabajador de la deuda o Caja.
export const generalExpenseOrigin = (expense: Pick<InvoiceGeneralExpense, 'source' | 'worker_name'>): string =>
  expense.source === 'employee_debt' ? `Pagó ${expense.worker_name ?? 'un trabajador'}` : 'Egreso de Caja';

// Texto para buscar la factura en Facturas desde la fila del gasto.
export const invoiceSearchText = (invoice: ExpenseInvoiceRef, description: string): string =>
  invoice.series_number ?? description;
