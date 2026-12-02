import { FOUR_DECIMALS_FEATURE, getMoneyScale, type MoneyScale } from '@/lib/money';
import { useCompanyFeatures } from '@/modules/platform/hooks/useCompanyFeatures';
import { useAccess } from '@/presentation/hooks/shared/useAccess';

// Decimales del dinero de UNA empresa (02-dic, "Montos con 4 decimales"), para
// cálculos que tienen que cuadrar con el backend (vista previa de la cotización,
// IGV por producto):
//   - Usuario de empresa: los de su sesión (lib/money).
//   - Super Administrador: los de la empresa elegida (su lista de
//     funcionalidades); sin empresa elegida, 4.
export function useCompanyMoneyScale(companyId: number | null | undefined): MoneyScale {
  const { data: access } = useAccess();
  const isSystem = access?.isSystem ?? false;
  const { data: features } = useCompanyFeatures(isSystem && companyId ? companyId : undefined);
  if (!isSystem) return getMoneyScale();
  if (!companyId || !features) return 4;
  return features.some((feature) => feature.code === FOUR_DECIMALS_FEATURE && feature.enabled) ? 4 : 2;
}
