import { getMoneyScale, getPriceScale, moneyScalesFromFeatures, type MoneyScale } from '@/lib/money';
import { useCompanyFeatures } from '@/modules/platform/hooks/useCompanyFeatures';
import { useAccess } from '@/presentation/hooks/shared/useAccess';

export interface CompanyMoneyScales {
  amount: MoneyScale;
  price: MoneyScale;
}

// Decimales del dinero de UNA empresa (02-dic, "Montos con 4 decimales" y
// "Montos a 2 decimales (precios a 4)"), para cálculos que tienen que cuadrar
// con el backend (vista previa de la cotización, IGV por producto, adelanto):
//   - Usuario de empresa: los de su sesión (lib/money).
//   - Super Administrador: los de la empresa elegida (su lista de
//     funcionalidades); sin empresa elegida, 4.
export function useCompanyMoneyScales(companyId: number | null | undefined): CompanyMoneyScales {
  const { data: access } = useAccess();
  const isSystem = access?.isSystem ?? false;
  const { data: features } = useCompanyFeatures(isSystem && companyId ? companyId : undefined);
  if (!isSystem) return { amount: getMoneyScale(), price: getPriceScale() };
  if (!companyId || !features) return { amount: 4, price: 4 };
  return moneyScalesFromFeatures(features.filter((feature) => feature.enabled).map((feature) => feature.code));
}

// Solo los decimales de los MONTOS (subtotal, IGV, total, pagos...).
export function useCompanyMoneyScale(companyId: number | null | undefined): MoneyScale {
  return useCompanyMoneyScales(companyId).amount;
}
