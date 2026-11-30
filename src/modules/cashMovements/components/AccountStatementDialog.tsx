import { useState } from 'react';

import { todayLocalDateString } from '@/lib/dateUtils';
import { exportAccountStatement } from '@/modules/cashMovements/api/cashMovements.api';
import { DateRangeFilter, type DateRangeValue } from '@/presentation/components/shared/DateRangeFilter';
import { ExportExcelButton } from '@/presentation/components/shared/ExportExcelButton';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/presentation/components/shared/ui/dialog';
import { Label } from '@/presentation/components/shared/ui/label';

export interface StatementAccount {
  // null = Efectivo.
  paymentAccountId: number | null;
  name: string;
}

interface AccountStatementDialogProps {
  account: StatementAccount | null;
  companyId?: number;
  onClose: () => void;
}

// Mes en curso: del día 1 a hoy.
const currentMonth = (): DateRangeValue => {
  const today = todayLocalDateString();
  return { dateFrom: `${today.slice(0, 8)}01`, dateTo: today };
};

// Nombre de archivo sin tildes ni espacios ("BCP Soles" -> "bcp-soles").
const slugOf = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'cuenta';

// Estado de cuenta de una cuenta en Excel (pedido del usuario, 30-nov): saldo
// al inicio del rango, cada movimiento con el saldo después de él y el saldo
// final. Mismos números que Caja y los cierres (el backend arma el archivo).
export function AccountStatementDialog({ account, companyId, onClose }: AccountStatementDialogProps) {
  const [range, setRange] = useState<DateRangeValue>(currentMonth);
  const { dateFrom, dateTo } = range;
  const ready = Boolean(account && dateFrom && dateTo);

  return (
    <Dialog open={account !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Estado de cuenta: {account?.name}</DialogTitle>
          <DialogDescription>
            Los movimientos de la cuenta en las fechas que elijas, con el saldo al inicio, después de cada movimiento y al final.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="account-statement-range">Fechas</Label>
          <DateRangeFilter id="account-statement-range" placeholder="Elige desde y hasta" value={range} onChange={setRange} />
        </div>
        <div className="flex justify-end">
          {ready && account && dateFrom && dateTo ? (
            <ExportExcelButton
              label="Descargar Excel"
              onExport={() =>
                exportAccountStatement({ paymentAccountId: account.paymentAccountId ?? 'cash', dateFrom, dateTo, companyId })
              }
              fileName={`estado-de-cuenta-${slugOf(account.name)}-${dateFrom}-a-${dateTo}.xlsx`}
            />
          ) : (
            <p className="text-xs text-muted-foreground">Elige desde y hasta para descargar.</p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
