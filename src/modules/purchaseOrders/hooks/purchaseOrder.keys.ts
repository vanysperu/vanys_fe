import type { PurchaseOrderListParams } from '@/modules/purchaseOrders/types/purchaseOrder.types';

export const purchaseOrderKeys = {
  all: ['purchaseOrders'] as const,
  lists: () => [...purchaseOrderKeys.all, 'list'] as const,
  list: (params: PurchaseOrderListParams) => [...purchaseOrderKeys.lists(), params] as const,
  // Una compra suelta (diálogo de corrección).
  purchase: (id: number) => [...purchaseOrderKeys.all, 'purchase', id] as const,
  // Almacenes a los que puede ingresar la compra de un item.
  warehouseOptions: (itemId: number) => [...purchaseOrderKeys.all, 'warehouse-options', itemId] as const,
  // Proveedores para elegir en la compra de un item (02-dic).
  supplierOptions: (itemId: number, search: string) => [...purchaseOrderKeys.all, 'supplier-options', itemId, search] as const,
  // PDF de una orden (21-nov): cuelga de all, una compra nueva lo refresca.
  pdf: (id: number) => [...purchaseOrderKeys.all, 'pdf', id] as const,
};
