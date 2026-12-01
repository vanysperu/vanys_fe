import { ExternalLink, FileText, Upload } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';

import type { ApiClientError } from '@/config/api.types';
import { formatDate } from '@/lib/dateUtils';
import { CountsForIgvField } from '@/modules/invoices/components/CountsForIgvField';
import { InvoiceDetailsFields } from '@/modules/invoices/components/InvoiceDetailsFields';
import { InvoiceFileField } from '@/modules/invoices/components/InvoiceFileField';
import { useRegisterGeneralExpenseInvoice, useUploadInvoiceFile } from '@/modules/invoices/hooks/useInvoices';
import {
  INVOICE_DUPLICATE_CODE,
  type ExpenseInvoiceRef,
  type GeneralExpenseInvoiceDto,
  type GeneralExpenseSource,
} from '@/modules/invoices/types/invoice.types';
import { invoiceSearchText } from '@/modules/invoices/utils/generalExpense';
import {
  EMPTY_INVOICE_DETAILS,
  invoiceDetailsDto,
  invoiceDetailsError,
  type InvoiceDetailsValue,
} from '@/modules/invoices/utils/invoiceDetails';
import { formatMoney } from '@/modules/moneyCorrections/utils/correctionChanges';
import { ConfirmDialog } from '@/presentation/components/shared/ConfirmDialog';
import { Badge } from '@/presentation/components/shared/ui/badge';
import { Button } from '@/presentation/components/shared/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/presentation/components/shared/ui/dialog';
import { Label } from '@/presentation/components/shared/ui/label';
import { usePermissionButton } from '@/presentation/hooks/shared/useAccess';

// Gasto general (30-nov) tal como lo ve su fila: deuda manual a un trabajador
// (Deudas a personal / Caja) o egreso manual de Caja.
export interface GeneralExpenseTarget {
  source: GeneralExpenseSource;
  id: number;
  description: string;
  amount: number;
  date: string; // YYYY-MM-DD
  invoice: ExpenseInvoiceRef | null;
}

interface GeneralExpenseInvoiceDialogProps {
  expense: GeneralExpenseTarget | null;
  companyId?: number;
  onClose: () => void;
}

/**
 * Factura de un gasto general (pedido del usuario, 30-nov: "ingresé una deuda
 * de personal, una cena con inversionistas en la que se pidió factura, y no me
 * dio opción de colocarle factura"). Sin factura: se registra con sus datos,
 * su archivo y si cuenta para el IGV de compras. Con factura: su estado y, si
 * falta, subir el archivo. Lo demás (datos, "No se consiguió") está en Facturas.
 */
export function GeneralExpenseInvoiceDialog({ expense, companyId, onClose }: GeneralExpenseInvoiceDialogProps) {
  if (!expense) return null;
  // key: otro gasto arranca con el formulario vacío.
  return <GeneralExpenseInvoiceContent key={`${expense.source}-${expense.id}`} expense={expense} companyId={companyId} onClose={onClose} />;
}

function GeneralExpenseInvoiceContent({ expense, companyId, onClose }: { expense: GeneralExpenseTarget; companyId?: number; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg" data-testid="general-expense-invoice-dialog">
        <DialogHeader>
          <DialogTitle>Factura del gasto</DialogTitle>
          <DialogDescription>
            {expense.description} · {formatDate(expense.date)} · {formatMoney(expense.amount)}
          </DialogDescription>
        </DialogHeader>
        {expense.invoice ? (
          <InvoiceStatus expense={expense} invoice={expense.invoice} onClose={onClose} />
        ) : (
          <RegisterInvoiceForm expense={expense} companyId={companyId} onClose={onClose} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function RegisterInvoiceForm({ expense, companyId, onClose }: { expense: GeneralExpenseTarget; companyId?: number; onClose: () => void }) {
  // El total arranca con el monto del gasto (se puede corregir).
  const [details, setDetails] = useState<InvoiceDetailsValue>({ ...EMPTY_INVOICE_DETAILS, total: String(expense.amount) });
  const [file, setFile] = useState<File | null>(null);
  const [countsForIgv, setCountsForIgv] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<GeneralExpenseInvoiceDto | null>(null);
  const { mutate: register, isPending } = useRegisterGeneralExpenseInvoice();

  const send = (dto: GeneralExpenseInvoiceDto) =>
    register(dto, {
      onSuccess: (result) => {
        toast.success(countsForIgv ? 'Factura registrada: su IGV ya cuenta en Caja' : 'Factura registrada');
        if (result.file_error) toast.warning(`El archivo no se guardó: ${result.file_error}. Súbelo desde Facturas → "Faltan subir".`);
        onClose();
      },
      onError: (failure) => {
        const apiError = failure as ApiClientError;
        if (apiError.code === INVOICE_DUPLICATE_CODE) {
          setDuplicate(dto);
          return;
        }
        toast.error(apiError.message);
      },
    });

  const submit = () => {
    const detailsError = invoiceDetailsError(details);
    if (detailsError) {
      setError(detailsError);
      return;
    }
    send({ source: expense.source, source_id: expense.id, counts_for_igv: countsForIgv, ...invoiceDetailsDto(details), file });
  };

  return (
    <>
      <div className="space-y-3">
        <InvoiceDetailsFields
          value={details}
          companyId={companyId}
          idPrefix="expense-invoice-"
          onChange={(next) => {
            setDetails(next);
            setError(null);
          }}
        />
        <CountsForIgvField id="expense-invoice-igv" checked={countsForIgv} onChange={setCountsForIgv} />
        <div className="space-y-1">
          <Label className="text-xs">Archivo (foto o PDF)</Label>
          <InvoiceFileField value={file} onChange={setFile} />
          {!file && <p className="text-xs text-muted-foreground">Si no la adjuntas ahora, quedará en Facturas → "Faltan subir".</p>}
        </div>
        {error && <p className="text-xs text-destructive">{error}</p>}
      </div>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="button" onClick={submit} disabled={isPending} data-testid="expense-invoice-save">
          <FileText className="size-4" />
          {isPending ? 'Guardando…' : 'Guardar factura'}
        </Button>
      </DialogFooter>

      <ConfirmDialog
        open={duplicate !== null}
        onOpenChange={(next) => !next && setDuplicate(null)}
        title="¿Factura repetida?"
        description="Ya hay una factura con ese número de este proveedor. Regístrala solo si de verdad es otro documento."
        confirmLabel="Sí, registrarla"
        onConfirm={() => {
          if (!duplicate) return;
          const dto = duplicate;
          setDuplicate(null);
          send({ ...dto, allow_duplicate: true });
        }}
      />
    </>
  );
}

function InvoiceStatus({ expense, invoice, onClose }: { expense: GeneralExpenseTarget; invoice: ExpenseInvoiceRef; onClose: () => void }) {
  const canUpload = usePermissionButton('invoice.file.upload.button');
  const [file, setFile] = useState<File | null>(null);
  const { mutate: upload, isPending } = useUploadInvoiceFile();
  const name = invoice.series_number ? `Factura ${invoice.series_number}` : `Factura #${invoice.id}`;
  const search = encodeURIComponent(invoiceSearchText(invoice, expense.description));

  const save = () => {
    if (!file) return;
    upload(
      { invoiceId: invoice.id, file },
      {
        onSuccess: () => {
          toast.success('Archivo de la factura guardado');
          onClose();
        },
        onError: (failure) => toast.error((failure as ApiClientError).message),
      },
    );
  };

  return (
    <>
      <div className="space-y-3">
        <div className="flex items-center gap-2 rounded-md border bg-muted/30 p-2.5 text-sm">
          <FileText className="size-4 text-muted-foreground" />
          <span className="flex-1 font-medium">{name}</span>
          <Badge variant={invoice.has_file ? 'success' : 'warning'}>{invoice.has_file ? 'Con archivo' : 'Falta subir'}</Badge>
        </div>
        {!invoice.has_file && canUpload && (
          <div className="space-y-1">
            <Label className="text-xs">Archivo (foto o PDF)</Label>
            <InvoiceFileField value={file} onChange={setFile} />
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          Sus datos, si cuenta para el IGV y "No se consiguió la factura" están en{' '}
          <Link to={`/facturas?search=${search}`} className="inline-flex items-center gap-0.5 font-medium text-primary hover:underline">
            Facturas <ExternalLink className="size-3" />
          </Link>
          .
        </p>
      </div>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose}>
          Cerrar
        </Button>
        {!invoice.has_file && canUpload && (
          <Button type="button" onClick={save} disabled={!file || isPending}>
            <Upload className="size-4" />
            {isPending ? 'Guardando…' : 'Guardar archivo'}
          </Button>
        )}
      </DialogFooter>
    </>
  );
}
