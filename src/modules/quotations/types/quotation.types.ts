import type { PurchaseInvoiceStatus } from '@/modules/invoices/types/invoice.types';
import type { ProductCode, ProductColor } from '@/modules/products/types/product.types';
import type { FundingSource } from '@/modules/purchaseOrders/types/purchaseOrder.types';
import type { StageCategory } from '@/modules/productionWorkflow/types/productionWorkflow.types';

// Espejo de QUOTATION_STATUSES (grulla_be: quotation.model.ts).
export type QuotationStatus =
  // Pedido que llegó desde la web (POST /public/quotation-request): el
  // equipo lo completa (técnica, precio) y lo pasa a Pendiente.
  | 'quote_requested'
  | 'pending'
  | 'accepted'
  | 'rejected'
  | 'expired'
  | 'design_pending'
  | 'in_process'
  | 'cancelled'
  | 'ready'
  | 'delivered'
  | 'finished';

export const QUOTATION_STATUS_LABEL: Record<QuotationStatus, string> = {
  quote_requested: 'Pendiente de cotizar',
  pending: 'Pendiente',
  accepted: 'Aceptada',
  rejected: 'Rechazada',
  expired: 'Vencida',
  design_pending: 'Diseño en aprobación',
  in_process: 'En proceso',
  cancelled: 'Cancelada',
  ready: 'Lista para entregar',
  delivered: 'Entregada',
  finished: 'Finalizada',
};

// Colores exactos del spec de diseño Vanys (README de handoff, tabla de
// chips de estado). "cancelled" no está en la tabla del spec (el flujo
// original no la nombra como columna propia) — se le da el mismo trato
// visual que "rejected" por ser también una salida/excepción.
export const QUOTATION_STATUS_COLOR: Record<QuotationStatus, { fg: string; bg: string }> = {
  // No está en el spec de diseño (estado nuevo): magenta, distinto de los demás.
  quote_requested: { fg: '#A3266F', bg: '#FBE8F3' },
  pending: { fg: '#9C6511', bg: '#FDF3E2' },
  design_pending: { fg: '#5B3FD6', bg: '#EFEBFF' },
  in_process: { fg: '#1F5FC0', bg: '#E6EEFB' },
  ready: { fg: '#0B7C8A', bg: '#E1F3F5' },
  accepted: { fg: '#1F8A5F', bg: '#E6F5EE' },
  delivered: { fg: '#4B4D58', bg: '#EEEEF1' },
  finished: { fg: '#166534', bg: '#E8F4EA' },
  expired: { fg: '#9A3412', bg: '#FBEDE3' },
  rejected: { fg: '#B4231F', bg: '#FBE9E8' },
  cancelled: { fg: '#B4231F', bg: '#FBE9E8' },
};

// Cadena principal del flujo (columnas del tablero Kanban, en orden) — los
// estados de salida (rejected/expired/cancelled) no son columnas del
// tablero, se disparan con un botón dentro del detalle (ver
// QuotationDetailDialog), igual que en el backend (quotation.service.ts).
// "Pendiente de cotizar" es la primera columna: ahí caen los pedidos de la
// web, y se arrastran a Pendiente una vez completados.
export const QUOTATION_MAIN_CHAIN: QuotationStatus[] = [
  'quote_requested',
  'pending',
  'accepted',
  'design_pending',
  'in_process',
  'ready',
  'delivered',
  'finished',
];

// Mismo orden de agrupación que usa la lista por estado: la cadena
// principal primero, las salidas de excepción al final.
export const QUOTATION_STATUS_ORDER: QuotationStatus[] = [
  ...QUOTATION_MAIN_CHAIN,
  'rejected',
  'expired',
  'cancelled',
];

// Espejo EXACTO de ALLOWED_TRANSITIONS (grulla_be: quotation update
// service) — el backend es la fuente real de verdad y vuelve a validar
// esto en cada request, esto solo evita mostrar/arrastrar a un estado que
// de todos modos sería rechazado. Desde cualquier punto de la cadena se
// puede avanzar o retroceder un solo paso, más las salidas de excepción.
// "expired" no aparece como transición manual: vencer una cotización es
// automático según su `valid_until` (job en el backend), nunca un botón que
// el usuario apriete — ver grulla_be: services/jobs/expireQuotations.job.ts.
export const QUOTATION_TRANSITIONS: Record<QuotationStatus, QuotationStatus[]> = {
  quote_requested: ['pending', 'rejected'],
  pending: ['accepted', 'rejected'],
  accepted: ['pending', 'design_pending', 'cancelled'],
  design_pending: ['accepted', 'in_process', 'cancelled'],
  in_process: ['design_pending', 'ready', 'cancelled'],
  ready: ['in_process', 'delivered'],
  delivered: ['ready', 'finished'],
  finished: [],
  rejected: [],
  expired: [],
  cancelled: [],
};

// Cotización "activa": aceptada y en curso (de Aceptada a Finalizada). Solo
// ahí se registran pagos, gastos y compras, y se mueve la producción (pedido
// explícito del usuario: "una cotización que no fue aceptada no debería
// poder hacer nada"). Espejo de ACTIVE_QUOTATION_STATUSES (grulla_be:
// quotation/services/shared/active_quotation.ts), que es quien lo hace
// cumplir. Una Pendiente cobra su adelanto al aceptarla (modal "¿El cliente
// pagó adelanto?"); una Rechazada, Vencida o Cancelada ya está cerrada.
export const QUOTATION_ACTIVE_STATUSES: QuotationStatus[] = [
  'accepted',
  'design_pending',
  'in_process',
  'ready',
  'delivered',
  'finished',
];

// Subconjunto de QUOTATION_TRANSITIONS que cae dentro de la cadena
// principal (sin las salidas de excepción) — es lo único que el tablero
// Kanban permite soltar arrastrando, ya que solo tiene columnas para la
// cadena principal.
export function getKanbanDropTargets(status: QuotationStatus): QuotationStatus[] {
  return QUOTATION_TRANSITIONS[status].filter((next) => QUOTATION_MAIN_CHAIN.includes(next));
}

// Los botones manuales de "Cambiar estado" del detalle SOLO avanzan (o
// salen del flujo: rechazar/cancelar) — retroceder un paso ya no es un
// botón, se hace arrastrando la tarjeta en el tablero Kanban. Antes ambos
// caminos (adelante y atrás) aparecían como botón, y el de "volver" nunca
// desaparecía por más que se avanzara, dando la sensación de un flujo sin
// fin (pedido explícito del usuario tras probarlo).
export function getForwardTransitions(status: QuotationStatus): QuotationStatus[] {
  const index = QUOTATION_MAIN_CHAIN.indexOf(status);
  const backward = index > 0 ? QUOTATION_MAIN_CHAIN[index - 1] : undefined;
  return QUOTATION_TRANSITIONS[status].filter((next) => next !== backward);
}

export interface QuotationClient {
  id: number;
  name: string;
  document_number?: string | null;
  // Para precargar el envío por correo y por WhatsApp (Compartir).
  email?: string | null;
  phone?: string | null;
}

export interface Quotation {
  id: number;
  company_id: number;
  business_unit_id: number | null;
  client_id: number;
  status: QuotationStatus;
  // `total` es el monto final (con IGV ya aplicado si corresponde) — mismo
  // campo que usa todo el sistema para saldo/pagos. `subtotal` es el monto
  // antes de impuesto, solo para mostrar el desglose.
  subtotal: number;
  total: number;
  total_paid: number;
  includes_delivery: boolean;
  includes_design: boolean;
  includes_igv: boolean;
  notes: string | null;
  valid_until: string | null;
  // Opcional: si el cliente pide que la cotización salga a nombre de otra
  // persona/empresa, esto es lo que se imprime en el PDF — el cliente
  // vinculado (client_id/client) NUNCA cambia, sigue siendo la fuente del
  // historial/pagos.
  billing_name: string | null;
  billing_document_number: string | null;
  // Días hábiles que toma la producción una vez aprobado el diseño —
  // informativo, no dispara ninguna fecha automática.
  production_days: number | null;
  is_deleted: boolean;
  created_at: string;
  client?: QuotationClient;
}

// Espejo de QuotationListSummary (grulla_be: quotation/services/find):
// totales de TODO lo filtrado, calculados en la base (no solo la página).
export interface QuotationListSummary {
  // Mismo criterio que "Por cobrar": aceptadas en adelante y con saldo.
  receivable_balance: number;
  receivable_count: number;
  // Vencidas sin respuesta del cliente.
  expired_balance: number;
  expired_count: number;
}

// Columna del flujo de producción de la empresa en la que está el producto
// (Sprint 2, ítem 5 — ver modules/productionWorkflow).
export interface QuotationItemStage {
  id: number;
  name: string;
  color: string;
  position: number;
  category: StageCategory;
}

// Espejo de QuotationItemPricingMode (grulla_be: quotation_item.model.ts).
// Cada modo es una tarifa POR UNIDAD (no el precio de un lote cerrado): el
// subtotal es siempre precio_por_unidad × cantidad. "hundred"/
// "half_thousand"/"thousand" son precios preferenciales por volumen
// precargados en el producto; "custom" es un precio por unidad libre,
// propio de ESTE item de ESTA cotización, que no toca el catálogo.
export type QuotationItemPricingMode = 'unit' | 'hundred' | 'half_thousand' | 'thousand' | 'custom';

export const QUOTATION_ITEM_PRICING_MODE_LABEL: Record<QuotationItemPricingMode, string> = {
  unit: 'Por unidad',
  hundred: 'Por ciento (100)',
  half_thousand: 'Medio millar (500)',
  thousand: 'Por millar (1000)',
  custom: 'Personalizado',
};

// Descuento por producto (21-nov): "20%" o "que quede en S/ X" por unidad.
export type QuotationItemDiscountType = 'percent' | 'final_price';

export interface QuotationItem {
  id: number;
  quotation_id: number;
  product_id: number;
  technique_id: number | null;
  stage_id: number | null;
  // Código de proveedor y color elegidos (copia: no cambian si se edita el
  // catálogo del producto).
  product_code?: string | null;
  color?: string | null;
  quantity: number;
  pricing_mode: QuotationItemPricingMode;
  // Precio final por unidad (ya con el descuento, si lo hay).
  unit_price: number;
  discount_type?: QuotationItemDiscountType | null;
  discount_value?: number | string | null;
  // Precio por unidad antes del descuento (null = sin descuento).
  list_unit_price?: number | string | null;
  subtotal: number;
  // "No aceptado" por el cliente: el equipo lo ve, el cliente no, y no suma al total.
  is_excluded?: boolean;
  excluded_at?: string | null;
  product?: {
    id: number;
    company_id: number;
    name: string;
    sku: string | null;
    price_unit: number | null;
    price_hundred: number | null;
    price_half_thousand: number | null;
    price_thousand: number | null;
    requires_customization: boolean;
    // Pedido mínimo (informativo): se marca el item si la cantidad es menor.
    min_order_quantity?: number | null;
    is_deleted: boolean;
    colors?: ProductColor[];
    codes?: ProductCode[];
  };
  technique?: {
    id: number;
    company_id: number;
    name: string;
    price_unit: number | null;
    price_hundred: number | null;
    price_half_thousand: number | null;
    price_thousand: number | null;
    is_deleted: boolean;
  } | null;
  stage?: QuotationItemStage | null;
}

export interface QuotationActor {
  id: number;
  name: string;
  paternal_lastname: string;
}

export interface QuotationPayment {
  id: number;
  quotation_id: number;
  amount: number;
  method: string | null;
  paid_at: string;
  notes: string | null;
  operation_number: string | null;
  // Cuenta a la que entró (null = efectivo).
  payment_account_id: number | null;
  // Pago anulado: se ve tachado en la pestaña Pagos y no suma (total_paid ya lo excluye).
  is_deleted: boolean;
  // Cuántas correcciones tiene (badge "Corregido"); solo en el detalle de la cotización.
  corrections_count?: number;
  created_at: string;
  actor?: QuotationActor;
}

export interface QuotationExpense {
  id: number;
  quotation_id: number;
  description: string;
  amount: number;
  category: string | null;
  spent_at: string;
  // Cuenta de la empresa desde la que se pagó (null = efectivo).
  payment_account_id: number | null;
  operation_number: string | null;
  // Anulado: se muestra tachado y no suma en el total.
  is_deleted: boolean;
  // Compra de orden de compra a la que pertenece (null = gasto manual): esos
  // se corrigen/anulan como compra.
  purchase_id: number | null;
  // Quién puso la plata de esa compra (null = gasto manual).
  purchase_funding_source: FundingSource | null;
  // Factura de la compra (Sprint 2, ítem 3): pending = llega después.
  purchase_invoice_status: PurchaseInvoiceStatus | null;
  // Gasto manual: quién puso la plata y, si fue un trabajador, a quién se le
  // debe y cómo va esa deuda.
  funding_source: FundingSource;
  paid_by_user_name: string | null;
  debt_status: 'pending' | 'paid' | null;
  // Cuántas correcciones tiene (badge "Corregido (n)").
  corrections_count: number;
  created_at: string;
  actor?: QuotationActor;
}

// Gasto tal como lo devuelve GET /quotation/expense/find/:id (diálogo de
// corrección).
export interface QuotationExpenseDetail {
  id: number;
  quotation_id: number;
  description: string;
  amount: number;
  category: string | null;
  spent_at: string;
  payment_account_id: number | null;
  payment_account_name: string | null;
  operation_number: string | null;
  funding_source: FundingSource;
  paid_by_user_id: number | null;
  paid_by_user_name: string | null;
  debt_paid_amount: number | null;
  is_deleted: boolean;
  purchase_id: number | null;
  company_id: number;
  business_unit_id: number | null;
  quotation_status: QuotationStatus;
  corrections_count: number;
}

// Solo lo que cambió (ausente = se queda como está) + motivo obligatorio.
export interface CorrectQuotationExpenseDto {
  amount?: number;
  description?: string;
  category?: string | null;
  spent_at?: string;
  funding_source?: FundingSource;
  paid_by_user_id?: number | null;
  payment_account_id?: number | null;
  operation_number?: string | null;
  reason: string;
}

// Códigos estables con los que el backend rechaza corregir/anular un gasto.
export const EXPENSE_BELONGS_TO_PURCHASE_CODE = 'EXPENSE_BELONGS_TO_PURCHASE';

export type QuotationEventAction =
  | 'created'
  | 'status_changed'
  | 'item_stage_changed'
  | 'payment_added'
  | 'payment_updated'
  | 'payment_disabled'
  | 'expense_added'
  | 'expense_updated'
  | 'expense_disabled'
  | 'expense_restored'
  | 'purchase_updated'
  | 'purchase_disabled'
  | 'quotation_reset'
  | 'updated'
  // Compartir con el cliente (Sprint 2, ítem 7).
  | 'shared_whatsapp'
  | 'shared_email'
  | 'public_link_changed'
  | 'viewed_by_client'
  // Factura de una compra vinculada o quitada (Sprint 2, ítem 3).
  | 'purchase_invoice_linked'
  | 'purchase_invoice_unlinked'
  // "No se consiguió la factura" (29-nov).
  | 'purchase_invoice_not_obtained'
  // Guía de remisión registrada o anulada (Sprint 2, ítem 1).
  | 'dispatch_guide_registered'
  | 'dispatch_guide_voided'
  // Producto no aceptado por el cliente o reactivado.
  | 'item_excluded'
  | 'item_included'
  // Estado cambiado a mano por un administrador (21-nov).
  | 'status_forced'
  // Mockups (diseños) subidos o quitados (21-nov).
  | 'mockup_added'
  | 'mockup_removed'
  // Vigencia corrida porque la empresa cambió sus días, y aviso del último
  // día enviado al equipo (30-nov).
  | 'validity_changed'
  | 'expiry_alert_sent';

// Respuesta de PUT /quotation/force-status/:id: lo que el cambio NO deshace
// solo y conviene revisar a mano (ej. la salida de almacén de una entrega).
export interface ForceQuotationStatusResult {
  status: QuotationStatus;
  warnings: string[];
}

export interface QuotationEvent {
  id: number;
  quotation_id: number;
  action: QuotationEventAction;
  description: string;
  created_at: string;
  actor?: QuotationActor | null;
}

export interface QuotationDetail extends Quotation {
  items: QuotationItem[];
  payments: QuotationPayment[];
  expenses: QuotationExpense[];
  events: QuotationEvent[];
}

export interface CreateQuotationPaymentDto {
  amount: number;
  method?: string | null;
  paid_at: string;
  notes?: string | null;
  operation_number?: string | null;
  payment_account_id?: number | null;
}

export interface CreateQuotationExpenseDto {
  description: string;
  amount: number;
  category?: string | null;
  spent_at: string;
  funding_source?: FundingSource;
  paid_by_user_id?: number | null;
  payment_account_id?: number | null;
  operation_number?: string | null;
}

export interface CreateQuotationItemDto {
  // Solo al editar: el item que ya existe (sin id es un producto nuevo).
  id?: number | null;
  product_id: number;
  // Solo para productos que requieren personalización (null si no).
  technique_id?: number | null;
  product_code?: string | null;
  color?: string | null;
  // Siempre obligatoria: cada modo de precio es una tarifa POR UNIDAD y el
  // subtotal es precio por unidad × cantidad.
  quantity?: number | null;
  pricing_mode: QuotationItemPricingMode;
  custom_price?: number | null;
  // Extra de la técnica cuando pricing_mode="custom" (pedido explícito del
  // usuario: "cuando se le da personalizado debe darte para colocar el
  // precio del producto y de la técnica").
  custom_technique_price?: number | null;
  // Descuento opcional (21-nov). El backend lo valida y calcula el precio.
  discount_type?: QuotationItemDiscountType | null;
  discount_value?: number | null;
}

export interface CreateQuotationDto {
  company_id: number;
  client_id: number;
  business_unit_id?: number;
  notes?: string;
  valid_until?: string;
  billing_name?: string | null;
  billing_document_number?: string | null;
  production_days?: number | null;
  items: CreateQuotationItemDto[];
  includes_delivery?: boolean;
  includes_design?: boolean;
  includes_igv?: boolean;
}

// PUT /quotation/:id/items — completa una cotización "Pendiente de cotizar"
// (llegó desde la web): reemplaza todos sus items y los datos que se eligen
// al cotizar. Cliente, empresa y tienda no cambian.
export interface CompleteQuotationDto {
  items: CreateQuotationItemDto[];
  notes?: string;
  billing_name?: string | null;
  billing_document_number?: string | null;
  production_days?: number | null;
  includes_delivery?: boolean;
  includes_design?: boolean;
  includes_igv?: boolean;
}

export interface CompleteQuotationResult {
  id: number;
  subtotal: number;
  total: number;
  items_count: number;
}

export interface UpdateQuotationDto {
  notes?: string;
  valid_until?: string;
  billing_name?: string | null;
  billing_document_number?: string | null;
  production_days?: number | null;
  includes_delivery?: boolean;
  includes_design?: boolean;
  includes_igv?: boolean;
}

// Columnas por las que el backend deja ordenar el listado.
export type QuotationListOrderBy = 'created_at' | 'status_changed_at' | 'updated_at' | 'total' | 'id';

export interface QuotationListParams {
  // Solo tiene efecto para el Super Administrador: limita el listado a esa
  // empresa (ej. los selectores de un formulario, una vez elegida la empresa,
  // para no mezclar información entre empresas).
  companyId?: number;
  page?: number;
  limit?: number;
  status?: QuotationStatus;
  clientId?: number;
  // Solo tiene efecto si el usuario no está limitado a una tienda.
  businessUnitId?: number;
  createdBy?: number;
  // Rango de fecha de emisión (YYYY-MM-DD).
  dateFrom?: string;
  dateTo?: string;
  // Por defecto, la más nueva primero (created_at desc).
  orderBy?: QuotationListOrderBy;
  orderDir?: 'asc' | 'desc';
}

// Filtros del tablero (GET /quotation/board): los mismos que el listado,
// menos el estado (cada estado es una columna).
export interface QuotationBoardParams {
  companyId?: number;
  clientId?: number;
  businessUnitId?: number;
  dateFrom?: string;
  dateTo?: string;
}

// Una columna del tablero: sus primeras cotizaciones (la que llegó a ese estado
// más recientemente, primero) y los totales de TODA la columna.
export interface QuotationBoardColumn {
  status: QuotationStatus;
  total_count: number;
  total_amount: number;
  data: Quotation[];
}

export interface QuotationBoard {
  columns: QuotationBoardColumn[];
}

// GET /quotation/:id/profit (espejo de grulla_be quotation/types/profit.types.ts):
// ganancia de la cotización con lo registrado hasta hoy. Solo en el sistema.
export interface QuotationProfit {
  quotation_id: number;
  total: number;
  subtotal: number;
  igv_total: number;
  igv_rate: number | null;
  payments_received: number;
  igv_in_payments: number;
  pending: number;
  expenses: number;
  purchases: number;
  purchases_with_invoice: number;
  igv_credit: number;
  net_profit: number;
  net_margin_rate: number | null;
  projected_profit: number;
  projected_margin_rate: number | null;
}

// GET /quotation/:id/reset-preview (espejo de grulla_be quotation/types/reset.types.ts).
export interface ResetMoneyLine {
  count: number;
  total: number;
}

export interface QuotationResetSummary {
  payments: ResetMoneyLine;
  expenses: ResetMoneyLine;
  purchases: ResetMoneyLine;
  purchase_orders: number;
  debts: ResetMoneyLine;
  reimbursements: ResetMoneyLine;
  cash_movements: ResetMoneyLine;
  invoices_deleted: number;
  invoices_kept: number;
}

export interface QuotationResetPreview {
  quotation_id: number;
  quotation_code: string;
  status: string;
  summary: QuotationResetSummary;
  can_reset: boolean;
  blocked_reason: string | null;
  blocked_periods: string[];
}
