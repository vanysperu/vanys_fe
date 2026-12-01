import { Receipt } from 'lucide-react';

import { cn } from '@/lib/utils';
import type { ExpenseInvoiceRef } from '@/modules/invoices/types/invoice.types';

interface ExpenseInvoiceButtonProps {
  invoice: ExpenseInvoiceRef | null;
  // El rol puede registrar la factura de un gasto general.
  canRegister: boolean;
  // Qué gasto es (para el lector de pantalla).
  label: string;
  onOpen: () => void;
  testId?: string;
}

// Factura de un gasto general en su fila (Deudas a personal y Caja, 30-nov):
// sin factura, un ícono para registrarla; con factura, su estado ("Factura" o
// "Falta subir"), que abre el mismo diálogo para subir el archivo.
export function ExpenseInvoiceButton({ invoice, canRegister, label, onOpen, testId }: ExpenseInvoiceButtonProps) {
  if (!invoice && !canRegister) return null;
  if (!invoice) {
    return (
      <button
        type="button"
        title="Registrar factura"
        aria-label={`Registrar factura de ${label}`}
        onClick={onOpen}
        className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary"
        data-testid={testId}
      >
        <Receipt className="size-4" />
      </button>
    );
  }
  return (
    <button
      type="button"
      title={invoice.has_file ? 'Factura registrada con su archivo' : 'Factura registrada: falta subir el archivo'}
      aria-label={`Factura de ${label}`}
      onClick={onOpen}
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap transition-colors',
        // Mismos tonos que Badge success / warning.
        invoice.has_file ? 'bg-success/10 text-success hover:bg-success/20' : 'bg-warning/12 text-warning hover:bg-warning/20',
      )}
      data-testid={testId}
    >
      <Receipt className="size-3" />
      {invoice.has_file ? 'Factura' : 'Falta subir'}
    </button>
  );
}
