import { getMoneyScale, roundMoney, type MoneyScale } from '@/lib/money';
import type { QuotationStatus } from '@/modules/quotations/types/quotation.types';

// Adelanto sugerido (pedido explícito del usuario): la mitad de la
// cotización, sin pasar nunca lo que falta cobrar. Con los decimales de la
// empresa de la cotización (02-dic, "Montos con 4 decimales").
export function suggestedAdvance(total: number, totalPaid: number, scale: MoneyScale = getMoneyScale()): number {
  const balance = Math.max(total - totalPaid, 0);
  return roundMoney(Math.min(total / 2, balance), scale);
}

// ¿Hay que preguntar por el adelanto? Solo al pasar de Pendiente a Aceptada
// (volver a "Aceptada" desde una etapa posterior no es una nueva aceptación),
// si queda saldo y si el usuario puede registrar pagos.
export function shouldAskForAdvance({
  currentStatus,
  nextStatus,
  balance,
  canRegisterPayment,
}: {
  currentStatus: QuotationStatus;
  nextStatus: QuotationStatus;
  balance: number;
  canRegisterPayment: boolean;
}): boolean {
  return currentStatus === 'pending' && nextStatus === 'accepted' && balance > 0 && canRegisterPayment;
}
