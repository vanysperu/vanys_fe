import { useEffect, useState, type ReactNode } from 'react';
import { toast } from 'sonner';

import { downloadBlob } from '@/lib/downloadBlob';
import { AcceptQuotationDialog, type AcceptQuotationTarget } from '@/modules/quotations/components/AcceptQuotationDialog';
import { FinishQuotationDialog, type FinishQuotationTarget } from '@/modules/quotations/components/FinishQuotationDialog';
import { shouldAskForAdvance } from '@/modules/quotations/utils/advancePayment';
import { QuotationExpensesSection } from '@/modules/quotations/components/QuotationExpensesSection';
import { QuotationPurchaseOrdersSection } from '@/modules/purchaseOrders/components/QuotationPurchaseOrdersSection';
import { QuotationItemsKanban } from '@/modules/quotations/components/QuotationItemsKanban';
import { ExcludeItemButton, ExcludedItemsList, ExclusionUnavailableNotice } from '@/modules/quotations/components/QuotationItemExclusion';
import { ForceStatusControl } from '@/modules/quotations/components/ForceStatusControl';
import { QuotationMockupsSection } from '@/modules/quotations/components/QuotationMockupsSection';
import { describeItemDiscount } from '@/modules/quotations/utils/itemDiscount';
import { QuotationItemVariant } from '@/modules/quotations/components/QuotationItemVariant';
import { MinOrderNotice } from '@/modules/quotations/components/MinOrderNotice';
import { QuotationPaymentsSection } from '@/modules/quotations/components/QuotationPaymentsSection';
import { QuotationTimeline } from '@/modules/quotations/components/QuotationTimeline';
import { QuotationProfitSection } from '@/modules/quotations/components/QuotationProfitSection';
import { ResetQuotationDialog } from '@/modules/quotations/components/ResetQuotationDialog';
import { QuotationPdfPreviewDialog } from '@/modules/quotations/components/QuotationPdfPreviewDialog';
import { QuotationShareDialog } from '@/modules/quotations/components/share/QuotationShareDialog';
import { useChangeQuotationStatus, useDownloadQuotationPdf, useQuotation } from '@/modules/quotations/hooks/useQuotations';
import { ArrowRight, Download, Eye, PencilLine, RotateCcw, Share2, Truck } from 'lucide-react';
import { GuideFormDialog } from '@/modules/dispatchGuides/components/GuideFormDialog';
import { QuotationGuides } from '@/modules/dispatchGuides/components/QuotationGuides';
import { CreateQuotationDialog } from '@/modules/quotations/components/CreateQuotationDialog';
import {
  QUOTATION_ACTIVE_STATUSES,
  QUOTATION_ITEM_PRICING_MODE_LABEL,
  QUOTATION_STATUS_LABEL,
  getForwardTransitions,
  type QuotationItem,
  type QuotationStatus,
} from '@/modules/quotations/types/quotation.types';
import { allocateIgvByLine, type LineIgvAmounts } from '@/modules/quotations/utils/quotationAmounts';
import { useCompanyMoneyScale } from '@/presentation/hooks/shared/useCompanyMoneyScale';
import { Badge } from '@/presentation/components/shared/ui/badge';
import { Button } from '@/presentation/components/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/presentation/components/shared/ui/dialog';
import { Skeleton } from '@/presentation/components/shared/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/presentation/components/shared/ui/tabs';
import { useAccess, useCompanyFeature, usePermissionButton } from '@/presentation/hooks/shared/useAccess';
import { useIsMobile } from '@/presentation/hooks/use-mobile';
import type { ApiClientError } from '@/config/api.types';
import { formatSolesPlain, toMoneyFixed, toPriceFixed } from '@/lib/money';

function money(n: number) {
  return formatSolesPlain(n);
}

// Ítems de la cotización como tarjetas (celular): nombre y técnica arriba,
// cantidad/modo/precio en una línea y los montos abajo, con el total a la
// vista sin tener que deslizar una tabla de lado.
function QuotationItemCards({
  rows,
  includesIgv,
  action,
}: {
  rows: Array<{ line: QuotationItem; amounts: LineIgvAmounts }>;
  includesIgv: boolean;
  // Acción opcional por tarjeta (ej. "No aceptado").
  action?: (item: QuotationItem) => ReactNode;
}) {
  return (
    <ul className="space-y-2" data-testid="quotation-item-cards">
      {rows.map(({ line: item, amounts: { subtotal, igv, total } }) => {
        return (
          <li key={item.id} className="rounded-lg border bg-card p-3 text-sm">
            <div className="flex items-start justify-between gap-2">
              <p className="font-medium">{item.product?.name}</p>
              {action?.(item)}
            </div>
            <QuotationItemVariant item={item} />
            <MinOrderNotice quantity={item.quantity} minOrderQuantity={item.product?.min_order_quantity} showWhenMet={false} />
            <p className="text-xs text-muted-foreground">{item.technique?.name ?? 'Sin personalización'}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Cant. <span className="font-mono-nums text-foreground">{item.quantity}</span> ·{' '}
              {QUOTATION_ITEM_PRICING_MODE_LABEL[item.pricing_mode]} · S/ {toPriceFixed(item.unit_price)} c/u
              {describeItemDiscount(item) && (
                <span className="ml-1 font-medium text-success">
                  ({describeItemDiscount(item)}, antes S/ {toPriceFixed(item.list_unit_price)})
                </span>
              )}
            </p>
            <dl className="mt-2 space-y-0.5 rounded-md bg-muted/60 px-3 py-2 text-xs">
              {includesIgv && (
                <>
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Subtotal</dt>
                    <dd className="font-mono-nums">S/ {toMoneyFixed(subtotal)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">IGV</dt>
                    <dd className="font-mono-nums">S/ {toMoneyFixed(igv)}</dd>
                  </div>
                </>
              )}
              <div className="flex items-baseline justify-between">
                <dt className="font-medium">{includesIgv ? 'Total' : 'Total (sin IGV)'}</dt>
                <dd className="font-mono-nums text-sm font-semibold text-primary">S/ {toMoneyFixed(total)}</dd>
              </div>
            </dl>
          </li>
        );
      })}
    </ul>
  );
}

// Botones que llevan a un estado "de salida/excepción" (rojo) vs. flujo
// principal (primario) — mismo criterio visual que el diagrama de estados.
const EXIT_STATUSES: QuotationStatus[] = ['rejected', 'expired', 'cancelled'];

type QuotationDetailTab = 'products' | 'mockups' | 'payments' | 'expenses' | 'purchase-orders' | 'profit' | 'timeline';

interface QuotationDetailDialogProps {
  quotationId: number | null;
  onClose: () => void;
  // Permite abrir el modal directo en una pestaña específica (ej. el botón
  // "Añadir pago" de la fila de la lista, sin pasar primero por Productos).
  initialTab?: QuotationDetailTab;
}

export function QuotationDetailDialog({ quotationId, onClose, initialTab = 'products' }: QuotationDetailDialogProps) {
  const open = quotationId !== null;
  const [tab, setTab] = useState<QuotationDetailTab>(initialTab);
  const { data: quotation, isLoading } = useQuotation(quotationId ?? 0, open);

  // Reinicia a la pestaña pedida cada vez que se abre una cotización
  // distinta (o la misma con otro botón de acceso rápido).
  useEffect(() => {
    if (open) setTab(initialTab);
  }, [quotationId, initialTab, open]);
  const { mutate: changeStatus, isPending } = useChangeQuotationStatus(quotationId ?? 0);
  const canChangeStatus = usePermissionButton('cotizacion.changeStatus.button');
  const canMoveStage = usePermissionButton('cotizacion.item.changeStage.button');
  const canRegisterPayment = usePermissionButton('cotizacion.payment.create.button');
  const canRegisterExpense = usePermissionButton('cotizacion.expense.create.button');
  const canCreatePurchaseOrder = usePermissionButton('purchase_order.create.button');
  const canComplete = usePermissionButton('cotizacion.complete.button');
  // Ganancia: información de gestión, solo para los roles con el permiso.
  const canViewProfit = usePermissionButton('cotizacion.profit.view.button');
  // Recurso exclusivo de plataforma: solo le llega al Super Administrador.
  const canReset = usePermissionButton('cotizacion.reset.button');
  // Compartir con el cliente (Sprint 2, ítem 7): enlace público, WhatsApp y correo.
  // Los tres hooks se llaman siempre (nunca dentro de un ||: rompería el
  // orden de los hooks de React).
  const canShareWhatsapp = usePermissionButton('cotizacion.share.whatsapp.button');
  const canShareEmail = usePermissionButton('cotizacion.share.email.button');
  const canToggleLink = usePermissionButton('cotizacion.publicLink.toggle.button');
  const canShare = canShareWhatsapp || canShareEmail || canToggleLink;
  const [shareOpen, setShareOpen] = useState(false);
  // Producto no aceptado por el cliente (pedido del usuario, 14-nov).
  const canExcludeItems = usePermissionButton('cotizacion.item.exclude.button');
  // Cambiar a cualquier estado: solo administradores y Super Admin (21-nov).
  const canForceStatus = usePermissionButton('cotizacion.forceStatus.button');
  // Guía de remisión (Sprint 2, ítem 1): se arma desde una cotización Lista o Entregada.
  const canCreateGuide = usePermissionButton('dispatch_guide.create.button');
  const hasGuides = useCompanyFeature('dispatch_guide');
  const { data: access } = useAccess();
  const [guideOpen, setGuideOpen] = useState(false);
  const [resettingId, setResettingId] = useState<number | null>(null);
  const { mutate: downloadPdf } = useDownloadQuotationPdf();
  const [previewOpen, setPreviewOpen] = useState(false);
  // Cotización que se está aceptando: abre el modal "¿pagó adelanto?".
  const [accepting, setAccepting] = useState<AcceptQuotationTarget | null>(null);
  // Cotización que se está cerrando: abre el modal "¿emitimos factura?".
  const [finishing, setFinishing] = useState<FinishQuotationTarget | null>(null);

  const handleTransition = (status: QuotationStatus) => {
    if (!quotation) return;
    const askForAdvance = shouldAskForAdvance({
      currentStatus: quotation.status,
      nextStatus: status,
      balance: Number(quotation.total) - Number(quotation.total_paid),
      canRegisterPayment,
    });
    if (askForAdvance) {
      setAccepting({
        id: quotation.id,
        total: Number(quotation.total),
        total_paid: Number(quotation.total_paid),
        clientName: quotation.client?.name,
        companyId: quotation.company_id,
      });
      return;
    }
    if (status === 'finished') {
      setFinishing({ id: quotation.id, clientName: quotation.client?.name });
      return;
    }
    changeStatus({ status }, {
      onSuccess: () => toast.success(`Cotización marcada como "${QUOTATION_STATUS_LABEL[status]}"`),
      onError: (error) => toast.error((error as ApiClientError).message),
    });
  };

  const handleDownloadPdf = () => {
    if (!quotationId) return;
    downloadPdf(quotationId, {
      onSuccess: (blob) => {
        // Se descarga directo, nunca se guarda en el servidor — cada
        // click genera el PDF al vuelo (pedido explícito del usuario).
        downloadBlob(blob, `cotizacion-${String(quotationId).padStart(4, '0')}.pdf`);
      },
      onError: (error) => toast.error((error as ApiClientError).message),
    });
  };

  const allowedNext = quotation ? getForwardTransitions(quotation.status) : [];
  const balance = quotation ? Number(quotation.total) - Number(quotation.total_paid) : 0;
  // Pagos, gastos, compras y producción solo en una cotización activa
  // (QUOTATION_ACTIVE_STATUSES; el backend responde 409 en el resto). El
  // adelanto al aceptar una Pendiente va por AcceptQuotationDialog y sigue
  // dependiendo solo del permiso (canRegisterPayment, en handleTransition).
  const isActive = Boolean(quotation && QUOTATION_ACTIVE_STATUSES.includes(quotation.status));
  const isQuoteRequested = quotation?.status === 'quote_requested';
  const inactiveNotice = !quotation || isActive
    ? null
    : isQuoteRequested
      ? 'Pedido recibido desde la web. Complétalo (técnica, precio y productos que falten — ver Historial) y pásalo a Pendiente para enviárselo al cliente.'
      : quotation.status === 'pending'
        ? 'Esta cotización todavía no fue aceptada. Acéptala para registrar pagos, gastos y compras, o avanzar la producción.'
        : `Esta cotización está "${QUOTATION_STATUS_LABEL[quotation.status]}": ya no admite pagos, gastos, compras ni cambios en la producción.`;
  // IGV de cada ítem (pedido explícito del usuario: "no se ve claro cuánto
  // hay que pagar ni su IGV por fila"): el IGV real cobrado (total -
  // subtotal, así coincide aunque el % configurado cambie después) repartido
  // entre los ítems con el MISMO reparto que el PDF. Antes cada ítem
  // redondeaba su propia parte y las filas podían no sumar el total.
  // Productos que el cliente no aceptó: no suman (el total del backend ya no
  // los cuenta), así que el reparto del IGV va solo sobre los aceptados.
  const acceptedItems = quotation ? quotation.items.filter((item) => !item.is_excluded) : [];
  const excludedItems = quotation ? quotation.items.filter((item) => item.is_excluded) : [];
  const canEditItems = Boolean(quotation && !['rejected', 'cancelled', 'expired', 'finished'].includes(quotation.status));
  // «No aceptado» se muestra a quien tiene el permiso; si no se puede usar
  // (cotización cerrada o un solo producto aceptado) queda deshabilitado con
  // el motivo, en vez de desaparecer (pedido del usuario, 21-nov).
  const showExcludeAction = canExcludeItems;
  const excludeUnavailableReason = !canEditItems
    ? 'la cotización está cerrada.'
    : acceptedItems.length <= 1
      ? 'debe quedar al menos un producto aceptado en la cotización.'
      : null;
  // IGV por producto con los decimales de la empresa (02-dic, "Montos con 4
  // decimales"), igual que el PDF.
  const moneyScale = useCompanyMoneyScale(quotation?.company_id);
  const itemRows = quotation
    ? allocateIgvByLine(
        acceptedItems,
        quotation.includes_igv ? Number(quotation.total) - Number(quotation.subtotal) : 0,
        moneyScale,
      )
    : [];
  // En el celular los ítems van como tarjetas: en la tabla los nombres se
  // partían en varias líneas y el total quedaba fuera de la vista.
  const isMobile = useIsMobile();

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent expandable defaultExpanded className="sm:max-w-3xl">
        <DialogHeader>
          <div className="flex items-center justify-between gap-3 pr-12">
            <DialogTitle>Cotización #{quotationId}</DialogTitle>
            {quotation && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  title="Vista previa del PDF"
                  onClick={() => setPreviewOpen(true)}
                  className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <Eye className="size-4" />
                </button>
                <button
                  type="button"
                  title="Descargar PDF"
                  onClick={handleDownloadPdf}
                  className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <Download className="size-4" />
                </button>
                {canCreateGuide && (hasGuides || access?.isSystem) && (quotation.status === 'ready' || quotation.status === 'delivered') && (
                  <button
                    type="button"
                    title="Armar guía de remisión"
                    aria-label="Armar guía de remisión"
                    onClick={() => setGuideOpen(true)}
                    className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    <Truck className="size-4" />
                  </button>
                )}
                {/* Una "Pendiente de cotizar" (pedido de la web) todavía no se comparte. */}
                {canShare && quotation.status !== 'quote_requested' && (
                  <button
                    type="button"
                    title="Compartir con el cliente"
                    aria-label="Compartir con el cliente"
                    onClick={() => setShareOpen(true)}
                    className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    <Share2 className="size-4" />
                  </button>
                )}
              </div>
            )}
          </div>
        </DialogHeader>

        <QuotationPdfPreviewDialog quotationId={previewOpen ? quotationId : null} onClose={() => setPreviewOpen(false)} />
        {quotation && shareOpen && (
          <QuotationShareDialog quotation={quotation} open={shareOpen} onClose={() => setShareOpen(false)} />
        )}
        {quotationId && guideOpen && (
          <GuideFormDialog
            source={{ quotationId }}
            onClose={() => setGuideOpen(false)}
            onSaved={(guide) =>
              toast.success(`Borrador de guía #${guide.id} guardado`, {
                // Sin botón en el aviso: con esta ventana abierta el resto de la pantalla
                // está bloqueado y no se podría tocar. El camino es la franja "Guías de
                // remisión" de esta misma cotización.
                description: 'La ves arriba, en "Guías de remisión", y en Logística → Guías. Al emitirla en SUNAT, regístrala ahí con su número y su PDF.',
                duration: 12_000,
              })
            }
          />
        )}
        <AcceptQuotationDialog quotation={accepting} onClose={() => setAccepting(null)} />
        <FinishQuotationDialog quotation={finishing} onClose={() => setFinishing(null)} />
        <ResetQuotationDialog quotationId={resettingId} onClose={() => setResettingId(null)} />

        {isLoading && (
          <div className="space-y-3">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-24 w-full" />
          </div>
        )}

        {quotation && (
          // min-w-0: DialogContent es un grid — sin esto, este hijo (que
          // contiene el kanban ancho) se niega a encogerse por debajo de su
          // contenido y en vez de scrollear adentro empuja TODO el modal
          // (y hasta la página) a ser más ancho que la pantalla. El min-w-0
          // que ya tenía el propio DialogContent no alcanza: hay que
          // ponerlo también en cada hijo de la cadena hasta el que de
          // verdad scrollea (ver Tabs/TabsContent más abajo).
          <div className="min-w-0 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Cliente</p>
                <p className="font-medium">{quotation.client?.name}</p>
                {quotation.billing_name && (
                  <p className="text-xs text-muted-foreground">
                    Se factura a nombre de: <span className="font-medium">{quotation.billing_name}</span>
                    {quotation.billing_document_number ? ` (${quotation.billing_document_number})` : ''}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Badge>{QUOTATION_STATUS_LABEL[quotation.status]}</Badge>
                {canForceStatus && <ForceStatusControl quotationId={quotation.id} currentStatus={quotation.status} />}
              </div>
            </div>

            <QuotationGuides quotationId={quotation.id} enabled={canCreateGuide && (hasGuides || Boolean(access?.isSystem))} />

            {quotation.production_days && (
              <p className="text-sm text-muted-foreground">
                Producción: <span className="font-medium text-foreground">{quotation.production_days}</span>{' '}
                {quotation.production_days === 1 ? 'día hábil' : 'días hábiles'}
              </p>
            )}

            {/* Desglose Subtotal/IGV/Total — antes solo se veía un "Total"
                opaco, sin decir si incluía IGV ni cuánto era (pedido
                explícito del usuario). El monto de IGV se deriva de
                total-subtotal (no del % actual configurado en "Variables
                Generales"): así queda fiel a lo que se cobró de verdad,
                aunque el porcentaje configurado cambie después. */}
            <div className="space-y-1 rounded-lg bg-muted/50 px-3 py-2.5">
              <div className="flex items-center justify-between text-sm text-muted-foreground">
                <span>Subtotal</span>
                <span>{money(quotation.subtotal)}</span>
              </div>
              {quotation.includes_igv && (
                <div className="flex items-center justify-between text-sm text-muted-foreground">
                  <span>IGV</span>
                  <span>{money(Number(quotation.total) - Number(quotation.subtotal))}</span>
                </div>
              )}
              <div className="flex items-center justify-between border-t pt-1">
                <span className="text-sm font-medium">Total</span>
                <span className="text-base font-semibold">{money(quotation.total)}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg bg-muted/50 px-3 py-2">
                <p className="text-xs text-muted-foreground">Pagado</p>
                <p className="text-base font-semibold text-[var(--success)]">{money(quotation.total_paid)}</p>
              </div>
              <div className="rounded-lg bg-muted/50 px-3 py-2">
                <p className="text-xs text-muted-foreground">Saldo</p>
                <p className="text-base font-semibold">{money(balance)}</p>
              </div>
            </div>

            {/* Toda cotización se edita con el mismo formulario de crear
                (pedido explícito del usuario). Un pedido de la web lo usa para
                completarse: técnica, modo de precio y productos que faltaban. */}
            {canComplete && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed px-3 py-2">
                <p className="text-sm text-muted-foreground">
                  {isQuoteRequested
                    ? 'Revisa los productos y define técnica y precio.'
                    : 'Cambia productos, cantidades, colores o datos de esta cotización.'}
                </p>
                <CreateQuotationDialog
                  completeQuotation={quotation}
                  trigger={
                    <Button
                      size="sm"
                      variant="outline"
                      data-testid={isQuoteRequested ? 'complete-quotation-button' : 'edit-quotation-button'}
                    >
                      <PencilLine className="size-4" />
                      {isQuoteRequested ? 'Completar cotización' : 'Editar cotización'}
                    </Button>
                  }
                />
              </div>
            )}

            {canChangeStatus && allowedNext.length > 0 && (
              <div className="space-y-2 border-b pb-4">
                <div>
                  <p className="text-sm font-medium">Avanzar estado</p>
                  <p className="text-xs text-muted-foreground">
                    Para retroceder, arrastra la cotización en el tablero Kanban.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {allowedNext.map((status) => (
                    <Button
                      key={status}
                      size="sm"
                      variant={EXIT_STATUSES.includes(status) ? 'destructive' : 'default'}
                      disabled={isPending}
                      onClick={() => handleTransition(status)}
                    >
                      <ArrowRight className="size-4" />
                      {QUOTATION_STATUS_LABEL[status]}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            {canReset && quotation.status !== 'quote_requested' && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-destructive/40 px-3 py-2">
                <p className="text-xs text-muted-foreground">Volver a Pendiente y borrar todos sus pagos, gastos y compras.</p>
                <Button size="sm" variant="outline" onClick={() => setResettingId(quotation.id)}>
                  <RotateCcw className="size-4" />
                  Resetear
                </Button>
              </div>
            )}

            {/* Por qué no aparecen los botones de pago, gasto, compra ni el
                arrastre de producción: la cotización no está activa. */}
            {inactiveNotice && (
              <p
                className="rounded-lg border border-dashed bg-muted/40 px-3 py-2 text-sm text-muted-foreground"
                data-testid="quotation-inactive-notice"
              >
                {inactiveNotice}
              </p>
            )}

            <Tabs value={tab} onValueChange={(value) => setTab(value as QuotationDetailTab)}>
              <TabsList>
                <TabsTrigger value="products">Productos</TabsTrigger>
                {/* Mockups del equipo (21-nov): se piden solo al abrir la pestaña. */}
                <TabsTrigger value="mockups">Diseños</TabsTrigger>
                <TabsTrigger value="payments">Pagos</TabsTrigger>
                <TabsTrigger value="expenses">Gastos</TabsTrigger>
                <TabsTrigger value="purchase-orders">Compras</TabsTrigger>
                {canViewProfit && <TabsTrigger value="profit">Ganancia</TabsTrigger>}
                <TabsTrigger value="timeline">Historial</TabsTrigger>
              </TabsList>

              <TabsContent value="products" className="space-y-4">
                {isMobile ? (
                  <QuotationItemCards
                    rows={itemRows}
                    includesIgv={Boolean(quotation.includes_igv)}
                    action={showExcludeAction ? (item) => <ExcludeItemButton quotationId={quotation.id} item={item} disabled={excludeUnavailableReason !== null} /> : undefined}
                  />
                ) : (
                /* overflow-x-auto: si la ventana es angosta, la tabla se
                   desliza de lado sin ensanchar el modal. */
                <div className="overflow-x-auto rounded-lg border">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/50 text-left">
                      <tr>
                        <th className="px-3 py-2">Producto</th>
                        <th className="px-3 py-2">Técnica</th>
                        <th className="px-3 py-2 text-right">Cant.</th>
                        <th className="px-3 py-2 text-right">Modo</th>
                        <th className="px-3 py-2 text-right whitespace-nowrap">P. unit.</th>
                        {quotation.includes_igv ? (
                          <>
                            <th className="px-3 py-2 text-right">Subtotal</th>
                            <th className="px-3 py-2 text-right">IGV</th>
                            <th className="px-3 py-2 text-right">Total</th>
                          </>
                        ) : (
                          <th className="px-3 py-2 text-right whitespace-nowrap">Total (sin IGV)</th>
                        )}
                        {showExcludeAction && <th className="px-2 py-2" aria-label="Acciones" />}
                      </tr>
                    </thead>
                    <tbody>
                      {itemRows.map(({ line: item, amounts }) => (
                        <tr key={item.id} className="border-t">
                          <td className="px-3 py-2">
                            {item.product?.name}
                            <QuotationItemVariant item={item} />
                            <MinOrderNotice quantity={item.quantity} minOrderQuantity={item.product?.min_order_quantity} showWhenMet={false} />
                          </td>
                          <td className="px-3 py-2 text-muted-foreground">{item.technique?.name ?? '—'}</td>
                          {/* Cantidad: solo el número (pedido explícito del
                              usuario: "en cantidad debe salir número no
                              texto de millar o unidad") — el modo de precio
                              ahora tiene su propia columna. */}
                          <td className="px-3 py-2 text-right font-mono-nums">{item.quantity}</td>
                          <td className="px-3 py-2 text-right text-xs whitespace-nowrap text-muted-foreground">
                            {QUOTATION_ITEM_PRICING_MODE_LABEL[item.pricing_mode]}
                          </td>
                          <td className="px-3 py-2 text-right whitespace-nowrap">
                            {/* Con descuento (21-nov): el precio de antes tachado y el descuento. */}
                            {describeItemDiscount(item) && (
                              <span className="block text-[11px] text-muted-foreground line-through">
                                S/ {toPriceFixed(item.list_unit_price)}
                              </span>
                            )}
                            S/ {toPriceFixed(item.unit_price)}
                            {describeItemDiscount(item) && (
                              <span className="block text-[11px] font-medium text-success">{describeItemDiscount(item)}</span>
                            )}
                          </td>
                          {quotation.includes_igv && (
                            <>
                              <td className="px-3 py-2 text-right whitespace-nowrap text-muted-foreground">
                                S/ {toMoneyFixed(amounts.subtotal)}
                              </td>
                              <td className="px-3 py-2 text-right whitespace-nowrap text-muted-foreground">
                                S/ {toMoneyFixed(amounts.igv)}
                              </td>
                            </>
                          )}
                          {/* Lo que se cobra por el ítem, en el color de marca
                              de la empresa (--primary, ver useBrandTheme.ts)
                              para que destaque frente al resto de la fila. */}
                          <td className="px-3 py-2 text-right font-semibold whitespace-nowrap text-primary">
                            S/ {toMoneyFixed(amounts.total)}
                          </td>
                          {showExcludeAction && (
                            <td className="px-2 py-2 text-right">
                              <ExcludeItemButton quotationId={quotation.id} item={item} disabled={excludeUnavailableReason !== null} />
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                )}

                {showExcludeAction && <ExclusionUnavailableNotice reason={excludeUnavailableReason} />}

                <ExcludedItemsList quotationId={quotation.id} items={excludedItems} canReactivate={canExcludeItems && canEditItems} />

                <div>
                  <p className="mb-2 text-sm font-medium">Avance por etapa de producción</p>
                  <QuotationItemsKanban
                    quotationId={quotation.id}
                    items={acceptedItems}
                    companyId={quotation.company_id}
                    canMoveStage={canMoveStage && isActive}
                  />
                </div>

                {quotation.notes && (
                  <div>
                    <p className="text-sm text-muted-foreground">Notas</p>
                    <p className="text-sm">{quotation.notes}</p>
                  </div>
                )}
              </TabsContent>

              <TabsContent value="payments">
                <QuotationPaymentsSection
                  quotationId={quotation.id}
                  payments={quotation.payments}
                  totalPaid={Number(quotation.total_paid)}
                  balance={balance}
                  canRegister={canRegisterPayment && isActive}
                  companyId={quotation.company_id}
                />
              </TabsContent>

              <TabsContent value="expenses">
                <QuotationExpensesSection
                  quotationId={quotation.id}
                  companyId={quotation.company_id}
                  expenses={quotation.expenses}
                  canRegister={canRegisterExpense && isActive}
                />
              </TabsContent>

              <TabsContent value="purchase-orders">
                <QuotationPurchaseOrdersSection
                  quotationId={quotation.id}
                  companyId={quotation.company_id}
                  items={acceptedItems}
                  canCreate={canCreatePurchaseOrder && isActive}
                  quotationActive={isActive}
                />
              </TabsContent>

              {canViewProfit && (
                <TabsContent value="profit">
                  <QuotationProfitSection quotationId={quotation.id} enabled={tab === 'profit'} />
                </TabsContent>
              )}

              <TabsContent value="mockups">
                <QuotationMockupsSection quotationId={quotation.id} items={quotation.items} active={tab === 'mockups'} />
              </TabsContent>

              <TabsContent value="timeline">
                <QuotationTimeline events={quotation.events} />
              </TabsContent>
            </Tabs>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
