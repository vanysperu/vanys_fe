import { zodResolver } from '@hookform/resolvers/zod';
import { Building2, Check, CreditCard, Eye, EyeOff, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';

import { IMAGE_INPUT_ACCEPT, IMAGE_UPLOAD_HINT, validateImageFile } from '@/lib/imageUpload';
import { digitsFilter, withInputFilter } from '@/lib/inputRestrictions';
import { buildAssetUrl } from '@/lib/utils';
import { useMyDocumentSettings, useUpdateMyDocumentSettings, useUpdatePaymentAccount, useUploadCompanyAsset } from '@/modules/documentSettings/hooks/useDocumentSettings';
import { PaymentAccountForm } from '@/modules/documentSettings/components/PaymentAccountForm';
import { QuotationValiditySettingsCard } from '@/modules/quotations/components/QuotationValiditySettingsCard';
import {
  COMPANY_PHONE_MAX_DIGITS,
  updateDocumentSettingsSchema,
  type UpdateDocumentSettingsFormValues,
} from '@/modules/documentSettings/schemas/documentSettings.schema';
import { useDeleteVariableGeneral, useToggleVariableGeneralStatus, useVariableGenerals } from '@/modules/variableGeneral/hooks/useVariableGeneral';
import { ToggleStatusButton } from '@/presentation/components/shared/ToggleStatusButton';
import { Badge } from '@/presentation/components/shared/ui/badge';
import { CompanyStoreFields } from '@/modules/platform/components/CompanyStoreFields';
import { PageHeader } from '@/presentation/components/shared/PageHeader';
import { useAccess, usePermissionButton } from '@/presentation/hooks/shared/useAccess';
import { Button } from '@/presentation/components/shared/ui/button';
import { Input } from '@/presentation/components/shared/ui/input';
import { Label } from '@/presentation/components/shared/ui/label';
import { Skeleton } from '@/presentation/components/shared/ui/skeleton';
import { Textarea } from '@/presentation/components/shared/ui/textarea';
import type { ApiClientError } from '@/config/api.types';

const PAYMENT_ACCOUNT_CATEGORY = 'payment_account';
const TYPE_LABEL: Record<string, string> = { bank: 'Cuenta bancaria', yape: 'Yape', plin: 'Plin' };

// Lo que aparece impreso en el PDF de cada cotización: logo/dirección de
// la empresa (arriba) y las cuentas para pagar (abajo, con QR opcional) —
// pedido explícito: "un lugar donde podamos configurar los documentos que
// genera cada empresa". Es por empresa: cada admin solo ve/edita la suya
// (el backend fuerza company_id desde el token). El Super Administrador
// (sin empresa propia) elige primero la empresa a configurar.
export function DocumentSettingsPage() {
  const { data: access } = useAccess();
  const isSystem = access?.isSystem ?? false;
  const [selectedCompanyId, setSelectedCompanyId] = useState<number | undefined>(undefined);
  const companyId = isSystem ? selectedCompanyId : undefined;
  const ready = !isSystem || Boolean(selectedCompanyId);
  // Vigencia y aviso del último día de las cotizaciones (30-nov): solo administradores.
  const canEditValidity = usePermissionButton('cotizacion.settings.update.button');

  return (
    <div className="space-y-6">
      <PageHeader title="Documentos de la empresa" description="Lo que aparece en el PDF de tus cotizaciones" />
      <CompanyStoreFields companyId={selectedCompanyId} onCompanyChange={setSelectedCompanyId} />
      {ready ? (
        // key: al cambiar de empresa se remontan, sin arrastrar el logo/QR
        // pendiente ni el formulario de la empresa anterior.
        <>
          <CompanyBrandingCard key={`branding-${companyId ?? 'own'}`} companyId={companyId} />
          <PaymentAccountsCard key={`accounts-${companyId ?? 'own'}`} companyId={companyId} />
          {canEditValidity && <QuotationValiditySettingsCard key={`validity-${companyId ?? 'own'}`} companyId={companyId} />}
        </>
      ) : (
        <p className="text-sm text-muted-foreground">Elige la empresa que quieres configurar.</p>
      )}
    </div>
  );
}

// companyId: solo para el Super Administrador (la empresa elegida).
function CompanyBrandingCard({ companyId }: { companyId?: number }) {
  const { data: settings, isLoading } = useMyDocumentSettings(companyId);
  const { mutate: update, isPending: isSaving } = useUpdateMyDocumentSettings();
  const { mutate: uploadAsset, isPending: isUploading } = useUploadCompanyAsset();
  const fileInputRef = useRef<HTMLInputElement>(null);
  // El logo se sube al elegir el archivo (para poder subirlo una sola vez
  // y previsualizarlo), pero NO se guarda en la empresa hasta que se
  // presiona "Guardar" — antes se guardaba solo con seleccionar el
  // archivo, sin dar chance de arrepentirse (pedido explícito del
  // usuario). `undefined` = sin cambio pendiente, se usa settings.logo_url;
  // `null` = quitar el logo al guardar.
  const [pendingLogoUrl, setPendingLogoUrl] = useState<string | null | undefined>(undefined);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<UpdateDocumentSettingsFormValues>({
    resolver: zodResolver(updateDocumentSettingsSchema),
    values: settings
      ? {
          business_name: settings.business_name,
          address: settings.address ?? '',
          phone: settings.phone ?? '',
          legal_terms_caption: settings.legal_terms_caption ?? '',
        }
      : undefined,
  });

  const onSubmit = (values: UpdateDocumentSettingsFormValues) => {
    update(
      { ...values, ...(pendingLogoUrl !== undefined ? { logo_url: pendingLogoUrl } : {}), company_id: companyId },
      {
        onSuccess: () => {
          toast.success('Documentos actualizados');
          setPendingLogoUrl(undefined);
        },
        onError: (error) => toast.error((error as ApiClientError).message),
      },
    );
  };

  const handleLogoChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const invalidReason = validateImageFile(file);
    if (invalidReason) {
      toast.error(invalidReason);
      // Limpia el input para poder volver a elegir (incluso el mismo archivo).
      event.target.value = '';
      return;
    }

    uploadAsset({ file, companyId }, {
      onSuccess: ({ path }) => {
        setPendingLogoUrl(path);
        toast.info('Logo cargado — presiona "Guardar" para aplicarlo');
      },
      onError: (error) => toast.error((error as ApiClientError).message),
    });
  };

  const handleRemoveLogo = () => {
    setPendingLogoUrl(null);
    // Sin esto, volver a elegir el mismo archivo no dispararía onChange.
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  if (isLoading) {
    return <Skeleton className="h-56 w-full" />;
  }

  const logoUrl = buildAssetUrl(pendingLogoUrl === undefined ? settings?.logo_url : pendingLogoUrl);

  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm">
      <div className="mb-4 flex items-center gap-1.5">
        <Building2 className="size-4 text-primary" />
        <h2 className="text-sm font-semibold">Datos de la empresa</h2>
      </div>

      <div className="flex flex-col gap-6 sm:flex-row">
        <div className="flex flex-col items-center gap-2">
          <div className="flex size-24 items-center justify-center overflow-hidden rounded-lg border bg-muted/40">
            {logoUrl ? (
              <img src={logoUrl} alt="Logo" className="size-full object-contain" />
            ) : (
              <Building2 className="size-8 text-muted-foreground" />
            )}
          </div>
          <input ref={fileInputRef} type="file" accept={IMAGE_INPUT_ACCEPT} hidden onChange={handleLogoChange} />
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isUploading}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="size-3.5" /> {isUploading ? 'Subiendo…' : 'Cambiar logo'}
          </Button>
          {logoUrl && (
            <Button type="button" size="sm" variant="ghost" disabled={isUploading} onClick={handleRemoveLogo}>
              <Trash2 className="size-3.5 text-destructive" />
              Quitar logo
            </Button>
          )}
          <p className="text-center text-[11px] text-muted-foreground">{IMAGE_UPLOAD_HINT}</p>
          {pendingLogoUrl !== undefined && <p className="text-[11px] text-muted-foreground">Sin guardar</p>}
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1 sm:col-span-2">
            <Label htmlFor="business_name">Razón social</Label>
            <Input id="business_name" {...register('business_name')} />
            {errors.business_name && <p className="text-xs text-destructive">{errors.business_name.message}</p>}
          </div>
          <div className="space-y-1 sm:col-span-2">
            <Label htmlFor="address">Dirección</Label>
            <Input id="address" placeholder="Av. Los Próceres 123, Lima" {...register('address')} />
            {errors.address && <p className="text-xs text-destructive">{errors.address.message}</p>}
          </div>
          <div className="space-y-1">
            <Label htmlFor="phone">Teléfono</Label>
            {/* Sin maxLength: el filtro ya pone el tope, y así un número pegado
                con espacios no se corta antes de limpiarse (29-nov). */}
            <Input
              id="phone"
              inputMode="numeric"
              {...withInputFilter(register('phone'), digitsFilter(COMPANY_PHONE_MAX_DIGITS))}
            />
            {errors.phone && <p className="text-xs text-destructive">{errors.phone.message}</p>}
          </div>
          <div className="space-y-1 sm:col-span-2">
            <Label htmlFor="legal_terms_caption">Términos y condiciones</Label>
            {/* rows más grande + resize-y: el texto suele ser largo (una
                línea por cada punto numerado), necesita espacio cómodo
                para escribir/revisar sin scrollear a cada rato — pedido
                explícito del usuario ("apertura buena"). En el PDF cada
                línea se imprime como su propia tarjeta numerada. */}
            <Textarea
              id="legal_terms_caption"
              rows={10}
              className="resize-y"
              placeholder={'Un punto por línea, se numeran solos en el PDF, ej.:\n1. El pago del 50% de adelanto es obligatorio para iniciar producción.\n2. Los tiempos de entrega son referenciales.'}
              {...register('legal_terms_caption')}
            />
            {errors.legal_terms_caption && (
              <p className="text-xs text-destructive">{errors.legal_terms_caption.message}</p>
            )}
          </div>
          <div className="flex items-end sm:col-span-2 sm:justify-end">
            <Button type="submit" size="sm" disabled={isSaving}>
              <Check className="size-4" />
              Guardar
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

// companyId: solo para el Super Administrador (la empresa elegida).
function PaymentAccountsCard({ companyId }: { companyId?: number }) {
  // Qué formulario está abierto: 'new' = agregar, un id = editar esa cuenta.
  // Uno solo a la vez.
  const [openForm, setOpenForm] = useState<'new' | number | null>(null);
  const { data, isLoading } = useVariableGenerals({ category: PAYMENT_ACCOUNT_CATEGORY, ignorePagination: true, companyId });
  const { mutate: remove, isPending: isRemoving } = useDeleteVariableGeneral();
  const { mutate: toggleStatus, isPending: isToggling } = useToggleVariableGeneralStatus();
  const { mutate: updateAccount, isPending: isUpdating } = useUpdatePaymentAccount();
  const canUpdate = usePermissionButton('variable_general.update.button');

  // Una cuenta con movimientos no se elimina (su historial en Caja pasaría a
  // "Efectivo"): el backend lo rechaza y se explica por qué; se deshabilita.
  const removeAccount = (accountId: number) =>
    remove(accountId, {
      onSuccess: () => toast.success('Cuenta eliminada'),
      onError: (error) => toast.error((error as ApiClientError).message),
    });
  const toggleAccount = (accountId: number, active: boolean) =>
    toggleStatus(accountId, {
      onSuccess: () => toast.success(active ? 'Cuenta deshabilitada: ya no se ofrece, su historial se conserva' : 'Cuenta habilitada'),
      onError: (error) => toast.error((error as ApiClientError).message),
    });

  // Cuenta interna o externa: un clic, sin abrir el formulario.
  const toggleInQuotation = (accountId: number, show: boolean) =>
    updateAccount(
      { id: accountId, dto: { show_in_quotation: show } },
      {
        onSuccess: () => toast.success(show ? 'La cuenta ahora sale en la cotización' : 'Cuenta interna: ya no sale en la cotización'),
        onError: (error) => toast.error((error as ApiClientError).message),
      },
    );

  // Para el Super Administrador, solo las de la empresa elegida (nunca las
  // de otras empresas mezcladas).
  const accounts = (data?.data ?? []).filter((account) => companyId === undefined || account.company_id === companyId);
  const closeForm = () => setOpenForm(null);

  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm">
      <div className="mb-4 space-y-1">
        <div className="flex items-center gap-1.5">
          <CreditCard className="size-4 text-primary" />
          <h2 className="text-sm font-semibold">Cuentas de pago (bancos, Yape, Plin)</h2>
        </div>
        <p className="text-xs text-muted-foreground">Con el ojo decides cuáles salen en la cotización. Las internas no salen, pero se siguen usando para registrar pagos y gastos.</p>
      </div>

      {isLoading ? (
        <Skeleton className="h-20 w-full" />
      ) : (
        <div className="space-y-2">
          {accounts.length === 0 && <p className="text-sm text-muted-foreground">Sin cuentas registradas.</p>}
          {accounts.map((account) =>
            openForm === account.id ? (
              <PaymentAccountForm key={account.id} account={account} companyId={companyId} onDone={closeForm} />
            ) : (
              <div key={account.id} className="flex items-center justify-between gap-3 rounded-lg border p-2.5">
                <div className="flex items-center gap-2.5">
                  {account.ref2 && (
                    <img src={buildAssetUrl(account.ref2) ?? undefined} alt="QR" className="size-10 rounded border object-contain" />
                  )}
                  <div>
                    <p className="flex items-center gap-1.5 text-sm font-medium">
                      {account.name}
                      {account.is_deleted && <Badge variant="outline">Deshabilitada</Badge>}
                      {!account.show_in_quotation && (
                        <Badge variant="muted" title="No sale en la cotización">
                          Interna
                        </Badge>
                      )}
                      {account.is_third_party && (
                        <Badge variant="outline" title="Lo que entra aquí lo factura esa empresa: no cuenta para tu IGV a pagar">
                          Otra empresa
                        </Badge>
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {TYPE_LABEL[account.prefix_id] ?? account.prefix_id} · {account.ref1}
                      {account.prefix_id === 'bank' && account.ref3 ? ` · CCI ${account.ref3}` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {canUpdate && (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="size-8"
                      title={account.show_in_quotation ? 'Sale en la cotización: clic para ocultarla' : 'No sale en la cotización: clic para mostrarla'}
                      aria-label={account.show_in_quotation ? 'Ocultar de la cotización' : 'Mostrar en la cotización'}
                      aria-pressed={account.show_in_quotation}
                      disabled={isUpdating}
                      data-testid={`account-quotation-${account.id}`}
                      onClick={() => toggleInQuotation(account.id, !account.show_in_quotation)}
                    >
                      {account.show_in_quotation ? <Eye className="size-4" /> : <EyeOff className="size-4 text-muted-foreground" />}
                    </Button>
                  )}
                  {canUpdate && (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="size-8"
                      title="Editar cuenta"
                      aria-label="Editar cuenta"
                      data-testid={`account-edit-${account.id}`}
                      onClick={() => setOpenForm(account.id)}
                    >
                      <Pencil className="size-4" />
                    </Button>
                  )}
                  <ToggleStatusButton
                    active={!account.is_deleted}
                    disabled={isToggling}
                    entityLabel="cuenta"
                    onToggle={() => toggleAccount(account.id, !account.is_deleted)}
                  />
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    title="Eliminar cuenta"
                    aria-label="Eliminar cuenta"
                    disabled={isRemoving}
                    onClick={() => removeAccount(account.id)}
                  >
                    <Trash2 className="size-4 text-destructive" />
                  </Button>
                </div>
              </div>
            ),
          )}
        </div>
      )}

      <div className="mt-3">
        {openForm === 'new' ? (
          <PaymentAccountForm account={null} companyId={companyId} onDone={closeForm} />
        ) : (
          <Button type="button" size="sm" variant="outline" onClick={() => setOpenForm('new')}>
            <Plus className="size-4" />
            Agregar cuenta
          </Button>
        )}
      </div>
    </div>
  );
}
