import { apiClient } from '@/config/apiClient';
import type { ApiResponse } from '@/config/api.types';
import type {
  GrowthParams,
  GrowthResult,
  StatisticsOverview,
  StatisticsParams,
} from '@/modules/statistics/types/statistics.types';

export async function getStatisticsOverview(params: StatisticsParams): Promise<StatisticsOverview> {
  const response = await apiClient.get<ApiResponse<StatisticsOverview>>('/statistics/overview', { params });
  if (!response.data.success) throw response.data;
  return response.data.data;
}

// Crecimiento mes a mes (02-dic): entradas, egresos, ganancia neta y más.
export async function getStatisticsGrowth(params: GrowthParams): Promise<GrowthResult> {
  const response = await apiClient.get<ApiResponse<GrowthResult>>('/statistics/growth', { params });
  if (!response.data.success) throw response.data;
  return response.data.data;
}
