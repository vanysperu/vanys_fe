import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { getQuotationSettings, updateQuotationSettings } from '@/modules/quotations/api/settings.api';
import { quotationsKeys } from '@/modules/quotations/hooks/quotations.keys';
import type { UpdateQuotationSettingsDto } from '@/modules/quotations/types/quotationSettings.types';

// Vigencia y aviso del último día de la empresa (Documentos de la empresa).
export function useQuotationSettings(companyId: number | undefined, enabled: boolean) {
  return useQuery({
    queryKey: quotationsKeys.settings(companyId),
    queryFn: () => getQuotationSettings(companyId),
    enabled,
  });
}

// Guardar puede correr la "válida hasta" de las Pendientes: se refrescan los
// listados y los detalles abiertos (y su historial), además de la configuración.
export function useUpdateQuotationSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dto: UpdateQuotationSettingsDto) => updateQuotationSettings(dto),
    onSuccess: (_result, dto) => {
      queryClient.invalidateQueries({ queryKey: quotationsKeys.settings(dto.company_id) });
      queryClient.invalidateQueries({ queryKey: quotationsKeys.lists() });
      queryClient.invalidateQueries({ queryKey: [...quotationsKeys.all, 'detail'] });
    },
  });
}
