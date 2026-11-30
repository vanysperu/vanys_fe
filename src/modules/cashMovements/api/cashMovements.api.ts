import { apiClient } from '@/config/apiClient';
import type { ApiResponse } from '@/config/api.types';
import type {
  IgvBreakdown,
  MonthSummary,
  MonthSummaryParams,
  CashMovementListParams,
  CashMovementListResult,
  CashTransferItem,
  CreateCashMovementDto,
  CreateCashTransferDto,
  UpdateCashMovementDto,
  UpdateCashTransferDto,
} from '@/modules/cashMovements/types/cashMovement.types';

// Resultado del mes, IGV estimado y neto después del IGV.
// Detalle del IGV del mes (21-nov): mismos parámetros que el resumen.
export async function getIgvBreakdown(params: MonthSummaryParams): Promise<IgvBreakdown> {
  const response = await apiClient.get<ApiResponse<IgvBreakdown>>('/cash-movement/igv-breakdown', { params });
  if (!response.data.success) throw response.data;
  return response.data.data;
}

// Detalle del IGV en Excel (21-nov).
export async function exportIgvBreakdown(params: MonthSummaryParams): Promise<Blob> {
  const response = await apiClient.get<Blob>('/cash-movement/igv-breakdown/export', { params, responseType: 'blob' });
  return response.data;
}

export async function getMonthSummary(params: MonthSummaryParams): Promise<MonthSummary> {
  const response = await apiClient.get<ApiResponse<MonthSummary>>('/cash-movement/month-summary', { params });
  if (!response.data.success) throw response.data;
  return response.data.data;
}

export async function getCashMovements(params: CashMovementListParams): Promise<CashMovementListResult> {
  const response = await apiClient.get<ApiResponse<CashMovementListResult>>('/cash-movement/list', { params });
  if (!response.data.success) throw response.data;
  return response.data.data;
}

export async function createCashMovement(dto: CreateCashMovementDto): Promise<unknown> {
  const response = await apiClient.post<ApiResponse<unknown>>('/cash-movement/create', dto);
  if (!response.data.success) throw response.data;
  return response.data.data;
}

// reason: solo cuando el movimiento es de un mes cerrado (se registra como ajuste).
export async function toggleCashMovementStatus({ id, reason }: { id: number; reason?: string }): Promise<unknown> {
  const response = await apiClient.put<ApiResponse<unknown>>(`/cash-movement/disable/${id}`, reason ? { reason } : undefined);
  if (!response.data.success) throw response.data;
  return response.data.data;
}

export async function updateCashMovement(id: number, dto: UpdateCashMovementDto): Promise<unknown> {
  const response = await apiClient.put<ApiResponse<unknown>>(`/cash-movement/update/${id}`, dto);
  if (!response.data.success) throw response.data;
  return response.data.data;
}

// Transferencias entre cuentas (se listan dentro de Caja, en getCashMovements).
export async function createCashTransfer(dto: CreateCashTransferDto): Promise<CashTransferItem> {
  const response = await apiClient.post<ApiResponse<CashTransferItem>>('/cash-movement/transfer/create', dto);
  if (!response.data.success) throw response.data;
  return response.data.data;
}

export async function updateCashTransfer(id: number, dto: UpdateCashTransferDto): Promise<CashTransferItem> {
  const response = await apiClient.put<ApiResponse<CashTransferItem>>(`/cash-movement/transfer/update/${id}`, dto);
  if (!response.data.success) throw response.data;
  return response.data.data;
}

// Anula (o reactiva, si ya estaba anulada).
export async function toggleCashTransferStatus(id: number): Promise<CashTransferItem> {
  const response = await apiClient.put<ApiResponse<CashTransferItem>>(`/cash-movement/transfer/disable/${id}`);
  if (!response.data.success) throw response.data;
  return response.data.data;
}

// Estado de cuenta de una cuenta en un rango de fechas, en Excel (30-nov).
export async function exportAccountStatement(params: {
  paymentAccountId: number | 'cash';
  dateFrom: string;
  dateTo: string;
  companyId?: number;
}): Promise<Blob> {
  const response = await apiClient.get<Blob>('/cash-movement/account-statement/export', { params, responseType: 'blob' });
  return response.data;
}

// Caja en Excel (21-nov): mismos filtros que el listado (el backend ignora
// la página y trae todo lo filtrado).
export async function exportCashMovements(params: CashMovementListParams): Promise<Blob> {
  const response = await apiClient.get<Blob>('/cash-movement/export', { params, responseType: 'blob' });
  return response.data;
}
