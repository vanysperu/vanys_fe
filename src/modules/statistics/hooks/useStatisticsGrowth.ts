import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { getStatisticsGrowth } from '@/modules/statistics/api/statistics.api';
import { statisticsKeys } from '@/modules/statistics/hooks/statistics.keys';
import type { GrowthParams } from '@/modules/statistics/types/statistics.types';

// Meses ya cerrados no cambian a cada segundo: un minuto de caché, igual que el
// tablero. Al cambiar el rango, la gráfica anterior queda a la vista hasta que
// llega la nueva (sin parpadeo).
export function useStatisticsGrowth(params: GrowthParams) {
  return useQuery({
    queryKey: statisticsKeys.growth(params),
    queryFn: () => getStatisticsGrowth(params),
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
}
