import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  disconnectDrive,
  getDriveConnectUrl,
  getDriveStatus,
  getInvoiceFile,
  getInvoices,
  getPendingPurchases,
  getPurchaseInvoiceCandidates,
  linkPurchases,
  markInvoiceNotObtained,
  markPurchaseInvoiceNotObtained,
  registerGeneralExpenseInvoice,
  removeInvoicePurchase,
  retryInvoiceDrive,
  updateInvoiceDetails,
  uploadInvoiceFile,
} from '@/modules/invoices/api/invoices.api';
import { cashMovementsKeys } from '@/modules/cashMovements/hooks/cashMovements.keys';
import { employeeDebtsKeys } from '@/modules/employeeDebts/hooks/employeeDebts.keys';
import { invoicesKeys } from '@/modules/invoices/hooks/invoices.keys';
import type { InvoiceListParams, PendingPurchaseParams } from '@/modules/invoices/types/invoice.types';
import { purchaseOrderKeys } from '@/modules/purchaseOrders/hooks/purchaseOrder.keys';
import { quotationsKeys } from '@/modules/quotations/hooks/quotations.keys';

export function usePendingPurchases(params: PendingPurchaseParams, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: invoicesKeys.pendingPurchases(params),
    queryFn: () => getPendingPurchases(params),
    enabled: options?.enabled,
    placeholderData: keepPreviousData,
  });
}

// Vincular o quitar compras cambia: Facturas (y su bandeja), el detalle de las
// órdenes de compra (insignia de factura) y el detalle de las cotizaciones
// (Gastos e historial).
const useInvalidateInvoiceLinks = () => {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: invoicesKeys.lists() });
    queryClient.invalidateQueries({ queryKey: purchaseOrderKeys.all });
    queryClient.invalidateQueries({ queryKey: [...quotationsKeys.all, 'detail'] });
  };
};

export function useLinkPurchases() {
  const invalidate = useInvalidateInvoiceLinks();
  return useMutation({ mutationFn: linkPurchases, onSuccess: invalidate });
}

// Factura de un gasto general (30-nov): cambia Facturas, el IGV de compras de
// Caja y la insignia de factura en Caja y en Deudas a personal.
const useInvalidateGeneralExpenseInvoices = () => {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: invoicesKeys.lists() });
    queryClient.invalidateQueries({ queryKey: cashMovementsKeys.all });
    queryClient.invalidateQueries({ queryKey: employeeDebtsKeys.details() });
  };
};

export function useRegisterGeneralExpenseInvoice() {
  const invalidate = useInvalidateGeneralExpenseInvoices();
  return useMutation({ mutationFn: registerGeneralExpenseInvoice, onSuccess: invalidate });
}

export function useRemoveInvoicePurchase() {
  const invalidate = useInvalidateInvoiceLinks();
  return useMutation({ mutationFn: removeInvoicePurchase, onSuccess: invalidate });
}

// "No se consiguió la factura" (29-nov). Cambia el IGV de compras del mes: se
// refresca también lo de Caja.
export function useMarkPurchaseInvoiceNotObtained() {
  const invalidate = useInvalidateInvoiceLinks();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: markPurchaseInvoiceNotObtained,
    onSuccess: () => {
      invalidate();
      queryClient.invalidateQueries({ queryKey: cashMovementsKeys.all });
    },
  });
}

export function useMarkInvoiceNotObtained() {
  const invalidate = useInvalidateInvoiceLinks();
  const invalidateGeneral = useInvalidateGeneralExpenseInvoices();
  return useMutation({
    mutationFn: markInvoiceNotObtained,
    onSuccess: () => {
      invalidate();
      // También puede ser la de un gasto general (Caja y Deudas a personal).
      invalidateGeneral();
    },
  });
}

export function useUpdateInvoiceDetails() {
  // "Cuenta para el IGV" de un gasto general (30-nov) cambia el IGV de Caja.
  const invalidateGeneral = useInvalidateGeneralExpenseInvoices();
  return useMutation({
    mutationFn: updateInvoiceDetails,
    onSuccess: invalidateGeneral,
  });
}

export function useInvoices(params: InvoiceListParams) {
  return useQuery({
    queryKey: invoicesKeys.list(params),
    queryFn: () => getInvoices(params),
    placeholderData: keepPreviousData,
  });
}

export function usePurchaseInvoiceCandidates(itemId: number, search: string) {
  return useQuery({
    queryKey: invoicesKeys.purchaseCandidates(itemId, search),
    queryFn: () => getPurchaseInvoiceCandidates(itemId, search || undefined),
    placeholderData: keepPreviousData,
  });
}

// Subir el archivo de una factura (desde la compra, el cierre o Facturas).
export function useUploadInvoiceFile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: uploadInvoiceFile,
    onSuccess: (_data, { invoiceId }) => {
      queryClient.invalidateQueries({ queryKey: invoicesKeys.lists() });
      // Insignia "Falta subir" de un gasto general en Caja y Deudas (30-nov).
      queryClient.invalidateQueries({ queryKey: cashMovementsKeys.lists() });
      queryClient.invalidateQueries({ queryKey: employeeDebtsKeys.details() });
      // Si se reemplazó el archivo, el visor no debe mostrar el anterior.
      queryClient.invalidateQueries({ queryKey: invoicesKeys.file(invoiceId) });
    },
  });
}

export function useRetryInvoiceDrive() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: retryInvoiceDrive,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: invoicesKeys.lists() }),
  });
}

// Archivo privado de una factura para verlo en un modal (pedido explícito del
// usuario: antes se abría en otra pestaña). Se descarga con la sesión y queda
// en caché mientras el modal está abierto.
export function useInvoiceFile(invoiceId: number | null) {
  return useQuery({
    queryKey: invoicesKeys.file(invoiceId ?? 0),
    queryFn: () => getInvoiceFile(invoiceId as number),
    enabled: invoiceId !== null,
    staleTime: 5 * 60 * 1000,
  });
}

export function useDriveStatus(companyId: number | null) {
  return useQuery({
    queryKey: invoicesKeys.driveStatus(companyId ?? 0),
    queryFn: () => getDriveStatus(companyId ?? 0),
    enabled: companyId !== null,
  });
}

// Lleva al Super Administrador a Google para conectar el Drive de la empresa;
// Google vuelve a Empresas con el resultado.
export function useConnectDrive() {
  return useMutation({
    mutationFn: async (companyId: number) => {
      const { url } = await getDriveConnectUrl(companyId);
      window.location.assign(url);
    },
  });
}

export function useDisconnectDrive() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: disconnectDrive,
    onSuccess: (_data, companyId) => queryClient.invalidateQueries({ queryKey: invoicesKeys.driveStatus(companyId) }),
  });
}
