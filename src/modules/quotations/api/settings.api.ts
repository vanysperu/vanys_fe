import { apiClient } from '@/config/apiClient';
import type { ApiResponse } from '@/config/api.types';
import type {
  QuotationSettings,
  UpdateQuotationSettingsDto,
  UpdateQuotationSettingsResult,
} from '@/modules/quotations/types/quotationSettings.types';

// GET /quotation/settings. companyId solo lo manda el Super Administrador.
export async function getQuotationSettings(companyId?: number): Promise<QuotationSettings> {
  const response = await apiClient.get<ApiResponse<QuotationSettings>>('/quotation/settings', {
    params: companyId ? { companyId } : undefined,
  });
  if (!response.data.success) throw response.data;
  return response.data.data;
}

export async function updateQuotationSettings(dto: UpdateQuotationSettingsDto): Promise<UpdateQuotationSettingsResult> {
  const response = await apiClient.put<ApiResponse<UpdateQuotationSettingsResult>>('/quotation/settings', dto);
  if (!response.data.success) throw response.data;
  return response.data.data;
}
