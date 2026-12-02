import type { PurchaseInvoiceStatus } from '@/modules/invoices/types/invoice.types';
import type { ProductColor } from '@/modules/products/types/product.types';
import { QUOTATION_ACTIVE_STATUSES } from '@/modules/quotations/types/quotation.types';

// Solo una orden de una cotización aceptada o en curso admite registrar
// compras o cambiar sus productos (el backend responde 409
// QUOTATION_NOT_ACTIVE si no): en otra, las acciones ni se muestran.
export const isPurchaseOrderQuotationActive = (order: Pick<PurchaseOrder, 'quotation'>): boolean =>
  QUOTATION_ACTIVE_STATUSES.some((status) => status === order.quotation?.status);

export type PurchaseOrderStatus = 'pending' | 'purchased';

// "purchased" = TODOS los items quedaron resueltos (comprados o marcados
// "ya no es necesario"), no necesariamente que se haya comprado todo — la
// etiqueta "Finalizada" (en vez de "Comprado") evita la contradicción visual
// de una orden "Comprado" con un item tachado en 0/100 (bug reportado por
// QA: "genera confusión sobre el estado real de la compra").
export const PURCHASE_ORDER_STATUS_LABEL: Record<PurchaseOrderStatus, string> = {
  pending: 'Pendiente',
  purchased: 'Finalizada',
};

// Estado por producto dentro de una orden (no toda la orden) — una orden
// con varios productos puede tener unos comprados, otros pendientes, y
// otros marcados "ya no es necesario" sin bloquear el cierre de la orden.
export type PurchaseOrderItemStatus = 'pending' | 'purchased' | 'not_needed';

export const PURCHASE_ORDER_ITEM_STATUS_LABEL: Record<PurchaseOrderItemStatus, string> = {
  pending: 'Pendiente',
  purchased: 'Comprado',
  not_needed: 'Ya no es necesario',
};

export interface PurchaseOrderActor {
  id: number;
  name: string;
  paternal_lastname: string;
}

// Una compra parcial de un item: cuánto se consiguió y por cuánto — cada
// una genera un gasto real de la cotización (toda compra ES un gasto).
export interface PurchaseOrderItemPurchase {
  id: number;
  purchase_order_item_id: number;
  // Gasto de la cotización que genera la compra (la fila que muestra Caja).
  quotation_expense_id: number;
  quantity: number;
  amount: number;
  funding_source: FundingSource;
  paid_by_user_id: number | null;
  paid_by_user_name: string | null;
  // Proveedor al que se le compró (02-dic); null = sin indicar.
  supplier_id: number | null;
  supplier_name: string | null;
  // Anulada: se muestra tachada y no cuenta para lo comprado ni lo gastado.
  is_deleted: boolean;
  spent_at: string;
  payment_account_id: number | null;
  payment_account_name: string | null;
  // Solo con plata de la empresa: en una de un trabajador va en su reposición.
  operation_number: string | null;
  // Deuda VIGENTE con el trabajador (null si no hay).
  debt_id: number | null;
  debt_amount: number | null;
  debt_paid_amount: number | null;
  debt_status: string | null;
  corrections_count: number;
  // Factura de la compra (null = sin factura), si ya tiene archivo y cuántas
  // compras vigentes cubre.
  invoice_id: number | null;
  // linked | pending (la factura llega después) | not_required (Sprint 2, ítem 3).
  invoice_status: PurchaseInvoiceStatus;
  invoice_has_file: boolean;
  invoice_purchases_count: number;
  created_at: string;
}

// GET /purchase-order/purchase/find/:id (diálogo de corrección).
export interface PurchaseDetail extends PurchaseOrderItemPurchase {
  purchase_order_id: number;
  quotation_id: number;
  company_id: number;
  business_unit_id: number | null;
  product_name: string | null;
  item_quantity: number;
  // Lo que ya compraron las OTRAS compras vigentes del mismo producto.
  other_purchased_quantity: number;
}

// Solo lo que cambió (ausente = se queda como está) + motivo obligatorio.
export interface CorrectPurchaseDto {
  amount?: number;
  quantity?: number;
  funding_source?: FundingSource;
  paid_by_user_id?: number | null;
  payment_account_id?: number | null;
  operation_number?: string | null;
  spent_at?: string;
  // null = sin proveedor.
  supplier_id?: number | null;
  // true = ya se confirmó subir la cantidad por encima de lo que falta.
  allow_exceed?: boolean;
  // ¿Llevaba factura? Ausente = no se toca. invoice_id = pasarla a esa factura.
  has_invoice?: boolean;
  invoice_id?: number | null;
  reason: string;
}

export interface CorrectPurchaseResult {
  id: number;
  quotation_expense_id: number;
  // Factura con la que quedó y si se acaba de crear (para subirle el archivo).
  invoice_id: number | null;
  invoice_created: boolean;
}

export interface PurchaseOrderItem {
  id: number;
  purchase_order_id: number;
  quotation_item_id: number;
  quantity: number;
  status: PurchaseOrderItemStatus;
  quotationItem?: {
    id: number;
    // Código de proveedor y color elegidos en la cotización.
    product_code?: string | null;
    color?: string | null;
    product?: {
      id: number;
      name: string;
      // Sin fotos habilitadas para la empresa, la foto llega en null.
      images_enabled?: boolean;
      image_path?: string | null;
      colors?: ProductColor[];
    };
  };
  purchases: PurchaseOrderItemPurchase[];
}

export type FundingSource = 'company' | 'employee';

export const FUNDING_SOURCE_LABEL: Record<FundingSource, string> = {
  company: 'Plata de la empresa',
  employee: 'Plata propia (me deben)',
};

export interface CreatePurchaseOrderItemPurchaseDto {
  quantity: number;
  amount: number;
  notes?: string;
  funding_source: FundingSource;
  // Cuenta de la empresa desde la que se pagó (null = efectivo). Solo con
  // funding_source="company": con plata del trabajador no sale de ninguna.
  payment_account_id?: number | null;
  operation_number?: string | null;
  // true = la persona ya confirmó que quiere comprar por encima de lo pedido.
  allow_exceed?: boolean;
  // ¿La compra llevaba factura? (el archivo se sube aparte).
  has_invoice?: boolean;
  // Factura de compra ya registrada a la que se suma esta compra (una factura
  // puede cubrir varios productos). Sin esto, se registra una nueva.
  invoice_id?: number | null;
  // "Sí, llega después" (Sprint 2, ítem 3): queda en "Compras sin factura".
  invoice_pending?: boolean;
  // "Ingresar al almacén" (plan §8.4): almacén, y en uno con lotes el lote
  // (opcional) y el vencimiento (obligatorio para un perecible si el almacén lo controla).
  warehouse_id?: number | null;
  lot_code?: string | null;
  expiry_date?: string | null;
  // Proveedor al que se le compró (02-dic, opcional).
  supplier_id?: number | null;
}

// GET /purchase-order/item/:itemId/supplier-options (02-dic): lo justo para elegir.
export interface PurchaseSupplierOption {
  id: number;
  name: string;
  trade_name: string | null;
  document_number: string | null;
}

// GET /purchase-order/item/:itemId/warehouse-options
export interface PurchaseWarehouseOption {
  id: number;
  code: string;
  name: string;
  business_unit_id: number | null;
  business_unit_name: string | null;
  is_default: boolean;
  track_lots: boolean;
  requires_expiry: boolean;
}

export interface PurchaseWarehouseOptions {
  available: boolean;
  reason: 'inventory_disabled' | 'product_without_stock' | 'no_warehouses' | null;
  product_name: string;
  suggested_warehouse_id: number | null;
  warehouses: PurchaseWarehouseOption[];
}

// Código y detalle con los que el backend rechaza una compra que supera lo
// pedido sin confirmación (grulla_be: purchase_order.controller.ts).
export const PURCHASE_EXCEEDS_REMAINING_CODE = 'PURCHASE_EXCEEDS_REMAINING';

export interface PurchaseExceedsRemainingDetail {
  ordered: number;
  already_purchased: number;
  requested: number;
}

export interface PurchaseOrder {
  id: number;
  company_id: number;
  quotation_id: number;
  assigned_to: number;
  status: PurchaseOrderStatus;
  notes: string | null;
  purchased_at: string | null;
  created_at: string;
  quotation?: { id: number; status: string; client?: { id: number; name: string } };
  assignee?: PurchaseOrderActor;
  creator?: PurchaseOrderActor;
  items: PurchaseOrderItem[];
}

export interface CreatePurchaseOrderItemDto {
  quotation_item_id: number;
  quantity: number;
}

export interface CreatePurchaseOrderDto {
  company_id: number;
  quotation_id: number;
  assigned_to: number;
  notes?: string;
  items: CreatePurchaseOrderItemDto[];
}

export interface PurchaseOrderListParams {
  // Solo tiene efecto para el Super Administrador: limita el listado a esa
  // empresa (ej. los selectores de un formulario, una vez elegida la empresa,
  // para no mezclar información entre empresas).
  companyId?: number;
  page?: number;
  limit?: number;
  status?: PurchaseOrderStatus;
  assignedToMe?: boolean;
  quotationId?: number;
  orderBy?: string;
  orderDir?: 'asc' | 'desc';
  // Filtros por columna de la tabla (buscador en el header de DataTable).
  clientName?: string;
  assigneeName?: string;
  // Rango de fecha de creación (YYYY-MM-DD).
  dateFrom?: string;
  dateTo?: string;
}
