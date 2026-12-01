import { zodResolver } from '@hookform/resolvers/zod';
import { CalendarClock, Check } from 'lucide-react';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';

import type { ApiClientError } from '@/config/api.types';
import { useQuotationSettings, useUpdateQuotationSettings } from '@/modules/quotations/hooks/useQuotationSettings';
import {
  MAX_VALIDITY_DAYS,
  MIN_VALIDITY_DAYS,
  quotationSettingsSchema,
  type QuotationSettingsFormValues,
} from '@/modules/quotations/schemas/quotationSettings.schema';
import type { UpdateQuotationSettingsResult } from '@/modules/quotations/types/quotationSettings.types';
import { ConfirmDialog } from '@/presentation/components/shared/ConfirmDialog';
import { RequiredMark } from '@/presentation/components/shared/RequiredMark';
import { ToggleSwitch } from '@/presentation/components/shared/ToggleSwitch';
import { Badge } from '@/presentation/components/shared/ui/badge';
import { Button } from '@/presentation/components/shared/ui/button';
import { Input } from '@/presentation/components/shared/ui/input';
import { Label } from '@/presentation/components/shared/ui/label';
import { Skeleton } from '@/presentation/components/shared/ui/skeleton';

const daysLabel = (days: number) => `${days} ${Math.abs(days) === 1 ? 'día' : 'días'}`;

const savedMessage = (result: UpdateQuotationSettingsResult): string => {
  if (result.recalculated === 0) return 'Configuración de cotizaciones guardada';
  const overdue = result.now_overdue > 0 ? `; ${result.now_overdue} ya pasó su fecha y se vencerá en unos minutos` : '';
  return `Guardado: ${result.recalculated} cotización(es) pendiente(s) con su nueva fecha${overdue}`;
};

// Qué pasa con las pendientes al cambiar los días (decisión del usuario,
// 30-nov: se recalculan corriendo su fecha la diferencia).
const shiftWarning = (from: number, to: number): string => {
  const diff = to - from;
  const direction = diff > 0 ? `se alarga ${daysLabel(diff)}` : `se acorta ${daysLabel(-diff)}`;
  const overdue = diff < 0 ? ' Las que queden con la fecha ya pasada pasarán a Vencidas en unos minutos.' : '';
  return (
    `La vigencia pasa de ${daysLabel(from)} a ${daysLabel(to)}. Las cotizaciones Pendientes sin pagos también cambian: ` +
    `su "válida hasta" ${direction} (y su PDF mostrará la nueva fecha).${overdue} Las nuevas usarán ${daysLabel(to)}.`
  );
};

// Vigencia de las cotizaciones y aviso del último día (pedido del usuario,
// 30-nov): "que sea una configuración por empresa de en cuánto tiempo vence
// una cotización" y "que puedan activar una alerta de que falta un día".
// companyId: solo el Super Administrador (la empresa elegida en la página).
export function QuotationValiditySettingsCard({ companyId }: { companyId?: number }) {
  const { data: settings, isLoading } = useQuotationSettings(companyId, true);
  const { mutate: save, isPending } = useUpdateQuotationSettings();
  const [pending, setPending] = useState<QuotationSettingsFormValues | null>(null);

  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors },
  } = useForm<QuotationSettingsFormValues>({
    resolver: zodResolver(quotationSettingsSchema),
    values: settings
      ? { validity_days: settings.validity_days, expiry_alert_enabled: settings.expiry_alert_enabled }
      : undefined,
  });

  const alertEnabled = useWatch({ control, name: 'expiry_alert_enabled' }) ?? false;

  const persist = (values: QuotationSettingsFormValues) =>
    save(
      { ...values, company_id: companyId },
      {
        onSuccess: (result) => {
          toast.success(savedMessage(result));
          setPending(null);
        },
        onError: (error) => toast.error((error as ApiClientError).message),
      },
    );

  // Si cambian los días, primero se confirma (corre las fechas de las pendientes).
  const onSubmit = (values: QuotationSettingsFormValues) => {
    if (!settings || values.validity_days === settings.validity_days) {
      persist(values);
      return;
    }
    setPending(values);
  };

  if (isLoading || !settings) return <Skeleton className="h-40 w-full" />;

  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm" data-testid="quotation-validity-settings">
      <div className="mb-4 space-y-1">
        <div className="flex items-center gap-1.5">
          <CalendarClock className="size-4 text-primary" />
          <h2 className="text-sm font-semibold">Vigencia de las cotizaciones</h2>
        </div>
        <p className="text-xs text-muted-foreground">
          Si el cliente no acepta la cotización en ese plazo, pasa sola a Vencida. Sale como "válida hasta" en el PDF.
        </p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <div className="space-y-1">
          <Label htmlFor="quotation-validity-days">
            Días de vigencia
            <RequiredMark />
          </Label>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              id="quotation-validity-days"
              type="number"
              inputMode="numeric"
              min={MIN_VALIDITY_DAYS}
              max={MAX_VALIDITY_DAYS}
              step={1}
              className="w-28"
              aria-invalid={Boolean(errors.validity_days)}
              {...register('validity_days', { valueAsNumber: true })}
            />
            <span className="text-sm text-muted-foreground">días desde que se emite</span>
            {settings.uses_default && <Badge variant="muted">Estándar ({daysLabel(settings.default_validity_days)})</Badge>}
          </div>
          {errors.validity_days && (
            <p className="text-xs text-destructive" data-field-error>
              {errors.validity_days.message}
            </p>
          )}
        </div>

        <div className="flex items-start gap-3 rounded-lg border p-3">
          <ToggleSwitch
            id="quotation-expiry-alert"
            label="Avisar el último día de vigencia"
            checked={alertEnabled}
            onCheckedChange={(checked) => setValue('expiry_alert_enabled', checked, { shouldDirty: true })}
          />
          <div className="space-y-0.5">
            <Label htmlFor="quotation-expiry-alert">Avisar el último día de vigencia</Label>
            <p className="text-xs text-muted-foreground">
              Un día antes de que pase a Vencida (desde las 8 a. m.), avisa a todos los que manejan cotizaciones en su tienda: en
              la campana y en el teléfono de quien activó las notificaciones. No avisa de las que ya tienen un pago.
            </p>
          </div>
        </div>

        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={isPending} data-testid="quotation-validity-save">
            <Check className="size-4" />
            Guardar
          </Button>
        </div>
      </form>

      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open) setPending(null);
        }}
        title="¿Cambiar la vigencia de las cotizaciones?"
        description={pending ? shiftWarning(settings.validity_days, pending.validity_days) : ''}
        confirmLabel="Sí, cambiar"
        onConfirm={() => {
          if (pending) persist(pending);
        }}
      />
    </div>
  );
}
