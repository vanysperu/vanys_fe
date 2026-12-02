import type { GrowthParams, StatisticsParams } from '@/modules/statistics/types/statistics.types';

export const statisticsKeys = {
  all: ['statistics'] as const,
  overview: (params: StatisticsParams) => [...statisticsKeys.all, 'overview', params] as const,
  // Gráfica de crecimiento mes a mes (02-dic).
  growth: (params: GrowthParams) => [...statisticsKeys.all, 'growth', params] as const,
};
